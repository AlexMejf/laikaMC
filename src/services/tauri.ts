import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  ConfigCodePayload,
  DetectedLanWorld,
  DownloadProgress,
  FabricLoaderInfo,
  GameExitEvent,
  GameLogEvent,
  HorizonUpdateInfo,
  InstalledMod,
  InstanceConfig,
  JavaInstallation,
  LauncherSettings,
  LauncherUpdateInfo,
  LoaderType,
  ModUpdateSummary,
  ModrinthSearchResponse,
  P2pStatus,
  ProjectVersion,
  ScreenshotEntry,
  SkinCatalogItem,
  VersionManifest,
  WorldEntry,
} from "../types/launcher";

export const tauriApi = {
  getMinecraftVersions: (forceRefresh = false) =>
    invoke<VersionManifest>("get_minecraft_versions", { forceRefresh }),

  getFabricVersions: (mcVersion: string) =>
    invoke<FabricLoaderInfo[]>("get_fabric_versions", { mcVersion }),

  getNeoforgeVersions: (mcVersion: string) =>
    invoke<string[]>("get_neoforge_versions", { mcVersion }),

  getForgeVersions: (mcVersion: string) =>
    invoke<string[]>("get_forge_versions", { mcVersion }),

  listInstances: () => invoke<InstanceConfig[]>("list_instances"),

  createInstance: (params: {
    name: string;
    mcVersion: string;
    loaderType: LoaderType;
    loaderVersion: string | null;
    minRamMb: number;
    maxRamMb: number;
  }) => invoke<InstanceConfig>("create_instance", params),

  deleteInstance: (instanceId: string) =>
    invoke<void>("delete_instance", { instanceId }),

  toggleMod: (instanceId: string, projectId: string, enabled: boolean) =>
    invoke<InstanceConfig>("toggle_mod", { instanceId, projectId, enabled }),

  removeMod: (instanceId: string, projectId: string) =>
    invoke<InstanceConfig>("remove_mod", { instanceId, projectId }),

  importLocalMod: (params: {
    instanceId: string;
    fileName: string;
    projectType: string;
    dataBase64: string;
  }) => invoke<InstanceConfig>("import_local_mod", params),

  getDefaultDataDir: () => invoke<string>("get_default_data_dir"),

  pickDataDirectory: (initialDir: string | null = null) =>
    invoke<string | null>("pick_data_directory", { initialDir }),

  openInstanceFolder: (instanceId: string, subfolder: string | null = null) =>
    invoke<void>("open_instance_folder", { instanceId, subfolder }),

  openInstanceFile: (
    instanceId: string,
    subfolder: "screenshots" | "backups",
    fileName: string
  ) => invoke<void>("open_instance_file", { instanceId, subfolder, fileName }),

  updateInstance: (params: {
    instanceId: string;
    name: string;
    minRamMb: number;
    maxRamMb: number;
    overrideRam: boolean;
    jvmArgs: string | null;
    windowWidth: number | null;
    windowHeight: number | null;
    fullscreen: boolean;
  }) => invoke<InstanceConfig>("update_instance", params),

  duplicateInstance: (instanceId: string) =>
    invoke<InstanceConfig>("duplicate_instance", { instanceId }),

  listInstanceWorlds: (instanceId: string) =>
    invoke<WorldEntry[]>("list_instance_worlds", { instanceId }),

  backupInstanceWorld: (instanceId: string, worldName: string) =>
    invoke<string>("backup_instance_world", { instanceId, worldName }),

  listInstanceScreenshots: (instanceId: string) =>
    invoke<ScreenshotEntry[]>("list_instance_screenshots", { instanceId }),

  updateInstanceMods: (instanceId: string) =>
    invoke<ModUpdateSummary>("update_instance_mods", { instanceId }),

  importMrpackFile: (dataBase64: string, customName: string | null = null) =>
    invoke<InstanceConfig>("import_mrpack_file", { dataBase64, customName }),

  installModpackProject: (
    projectId: string,
    versionId: string | null = null,
    customName: string | null = null
  ) =>
    invoke<InstanceConfig>("install_modpack_project", {
      projectId,
      versionId,
      customName,
    }),

  checkLauncherUpdate: () =>
    invoke<LauncherUpdateInfo>("check_launcher_update"),

  installLauncherUpdate: (assetUrl: string) =>
    invoke<void>("install_launcher_update", { assetUrl }),

  checkHorizonUpdate: () => invoke<HorizonUpdateInfo>("check_horizon_update"),

  resetHorizonRuntime: () => invoke<void>("reset_horizon_runtime"),

  uploadCrashLog: (content: string) =>
    invoke<string>("upload_crash_log", { content }),

  getSettings: () => invoke<LauncherSettings>("get_settings"),

  saveSettings: (settings: LauncherSettings) =>
    invoke<LauncherSettings>("save_settings", { settings }),

  detectJava: () => invoke<JavaInstallation[]>("detect_java"),

  elybyLogin: (usernameOrEmail: string, password: string) =>
    invoke<LauncherSettings>("elyby_login", { usernameOrEmail, password }),

  elybyLogout: () => invoke<LauncherSettings>("elyby_logout"),

  searchSkins: (query: string, size = 18) =>
    invoke<SkinCatalogItem[]>("search_skins", { query, size }),

  applySkin: (textureHash: string) =>
    invoke<LauncherSettings>("apply_skin", { textureHash }),

  uploadCustomSkin: (dataBase64: string, variant: "classic" | "slim" = "classic") =>
    invoke<LauncherSettings>("upload_custom_skin_cmd", { dataBase64, variant }),

  getCustomSkinBase64: () => invoke<string | null>("get_custom_skin_base64"),

  clearLauncherDataAndCache: () =>
    invoke<LauncherSettings>("clear_launcher_data_and_cache"),

  msaBrowserLogin: (clientId: string | null = null) =>
    invoke<LauncherSettings>("msa_browser_login", { clientId }),

  msaLogout: () => invoke<LauncherSettings>("msa_logout"),

  getSystemMemoryMb: () => invoke<number>("get_system_memory_mb"),

  launchInstance: (instanceId: string, serverAddress: string | null = null) =>
    invoke<number>("launch_instance", { instanceId, serverAddress }),

  searchModrinth: (params: {
    query: string;
    projectType: string;
    mcVersion: string | null;
    loader: string | null;
    limit?: number;
    offset?: number;
  }) => invoke<ModrinthSearchResponse>("search_modrinth", params),

  getProjectAllVersions: (projectId: string) =>
    invoke<ProjectVersion[]>("get_project_all_versions", { projectId }),

  installModrinthMod: (
    instanceId: string,
    projectId: string,
    versionId: string | null = null
  ) =>
    invoke<InstalledMod[]>("install_modrinth_mod", {
      instanceId,
      projectId,
      versionId,
    }),

  exportConfigCode: (instanceId: string) =>
    invoke<string>("export_config_code", { instanceId }),

  previewConfigCode: (code: string) =>
    invoke<ConfigCodePayload>("preview_config_code", { code }),

  importConfigCode: (code: string, instanceName: string) =>
    invoke<InstanceConfig>("import_config_code_cmd", { code, instanceName }),

  getP2pStatus: () => invoke<P2pStatus>("get_p2p_status"),

  scanLanWorlds: () => invoke<DetectedLanWorld[]>("scan_lan_worlds"),

  startP2pHost: (worldName: string, port: number) =>
    invoke<P2pStatus>("start_p2p_host", { worldName, port }),

  joinP2pRoom: (roomCode: string) =>
    invoke<P2pStatus>("join_p2p_room", { roomCode }),

  stopP2pSession: () => invoke<P2pStatus>("stop_p2p_session"),

  onDownloadProgress: (cb: (p: DownloadProgress) => void): Promise<UnlistenFn> =>
    listen<DownloadProgress>("download-progress", (e) => cb(e.payload)),

  onGameLog: (cb: (e: GameLogEvent) => void): Promise<UnlistenFn> =>
    listen<GameLogEvent>("game-log", (e) => cb(e.payload)),

  onGameExit: (cb: (e: GameExitEvent) => void): Promise<UnlistenFn> =>
    listen<GameExitEvent>("game-exit", (e) => cb(e.payload)),

  onP2pStatus: (cb: (s: P2pStatus) => void): Promise<UnlistenFn> =>
    listen<P2pStatus>("p2p-status", (e) => cb(e.payload)),
};
