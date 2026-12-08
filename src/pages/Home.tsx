import { useEffect, useState } from "react";
import { Download, Play } from "lucide-react";
import { ConsolePanel } from "../components/ConsolePanel";
import { GlassSelect } from "../components/GlassSelect";
import { ProgressBar } from "../components/ProgressBar";
import { QuickPlayBar } from "../components/QuickPlayBar";
import { t } from "../i18n";
import type {
  DownloadProgress,
  InstanceConfig,
  LauncherLanguage,
  QuickPlayServer,
} from "../types/launcher";

interface HomeProps {
  language: LauncherLanguage;
  instances: InstanceConfig[];
  activeInstance: InstanceConfig | null;
  quickPlayServers: QuickPlayServer[];
  username: string;
  selectedSkinHash: string | null;
  offlineMode: boolean;
  customRamEnabled: boolean;
  defaultMinRamMb: number;
  defaultMaxRamMb: number;
  progress: DownloadProgress | null;
  launchState: "idle" | "starting" | "running";
  logs: string[];
  launchError: string | null;
  onSelectInstance: (id: string) => void;
  onOpenProfile: () => void;
  onLaunch: (serverAddress?: string) => void;
  onAddQuickPlayServer: (name: string, address: string) => void;
  onRemoveQuickPlayServer: (id: string) => void;
  onClearLogs: () => void;
  onNavigateInstances: () => void;
}

export function Home({
  language,
  instances,
  activeInstance,
  quickPlayServers,
  username,
  selectedSkinHash,
  offlineMode,
  customRamEnabled,
  defaultMinRamMb,
  defaultMaxRamMb,
  progress,
  launchState,
  logs,
  launchError,
  onSelectInstance,
  onOpenProfile,
  onLaunch,
  onAddQuickPlayServer,
  onRemoveQuickPlayServer,
  onClearLogs,
  onNavigateInstances,
}: HomeProps) {
  const [consoleReady, setConsoleReady] = useState(false);
  const [showLogs, setShowLogs] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [username, selectedSkinHash]);

  useEffect(() => {
    if (launchState === "idle" && logs.length === 0) {
      setConsoleReady(false);
      setShowLogs(false);
      return;
    }
    if (consoleReady) return;
    const timer = window.setTimeout(() => {
      setConsoleReady(true);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [launchState, logs.length, consoleReady]);

  const hasInstance = Boolean(activeInstance);
  const cleanUser = username.trim() || "Player";
  const initial = cleanUser[0].toUpperCase();
  const avatarKey = selectedSkinHash || cleanUser;
  const avatarUrl = `https://mc-heads.net/avatar/${encodeURIComponent(avatarKey)}/64`;

  return (
    <div className="relative flex min-h-full w-full flex-col items-center justify-center py-4">
      <button
        type="button"
        onClick={onOpenProfile}
        title={`${cleanUser} (${offlineMode ? "Offline" : "Online"}) — Configure profile & skin`}
        className="glass-panel group absolute right-0 top-0 flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border-emerald-400/40 text-base font-black text-emerald-300 shadow-xl shadow-black/40 transition-all hover:scale-105 hover:border-emerald-300"
      >
        {!avatarFailed ? (
          <img
            src={avatarUrl}
            alt={cleanUser}
            onError={() => setAvatarFailed(true)}
            className="h-full w-full object-cover [image-rendering:pixelated]"
          />
        ) : (
          initial
        )}
        <span className="absolute bottom-0.5 right-0.5 h-3 w-3 rounded-full border-2 border-zinc-950 bg-emerald-400" />
      </button>

      <div className="mx-auto flex w-full max-w-xl flex-col items-center justify-center gap-6">
      <div className="flex flex-col items-center text-center">
        <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-widest text-emerald-300 backdrop-blur-md">
          {activeInstance
            ? `MC ${activeInstance.mcVersion} · ${activeInstance.loaderType}`
            : t(language, "home.ready")}
        </span>

        <h2 className="mt-3 text-4xl font-black tracking-tight text-white drop-shadow-sm">
          {activeInstance ? activeInstance.name : "LaikaMC"}
        </h2>

        <p className="mt-1.5 text-sm text-zinc-300">
          {activeInstance
            ? `${
                activeInstance.loaderType === "horizon"
                  ? "Native Rust"
                  : customRamEnabled
                  ? `${defaultMinRamMb}–${defaultMaxRamMb} MB RAM`
                  : t(language, "home.autoRam")
              } · ${
                activeInstance.installedMods.filter((m) => m.enabled).length
              } ${t(language, "home.activeMods")}`
            : t(language, "home.firstInstall")}
        </p>
      </div>

      {hasInstance ? (
        <button
          type="button"
          disabled={launchState !== "idle"}
          onClick={() => onLaunch()}
          className="group flex w-full max-w-sm items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-300 px-10 py-5 text-lg font-black uppercase tracking-widest text-zinc-950 shadow-2xl shadow-emerald-500/30 transition-all hover:scale-[1.02] hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Play className="h-6 w-6 fill-current transition-transform group-hover:translate-x-0.5" />
          {launchState === "starting"
            ? t(language, "home.starting")
            : launchState === "running"
            ? t(language, "home.running")
            : t(language, "home.play")}
        </button>
      ) : (
        <button
          type="button"
          onClick={onNavigateInstances}
          className="group flex w-full max-w-sm items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-300 px-10 py-5 text-lg font-black uppercase tracking-widest text-zinc-950 shadow-2xl shadow-emerald-500/30 transition-all hover:scale-[1.02] hover:brightness-110 active:scale-[0.99]"
        >
          <Download className="h-6 w-6" />
          {t(language, "home.install")}
        </button>
      )}

      {progress && (
        <div className="w-full max-w-md">
          <ProgressBar progress={progress} />
        </div>
      )}

      {launchError && (
        <div className="w-full max-w-md break-words rounded-2xl border border-red-500/40 bg-red-950/70 p-4 text-center text-xs leading-relaxed text-red-200 backdrop-blur-md">
          {launchError}
        </div>
      )}

      {instances.length > 0 && (
        <div className="glass-panel w-full max-w-md rounded-2xl p-4">
          <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            {t(language, "home.instance")}
          </label>
          <GlassSelect
            value={activeInstance?.id ?? ""}
            onChange={onSelectInstance}
            options={instances.map((inst) => ({
              value: inst.id,
              label: `${inst.name} — MC ${inst.mcVersion}`,
              badge: inst.loaderType,
            }))}
          />
        </div>
      )}

      {hasInstance && activeInstance?.loaderType !== "horizon" && (
        <QuickPlayBar
          servers={quickPlayServers}
          disabled={launchState !== "idle"}
          onJoinServer={(addr) => onLaunch(addr)}
          onAddServer={onAddQuickPlayServer}
          onRemoveServer={onRemoveQuickPlayServer}
        />
      )}

      {consoleReady && logs.length > 0 && (
        <ConsolePanel
          language={language}
          logs={logs}
          showLogs={showLogs}
          onToggleShow={() => setShowLogs((prev) => !prev)}
          onClear={onClearLogs}
        />
      )}
      </div>
    </div>
  );
}
