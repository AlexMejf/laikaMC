use crate::error::{LaikaError, LaikaResult};
use std::path::Path;

pub fn extract_version_label(tag_name: &str, release_name: &str) -> String {
    let tag = tag_name.trim();
    let candidate = if tag.chars().any(|c| c.is_ascii_digit()) {
        tag
    } else if release_name.chars().any(|c| c.is_ascii_digit()) {
        release_name.trim()
    } else {
        tag
    };
    candidate
        .trim_start_matches('v')
        .trim_start_matches('V')
        .to_string()
}

pub fn is_newer_version(current: &str, latest: &str) -> bool {
    let parse = |s: &str| -> Vec<u32> {
        s.split(|c: char| !c.is_ascii_digit())
            .filter(|p| !p.is_empty())
            .filter_map(|p| p.parse::<u32>().ok())
            .collect()
    };
    let cur = parse(current);
    let lat = parse(latest);
    if lat.is_empty() {
        return false;
    }
    let len = cur.len().max(lat.len());
    for i in 0..len {
        let a = *cur.get(i).unwrap_or(&0);
        let b = *lat.get(i).unwrap_or(&0);
        if b != a {
            return b > a;
        }
    }
    false
}

pub fn is_installer_asset(url_or_name: &str) -> bool {
    let file = url_or_name
        .rsplit('/')
        .next()
        .unwrap_or(url_or_name)
        .split('?')
        .next()
        .unwrap_or("")
        .to_ascii_lowercase();
    file.ends_with(".msi")
        || file.ends_with("-setup.exe")
        || file.ends_with("_setup.exe")
        || file.contains("setup.exe")
        || file.contains("installer")
}

#[cfg(any(target_os = "windows", test))]
pub(crate) fn build_silent_installer_script(
    pid: u32,
    installer_path: &Path,
    current_exe: &Path,
) -> String {
    let inst = installer_path.to_string_lossy().replace('\'', "''");
    let cur = current_exe.to_string_lossy().replace('\'', "''");
    let is_msi = installer_path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.eq_ignore_ascii_case("msi"))
        .unwrap_or(false);

    let wait_exit = format!(
        "for ($i=0; $i -lt 60; $i++) {{ if (-not (Get-Process -Id {pid} -ErrorAction SilentlyContinue)) {{ break }}; Start-Sleep -Milliseconds 250 }}; \
         Start-Sleep -Milliseconds 400;"
    );

    if is_msi {
        format!(
            "{wait_exit} \
             Start-Process -FilePath 'msiexec.exe' -ArgumentList '/i','{inst}','/qn','/norestart' -Wait; \
             Remove-Item -LiteralPath '{inst}' -Force -ErrorAction SilentlyContinue; \
             Start-Process -FilePath '{cur}'"
        )
    } else {
        // NSIS silent in-place update:
        // /S      -> silent mode (no installer UI at all)
        // /UPDATE -> update mode (skip uninstall prompt, preserve shortcuts & appdata)
        // /R      -> relaunch LaikaMC automatically once installation finishes
        format!(
            "{wait_exit} \
             $p = Start-Process -FilePath '{inst}' -ArgumentList '/S','/UPDATE','/R' -Wait -PassThru; \
             Remove-Item -LiteralPath '{inst}' -Force -ErrorAction SilentlyContinue; \
             if ($p -and $p.ExitCode -ne 0) {{ Start-Process -FilePath '{cur}' }}"
        )
    }
}

#[cfg(target_os = "windows")]
pub fn spawn_installer(installer_path: &Path, current_exe: &Path) -> LaikaResult<()> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    let pid = std::process::id();
    let script = build_silent_installer_script(pid, installer_path, current_exe);

    Command::new("powershell")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &script])
        .creation_flags(0x08000000)
        .spawn()
        .map_err(|e| LaikaError::Other(format!("Could not launch update installer: {e}")))?;

    Ok(())
}

