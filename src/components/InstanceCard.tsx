import { Check, FolderOpen, Share2, SlidersHorizontal, Trash2 } from "lucide-react";
import type { InstanceConfig } from "../types/launcher";

interface InstanceCardProps {
  instance: InstanceConfig;
  isActive: boolean;
  isSelected: boolean;
  customRamEnabled: boolean;
  defaultMaxRamMb: number;
  onSelect: () => void;
  onSetActive: () => void;
  onOpenFolder: () => void;
  onEdit: () => void;
  onExportCode: () => void;
  onDelete: () => void;
}

export function InstanceCard({
  instance,
  isActive,
  isSelected,
  customRamEnabled,
  defaultMaxRamMb,
  onSelect,
  onSetActive,
  onOpenFolder,
  onEdit,
  onExportCode,
  onDelete,
}: InstanceCardProps) {
  return (
    <div
      onClick={onSelect}
      className={`cursor-pointer rounded-2xl p-4 transition-all ${
        isSelected
          ? "glass-panel border-emerald-500/70 ring-1 ring-emerald-500/30"
          : "glass-subtle hover:border-white/20 hover:bg-white/[0.06]"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-white">{instance.name}</h3>
            {isActive && (
              <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold uppercase text-zinc-950">
                Active
              </span>
            )}
          </div>
          <p className="mt-1 font-mono text-xs text-zinc-300">
            MC {instance.mcVersion} · {instance.loaderType.toUpperCase()}
            {instance.loaderVersion ? ` ${instance.loaderVersion}` : ""} ·{" "}
            {instance.loaderType === "horizon"
              ? "Native Rust"
              : instance.overrideRam
              ? `${instance.maxRamMb}MB RAM`
              : customRamEnabled
              ? `${defaultMaxRamMb}MB RAM`
              : "Auto RAM"}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            {instance.installedMods.length} mods/plugins installed
          </p>
        </div>

        <div
          className="flex items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {!isActive && (
            <button
              type="button"
              onClick={onSetActive}
              title="Set as active"
              className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-200 transition-colors hover:border-emerald-400/60 hover:bg-emerald-500/20 hover:text-emerald-300"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onOpenFolder}
            title="Open instance folder"
            className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-200 transition-colors hover:border-emerald-400/60 hover:bg-emerald-500/20 hover:text-emerald-300"
          >
            <FolderOpen className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onEdit}
            title="Edit instance, worlds & screenshots"
            className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-200 transition-colors hover:border-emerald-400/60 hover:bg-emerald-500/20 hover:text-emerald-300"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onExportCode}
            title="Export CFG1 code"
            className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-200 transition-colors hover:border-emerald-400/60 hover:bg-emerald-500/20 hover:text-emerald-300"
          >
            <Share2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            title="Delete instance"
            className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-400 transition-colors hover:border-red-400/60 hover:bg-red-500/20 hover:text-red-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
