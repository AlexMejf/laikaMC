import { useCallback, useEffect, useState } from "react";
import bgWallpaper from "./assets/bg.webp";
import { ProfileModal } from "./components/ProfileModal";
import { Sidebar } from "./components/Sidebar";
import { SplashScreen } from "./components/SplashScreen";
import { TitleBar } from "./components/TitleBar";
import { UpdateBanner } from "./components/UpdateBanner";
import { UpdateModal } from "./components/UpdateModal";
import { LanguageProvider, normalizeLanguage } from "./i18n";
import { Home } from "./pages/Home";
import { Instances } from "./pages/Instances";
import { LanPage } from "./pages/LanPage";
import { ModrinthPage } from "./pages/ModrinthPage";
import { Settings } from "./pages/Settings";
import { tauriApi } from "./services/tauri";
import type {
  DownloadProgress,
  InstanceConfig,
  LauncherSettings,
  LauncherUpdateInfo,
  NavTab,
  P2pStatus,
} from "./types/launcher";

const DEFAULT_SETTINGS: LauncherSettings = {
  offlineMode: false,
  offlineUsername: "Player",
  defaultMinRamMb: 1024,
  defaultMaxRamMb: 4096,
  javaPathOverride: null,
  activeInstanceId: null,
  hideOnLaunch: true,
  customRamEnabled: false,
  offlineSkinsEnabled: true,
  selectedSkinHash: null,
  elybySession: null,
  microsoftSession: null,
  microsoftClientId: null,
  language: "en",
  dataDirOverride: null,
  discordRpcEnabled: true,
  quickPlayServers: [],
  p2pCustomRelayUrl: null,
};

