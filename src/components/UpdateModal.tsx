import {
  AlertTriangle,
  ArrowRight,
  Download,
  ExternalLink,
  RefreshCw,
  X,
} from "lucide-react";
import { useLanguage } from "../i18n";
import type { DownloadProgress, LauncherUpdateInfo } from "../types/launcher";

interface UpdateModalProps {
  updateInfo: LauncherUpdateInfo;
  installing: boolean;
  progress: DownloadProgress | null;
  error: string | null;
  onInstallNow: () => void;
  onLater: () => void;
}

function formatVersion(ver: string): string {
  const clean = ver.trim();
  if (!clean) return "";
  return /^[0-9]/.test(clean) ? `v${clean}` : clean;
}

export function UpdateModal({
  updateInfo,
  installing,
  progress,
  error,
  onInstallNow,
  onLater,
}: UpdateModalProps) {
  const { tr } = useLanguage();
  const pct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
      : null;

  const currentLabel = formatVersion(updateInfo.currentVersion);
  const latestLabel = formatVersion(updateInfo.latestVersion);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="glass-panel relative w-full max-w-lg overflow-hidden rounded-2xl border border-amber-400/35 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 bg-amber-500/10 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/20 text-amber-300">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                {tr("update.modalBadge")}
              </p>
              <h2 className="text-base font-bold text-white">
                {tr("update.modalTitle")}
              </h2>
            </div>
          </div>

          {!installing && (
            <button
              type="button"
              onClick={onLater}
              aria-label={tr("update.later")}
              className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="space-y-4 px-5 py-4">
          <p className="text-xs leading-relaxed text-zinc-300">
            {tr("update.modalDesc")}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-zinc-950/65 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <span className="rounded-md bg-white/10 px-2 py-0.5 text-zinc-300">
                {currentLabel}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-amber-300" />
              <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-emerald-300">
                {latestLabel}
              </span>
            </div>
            {updateInfo.releaseName && (
              <span className="truncate text-[11px] font-medium text-zinc-400">
                {updateInfo.releaseName}
              </span>
            )}
          </div>

          {updateInfo.notes.trim() && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                {tr("update.notesTitle")}
              </p>
              <div className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-zinc-950/60 p-3 text-xs leading-relaxed text-zinc-300">
                {updateInfo.notes.trim()}
              </div>
            </div>
          )}

          {installing && (
            <div className="space-y-2 rounded-xl border border-emerald-400/30 bg-emerald-950/40 p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-200">
                <span className="flex items-center gap-2">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                  {tr("update.downloading")}
                </span>
                <span>{pct !== null ? `${pct}%` : "..."}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all duration-200"
                  style={{ width: `${pct ?? 15}%` }}
                />
              </div>
              <p className="text-[11px] text-emerald-200/80">
                {tr("update.restartingHint")}
              </p>
            </div>
          )}

          {error && (
            <p className="rounded-xl border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200">
              {error}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-zinc-950/40 px-5 py-3.5">
          <a
            href={updateInfo.releaseUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-zinc-300 transition hover:bg-white/10 hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {tr("update.viewRelease")}
          </a>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={installing}
              onClick={onLater}
              className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-white/10 disabled:opacity-40"
            >
              {tr("update.later")}
            </button>

            {updateInfo.assetUrl ? (
              <button
                type="button"
                disabled={installing}
                onClick={onInstallNow}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                {installing ? tr("update.updating") : tr("update.updateNow")}
              </button>
            ) : (
              <a
                href={updateInfo.releaseUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 transition hover:bg-emerald-400"
              >
                <Download className="h-3.5 w-3.5" />
                {tr("update.downloadManual")}
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
