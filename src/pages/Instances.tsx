import { useEffect, useState } from "react";
import { Download, Plus } from "lucide-react";
import { ConfigCodeModal } from "../components/ConfigCodeModal";
import { GlassSelect } from "../components/GlassSelect";
import { InstanceCard } from "../components/InstanceCard";
import { ModListPanel } from "../components/ModListPanel";
import { normalizeLanguage, t } from "../i18n";
import { tauriApi } from "../services/tauri";
import type {
  InstanceConfig,
  LauncherSettings,
  LoaderType,
  VersionManifest,
} from "../types/launcher";

interface InstancesProps {
  instances: InstanceConfig[];
  activeInstanceId: string | null;
  settings: LauncherSettings;
  onRefresh: () => Promise<void>;
  onSetActive: (id: string) => void;
}

export function Instances({
  instances,
  activeInstanceId,
  settings,
  onRefresh,
  onSetActive,
}: InstancesProps) {
  const [manifest, setManifest] = useState<VersionManifest | null>(null);
  const [showSnapshots, setShowSnapshots] = useState(false);
  const [name, setName] = useState("");
  const [mcVersion, setMcVersion] = useState("");
  const [loaderType, setLoaderType] = useState<LoaderType>("vanilla");
  const [loaderVersions, setLoaderVersions] = useState<string[]>([]);
  const [loaderVersion, setLoaderVersion] = useState("");
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(activeInstanceId);
  const [modalMode, setModalMode] = useState<"export" | "import" | null>(null);
  const [exportedCode, setExportedCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const language = normalizeLanguage(settings.language);

  useEffect(() => {
    tauriApi
      .getMinecraftVersions(false)
      .then((m) => {
        setManifest(m);
        setMcVersion(m.latest.release);
      })
      .catch((err) => setError(String(err)));
  }, []);

  useEffect(() => {
    if (loaderType === "fabric" && mcVersion) {
      tauriApi
        .getFabricVersions(mcVersion)
        .then((list) => {
          setLoaderVersions(list.map((l) => l.version));
          const stable = list.find((l) => l.stable) ?? list[0];
          setLoaderVersion(stable?.version ?? "");
        })
        .catch(() => setLoaderVersions([]));
    } else if (loaderType === "neoforge" && mcVersion) {
      tauriApi
        .getNeoforgeVersions(mcVersion)
        .then((list) => {
          setLoaderVersions(list);
          setLoaderVersion(list[0] ?? "");
        })
        .catch(() => setLoaderVersions([]));
    } else if (loaderType === "horizon") {
      setMcVersion("26.3");
      setLoaderVersions(["nightly"]);
      setLoaderVersion("nightly");
    } else {
      setLoaderVersions([]);
      setLoaderVersion("");
    }
  }, [loaderType, mcVersion]);

  const filteredVersions =
    manifest?.versions.filter((v) =>
      showSnapshots ? true : v.type === "release"
    ) ?? [];

  const selectedInstance =
    instances.find((i) => i.id === selectedId) ?? instances[0] ?? null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !mcVersion) return;
    setCreating(true);
    setError(null);
    try {
      const created = await tauriApi.createInstance({
        name: name.trim(),
        mcVersion: loaderType === "horizon" ? "26.3" : mcVersion,
        loaderType,
        loaderVersion: loaderType === "vanilla" ? null : loaderVersion || null,
        minRamMb: settings.defaultMinRamMb,
        maxRamMb: settings.defaultMaxRamMb,
      });
      setName("");
      setSelectedId(created.id);
      await onRefresh();
    } catch (err) {
      setError(String(err));
    } finally {
      setCreating(false);
    }
  };

  const handleExport = async (instanceId: string) => {
    setError(null);
    try {
      const code = await tauriApi.exportConfigCode(instanceId);
      setExportedCode(code);
      setModalMode("export");
    } catch (err) {
      setError(String(err));
    }
  };

  const handleDelete = async (instanceId: string) => {
    setError(null);
    try {
      await tauriApi.deleteInstance(instanceId);
      await onRefresh();
    } catch (err) {
      setError(String(err));
    }
  };

  const handleToggleMod = async (projectId: string, enabled: boolean) => {
    if (!selectedInstance) return;
    try {
      await tauriApi.toggleMod(selectedInstance.id, projectId, enabled);
      await onRefresh();
    } catch (err) {
      setError(String(err));
    }
  };

  const handleRemoveMod = async (projectId: string) => {
    if (!selectedInstance) return;
    try {
      await tauriApi.removeMod(selectedInstance.id, projectId);
      await onRefresh();
    } catch (err) {
      setError(String(err));
    }
  };

  const fileToBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === "string" ? reader.result : "";
        const idx = result.indexOf(",");
        resolve(idx >= 0 ? result.slice(idx + 1) : result);
      };
      reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
      reader.readAsDataURL(file);
    });

  const handleUploadLocalMods = async (files: FileList) => {
    if (!selectedInstance) return;
    setError(null);
    try {
      for (const file of Array.from(files)) {
        const dataBase64 = await fileToBase64(file);
        await tauriApi.importLocalMod({
          instanceId: selectedInstance.id,
          fileName: file.name,
          projectType: "auto",
          dataBase64,
        });
      }
      await onRefresh();
    } catch (err) {
      setError(String(err));
    }
  };

  return (
    <div className="mx-auto flex h-full max-w-5xl flex-col gap-4 overflow-hidden">
      <header className="flex shrink-0 items-center justify-between pb-1">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">
            {t(language, "instances.title")}
          </h2>
          <p className="mt-1 text-sm text-zinc-300">
            {t(language, "instances.subtitle")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalMode("import")}
          className="glass-panel flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white transition-all hover:border-emerald-400/60 hover:bg-white/10"
        >
          <Download className="h-4 w-4 text-emerald-400" />
          {t(language, "instances.importCfg")}
        </button>
      </header>

      {error && (
        <div className="shrink-0 rounded-xl border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200 backdrop-blur-md">
          {error}
        </div>
      )}

      <form
        onSubmit={handleCreate}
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
            onChange={(e) => setName(e.target.value)}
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
                  onChange={(e) => setShowSnapshots(e.target.checked)}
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
              onChange={setMcVersion}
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
              setLoaderType(next);
              if (next !== "horizon" && manifest && mcVersion === "26.3") {
                setMcVersion(manifest.latest.release);
              }
            }}
            options={[
              { value: "vanilla", label: "Vanilla" },
              { value: "fabric", label: "Fabric" },
              { value: "neoforge", label: "NeoForge" },
              { value: "horizon", label: "Rust Edition (Horizon)", badge: "Rust" },
            ]}
          />
        </div>

        <div className="md:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-zinc-300">
            {t(language, "instances.loaderVersion")}
          </label>
          {loaderType === "fabric" || loaderType === "neoforge" ? (
            <GlassSelect
              value={loaderVersion}
              onChange={setLoaderVersion}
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

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="flex min-h-0 flex-col gap-2.5">
          <h3 className="shrink-0 text-xs font-semibold uppercase tracking-wider text-zinc-300">
            {t(language, "instances.yourInstances")} ({instances.length})
          </h3>
          {instances.length === 0 ? (
            <div className="glass-subtle flex min-h-0 flex-1 items-center justify-center rounded-2xl p-6 text-center text-sm text-zinc-400">
              {t(language, "instances.empty")}
            </div>
          ) : (
            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
              {instances.map((inst) => (
                <InstanceCard
                  key={inst.id}
                  instance={inst}
                  isActive={inst.id === activeInstanceId}
                  isSelected={inst.id === selectedInstance?.id}
                  customRamEnabled={settings.customRamEnabled}
                  defaultMaxRamMb={settings.defaultMaxRamMb}
                  onSelect={() => setSelectedId(inst.id)}
                  onSetActive={() => onSetActive(inst.id)}
                  onExportCode={() => handleExport(inst.id)}
                  onDelete={() => handleDelete(inst.id)}
                />
              ))}
            </div>
          )}
        </section>

        <ModListPanel
          selectedInstance={selectedInstance}
          language={language}
          onToggleMod={(projectId, enabled) =>
            void handleToggleMod(projectId, enabled)
          }
          onRemoveMod={(projectId) => void handleRemoveMod(projectId)}
          onUploadFiles={handleUploadLocalMods}
        />
      </div>

      {modalMode && (
        <ConfigCodeModal
          mode={modalMode}
          exportedCode={exportedCode}
          onClose={() => setModalMode(null)}
          onImported={async (created) => {
            setSelectedId(created.id);
            await onRefresh();
          }}
        />
      )}
    </div>
  );
}
