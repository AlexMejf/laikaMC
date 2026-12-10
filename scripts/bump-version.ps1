<#
.SYNOPSIS
    Actualiza la versión de LaikaMC de forma sincronizada en package.json,
    src-tauri/Cargo.toml y src-tauri/tauri.conf.json.
.EXAMPLE
    .\scripts\bump-version.ps1 -Mode patch      # 0.1.0 -> 0.1.1 -> 0.1.2 ...
    .\scripts\bump-version.ps1 -Mode minor      # 0.1.x -> 0.2.0 -> 0.3.0 ...
    .\scripts\bump-version.ps1 -Set 0.2         # -> 0.2.0
#>
[CmdletBinding()]
param(
    [ValidateSet("patch", "minor", "major")]
    [string]$Mode = "patch",

    [string]$Set = ""
)

$ErrorActionPreference = "Stop"

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$PackageJsonPath = Join-Path $RepoRoot "package.json"
$TauriConfPath = Join-Path $RepoRoot "src-tauri\tauri.conf.json"
$CargoTomlPath = Join-Path $RepoRoot "src-tauri\Cargo.toml"

$pkgRaw = Get-Content -Path $PackageJsonPath -Raw
$pkgMatch = [regex]::Match($pkgRaw, '"version"\s*:\s*"(\d+)\.(\d+)\.(\d+)"')
if (-not $pkgMatch.Success) {
    throw "No se pudo leer la versión actual desde package.json"
}

$major = [int]$pkgMatch.Groups[1].Value
$minor = [int]$pkgMatch.Groups[2].Value
$patch = [int]$pkgMatch.Groups[3].Value
$currentVersion = "$major.$minor.$patch"

if ($Set -ne "") {
    $clean = $Set.Trim().TrimStart('v', 'V')
    $parts = $clean.Split('.')
    if ($parts.Count -eq 2) {
        $nextVersion = "$($parts[0]).$($parts[1]).0"
    } elseif ($parts.Count -eq 3) {
        $nextVersion = "$($parts[0]).$($parts[1]).$($parts[2])"
    } else {
        throw "Formato de versión inválido '$Set'. Usa X.Y o X.Y.Z (ej. 0.2 o 0.2.0)."
    }
    if ($nextVersion -notmatch '^\d+\.\d+\.\d+$') {
        throw "Formato de versión inválido '$Set'. Solo números separados por puntos."
    }
} else {
    switch ($Mode) {
        "patch" { $patch += 1 }
        "minor" { $minor += 1; $patch = 0 }
        "major" { $major += 1; $minor = 0; $patch = 0 }
    }
    $nextVersion = "$major.$minor.$patch"
}

# 1. package.json
$pkgUpdated = [regex]::Replace(
    $pkgRaw,
    '("version"\s*:\s*")\d+\.\d+\.\d+(")',
    "`${1}$nextVersion`${2}",
    1
)
[System.IO.File]::WriteAllText($PackageJsonPath, $pkgUpdated, [System.Text.UTF8Encoding]::new($false))

# 2. src-tauri/tauri.conf.json
$tauriRaw = Get-Content -Path $TauriConfPath -Raw
$tauriUpdated = [regex]::Replace(
    $tauriRaw,
    '("version"\s*:\s*")\d+\.\d+\.\d+(")',
    "`${1}$nextVersion`${2}",
    1
)
[System.IO.File]::WriteAllText($TauriConfPath, $tauriUpdated, [System.Text.UTF8Encoding]::new($false))

# 3. src-tauri/Cargo.toml (solo la versión dentro de [package])
$cargoRaw = Get-Content -Path $CargoTomlPath -Raw
$cargoUpdated = [regex]::Replace(
    $cargoRaw,
    '(?m)^(version\s*=\s*")\d+\.\d+\.\d+(")',
    "`${1}$nextVersion`${2}",
    1
)
[System.IO.File]::WriteAllText($CargoTomlPath, $cargoUpdated, [System.Text.UTF8Encoding]::new($false))

Write-Host "==> Versión actualizada: v$currentVersion -> v$nextVersion" -ForegroundColor Green
Write-Host "    Archivos sincronizados: package.json, src-tauri/tauri.conf.json, src-tauri/Cargo.toml" -ForegroundColor DarkGray
Write-Output $nextVersion
