use crate::error::{LaikaError, LaikaResult};
use crate::mojang::downloader::{download_batch, DownloadTask, ProgressEmitter};
use crate::mojang::manifest::{Library, Rule};
use crate::state::AppState;
use std::io::Read;
use std::path::{Path, PathBuf};

pub fn current_os_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "osx"
    } else {
        "linux"
    }
}

pub fn current_arch_name() -> &'static str {
    if cfg!(target_arch = "x86") {
        "x86"
    } else if cfg!(target_arch = "aarch64") {
        "arm64"
    } else {
        "x86_64"
    }
}

pub fn rules_allow(rules: &Option<Vec<Rule>>) -> bool {
    let Some(rules_list) = rules else {
        return true;
    };
    if rules_list.is_empty() {
        return true;
    }

    let os_name = current_os_name();
    let arch_name = current_arch_name();
    let mut allowed = false;

    for rule in rules_list {
        if rule.features.is_some() {
            continue;
        }
        let os_match = match &rule.os {
            None => true,
            Some(os_rule) => {
                let name_ok = os_rule
                    .name
                    .as_deref()
                    .map(|n| n == os_name)
                    .unwrap_or(true);
                let arch_ok = os_rule
                    .arch
                    .as_deref()
                    .map(|a| a == arch_name)
                    .unwrap_or(true);
                name_ok && arch_ok
            }
        };

        if os_match {
            allowed = rule.action == "allow";
        }
    }

    allowed
}

pub fn maven_name_to_path(name: &str) -> Option<String> {
    let parts: Vec<&str> = name.split(':').collect();
    if parts.len() < 3 {
        return None;
    }
    let group = parts[0].replace('.', "/");
    let artifact = parts[1];
    let version = parts[2];
    let classifier = parts.get(3).copied();

    let file_name = match classifier {
        Some(c) => format!("{artifact}-{version}-{c}.jar"),
        None => format!("{artifact}-{version}.jar"),
    };
    Some(format!("{group}/{artifact}/{version}/{file_name}"))
}

pub async fn resolve_and_download_libraries(
    state: &AppState,
    libraries: &[Library],
    natives_dir: &Path,
    emitter: Option<&ProgressEmitter>,
) -> LaikaResult<Vec<PathBuf>> {
    let lib_root = state.libraries_dir();
    let mut tasks = Vec::new();
    let mut classpath_jars = Vec::new();
    let mut native_jars: Vec<(PathBuf, Vec<String>)> = Vec::new();

    for lib in libraries {
        if !rules_allow(&lib.rules) {
            continue;
        }

        if let Some(downloads) = &lib.downloads {
            if let Some(artifact) = &downloads.artifact {
                let rel_path = artifact
                    .path
                    .clone()
                    .or_else(|| maven_name_to_path(&lib.name))
                    .ok_or_else(|| {
                        LaikaError::Other(format!("Ruta Maven inválida: {}", lib.name))
                    })?;
                let dest = lib_root.join(&rel_path);
                classpath_jars.push(dest.clone());
                tasks.push(DownloadTask {
                    url: artifact.url.clone(),
                    dest,
                    sha1: Some(artifact.sha1.clone()),
                    sha512: None,
                    label: rel_path,
                });
            }

            if let (Some(natives_map), Some(classifiers)) = (&lib.natives, &downloads.classifiers) {
                if let Some(classifier_key) = natives_map.get(current_os_name()) {
                    let resolved_key = classifier_key.replace("${arch}", if cfg!(target_pointer_width = "64") { "64" } else { "32" });
                    if let Some(native_art) = classifiers.get(&resolved_key) {
                        let rel_path = native_art
                            .path
                            .clone()
                            .unwrap_or_else(|| format!("natives/{}.jar", lib.name.replace(':', "_")));
                        let dest = lib_root.join(&rel_path);
                        let excludes = lib
                            .extract
                            .as_ref()
                            .and_then(|e| e.exclude.clone())
                            .unwrap_or_else(|| vec!["META-INF/".to_string()]);
                        native_jars.push((dest.clone(), excludes));
                        tasks.push(DownloadTask {
                            url: native_art.url.clone(),
                            dest,
                            sha1: Some(native_art.sha1.clone()),
                            sha512: None,
                            label: rel_path,
                        });
                    }
                }
            }
        } else if let Some(rel_path) = maven_name_to_path(&lib.name) {
            let base_url = lib
                .url
                .as_deref()
                .unwrap_or("https://libraries.minecraft.net/");
            let normalized_base = if base_url.ends_with('/') {
                base_url.to_string()
            } else {
                format!("{base_url}/")
            };
            let dest = lib_root.join(&rel_path);
            classpath_jars.push(dest.clone());
            tasks.push(DownloadTask {
                url: format!("{normalized_base}{rel_path}"),
                dest,
                sha1: None,
                sha512: None,
                label: rel_path,
            });
        }
    }

    download_batch(&state.http, tasks, "Librerías", emitter).await?;

    if !native_jars.is_empty() {
        tokio::fs::create_dir_all(natives_dir).await?;
        let natives_dir_owned = natives_dir.to_path_buf();
        tokio::task::spawn_blocking(move || extract_natives(&native_jars, &natives_dir_owned))
            .await
            .map_err(|e| LaikaError::Other(e.to_string()))??;
    }

    Ok(classpath_jars)
}

fn extract_natives(native_jars: &[(PathBuf, Vec<String>)], dest_dir: &Path) -> LaikaResult<()> {
    for (jar_path, excludes) in native_jars {
        let file = std::fs::File::open(jar_path)?;
        let mut archive = zip::ZipArchive::new(file)?;
        for i in 0..archive.len() {
            let mut entry = archive.by_index(i)?;
            let name = entry.name().to_string();
            if entry.is_dir() || excludes.iter().any(|ex| name.starts_with(ex)) {
                continue;
            }
            let Some(enclosed) = entry.enclosed_name().map(|p| p.to_path_buf()) else {
                continue;
            };
            let out_path = dest_dir.join(enclosed);
            if let Some(parent) = out_path.parent() {
                std::fs::create_dir_all(parent)?;
            }
            let mut buffer = Vec::new();
            entry.read_to_end(&mut buffer)?;
            std::fs::write(&out_path, buffer)?;
        }
    }
    Ok(())
}
