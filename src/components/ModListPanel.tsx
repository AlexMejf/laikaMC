import { useRef, useState } from "react";
import { Info, RefreshCw, Trash2, Upload } from "lucide-react";
import { t } from "../i18n";
import type { InstanceConfig, LauncherLanguage } from "../types/launcher";

interface ModListPanelProps {
  selectedInstance: InstanceConfig | null;
  language: LauncherLanguage;
  onToggleMod: (projectId: string, enabled: boolean) => void;
  onRemoveMod: (projectId: string) => void;
  onUploadFiles: (files: FileList) => Promise<void>;
  onUpdateMods: () => Promise<string | null>;
}

const TYPE_CHIP_STYLES: Record<string, string> = {
  mod: "border-emerald-400/35 bg-emerald-500/15 text-emerald-300",
  plugin: "border-sky-400/35 bg-sky-500/15 text-sky-300",
  shader: "border-violet-400/35 bg-violet-500/15 text-violet-300",
  resourcepack: "border-amber-400/35 bg-amber-500/15 text-amber-300",
  datapack: "border-rose-400/35 bg-rose-500/15 text-rose-300",
};

function getTypeChipLabel(language: LauncherLanguage, rawType: string): string {
  const key = `type.${rawType.toLowerCase()}`;
  const translated = t(language, key);
  return translated === key ? rawType : translated;
}

export function ModListPanel({
  selectedInstance,
  language,
  onToggleMod,
  onRemoveMod,
  onUploadFiles,
  onUpdateMods,
}: ModListPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [updatingMods, setUpdatingMods] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      await onUploadFiles(files);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleUpdateClick = async () => {
    setUpdatingMods(true);
    setUpdateMsg(null);
    try {
      const msg = await onUpdateMods();
      if (msg) setUpdateMsg(msg);
    } finally {
      setUpdatingMods(false);
    }
  };

  const hasTrackedMods = Boolean(
    selectedInstance &&
      selectedInstance.loaderType !== "horizon" &&
      selectedInstance.installedMods.some(
        (m) => !m.isLocal && !m.projectId.startsWith("local-") && !m.projectId.startsWith("pack-")
      )
  );

  return (
    <section className="flex min-h-0 flex-col gap-2.5">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <h3 className="truncate text-xs font-semibold uppercase tracking-wider text-zinc-300">
          {t(language, "instances.modsTitle")}
          {selectedInstance ? ` — ${selectedInstance.name}` : ""}
        </h3>

        {selectedInstance && (
          <div className="flex shrink-0 items-center gap-1.5">
            {hasTrackedMods && (
              <button
                type="button"
                disabled={updatingMods}
                onClick={() => void handleUpdateClick()}
                className="glass-panel flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold text-zinc-200 transition-all hover:border-emerald-400/60 hover:text-emerald-300 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${updatingMods ? "animate-spin" : ""}`}
                />
                {updatingMods
                  ? t(language, "instances.checking")
                  : t(language, "instances.updateMods")}
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".jar,.hmod,.hshader,.zip"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="glass-panel flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold text-emerald-300 transition-all hover:border-emerald-400/60 hover:bg-emerald-500/15 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {uploading
                ? t(language, "instances.uploading")
                : t(language, "instances.uploadMod")}
            </button>
          </div>
        )}
      </div>

      {updateMsg && (
        <div className="shrink-0 rounded-xl border border-emerald-500/35 bg-emerald-950/50 px-3 py-1.5 text-[11px] text-emerald-200">
          {updateMsg}
        </div>
      )}

      {!selectedInstance || selectedInstance.installedMods.length === 0 ? (
        <div className="glass-subtle flex min-h-0 flex-1 items-center justify-center rounded-2xl p-6 text-center text-sm text-zinc-400">
          {t(language, "instances.modsEmpty")}
        </div>
      ) : (
        <div className="glass-panel min-h-0 flex-1 divide-y divide-white/10 overflow-y-auto rounded-2xl">
          {selectedInstance.installedMods.map((mod, idx) => {
            const isUntracked =
              Boolean(mod.isLocal) || mod.projectId.startsWith("local-");
            const typeStyle =
              TYPE_CHIP_STYLES[mod.projectType.toLowerCase()] ??
              "border-zinc-500/35 bg-zinc-500/15 text-zinc-300";
            const tooltipPos =
              idx === 0 ? "top-full mt-1.5" : "bottom-full mb-1.5";

            return (
              <div
                key={mod.projectId}
                className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-white/[0.04]"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-sm font-semibold text-white">
                      {mod.title}
                    </p>
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${typeStyle}`}
                    >
                      {getTypeChipLabel(language, mod.projectType)}
                    </span>
                    {isUntracked && (
                      <span
                        title={t(language, "instances.notTrackedTooltip")}
                        className="group/tip relative inline-flex cursor-help items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300"
                      >
                        <Info className="h-2.5 w-2.5 shrink-0" />
                        {t(language, "instances.notTracked")}
                        <span
                          className={`pointer-events-none absolute left-0 z-30 w-56 rounded-lg border border-white/15 bg-zinc-950/95 px-2.5 py-1.5 text-[11px] font-normal leading-snug text-zinc-200 opacity-0 shadow-xl backdrop-blur-md transition-opacity group-hover/tip:opacity-100 ${tooltipPos}`}
                        >
                          {t(language, "instances.notTrackedTooltip")}
                        </span>
                      </span>
                    )}
                  </div>
                  <p className="truncate font-mono text-[11px] text-zinc-400">
                    {mod.fileName}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleMod(mod.projectId, !mod.enabled)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                      mod.enabled
                        ? "bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                        : "border border-white/15 bg-white/5 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {mod.enabled
                      ? t(language, "instances.enabled")
                      : t(language, "instances.disabled")}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveMod(mod.projectId)}
                    className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-400 hover:border-red-400/60 hover:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
