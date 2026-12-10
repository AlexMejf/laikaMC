# Code Signing Policy

Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

## Purpose

Official Windows release binaries and installers (`LaikaMC_*_x64-setup.exe`) for **LaikaMC** are cryptographically signed to guarantee software integrity and authenticity for end users.

## Build & Release Process

- All official releases are built exclusively from source code in the public GitHub repository (`AlexMejf/laikaMC`) using GitHub Actions (`.github/workflows/release.yml`).
- Only release tags (`v*`) triggered by authorized maintainers are submitted for release signing.
- Build artifacts are verified via SHA-256 checksums published alongside every GitHub Release.

## Team Roles

- **Committers & Reviewers:** Repository maintainers (`AlexMejf`).
- **Approvers:** Repository owner (`AlexMejf`).

## Privacy Policy

LaikaMC respects user privacy and **does not collect, store, or transmit any telemetry, analytics, or personal data** to AexStudio or any third-party tracking service.

Network requests are made strictly to official third-party APIs required for launcher functionality:

- **Mojang / Microsoft Services:** Game versions, assets, libraries, and optional Microsoft Account authentication.
- **Fabric / NeoForge / Forge / Adoptium:** Mod loaders and Java runtimes.
- **Modrinth API v2 & Horizon:** Optional mod, shader, and resource pack downloads initiated by the user.
- **GitHub Releases API:** Checking for launcher updates (`AlexMejf/laikaMC`).
- **mclo.gs (opt-in):** Only when the user explicitly clicks to upload a crash log.

All credentials and instance data remain stored locally on the user's device under `%APPDATA%\LaikaMC`.
