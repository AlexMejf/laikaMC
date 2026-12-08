use std::collections::HashSet;
use std::path::{Path, PathBuf};

pub fn classpath_separator() -> &'static str {
    if cfg!(target_os = "windows") {
        ";"
    } else {
        ":"
    }
}

pub fn build_classpath(
    loader_jars: &[PathBuf],
    vanilla_jars: &[PathBuf],
    client_jar: &Path,
) -> String {
    let mut seen_keys: HashSet<String> = HashSet::new();
    let mut ordered: Vec<String> = Vec::new();

    for jar in loader_jars.iter().chain(vanilla_jars.iter()) {
        let key = artifact_dedup_key(jar);
        if seen_keys.insert(key) {
            ordered.push(jar.to_string_lossy().to_string());
        }
    }

    let client_str = client_jar.to_string_lossy().to_string();
    if !ordered.contains(&client_str) {
        ordered.push(client_str);
    }

    ordered.join(classpath_separator())
}

fn artifact_dedup_key(path: &Path) -> String {
    let components: Vec<String> = path
        .components()
        .map(|c| c.as_os_str().to_string_lossy().to_string())
        .collect();
    if components.len() >= 4 {
        let file = &components[components.len() - 1];
        let version = &components[components.len() - 2];
        let artifact = &components[components.len() - 3];
        let parent = &components[components.len() - 4];
        let stem = file.strip_suffix(".jar").unwrap_or(file);
        let base = format!("{artifact}-{version}");
        let classifier = stem.strip_prefix(&base).unwrap_or("");
        return format!("{parent}:{artifact}:{classifier}");
    }
    path.to_string_lossy().to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    #[test]
    fn keeps_lwjgl_natives_distinct_from_main_jar() {
        let main_jar = PathBuf::from("libraries/org/lwjgl/lwjgl-glfw/3.3.3/lwjgl-glfw-3.3.3.jar");
        let native_jar = PathBuf::from(
            "libraries/org/lwjgl/lwjgl-glfw/3.3.3/lwjgl-glfw-3.3.3-natives-windows.jar",
        );
        assert_ne!(artifact_dedup_key(&main_jar), artifact_dedup_key(&native_jar));
    }

    #[test]
    fn deduplicates_different_versions_of_same_artifact() {
        let v1 = PathBuf::from("libraries/org/ow2/asm/asm/9.7/asm-9.7.jar");
        let v2 = PathBuf::from("libraries/org/ow2/asm/asm/9.6/asm-9.6.jar");
        assert_eq!(artifact_dedup_key(&v1), artifact_dedup_key(&v2));
    }
}
