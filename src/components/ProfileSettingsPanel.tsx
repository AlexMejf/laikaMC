import { useState } from "react";
import { ArrowLeft, Loader2, Trash2, WifiOff } from "lucide-react";
import { useLanguage } from "../i18n";
import { tauriApi } from "../services/tauri";
import type { LauncherSettings } from "../types/launcher";

interface ProfileSettingsPanelProps {
  settings: LauncherSettings;
  onToggleOfflineMode: (enabled: boolean) => Promise<void>;
  onSettingsReplaced: (updated: LauncherSettings) => void;
  onBack: () => void;
}

export function ProfileSettingsPanel({
  settings,
  onToggleOfflineMode,
  onSettingsReplaced,
  onBack,
}: ProfileSettingsPanelProps) {
  const { tr } = useLanguage();
  const [toggling, setToggling] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleToggle = async () => {
    setError(null);
    setStatusMsg(null);
    setToggling(true);
    try {
      await onToggleOfflineMode(!settings.offlineMode);
    } catch (err) {
      setError(String(err));
    } finally {
      setToggling(false);
    }
  };

  const handleClearCache = async () => {
    setError(null);
    setStatusMsg(null);
    setClearing(true);
    try {
      const fresh = await tauriApi.clearLauncherDataAndCache();
      onSettingsReplaced(fresh);
      setConfirmClear(false);
      setStatusMsg(tr("profile.clearDataSuccess"));
    } catch (err) {
      setError(String(err));
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-zinc-300 hover:bg-white/10 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {tr("profile.settingsBack")}
        </button>
        <span className="text-xs font-semibold text-zinc-400">
          {tr("profile.settingsTitle")}
        </span>
      </div>

      <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-zinc-950/60 p-4">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-bold text-white">
            <WifiOff className="h-4 w-4 text-emerald-400" />
            {tr("profile.offlineSwitchLabel")}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            {tr("profile.offlineSwitchDesc")}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.offlineMode}
          disabled={toggling}
          onClick={() => void handleToggle()}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
            settings.offlineMode ? "bg-emerald-500" : "bg-zinc-700"
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
              settings.offlineMode ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>

      <div className="space-y-3 rounded-xl border border-red-500/25 bg-red-950/20 p-4">
        <div>
          <p className="flex items-center gap-2 text-sm font-bold text-white">
            <Trash2 className="h-4 w-4 text-red-400" />
            {tr("profile.clearDataTitle")}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            {tr("profile.clearDataDesc")}
          </p>
        </div>

        {!confirmClear ? (
          <button
            type="button"
            disabled={clearing}
            onClick={() => setConfirmClear(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-950/50 px-3.5 py-2 text-xs font-bold text-red-200 transition-colors hover:bg-red-900/60"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {tr("profile.clearDataBtn")}
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={clearing}
              onClick={() => void handleClearCache()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-500 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-400 disabled:opacity-50"
            >
              {clearing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              {clearing
                ? tr("profile.clearDataClearing")
                : tr("profile.clearDataConfirm")}
            </button>
            <button
              type="button"
              disabled={clearing}
              onClick={() => setConfirmClear(false)}
              className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/10 hover:text-white"
            >
              {tr("profile.cancel")}
            </button>
          </div>
        )}
      </div>

      {statusMsg && (
        <p className="rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-3 py-2 text-xs text-emerald-200">
          {statusMsg}
        </p>
      )}
      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-950/60 px-3 py-2 text-xs text-red-200">
          {error}
        </p>
      )}
    </div>
  );
}
