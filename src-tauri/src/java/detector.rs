use serde::Serialize;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::process::Command;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JavaInstallation {
    pub path: String,
    pub major_version: u32,
    pub raw_version: String,
    pub managed: bool,
}

pub fn java_binary_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "java.exe"
    } else {
        "java"
    }
}

pub fn detect_java_installations(runtimes_dir: &Path) -> Vec<JavaInstallation> {
    let mut candidates: Vec<(PathBuf, bool)> = Vec::new();
    let bin_name = java_binary_name();

    if let Ok(entries) = std::fs::read_dir(runtimes_dir) {
        for entry in entries.flatten() {
            let root = entry.path();
            if let Some(found) = find_java_bin_in_dir(&root, bin_name) {
                candidates.push((found, true));
            }
        }
    }

    if let Ok(java_home) = std::env::var("JAVA_HOME") {
        let p = PathBuf::from(java_home).join("bin").join(bin_name);
        if p.is_file() {
            candidates.push((p, false));
        }
    }

    for search_root in system_java_roots() {
        if let Ok(entries) = std::fs::read_dir(&search_root) {
            for entry in entries.flatten() {
                if let Some(found) = find_java_bin_in_dir(&entry.path(), bin_name) {
                    candidates.push((found, false));
                }
            }
        }
    }

    if let Ok(path_var) = std::env::var("PATH") {
        for dir in std::env::split_paths(&path_var) {
            let p = dir.join(bin_name);
            if p.is_file() {
                candidates.push((p, false));
            }
        }
    }

    let mut seen = HashSet::new();
    let mut results = Vec::new();

    for (path, managed) in candidates {
        let canonical = std::fs::canonicalize(&path).unwrap_or(path);
        let key = canonical.to_string_lossy().to_lowercase();
        if !seen.insert(key) {
            continue;
        }
        if let Some((major, raw)) = probe_java_version(&canonical) {
            results.push(JavaInstallation {
                path: canonical.to_string_lossy().to_string(),
                major_version: major,
                raw_version: raw,
                managed,
            });
        }
    }

    results.sort_by(|a, b| b.major_version.cmp(&a.major_version));
    results
}

pub fn find_java_bin_in_dir(dir: &Path, bin_name: &str) -> Option<PathBuf> {
    let direct = dir.join("bin").join(bin_name);
    if direct.is_file() {
        return Some(direct);
    }
    let mac_home = dir.join("Contents").join("Home").join("bin").join(bin_name);
    if mac_home.is_file() {
        return Some(mac_home);
    }
    if let Ok(entries) = std::fs::read_dir(dir) {
        for entry in entries.flatten() {
            let sub = entry.path();
            if sub.is_dir() {
                let nested = sub.join("bin").join(bin_name);
                if nested.is_file() {
                    return Some(nested);
                }
                let mac_nested = sub.join("Contents").join("Home").join("bin").join(bin_name);
                if mac_nested.is_file() {
                    return Some(mac_nested);
                }
            }
        }
    }
    None
}

fn system_java_roots() -> Vec<PathBuf> {
    let mut roots = Vec::new();
    if cfg!(target_os = "windows") {
        for env_key in ["ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"] {
            if let Ok(base) = std::env::var(env_key) {
                let base_path = PathBuf::from(base);
                for vendor in [
                    "Java",
                    "Eclipse Adoptium",
                    "AdoptOpenJDK",
                    "Microsoft",
                    "Zulu",
                    "BellSoft",
                    "Amazon Corretto",
                ] {
                    let candidate = base_path.join(vendor);
                    if candidate.is_dir() {
                        roots.push(candidate);
                    }
                }
            }
        }
    } else if cfg!(target_os = "macos") {
        roots.push(PathBuf::from("/Library/Java/JavaVirtualMachines"));
    } else {
        roots.push(PathBuf::from("/usr/lib/jvm"));
        roots.push(PathBuf::from("/usr/java"));
    }
    roots
}

pub fn probe_java_version(java_path: &Path) -> Option<(u32, String)> {
    let mut cmd = Command::new(java_path);
    cmd.arg("-version");

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }

    let output = cmd.output().ok()?;
    let combined = format!(
        "{}\n{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );
    parse_java_version_output(&combined)
}

pub fn parse_java_version_output(output: &str) -> Option<(u32, String)> {
    for line in output.lines() {
        if let Some(start) = line.find('"') {
            let rest = &line[start + 1..];
            if let Some(end) = rest.find('"') {
                let version_str = &rest[..end];
                let major = if let Some(stripped) = version_str.strip_prefix("1.") {
                    stripped.split('.').next()?.parse::<u32>().ok()?
                } else {
                    version_str
                        .split(|c: char| !c.is_ascii_digit())
                        .next()?
                        .parse::<u32>()
                        .ok()?
                };
                return Some((major, version_str.to_string()));
            }
        }
    }
    None
}
