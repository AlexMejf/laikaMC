import { useState } from "react";
import { Download, ExternalLink, RefreshCw, Sparkles } from "lucide-react";
import { useLanguage } from "../i18n";
import { tauriApi } from "../services/tauri";
import type { HorizonUpdateInfo, LauncherUpdateInfo } from "../types/launcher";

interface UpdatesCardProps {
  onUpdateFound?: (info: LauncherUpdateInfo) => void;
}

export function UpdatesCard({ onUpdateFound }: UpdatesCardProps) {
  const [checkingLauncher, setCheckingLauncher] = useState(false);
  const [installingLauncher, setInstallingLauncher] = useState(false);
  const [checkingHorizon, setCheckingHorizon] = useState(false);
  const [resettingHorizon, setResettingHorizon] = useState(false);
  const [launcherInfo, setLauncherInfo] = useState<LauncherUpdateInfo | null>(
    null
  );
  const [horizonInfo, setHorizonInfo] = useState<HorizonUpdateInfo | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const { tr } = useLanguage();

  const handleCheckLauncher = async () => {
    setCheckingLauncher(true);
    setError(null);
    try {
      const info = await tauriApi.checkLauncherUpdate();
      setLauncherInfo(info);
      if (info.hasUpdate) {
        onUpdateFound?.(info);
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setCheckingLauncher(false);
    }
  };

  const handleCheckHorizon = async () => {
    setCheckingHorizon(true);
    setError(null);
    try {
      const info = await tauriApi.checkHorizonUpdate();
      setHorizonInfo(info);
    } catch (err) {
      setError(String(err));
    } finally {
      setCheckingHorizon(false);
    }
  };

  const handleResetHorizon = async () => {
    setResettingHorizon(true);
    setError(null);
    try {
      await tauriApi.resetHorizonRuntime();
      setHorizonInfo({
        installed: true,
        updateAvailable: false,
        message: "Horizon cache cleared — latest nightly will download on next launch.",
      });
    } catch (err) {
      setError(String(err));
    } finally {
      setResettingHorizon(false);
    }
  };

  return (
    <section className="glass-panel space-y-4 rounded-2xl p-5">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-emerald-400" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
          {tr("settings.updates")}
        </h3>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          disabled={checkingLauncher}
          onClick={() => void handleCheckLauncher()}
          className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-emerald-400/60 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${checkingLauncher ? "animate-spin" : ""}`}
          />
          {checkingLauncher
            ? tr("instances.checking")
            : tr("settings.checkLauncher")}
        </button>

        <button
          type="button"
          disabled={checkingHorizon}
          onClick={() => void handleCheckHorizon()}
          className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-emerald-400/60 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${checkingHorizon ? "animate-spin" : ""}`}
          />
          {checkingHorizon
            ? tr("instances.checking")
            : tr("settings.checkHorizon")}
        </button>
      </div>

      {launcherInfo && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-zinc-950/60 px-3.5 py-2.5 text-xs">
          <div>
            <p className="font-semibold text-white">
              {launcherInfo.hasUpdate
                ? `${tr("update.available")}: ${launcherInfo.latestVersion}`
                : `${tr("update.upToDate")} (v${launcherInfo.currentVersion})`}
            </p>
            {launcherInfo.notes && (
              <p className="mt-0.5 line-clamp-2 text-[11px] text-zinc-400">
                {launcherInfo.notes}
              </p>
            )}
          </div>
          {launcherInfo.hasUpdate && (
            <div className="flex shrink-0 items-center gap-1.5">
              {launcherInfo.assetUrl && (
                <button
                  type="button"
                  disabled={installingLauncher}
                  onClick={async () => {
                    if (!launcherInfo.assetUrl) return;
                    setInstallingLauncher(true);
                    setError(null);
                    try {
                      await tauriApi.installLauncherUpdate(
                        launcherInfo.assetUrl
                      );
                    } catch (err) {
                      setError(String(err));
                      setInstallingLauncher(false);
                    }
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  {installingLauncher
                    ? tr("instances.checking")
                    : tr("settings.installRestart")}
                </button>
              )}
              <a
                href={launcherInfo.releaseUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-zinc-200 hover:text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Release
              </a>
            </div>
          )}
        </div>
      )}

      {horizonInfo && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-zinc-950/60 px-3.5 py-2.5 text-xs">
          <p className="text-zinc-200">{horizonInfo.message}</p>
          {horizonInfo.updateAvailable && (
            <button
              type="button"
              disabled={resettingHorizon}
              onClick={() => void handleResetHorizon()}
              className="flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {resettingHorizon
                ? tr("instances.checking")
                : tr("settings.queueUpdate")}
            </button>
          )}
        </div>
      )}

      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-950/60 p-2.5 text-xs text-red-200">
          {error}
        </p>
      )}
    </section>
  );
}
