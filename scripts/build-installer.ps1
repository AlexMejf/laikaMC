<#
.SYNOPSIS
    Genera el instalador de Windows para LaikaMC (NSIS .exe y/o MSI).
.EXAMPLE
    .\scripts\build-installer.ps1
    .\scripts\build-installer.ps1 -Target all -OpenOutput
    .\scripts\build-installer.ps1 -Target nsis -SkipTests
#>
[CmdletBinding()]
param(
    [ValidateSet("nsis", "msi", "all")]
    [string]$Target = "nsis",

    [ValidateSet("none", "patch", "minor", "major")]
    [string]$Bump = "none",

    [string]$SetVersion = "",

    [switch]$SkipTests,

    [switch]$OpenOutput
)

$ErrorActionPreference = "Stop"

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $RepoRoot

# Subir versión si se solicitó (-Bump patch/minor/major o -SetVersion)
if ($SetVersion -ne "") {
    & (Join-Path $PSScriptRoot "bump-version.ps1") -Set $SetVersion | Out-Null
} elseif ($Bump -ne "none") {
    & (Join-Path $PSScriptRoot "bump-version.ps1") -Mode $Bump | Out-Null
}

$PkgVersion = ([regex]::Match((Get-Content (Join-Path $RepoRoot "package.json") -Raw), '"version"\s*:\s*"(\d+\.\d+\.\d+)"')).Groups[1].Value
Write-Host "==> Versión a compilar: v$PkgVersion" -ForegroundColor Cyan

# Asegurar Cargo en PATH
$CargoBin = Join-Path $env:USERPROFILE ".cargo\bin"
if ((Test-Path $CargoBin) -and ($env:PATH -notlike "*$CargoBin*")) {
    $env:PATH = "$CargoBin;$env:PATH"
}

function Assert-Tool {
    param([string]$Name)
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "No se encontró '$Name' en PATH. Instálalo antes de continuar."
    }
}

Write-Host "==> Verificando herramientas..." -ForegroundColor Cyan
Assert-Tool "node"
Assert-Tool "npm"
Assert-Tool "cargo"

# Cerrar instancia previa de LaikaMC para evitar error de archivo bloqueado
$running = Get-Process -Name "laikamc" -ErrorAction SilentlyContinue
if ($running) {
    Write-Host "==> Cerrando instancia activa de LaikaMC..." -ForegroundColor Yellow
    $running | Stop-Process -Force
    Start-Sleep -Milliseconds 500
}

# Instalar dependencias de frontend si falta node_modules
if (-not (Test-Path (Join-Path $RepoRoot "node_modules"))) {
    Write-Host "==> Instalando dependencias npm..." -ForegroundColor Cyan
    npm install
    if ($LASTEXITCODE -ne 0) { throw "npm install falló." }
}

# Ejecutar pruebas unitarias de Rust
if (-not $SkipTests) {
    Write-Host "==> Ejecutando pruebas de Rust (cargo test)..." -ForegroundColor Cyan
    Push-Location (Join-Path $RepoRoot "src-tauri")
    try {
        cargo test
        if ($LASTEXITCODE -ne 0) { throw "cargo test falló." }
    } finally {
        Pop-Location
    }
}

# Seleccionar bundles a compilar
$BundleArg = switch ($Target) {
    "nsis" { "nsis" }
    "msi"  { "msi" }
    "all"  { "nsis,msi" }
}

Write-Host "==> Compilando instalador LaikaMC ($BundleArg)..." -ForegroundColor Cyan
npm run tauri build -- --bundles $BundleArg
if ($LASTEXITCODE -ne 0) {
    throw "Error al compilar el instalador con Tauri."
}

# Recolectar instaladores generados en dist-installer\
$BundleRoot = Join-Path $RepoRoot "src-tauri\target\release\bundle"
$OutDir = Join-Path $RepoRoot "dist-installer"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$Found = @()
if ($Target -eq "nsis" -or $Target -eq "all") {
    $NsisDir = Join-Path $BundleRoot "nsis"
    if (Test-Path $NsisDir) {
        $Found += Get-ChildItem -Path $NsisDir -Filter "*.exe" -File
    }
}
if ($Target -eq "msi" -or $Target -eq "all") {
    $MsiDir = Join-Path $BundleRoot "msi"
    if (Test-Path $MsiDir) {
        $Found += Get-ChildItem -Path $MsiDir -Filter "*.msi" -File
    }
}

if ($Found.Count -eq 0) {
    throw "La compilación terminó pero no se encontraron instaladores en $BundleRoot."
}

$Checksums = @()
Write-Host ""
Write-Host "==> Instaladores generados:" -ForegroundColor Green
foreach ($File in $Found) {
    $Dest = Join-Path $OutDir $File.Name
    Copy-Item -Path $File.FullName -Destination $Dest -Force
    $Hash = (Get-FileHash -Path $Dest -Algorithm SHA256).Hash.ToLowerInvariant()
    $SizeMb = [math]::Round($File.Length / 1MB, 2)
    $Checksums += "$Hash  $($File.Name)"
    Write-Host "  - $Dest ($SizeMb MB)" -ForegroundColor White
    Write-Host "    SHA256: $Hash" -ForegroundColor DarkGray
}

$ChecksumFile = Join-Path $OutDir "SHA256SUMS.txt"
Set-Content -Path $ChecksumFile -Value $Checksums -Encoding ASCII
Write-Host ""
Write-Host "Checksums guardados en: $ChecksumFile" -ForegroundColor Cyan
Write-Host "Tag recomendado para GitHub Release: v$PkgVersion" -ForegroundColor Yellow

if ($OpenOutput) {
    Start-Process explorer.exe $OutDir
}
