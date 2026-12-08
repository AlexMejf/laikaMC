# LaikaMC — Guía de Arquitectura y Continuidad

> Documento de referencia para retomar el desarrollo de **LaikaMC** en futuras sesiones.

## 1. Descripción General y Stack

**LaikaMC** es un launcher minimalista y liviano para Minecraft (Java Edition y Rust Edition / Horizon), sin empaquetar Chromium (usa WebView2 del sistema vía Tauri v2; binario release ~14 MB).

- **Backend / Core (`src-tauri/`)**: Rust + Tauri v2 (`tray-icon`), `tokio`, `reqwest` (`rustls-tls`), `futures`, `sha1`, `sha2`, `hex`, `flate2`, `base64`, `zip`, `uuid` (v3/v4), `thiserror`, `anyhow`, `dirs`, `urlencoding`.
- **Frontend (`src/`)**: React 19 + Vite 6 + Tailwind CSS v4 (`@tailwindcss/vite`) + TypeScript + `lucide-react`.

## 2. Reglas Estrictas del Proyecto

1. **Límite de 400 líneas por archivo**: Ningún `.rs`, `.ts`, `.tsx` o `.css` debe superar las 400 líneas. Dividir en submódulos si crece.
2. **Separación de capas**: Toda lógica pesada (red, descargas, hashes, descompresión, procesos, detección de RAM/Java) vive en Rust (`src-tauri/src/`). El frontend solo renderiza estado, dispara comandos IPC (`src/services/tauri.ts`) y escucha eventos (`download-progress`, `game-log`, `game-exit`).
3. **Cero almacenamiento remoto propio**: Todo se descarga desde fuentes oficiales:
   - Mojang (`piston-meta.mojang.com`, `resources.download.minecraft.net`, `libraries.minecraft.net`)
   - Fabric (`meta.fabricmc.net`, `maven.fabricmc.net`)
   - NeoForge (`maven.neoforged.net`)
   - Adoptium JRE (`api.adoptium.net`)
   - Modrinth API v2 (`api.modrinth.com`) — para instancias Java
   - Horizon (`dl.playhorizon.dev/nightly/` y `dl.playhorizon.dev/mods/index.json`) — para instancias Rust Edition
4. **Cero `.unwrap()` en Rust de producción**: Usar `LaikaResult<T>` / `LaikaError` (`thiserror`) devolviendo mensajes legibles al frontend.
5. **UI sin marca de terceros**: En la interfaz visible no mencionar explícitamente "Modrinth"; la pestaña se llama **Explorar** y el progreso usa **Contenido**.

## 3. Estructura de Archivos

### Backend (`src-tauri/src/`)
- `lib.rs` — Registro de comandos IPC, configuración del System Tray (`Mostrar LaikaMC` / `Salir`) y helpers `show_main_window` / `hide_main_window`.
- `error.rs` — `LaikaError` serializable para Tauri.
- `state.rs` — `AppState`, `InstanceConfig`, `LauncherSettings`, `LoaderType` (`Vanilla`, `Fabric`, `NeoForge`, `Horizon`), caché en memoria del manifiesto Mojang y del catálogo Horizon.
- `commands/` — Capa IPC delgada:
  - `versions.rs` (`get_minecraft_versions`, `get_fabric_versions`, `get_neoforge_versions`)
  - `instances.rs` (CRUD instancias, `toggle_mod`, `remove_mod`, `get_settings`, `save_settings`, `detect_java`, `get_system_memory_mb`)
  - `launch.rs` (`launch_instance` — orquesta Java/Mojang/Fabric/NeoForge o delega a Horizon)
  - `modrinth.rs` (`search_modrinth`, `get_project_all_versions`, `install_modrinth_mod` — enruta automáticamente a Horizon si el loader es `horizon`)
  - `config_code.rs` (`export_config_code`, `preview_config_code`, `import_config_code_cmd`)
- `mojang/` — `manifest.rs` (manifiesto + `ensure_client_jar` + `ensure_server_jar`), `downloader.rs` (semáforo de 16 descargas, reintentos, SHA1/SHA512), `libraries.rs` (reglas OS/arch + extracción de nativos), `assets.rs`.
- `loaders/` — `fabric.rs`, `neoforge.rs` (instalación headless con `--installClient` + parsing de perfil), `horizon.rs` (descarga nightly + `SHA256SUMS`, manifiesto fijado en `research-lock.json`, `horizon-prepare --prepare --complete`, lanzamiento de `horizon-client`), `horizon_mods.rs` (catálogo `.hmod` / shaders / resourcepacks / datapacks con SHA256).
- `modrinth/` — `models.rs`, `client.rs`, `installer.rs` (resolución recursiva de dependencias `required` + auto-instalación de **Iris Shaders** `YL57xq9U` y **Sodium** al bajar un shader en Fabric/NeoForge).
- `java/` — `detector.rs`, `runtime.rs` (descarga automática de Adoptium JRE con SHA256).
- `auth/` — `offline.rs` (validación 3–16 chars + UUID v3 determinístico), `skins.rs` (catálogo público sin login vía `api.mineskin.org/v2/skins`, `LaikaMC_Skin.zip` para Horizon/Vanilla y `CustomSkinLoader` para Fabric/NeoForge), `elyby.rs` (soporte `authlib-injector`), `microsoft.rs` (flujo completo MSA OAuth 2.0 Device Code → XBL → XSTS → Minecraft Services + refresh automático de tokens).
- `launcher/` — `classpath.rs` (deduplicación por `parent:artifact:classifier` preservando `-natives-windows.jar`), `args.rs` (sustitución de `${library_directory}`, `${classpath_separator}`, `-Xms`/`-Xmx` opcionales según `custom_ram_enabled`), `runner.rs` (`CREATE_NO_WINDOW` en Windows, streaming de `stdout`/`stderr`, restauración de ventana al salir).
- `config_code/` — `schema.rs`, `encoder.rs`, `decoder.rs` (`CFG1_` + Deflate + Base64URL, límite anti zip-bomb de 256 KB, sin tocar `saves/`, compatible con Java y Horizon).