const DEFAULT_P2P_STATUS: P2pStatus = {
  mode: "idle",
  roomCode: null,
  worldName: null,
  targetPort: null,
  localPort: null,
  connectedPeers: 0,
  relayUrl: null,
  customRelay: false,
};

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>("home");
  const [instances, setInstances] = useState<InstanceConfig[]>([]);
  const [settings, setSettings] = useState<LauncherSettings>(DEFAULT_SETTINGS);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [launchState, setLaunchState] = useState<
    "idle" | "starting" | "running"
  >("idle");
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [splashMinDone, setSplashMinDone] = useState(false);
  const [splashStage, setSplashStage] = useState<"visible" | "exiting" | "hidden">(
    "visible"
  );
  const [updateInfo, setUpdateInfo] = useState<LauncherUpdateInfo | null>(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [updatingApp, setUpdatingApp] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [p2pStatus, setP2pStatus] = useState<P2pStatus>(DEFAULT_P2P_STATUS);

  const loadData = useCallback(async () => {
    try {
      const [instList, loadedSettings] = await Promise.all([
        tauriApi.listInstances(),
        tauriApi.getSettings(),
      ]);
      setInstances(instList);
      setSettings(loadedSettings);
    } finally {
      setInitialLoaded(true);
    }
  }, []);

  useEffect(() => {
    const minTimer = window.setTimeout(() => setSplashMinDone(true), 1350);
    return () => window.clearTimeout(minTimer);
  }, []);

  useEffect(() => {
    if (!initialLoaded || !splashMinDone || splashStage !== "visible") return;
    setSplashStage("exiting");
    const hideTimer = window.setTimeout(() => setSplashStage("hidden"), 480);
    return () => window.clearTimeout(hideTimer);
  }, [initialLoaded, splashMinDone, splashStage]);

  useEffect(() => {
    void loadData();
    void tauriApi
      .getP2pStatus()
      .then((st) => setP2pStatus(st))
      .catch(() => {});

    void tauriApi
      .checkLauncherUpdate()
      .then((info) => {
        if (!info.hasUpdate) return;
        setUpdateInfo(info);
        setUpdateModalOpen(true);
      })
      .catch(() => {
        // ignore offline startup update check errors
      });

    const unlistenPromises = [
      tauriApi.onDownloadProgress((p) => setProgress(p)),
      tauriApi.onGameLog((ev) =>
        setLogs((prev) => [...prev.slice(-399), `[${ev.stream}] ${ev.line}`])
      ),
      tauriApi.onGameExit((ev) => {
        setLaunchState("idle");
        setProgress(null);
        setLogs((prev) => [
          ...prev.slice(-399),
          `[system] Process exited (code: ${ev.code ?? "unknown"})`,
        ]);
      }),
      tauriApi.onP2pStatus((st) => setP2pStatus(st)),
    ];

    return () => {
      for (const p of unlistenPromises) {
        void p.then((fn) => fn());
      }
    };
  }, [loadData]);

  const activeInstance =
    instances.find((i) => i.id === settings.activeInstanceId) ??
    instances[0] ??
    null;
  const language = normalizeLanguage(settings.language);

  const handleSaveSettings = async (updated: LauncherSettings) => {
    const prevDir = settings.dataDirOverride ?? null;
    const saved = await tauriApi.saveSettings(updated);
    setSettings(saved);
    if ((saved.dataDirOverride ?? null) !== prevDir) {
      const instList = await tauriApi.listInstances();
      setInstances(instList);
    }
  };

  const handleSelectInstance = async (id: string) => {
    await handleSaveSettings({ ...settings, activeInstanceId: id });
  };

  const handleLaunch = async (serverAddress?: string) => {
    if (!activeInstance) return;
    if (
      !settings.offlineMode &&
      !settings.microsoftSession &&
      !settings.elybySession
    ) {
      setProfileOpen(true);
      return;
    }
    setLaunchError(null);
    setLaunchState("starting");
    setLogs([
      `[system] Launching ${activeInstance.name}${
        serverAddress ? ` -> ${serverAddress}` : ""
      }...`,
    ]);
    try {
      const pid = await tauriApi.launchInstance(
        activeInstance.id,
        serverAddress ?? null
      );
      setLogs((prev) => [...prev, `[system] Minecraft started (PID ${pid})`]);
      setProgress(null);
      setLaunchState("running");
    } catch (err) {
      setLaunchError(String(err));
      setLaunchState("idle");
      setProgress(null);
    }
  };

  const handleAddQuickPlayServer = async (name: string, address: string) => {
    const next = [
      ...(settings.quickPlayServers ?? []),
      { id: `srv-${Date.now()}`, name, address },
    ];
    await handleSaveSettings({ ...settings, quickPlayServers: next });
  };

  const handleRemoveQuickPlayServer = async (id: string) => {
    const next = (settings.quickPlayServers ?? []).filter((s) => s.id !== id);
    await handleSaveSettings({ ...settings, quickPlayServers: next });
  };

  const handleInstallUpdate = () => {
    if (!updateInfo?.assetUrl) return;
    setUpdatingApp(true);
    setUpdateError(null);
    void tauriApi
      .installLauncherUpdate(updateInfo.assetUrl)
      .catch((err) => {
        setUpdateError(String(err));
        setUpdatingApp(false);
      });
  };

  return (
    <LanguageProvider language={language}>
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-zinc-950 text-zinc-100">
      <div
        className="pointer-events-none fixed inset-0 scale-105 bg-cover bg-center blur-md brightness-[0.42]"
        style={{ backgroundImage: `url(${bgWallpaper})` }}
      />
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-br from-zinc-950/65 via-zinc-950/40 to-emerald-950/35" />

      <div className="relative z-10 flex h-full w-full flex-col overflow-hidden">
        <TitleBar />
        {updateInfo && !updateModalOpen && (
          <UpdateBanner
            updateInfo={updateInfo}
            installing={updatingApp}
            progress={progress}
            error={updateError}
            onInstallNow={handleInstallUpdate}
            onDismiss={() => setUpdateInfo(null)}
          />
        )}

        <div className="flex flex-1 overflow-hidden">
          <Sidebar
            activeTab={activeTab}
            language={language}
            p2pActive={p2pStatus.mode !== "idle"}
            onSelect={setActiveTab}
          />

          <main
            className={
              activeTab === "instances"
                ? "min-h-0 flex-1 overflow-hidden p-6"
                : "flex-1 overflow-y-auto p-6"
            }
          >
            {activeTab === "home" && (
              <Home
                language={language}
                instances={instances}
                activeInstance={activeInstance}
                quickPlayServers={settings.quickPlayServers ?? []}
                username={
                  !settings.offlineMode && settings.microsoftSession
                    ? settings.microsoftSession.username
                    : !settings.offlineMode && settings.elybySession
                    ? settings.elybySession.username
                    : settings.offlineUsername
                }
                selectedSkinHash={settings.selectedSkinHash}
                offlineMode={settings.offlineMode}
                isAuthenticated={Boolean(
                  settings.offlineMode ||
                    settings.microsoftSession ||
                    settings.elybySession
                )}
                customRamEnabled={settings.customRamEnabled}
                defaultMinRamMb={settings.defaultMinRamMb}
                defaultMaxRamMb={settings.defaultMaxRamMb}
                progress={progress}
                launchState={launchState}
                logs={logs}
                launchError={launchError}
                onSelectInstance={(id) => void handleSelectInstance(id)}
                onOpenProfile={() => setProfileOpen(true)}
                onLaunch={(addr) => void handleLaunch(addr)}
                onAddQuickPlayServer={(name, addr) =>
                  void handleAddQuickPlayServer(name, addr)
                }
                onRemoveQuickPlayServer={(id) =>
                  void handleRemoveQuickPlayServer(id)
                }
                onClearLogs={() => setLogs([])}
                onNavigateInstances={() => setActiveTab("instances")}
              />
            )}

            {activeTab === "instances" && (
              <Instances
                instances={instances}
                activeInstanceId={activeInstance?.id ?? null}
                settings={settings}
                onRefresh={loadData}
                onSetActive={(id) => void handleSelectInstance(id)}
              />
            )}

            {activeTab === "modrinth" && (
              <ModrinthPage
                activeInstance={activeInstance}
                onModInstalled={() => void loadData()}
              />
            )}

            {activeTab === "lan" && (
              <LanPage
                language={language}
                status={p2pStatus}
                onStatusChange={setP2pStatus}
              />
            )}

            {activeTab === "settings" && (
              <Settings
                settings={settings}
                onSave={handleSaveSettings}
                onUpdateFound={(info) => {
                  setUpdateInfo(info);
                  setUpdateError(null);
                  setUpdateModalOpen(true);
                }}
              />
            )}
          </main>
        </div>
      </div>

      {profileOpen && (
        <ProfileModal
          settings={settings}
          onSave={handleSaveSettings}
          onSettingsReplaced={setSettings}
          onClose={() => setProfileOpen(false)}
        />
      )}

      {updateInfo && updateModalOpen && (
        <UpdateModal
          updateInfo={updateInfo}
          installing={updatingApp}
          progress={progress}
          error={updateError}
          onInstallNow={handleInstallUpdate}
          onLater={() => setUpdateModalOpen(false)}
        />
      )}

      {splashStage !== "hidden" && (
        <SplashScreen exiting={splashStage === "exiting"} />
      )}
    </div>
    </LanguageProvider>
  );
}

export default App;