#[cfg(not(target_os = "windows"))]
pub fn spawn_installer(_installer_path: &Path, _current_exe: &Path) -> LaikaResult<()> {
    Err(LaikaError::Other(
        "Auto-installer is only supported on Windows".to_string(),
    ))
}

#[cfg(target_os = "windows")]
pub fn spawn_self_replace(current_exe: &Path, staging_exe: &Path) -> LaikaResult<()> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    let pid = std::process::id();
    let cur = current_exe.to_string_lossy().replace('\'', "''");
    let stg = staging_exe.to_string_lossy().replace('\'', "''");

    let script = format!(
        "for ($i=0; $i -lt 60; $i++) {{ if (-not (Get-Process -Id {pid} -ErrorAction SilentlyContinue)) {{ break }}; Start-Sleep -Milliseconds 250 }}; \
         for ($j=0; $j -lt 20; $j++) {{ try {{ Move-Item -LiteralPath '{stg}' -Destination '{cur}' -Force; break }} catch {{ Start-Sleep -Milliseconds 300 }} }}; \
         Start-Process -FilePath '{cur}'"
    );

    Command::new("powershell")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &script])
        .creation_flags(0x08000000)
        .spawn()
        .map_err(|e| LaikaError::Other(format!("Could not launch updater helper: {e}")))?;

    Ok(())
}

#[cfg(not(target_os = "windows"))]
pub fn spawn_self_replace(_current_exe: &Path, _staging_exe: &Path) -> LaikaResult<()> {
    Err(LaikaError::Other(
        "Auto-replace is only supported on Windows".to_string(),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_semver_and_hotfix_versions() {
        assert!(is_newer_version("0.1.0", "0.1.1"));
        assert!(is_newer_version("0.1.0", "v0.1.1"));
        assert!(is_newer_version("0.1.0", "BETA_0.1.1"));
        assert!(is_newer_version("0.1.0", "0.1.0-hotfix.1"));
        assert!(!is_newer_version("0.1.0", "BETA_0.1.0"));
        assert!(!is_newer_version("0.1.1", "0.1.0"));
        assert!(!is_newer_version("0.1.0", "main"));
    }

    #[test]
    fn detects_nsis_and_msi_installers() {
        assert!(is_installer_asset(
            "https://github.com/AlexMejf/laikaMC/releases/download/v0.1.1/LaikaMC_0.1.1_x64-setup.exe"
        ));
        assert!(is_installer_asset("LaikaMC_0.1.1_x64_en-US.msi"));
        assert!(!is_installer_asset(
            "https://github.com/AlexMejf/laikaMC/releases/download/v0.1.1/laikamc.exe"
        ));
    }

    #[test]
    fn extracts_label_with_fallback_to_release_name() {
        assert_eq!(extract_version_label("v0.1.1", "Hotfix 0.1.1"), "0.1.1");
        assert_eq!(extract_version_label("main", "BETA 0.1.0"), "BETA 0.1.0");
    }

    #[test]
    fn builds_silent_nsis_and_msi_update_scripts() {
        let nsis_script = build_silent_installer_script(
            4242,
            Path::new(r"C:\Temp\LaikaMC_0.1.2_x64-setup.exe"),
            Path::new(r"C:\Users\alex\AppData\Local\LaikaMC\laikamc.exe"),
        );
        assert!(nsis_script.contains("Get-Process -Id 4242"));
        assert!(nsis_script.contains("'/S','/UPDATE','/R'"));
        assert!(nsis_script.contains("Remove-Item -LiteralPath"));

        let msi_script = build_silent_installer_script(
            4242,
            Path::new(r"C:\Temp\LaikaMC_0.1.2_x64_en-US.msi"),
            Path::new(r"C:\Users\alex\AppData\Local\LaikaMC\laikamc.exe"),
        );
        assert!(msi_script.contains("msiexec.exe"));
        assert!(msi_script.contains("'/qn','/norestart'"));
        assert!(msi_script.contains("Start-Process -FilePath 'C:\\Users\\alex\\AppData\\Local\\LaikaMC\\laikamc.exe'"));
    }
}
