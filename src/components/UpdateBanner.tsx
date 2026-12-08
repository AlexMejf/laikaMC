import { Download, ExternalLink, RefreshCw, X } from "lucide-react";
import { useLanguage } from "../i18n";
import type { DownloadProgress, LauncherUpdateInfo } from "../types/launcher";

interface UpdateBannerProps {
  updateInfo: LauncherUpdateInfo;
  installing: boolean;
  progress: DownloadProgress | null;
  error: string | null;
  onInstallNow: () => void;
  onDismiss: () => void;
}

export function UpdateBanner({
  updateInfo,
  installing,
  progress,
  error,
  onInstallNow,
  onDismiss,
}: UpdateBannerProps) {
  const { tr } = useLanguage();
  const pct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
      : null;

  return (
    <div className="shrink-0 border-b border-emerald-400/30 bg-emerald-950/75 px-4 py-2 text-xs text-emerald-100 backdrop-blur-xl">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <RefreshCw
            className={`h-3.5 w-3.5 shrink-0 text-emerald-400 ${
              installing ? "animate-spin" : ""
            }`}
          />
          <span className="truncate font-semibold">
            {installing
              ? `Updating LaikaMC to v${updateInfo.latestVersion}${
                  pct !== null ? ` (${pct}%)` : "..."
                } — restarting automatically`
              : error
              ? `Auto-update failed: ${error}`
              : `LaikaMC v${updateInfo.latestVersion} is available!`}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!installing && updateInfo.assetUrl && (
            <button
              type="button"
              onClick={onInstallNow}
              className="flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-zinc-950 hover:bg-emerald-400"
            >
              <Download className="h-3 w-3" />
              {tr("settings.updateRestart")}
            </button>
          )}
          {!installing && (
            <a
              href={updateInfo.releaseUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:text-white"
            >
              <ExternalLink className="h-3 w-3" />
              Release
            </a>
          )}
          {!installing && (
            <button
              type="button"
              onClick={onDismiss}
              className="rounded p-1 text-emerald-200/70 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
