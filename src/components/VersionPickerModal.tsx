import { useState } from "react";
import { AlertTriangle, Download, X } from "lucide-react";
import type { ProjectVersion } from "../types/launcher";

interface VersionPickerModalProps {
  projectTitle: string;
  targetMcVersion: string;
  targetLoader: string;
  versions: ProjectVersion[];
  installingVersionId: string | null;
  onInstallVersion: (versionId: string) => void;
  onClose: () => void;
}

export function VersionPickerModal({
  projectTitle,
  targetMcVersion,
  targetLoader,
  versions,
  installingVersionId,
  onInstallVersion,
  onClose,
}: VersionPickerModalProps) {
  const [filter, setFilter] = useState("");

  const filtered = versions.filter((v) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return (
      v.version_number.toLowerCase().includes(q) ||
      v.name.toLowerCase().includes(q) ||
      v.game_versions.some((gv) => gv.toLowerCase().includes(q)) ||
      v.loaders.some((ld) => ld.toLowerCase().includes(q))
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md">
      <div className="glass-panel flex max-h-[80vh] w-full max-w-xl flex-col rounded-2xl p-6 shadow-2xl">
        <div className="mb-3 flex items-start justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h2 className="text-base font-bold text-white">
              Elegir versión — {projectTitle}
            </h2>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              No hay versión oficial para MC {targetMcVersion} ({targetLoader}).
              Puedes instalar otra versión manualmente:
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filtrar por versión de MC, loader o número..."
          className="mb-3 w-full rounded-xl border border-white/15 bg-zinc-950/70 px-3.5 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-emerald-400 focus:outline-none"
        />

        <div className="flex-1 divide-y divide-white/10 overflow-y-auto rounded-xl border border-white/10 bg-zinc-950/50">
          {filtered.length === 0 ? (
            <p className="p-6 text-center text-xs text-zinc-400">
              No hay versiones que coincidan con el filtro.
            </p>
          ) : (
            filtered.slice(0, 60).map((ver) => (
              <div
                key={ver.id}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/[0.04]"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">
                    {ver.name || ver.version_number}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                    {ver.game_versions.slice(0, 4).map((gv) => (
                      <span
                        key={gv}
                        className="rounded bg-white/10 px-1.5 py-0.5 text-zinc-300"
                      >
                        MC {gv}
                      </span>
                    ))}
                    {ver.loaders.map((ld) => (
                      <span
                        key={ld}
                        className="rounded bg-emerald-500/15 px-1.5 py-0.5 uppercase text-emerald-300"
                      >
                        {ld}
                      </span>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={installingVersionId !== null}
                  onClick={() => onInstallVersion(ver.id)}
                  className="flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-45"
                >
                  <Download className="h-3.5 w-3.5" />
                  {installingVersionId === ver.id
                    ? "Instalando..."
                    : "Instalar"}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
