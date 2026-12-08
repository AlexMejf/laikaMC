import type { DownloadProgress } from "../types/launcher";

interface ProgressBarProps {
  progress: DownloadProgress | null;
}

export function ProgressBar({ progress }: ProgressBarProps) {
  if (!progress) return null;

  const percent =
    progress.total > 0
      ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
      : 0;

  return (
    <div className="glass-panel rounded-2xl p-4">
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-semibold uppercase tracking-wider text-emerald-400">
          {progress.stage}
        </span>
        <span className="font-mono text-zinc-300">
          {progress.completed} / {progress.total} ({percent}%)
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all duration-200"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="mt-2 truncate font-mono text-xs text-zinc-400">
        {progress.currentFile}
      </p>
    </div>
  );
}
