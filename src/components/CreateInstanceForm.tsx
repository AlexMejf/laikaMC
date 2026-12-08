import { Plus } from "lucide-react";
import { t } from "../i18n";
import type {
  LauncherLanguage,
  LoaderType,
  VersionManifest,
} from "../types/launcher";
import { GlassSelect } from "./GlassSelect";

interface CreateInstanceFormProps {
  language: LauncherLanguage;
  manifest: VersionManifest | null;
  name: string;
  mcVersion: string;
  showSnapshots: boolean;
  loaderType: LoaderType;
  loaderVersions: string[];
  loaderVersion: string;
  creating: boolean;
  onNameChange: (v: string) => void;
  onMcVersionChange: (v: string) => void;
  onShowSnapshotsChange: (v: boolean) => void;
  onLoaderTypeChange: (v: LoaderType) => void;
  onLoaderVersionChange: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function CreateInstanceForm({
  language,
  manifest,
  name,
  mcVersion,
  showSnapshots,
  loaderType,
  loaderVersions,
  loaderVersion,
  creating,
  onNameChange,
  onMcVersionChange,
  onShowSnapshotsChange,
  onLoaderTypeChange,
  onLoaderVersionChange,
  onSubmit,
}: CreateInstanceFormProps) {
  const filteredVersions =
    manifest?.versions.filter((v) =>
      showSnapshots ? true : v.type === "release"
    ) ?? [];

  return (
    <form
      onSubmit={onSubmit}
      className="glass-panel grid shrink-0 grid-cols-1 gap-3 rounded-2xl p-4 md:grid-cols-12"
    >
      <div className="md:col-span-3">
        <label className="mb-1 block text-xs font-semibold text-zinc-300">
          {t(language, "instances.name")}
        </label>
        <input
          type="text"
          required
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder="e.g. Survival 1.21"
          className="w-full rounded-xl border border-white/15 bg-zinc-950/70 px-3 py-2 text-sm text-white focus:border-emerald-400 focus:outline-none"
        />
      </div>

      <div className="md:col-span-3">
        <div className="mb-1 flex items-center justify-between">
          <label className="text-xs font-semibold text-zinc-300">
            {t(language, "instances.mcVersion")}
          </label>
          {loaderType !== "horizon" && (
            <label className="flex items-center gap-1 text-[11px] text-zinc-400">
              <input
                type="checkbox"
                checked={showSnapshots}
                onChange={(e) => onShowSnapshotsChange(e.target.checked)}
                className="accent-emerald-500"
              />
              {t(language, "instances.snapshots")}
            </label>
          )}
        </div>
        {loaderType === "horizon" ? (
          <GlassSelect
            value="26.3"
            onChange={() => {}}
            disabled
            options={[{ value: "26.3", label: "26.3", badge: "Pinned" }]}
          />
        ) : (
          <GlassSelect
            value={mcVersion}
            onChange={onMcVersionChange}
            searchable
            placeholder="Version..."
            options={filteredVersions.map((v) => ({
              value: v.id,
              label: v.id,
              badge: v.type === "release" ? undefined : v.type,
            }))}
          />
        )}
      </div>

      <div className="md:col-span-2">
        <label className="mb-1 block text-xs font-semibold text-zinc-300">
          {t(language, "instances.loader")}
        </label>
        <GlassSelect
          value={loaderType}
          onChange={(val) => {
            const next = val as LoaderType;
            onLoaderTypeChange(next);
            if (next !== "horizon" && manifest && mcVersion === "26.3") {
              onMcVersionChange(manifest.latest.release);
            }
          }}
          options={[
            { value: "vanilla", label: "Vanilla" },
            { value: "fabric", label: "Fabric" },
            { value: "neoforge", label: "NeoForge" },
            { value: "forge", label: "Forge" },
            { value: "horizon", label: "Rust Edition (Horizon)", badge: "Rust" },
          ]}
        />
      </div>

      <div className="md:col-span-2">
        <label className="mb-1 block text-xs font-semibold text-zinc-300">
          {t(language, "instances.loaderVersion")}
        </label>
        {loaderType === "fabric" ||
        loaderType === "neoforge" ||
        loaderType === "forge" ? (
          <GlassSelect
            value={loaderVersion}
            onChange={onLoaderVersionChange}
            searchable
            placeholder="Automatic"
            options={loaderVersions.map((ver) => ({
              value: ver,
              label: ver,
            }))}
          />
        ) : (
          <input
            type="text"
            disabled
            value={loaderType === "horizon" ? "nightly (MC 26.3)" : ""}
            placeholder="N/A"
            className="w-full rounded-xl border border-white/10 bg-zinc-950/40 px-3 py-2 text-sm text-zinc-300 disabled:opacity-60"
          />
        )}
      </div>

      <div className="flex items-end md:col-span-2">
        <button
          type="submit"
          disabled={creating || !mcVersion}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-40"
        >
          <Plus className="h-4 w-4" />
          {t(language, "instances.create")}
        </button>
      </div>

      {loaderType === "horizon" && (
        <p className="text-xs text-emerald-300/90 md:col-span-12">
          {t(language, "instances.horizonHint")}
        </p>
      )}
    </form>
  );
}
