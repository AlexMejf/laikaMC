export type LoaderType = "vanilla" | "fabric" | "neoforge" | "forge" | "horizon";

export type NavTab = "home" | "instances" | "modrinth" | "lan" | "settings";

export type LauncherLanguage = "en" | "es" | "zh";

export interface InstalledMod {
  projectId: string;
  versionId: string;
  title: string;
  fileName: string;
  projectType: string;
  enabled: boolean;
  isLocal?: boolean;
}

export interface InstanceConfig {
  id: string;
  name: string;
  mcVersion: string;
  loaderType: LoaderType;
  loaderVersion: string | null;
  minRamMb: number;
  maxRamMb: number;
  javaPath: string | null;
  installedMods: InstalledMod[];
  overrideRam?: boolean;
  jvmArgs?: string | null;
  windowWidth?: number | null;
  windowHeight?: number | null;
  fullscreen?: boolean;
}

export interface WorldEntry {
  name: string;
  sizeBytes: number;
  modifiedEpoch: number;
}

export interface ScreenshotEntry {
  name: string;
  path: string;
  sizeBytes: number;
  modifiedEpoch: number;
}

export interface ModUpdateSummary {
  checked: number;
  updated: number;
  updatedNames: string[];
}

export interface LauncherUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  releaseName: string;
  hasUpdate: boolean;
  releaseUrl: string;
  notes: string;
  assetUrl: string | null;
  assetName: string | null;
}

export interface HorizonUpdateInfo {
  installed: boolean;
  updateAvailable: boolean;
  message: string;
}

export interface ElyBySession {
  username: string;
  uuid: string;
  accessToken: string;
  clientToken: string;
}

export interface SkinCatalogItem {
  uuid: string;
  name: string;
  textureHash: string;
  headUrl: string;
  bodyUrl: string;
}

export interface MicrosoftSession {
  clientId: string;
  username: string;
  uuid: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export interface DeviceCodePrompt {
  userCode: string;
  deviceCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
}

export interface QuickPlayServer {
  id: string;
  name: string;
  address: string;
}

export interface LauncherSettings {
  offlineMode: boolean;
  offlineUsername: string;
  defaultMinRamMb: number;
  defaultMaxRamMb: number;
  javaPathOverride: string | null;
  activeInstanceId: string | null;
  hideOnLaunch: boolean;
  customRamEnabled: boolean;
  offlineSkinsEnabled: boolean;
  selectedSkinHash: string | null;
  elybySession: ElyBySession | null;
  microsoftSession: MicrosoftSession | null;
  microsoftClientId: string | null;
  language: LauncherLanguage;
  dataDirOverride: string | null;
  discordRpcEnabled: boolean;
  quickPlayServers: QuickPlayServer[];
  p2pCustomRelayUrl: string | null;
}

export interface DetectedLanWorld {
  motd: string;
  port: number;
  lastSeenEpoch: number;
}

export type P2pMode = "idle" | "hosting" | "joined";

export interface P2pStatus {
  mode: P2pMode;
  roomCode: string | null;
  worldName: string | null;
  targetPort: number | null;
  localPort: number | null;
  connectedPeers: number;
  relayUrl: string | null;
  customRelay: boolean;
}

export interface VersionSummary {
  id: string;
  type: string;
  url: string;
  time: string;
  releaseTime: string;
  sha1: string;
}

export interface VersionManifest {
  latest: {
    release: string;
    snapshot: string;
  };
  versions: VersionSummary[];
}

export interface FabricLoaderInfo {
  version: string;
  stable: boolean;
}

export interface JavaInstallation {
  path: string;
  majorVersion: number;
  rawVersion: string;
  managed: boolean;
}

export interface DownloadProgress {
  stage: string;
  currentFile: string;
  completed: number;
  total: number;
}

export interface GameLogEvent {
  instanceId: string;
  stream: string;
  line: string;
}

export interface GameExitEvent {
  instanceId: string;
  code: number | null;
}

export interface ModrinthSearchHit {
  project_id: string;
  project_type: string;
  slug: string;
  title: string;
  description: string;
  icon_url: string | null;
  author: string;
  downloads: number;
  categories: string[];
  versions: string[];
}

export interface ModrinthSearchResponse {
  hits: ModrinthSearchHit[];
  offset: number;
  limit: number;
  total_hits: number;
}

export interface ProjectVersion {
  id: string;
  project_id: string;
  name: string;
  version_number: string;
  game_versions: string[];
  loaders: string[];
}

export interface ConfigCodePayload {
  v: number;
  mc: string;
  loader: {
    type: LoaderType;
    version?: string | null;
  };
  jvm: {
    minRamMb: number;
    maxRamMb: number;
  };
  mods: Array<{ p: string; ver: string }>;
  options?: {
    fov?: number | null;
    renderDistance?: number | null;
  } | null;
}