### Frontend (`src/`)
- `assets/bg.webp` — Fondo difuminado incrustado en el binario.
- `index.css` — Tailwind v4 + clases `.glass-panel` / `.glass-subtle`.
- `types/launcher.ts` & `services/tauri.ts` — Tipos compartidos y wrappers IPC.
- `components/`:
  - `TitleBar.tsx` — Barra superior arrastrable sin bordes de Windows (`1120×700`, `resizable: false`).
  - `Sidebar.tsx` — Navegación (*Inicio*, *Instancias*, *Explorar*, *Ajustes*).
  - `GlassSelect.tsx` — SelectBox glassmorphism con búsqueda integrada.
  - `ProfileModal.tsx` — Modal exclusivo de perfil de usuario (abierto desde el botón circular en la esquina superior derecha de Inicio).
  - `InstanceCard.tsx`, `ProgressBar.tsx`, `ConfigCodeModal.tsx`, `ModrinthBrowser.tsx` (búsqueda en vivo con debounce 300ms + cambio automático a catálogo Horizon), `VersionPickerModal.tsx` (selector manual si no hay versión compatible).
- `pages/` — `Home.tsx` (layout en columna centrada, botón grande `Jugar` / `Iniciando...` / `Ejecutando...` / `Instalar`, consola oculta los primeros 6s), `Instances.tsx` (bloquea MC a `26.3 (Fijada)` al elegir Horizon), `ModrinthPage.tsx`, `Settings.tsx` (RAM detectada automáticamente + checkbox de límite manual desactivado por defecto + sliders `<input type="range">`, toggle de bandeja del sistema y detector Java).

## 4. Rutas de Datos en Runtime (Windows)

Todo se almacena en `%APPDATA%\LaikaMC\`:
- `settings.json` — Configuración global.
- `assets/`, `libraries/`, `versions/` — Caché compartida de Mojang/loaders.
- `runtimes/` — JREs de Adoptium y binarios/recursos preparados de `horizon/`.
- `instances/<id>/` — Carpetas aisladas (`instance.json`, `mods/`, `plugins/`, `shaderpacks/`, `resourcepacks/`, `datapacks/`, `saves/`, `natives/`, `options.txt`).

## 5. Comandos Útiles

```powershell
# Asegurar Cargo en PATH si la terminal es antigua
$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"

# Pruebas unitarias de Rust
Push-Location src-tauri; cargo test; Pop-Location

# Compilar frontend (TypeScript + Vite)
npm run build

# Modo desarrollo con hot reload
npm run tauri dev

# Cerrar instancia previa (evita os error 5) y compilar .exe independiente
taskkill /F /IM laikamc.exe 2>$null
npm run tauri build -- --no-bundle
# Salida: src-tauri\target\release\laikamc.exe

# Verificar límite de 400 líneas y cero .unwrap()
Get-ChildItem src, src-tauri\src -Recurse -Include *.rs,*.ts,*.tsx,*.css |
  Where-Object { (Get-Content $_.FullName).Count -gt 400 }
Select-String -Path src-tauri\src\*.rs, src-tauri\src\*\*.rs -Pattern '\.unwrap\('
```

## 6. Pendientes / Mejoras Futuras Sugeridas

- **Single Instance (`tauri-plugin-single-instance`)**: evitar error `HRESULT(0x800700AA)` de WebView2 si el usuario intenta abrir dos veces `laikamc.exe` (enfocar la ventana existente en su lugar).
- **Autenticación Microsoft (MSA OAuth)**: completar `src-tauri/src/auth/microsoft.rs` (Device Code → XBL → XSTS → Minecraft Token).
- **Instalador Windows**: generar `.msi` / NSIS con `npm run tauri build` (sin `--no-bundle`).
- **Actualizador de Horizon**: botón en Ajustes o Instancias para comprobar nuevos *nightly* de `dl.playhorizon.dev/nightly/SHA256SUMS`.
