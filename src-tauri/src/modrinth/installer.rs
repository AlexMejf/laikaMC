use crate::error::{LaikaError, LaikaResult};
use crate::modrinth::client::{get_project, get_project_versions, get_version_by_id};
use crate::modrinth::models::ModrinthVersion;
use crate::mojang::downloader::{download_single, DownloadTask, ProgressEmitter};
use crate::state::{AppState, InstalledMod, LoaderType};
use std::collections::HashSet;
use std::path::PathBuf;

const IRIS_PROJECT_ID: &str = "YL57xq9U";
const OCULUS_PROJECT_ID: &str = "GchcoXML";

pub fn target_folder_for_type(project_type: &str) -> &'static str {
    match project_type {
        "plugin" => "plugins",
        "shader" => "shaderpacks",
        "resourcepack" => "resourcepacks",
        "datapack" => "datapacks",
        _ => "mods",
    }
}

pub async fn install_modrinth_project(
    state: &AppState,
    instance_id: &str,
    project_id: &str,
    explicit_version_id: Option<&str>,
    emitter: Option<&ProgressEmitter>,
) -> LaikaResult<Vec<InstalledMod>> {
    let mut instance = state.load_instance(instance_id).await?;
    let instance_dir = state.instance_dir(instance_id)?;

    let loader_filter = match instance.loader_type {
        LoaderType::Fabric => Some("fabric"),
        LoaderType::NeoForge => Some("neoforge"),
        LoaderType::Forge => Some("forge"),
        LoaderType::Vanilla | LoaderType::Horizon => None,
    };

    let mut visited = HashSet::new();
    let mut newly_installed = Vec::new();
    let mut queue: Vec<(String, Option<String>)> = vec![(
        project_id.to_string(),
        explicit_version_id.map(|s| s.to_string()),
    )];

    while let Some((proj_id, ver_id)) = queue.pop() {
        if !visited.insert(proj_id.clone()) {
            continue;
        }

        let project = get_project(state, &proj_id).await?;
        let loader_for_type = if project.project_type == "mod" {
            loader_filter
        } else {
            None
        };

        let version: ModrinthVersion = match ver_id {
            Some(vid) => get_version_by_id(state, &vid).await?,
            None => {
                let versions = get_project_versions(
                    state,
                    &proj_id,
                    Some(&instance.mc_version),
                    loader_for_type,
                )
                .await?;
                versions
                    .into_iter()
                    .next()
                    .ok_or_else(|| {
                        LaikaError::Modrinth(format!(
                            "No se encontró versión compatible para {}",
                            project.title
                        ))
                    })?
            }
        };

        let primary_file = version
            .files
            .iter()
            .find(|f| f.primary)
            .or_else(|| version.files.first())
            .ok_or_else(|| {
                LaikaError::Modrinth(format!("La versión {} no contiene archivos", version.id))
            })?;

        let folder_name = target_folder_for_type(&project.project_type);
        let safe_filename = sanitize_filename(&primary_file.filename)?;
        let dest: PathBuf = instance_dir.join(folder_name).join(&safe_filename);

        if let Some(em) = emitter {
            em.emit(
                "Content",
                &format!("Downloading {}", project.title),
                newly_installed.len(),
                newly_installed.len() + queue.len() + 1,
            );
        }

        let task = DownloadTask {
            url: primary_file.url.clone(),
            dest,
            sha1: primary_file.hashes.get("sha1").cloned(),
            sha512: primary_file.hashes.get("sha512").cloned(),
            label: safe_filename.clone(),
        };
        download_single(&state.http, &task).await?;

        let record = InstalledMod {
            project_id: project.id.clone(),
            version_id: version.id.clone(),
            title: project.title.clone(),
            file_name: safe_filename,
            project_type: project.project_type.clone(),
            enabled: true,
            is_local: false,
        };

        instance
            .installed_mods
            .retain(|m| m.project_id != record.project_id);
        instance.installed_mods.push(record.clone());
        newly_installed.push(record);

        for dep in &version.dependencies {
            if dep.dependency_type == "required" {
                if let Some(dep_proj) = &dep.project_id {
                    if !visited.contains(dep_proj) {
                        queue.push((dep_proj.clone(), dep.version_id.clone()));
                    }
                } else if let Some(dep_ver) = &dep.version_id {
                    if let Ok(resolved) = get_version_by_id(state, dep_ver).await {
                        if !visited.contains(&resolved.project_id) {
                            queue.push((resolved.project_id, Some(resolved.id)));
                        }
                    }
                }
            }
        }
    }

    state.save_instance(&instance).await?;

    let installed_shader = newly_installed.iter().any(|m| m.project_type == "shader");
    let supports_iris = matches!(instance.loader_type, LoaderType::Fabric | LoaderType::NeoForge);
    let has_shader_engine = instance
        .installed_mods
        .iter()
        .any(|m| m.project_id == IRIS_PROJECT_ID || m.project_id == OCULUS_PROJECT_ID);

    if installed_shader && supports_iris && !has_shader_engine {
        if let Ok(engine_mods) =
            Box::pin(install_modrinth_project(state, instance_id, IRIS_PROJECT_ID, None, emitter))
                .await
        {
            newly_installed.extend(engine_mods);
        }
    }

    if let Some(em) = emitter {
        em.emit(
            "Content",
            "Installation complete",
            newly_installed.len(),
            newly_installed.len().max(1),
        );
    }

    Ok(newly_installed)
}

fn sanitize_filename(name: &str) -> LaikaResult<String> {
    if name.contains('/') || name.contains('\\') || name.contains("..") || name.is_empty() {
        return Err(LaikaError::Validation(format!(
            "Nombre de archivo inseguro: {name}"
        )));
    }
    Ok(name.to_string())
}
