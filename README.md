# LaikaMC

A lightweight, minimalist, high-performance desktop launcher for **Minecraft: Java Edition** (and **Rust Edition / Horizon**), built with **Rust + Tauri v2** and **React + Tailwind CSS**.

> **Disclaimer:** LaikaMC is an independent, unofficial community launcher and is **not** affiliated with, endorsed by, or associated with Mojang Studios or Microsoft. All official game files are downloaded directly from Mojang's official servers.

## Features

- **Ultra-lightweight (~14 MB release binary):** Uses the OS native WebView via Tauri v2 instead of bundling Chromium.
- **Zero self-hosted files:** Downloads clients, libraries, assets, and runtimes directly from official sources (Mojang, Fabric, NeoForge, Adoptium JRE, Modrinth API v2, and Horizon).
- **Isolated Instances:** Create and manage isolated game directories per Minecraft version and loader (**Vanilla**, **Fabric**, **NeoForge**, and **Rust Edition / Horizon**).
- **Automatic Java Management:** Detects local Java installations and downloads the required Adoptium JRE automatically with SHA256 verification.
- **Built-in Content Explorer:** Live search and 1-click installation for mods, plugins, shaders, and resourcepacks with recursive dependency resolution and automatic **Iris Shaders + Sodium** setup for shaders.
- **Shareable Config Codes (`CFG1_...`):** Export and import complete instance configurations (Minecraft version, loader, RAM, and mod list) in a compact compressed string without transferring any `.jar` files or worlds.
- **Microsoft Account Sign-In:** OAuth 2.0 Authorization Code + PKCE with localhost loopback callback, Xbox Live (XBL), XSTS, Minecraft Services, and automatic token refresh.
- **Modern Frameless UI & System Tray:** Fixed frameless glassmorphism interface that minimizes cleanly to the Windows System Tray while the game runs and restores automatically on exit.

## Tech Stack

- **Backend (`src-tauri/`):** Rust, Tauri v2, Tokio, Reqwest (`rustls-tls`), SHA1/SHA256/SHA512 verification, Deflate/Base64URL.
- **Frontend (`src/`):** React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide Icons.

## Building from Source

### Prerequisites
- [Node.js](https://nodejs.org/) (v20+)
- [Rust & Cargo](https://rustup.rs/)
- Platform WebView (WebView2 on Windows 10/11)

### Commands

```bash
# Install frontend dependencies
npm install

# Run in development mode
npm run tauri dev

# Run Rust unit tests
cd src-tauri && cargo test

# Build standalone release binary
npm run tauri build -- --no-bundle
```

## Code Signing

Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/). See [SIGNING_POLICY.md](SIGNING_POLICY.md) for details and our privacy policy.
