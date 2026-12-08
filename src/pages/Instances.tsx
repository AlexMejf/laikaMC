import { useEffect, useState } from "react";
import { Download, Plus, Trash2 } from "lucide-react";
import { ConfigCodeModal } from "../components/ConfigCodeModal";
import { GlassSelect } from "../components/GlassSelect";
import { InstanceCard } from "../components/InstanceCard";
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

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <header className="flex items-center justify-between pb-1">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">
            Instancias
          </h2>
          <p className="mt-1 text-sm text-zinc-300">
            Crea perfiles aislados por versión y gestiona sus mods o códigos
            CFG1.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalMode("import")}
          className="glass-panel flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white transition-all hover:border-emerald-400/60 hover:bg-white/10"
        >
          <Download className="h-4 w-4 text-emerald-400" />
          Importar Código CFG1
        </button>
      </header>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200 backdrop-blur-md">
          {error}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="glass-panel grid grid-cols-1 gap-3 rounded-2xl p-4 md:grid-cols-12"
      >
        <div className="md:col-span-3">
          <label className="mb-1 block text-xs font-semibold text-zinc-300">
            Nombre
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej. Survival 1.21"
            className="w-full rounded-xl border border-white/15 bg-zinc-950/70 px-3 py-2 text-sm text-white focus:border-emerald-400 focus:outline-none"
          />
        </div>

        <div className="md:col-span-3">
          <div className="mb-1 flex items-center justify-between">
            <label className="text-xs font-semibold text-zinc-300">
              Versión MC
            </label>
            {loaderType !== "horizon" && (
              <label className="flex items-center gap-1 text-[11px] text-zinc-400">
                <input
                  type="checkbox"
                  checked={showSnapshots}
                  onChange={(e) => setShowSnapshots(e.target.checked)}
                  className="accent-emerald-500"
                />
                Snapshots
              </label>
            )}
          </div>
          {loaderType === "horizon" ? (
            <GlassSelect
              value="26.3"
              onChange={() => {}}
              disabled
              options={[{ value: "26.3", label: "26.3", badge: "Fijada" }]}
            />
          ) : (
            <GlassSelect
              value={mcVersion}
              onChange={setMcVersion}
              searchable
              placeholder="Versión..."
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
            Loader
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
            Versión Loader
          </label>
          {loaderType === "fabric" || loaderType === "neoforge" ? (
            <GlassSelect
              value={loaderVersion}
              onChange={setLoaderVersion}
              searchable
              placeholder="Automática"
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
            Crear
          </button>
        </div>

        {loaderType === "horizon" && (
          <p className="text-xs text-emerald-300/90 md:col-span-12">
            Rust Edition (Horizon) utiliza la versión oficial fijada MC 26.3 y
            se ejecuta de forma nativa en Rust (sin necesidad de Java al jugar).
          </p>
        )}
      </form>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            Tus Instancias ({instances.length})
          </h3>
          {instances.length === 0 ? (
            <p className="glass-subtle rounded-2xl p-6 text-center text-sm text-zinc-400">
              Aún no hay instancias creadas.
            </p>
          ) : (
            <div className="space-y-2.5">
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

        <section className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            Mods y Plugins{" "}
            {selectedInstance ? `— ${selectedInstance.name}` : ""}
          </h3>
          {!selectedInstance || selectedInstance.installedMods.length === 0 ? (
            <p className="glass-subtle rounded-2xl p-6 text-center text-sm text-zinc-400">
              No hay mods o plugins instalados en esta instancia.
            </p>
          ) : (
            <div className="glass-panel divide-y divide-white/10 overflow-hidden rounded-2xl">
              {selectedInstance.installedMods.map((mod) => (
                <div
                  key={mod.projectId}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/[0.04]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {mod.title}
                    </p>
                    <p className="truncate font-mono text-xs text-zinc-400">
                      [{mod.projectType}] {mod.fileName}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleMod(mod.projectId, !mod.enabled)
                      }
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                        mod.enabled
                          ? "bg-emerald-500 text-zinc-950"
                          : "border border-white/15 bg-white/5 text-zinc-400"
                      }`}
                    >
                      {mod.enabled ? "Activo" : "Inactivo"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveMod(mod.projectId)}
                      className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-400 hover:border-red-400/60 hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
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
