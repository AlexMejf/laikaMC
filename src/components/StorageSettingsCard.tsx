import { useState } from "react";
import { FolderOpen, RotateCcw } from "lucide-react";
import { t } from "../i18n";
import { tauriApi } from "../services/tauri";
import type { LauncherLanguage } from "../types/launcher";

interface StorageSettingsCardProps {
  language: LauncherLanguage;
  dataDirOverride: string | null;
  defaultDataDir: string;
  onChange: (nextPath: string | null) => void;
  onError: (msg: string) => void;
}

export function StorageSettingsCard({
  language,
  dataDirOverride,
  defaultDataDir,
  onChange,
  onError,
}: StorageSettingsCardProps) {
  const [picking, setPicking] = useState(false);

  const handleBrowse = async () => {
    setPicking(true);
    try {
      const chosen = await tauriApi.pickDataDirectory(
        dataDirOverride || defaultDataDir || null
      );
      if (chosen) {
        onChange(chosen);
      }
    } catch (err) {
      onError(String(err));
    } finally {
      setPicking(false);
    }
  };

  return (
    <section className="glass-panel space-y-3 rounded-2xl p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FolderOpen className="h-4 w-4 text-emerald-400" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            {t(language, "settings.storage")}
          </h3>
        </div>
        {dataDirOverride && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:border-emerald-400/60 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            {t(language, "settings.reset")}
          </button>
        )}
      </div>

      <p className="text-xs text-zinc-400">
        {t(language, "settings.storageDesc")}
      </p>

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={dataDirOverride ?? ""}
          onChange={(e) => onChange(e.target.value.trim() || null)}
          placeholder={defaultDataDir || "Default (%APPDATA%\\LaikaMC)"}
          className="min-w-0 flex-1 rounded-xl border border-white/15 bg-zinc-950/70 px-3 py-2 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
        />
        <button
          type="button"
          disabled={picking}
          onClick={() => void handleBrowse()}
          className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-300 transition-colors hover:bg-emerald-500/25 disabled:opacity-50"
        >
          <FolderOpen className="h-3.5 w-3.5" />
          {t(language, "settings.browse")}
        </button>
      </div>

      <p className="truncate font-mono text-[11px] text-zinc-400">
        {t(language, "settings.activePath")}:{" "}
        <span className="text-zinc-200">
          {dataDirOverride || defaultDataDir}
        </span>
      </p>
    </section>
  );
}
