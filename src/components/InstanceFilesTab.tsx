import { Archive, Camera, Globe2 } from "lucide-react";
import { useLanguage } from "../i18n";
import { tauriApi } from "../services/tauri";
import type { ScreenshotEntry, WorldEntry } from "../types/launcher";

interface InstanceFilesTabProps {
  instanceId: string;
  worlds: WorldEntry[];
  screenshots: ScreenshotEntry[];
  backingUp: string | null;
  onBackupWorld: (worldName: string) => void;
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

export function InstanceFilesTab({
  instanceId,
  worlds,
  screenshots,
  backingUp,
  onBackupWorld,
}: InstanceFilesTabProps) {
  const { tr } = useLanguage();

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-300">
            <Globe2 className="h-3.5 w-3.5 text-emerald-400" />
            {tr("edit.worlds")} ({worlds.length})
          </h4>
          <button
            type="button"
            onClick={() => void tauriApi.openInstanceFolder(instanceId, "saves")}
            className="text-[11px] font-semibold text-emerald-300 hover:underline"
          >
            {tr("home.open")} saves/
          </button>
        </div>
        {worlds.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs text-zinc-400">
            {tr("edit.noWorlds")}
          </p>
        ) : (
          <div className="divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10 bg-zinc-950/50">
            {worlds.map((w) => (
              <div
                key={w.name}
                className="flex items-center justify-between gap-2 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white">
                    {w.name}
                  </p>
                  <p className="font-mono text-[11px] text-zinc-400">
                    {formatSize(w.sizeBytes)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={backingUp === w.name}
                  onClick={() => onBackupWorld(w.name)}
                  className="flex shrink-0 items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
                >
                  <Archive className="h-3 w-3" />
                  {backingUp === w.name
                    ? tr("edit.zipping")
                    : tr("edit.backupZip")}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-300">
            <Camera className="h-3.5 w-3.5 text-emerald-400" />
            {tr("edit.screenshots")} ({screenshots.length})
          </h4>
          <button
            type="button"
            onClick={() =>
              void tauriApi.openInstanceFolder(instanceId, "screenshots")
            }
            className="text-[11px] font-semibold text-emerald-300 hover:underline"
          >
            {tr("home.open")} screenshots/
          </button>
        </div>
        {screenshots.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs text-zinc-400">
            {tr("edit.noScreenshots")}
          </p>
        ) : (
          <div className="max-h-48 divide-y divide-white/10 overflow-y-auto rounded-xl border border-white/10 bg-zinc-950/50">
            {screenshots.map((s) => (
              <div
                key={s.name}
                className="flex items-center justify-between gap-2 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs text-zinc-200">
                    {s.name}
                  </p>
                  <p className="text-[10px] text-zinc-400">
                    {formatSize(s.sizeBytes)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void tauriApi.openInstanceFile(
                      instanceId,
                      "screenshots",
                      s.name
                    )
                  }
                  className="shrink-0 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:border-emerald-400/60"
                >
                  {tr("home.open")}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
