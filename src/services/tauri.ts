import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  ConfigCodePayload,
  DownloadProgress,
  FabricLoaderInfo,
  GameExitEvent,
  GameLogEvent,
  InstalledMod,
  InstanceConfig,
  JavaInstallation,
  LauncherSettings,
  LoaderType,
  ModrinthSearchResponse,
  ProjectVersion,
  SkinCatalogItem,
  VersionManifest,
} from "../types/launcher";

export const tauriApi = {
  getMinecraftVersions: (forceRefresh = false) =>
    invoke<VersionManifest>("get_minecraft_versions", { forceRefresh }),

  getFabricVersions: (mcVersion: string) =>
    invoke<FabricLoaderInfo[]>("get_fabric_versions", { mcVersion }),

  getNeoforgeVersions: (mcVersion: string) =>
    invoke<string[]>("get_neoforge_versions", { mcVersion }),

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

  msaBrowserLogin: (clientId: string | null = null) =>
    invoke<LauncherSettings>("msa_browser_login", { clientId }),

  msaLogout: () => invoke<LauncherSettings>("msa_logout"),

  getSystemMemoryMb: () => invoke<number>("get_system_memory_mb"),

  launchInstance: (instanceId: string) =>
    invoke<number>("launch_instance", { instanceId }),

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

  onDownloadProgress: (cb: (p: DownloadProgress) => void): Promise<UnlistenFn> =>
    listen<DownloadProgress>("download-progress", (e) => cb(e.payload)),

  onGameLog: (cb: (e: GameLogEvent) => void): Promise<UnlistenFn> =>
    listen<GameLogEvent>("game-log", (e) => cb(e.payload)),

  onGameExit: (cb: (e: GameExitEvent) => void): Promise<UnlistenFn> =>
    listen<GameExitEvent>("game-exit", (e) => cb(e.payload)),
};
