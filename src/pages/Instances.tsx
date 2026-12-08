import { useEffect, useRef, useState } from "react";
import { Download, PackagePlus } from "lucide-react";
import { ConfigCodeModal } from "../components/ConfigCodeModal";
import { CreateInstanceForm } from "../components/CreateInstanceForm";
import { EditInstanceModal } from "../components/EditInstanceModal";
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
  const [editingInstance, setEditingInstance] = useState<InstanceConfig | null>(null);
  const [importingPack, setImportingPack] = useState(false);
  const [exportedCode, setExportedCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mrpackInputRef = useRef<HTMLInputElement | null>(null);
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
    } else if (loaderType === "forge" && mcVersion) {
      tauriApi
        .getForgeVersions(mcVersion)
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

  const handleImportMrpack = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingPack(true);
    setError(null);
    try {
      const dataBase64 = await fileToBase64(file);
      const created = await tauriApi.importMrpackFile(dataBase64, null);
      setSelectedId(created.id);
      await onRefresh();
    } catch (err) {
      setError(String(err));
    } finally {
      setImportingPack(false);
      e.target.value = "";
    }
  };

  const handleUpdateMods = async (): Promise<string | null> => {
    if (!selectedInstance) return null;
    setError(null);
    try {
      const summary = await tauriApi.updateInstanceMods(selectedInstance.id);
      await onRefresh();
      return summary.updated > 0
        ? `Updated ${summary.updated} of ${summary.checked} tracked mod(s).`
        : `Checked ${summary.checked} mod(s) — all up to date.`;
    } catch (err) {
      setError(String(err));
      return null;
    }
  };

  return (
    <div className="mx-auto flex h-full max-w-5xl flex-col gap-4 overflow-hidden">
      <header className="flex shrink-0 items-center justify-between gap-2 pb-1">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">
            {t(language, "instances.title")}
          </h2>
          <p className="mt-1 text-sm text-zinc-300">
            {t(language, "instances.subtitle")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={mrpackInputRef}
            type="file"
            accept=".mrpack"
            onChange={(e) => void handleImportMrpack(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={importingPack}
            onClick={() => mrpackInputRef.current?.click()}
            className="glass-panel flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition-all hover:border-emerald-400/60 hover:bg-white/10 disabled:opacity-50"
          >
            <PackagePlus className="h-4 w-4 text-emerald-400" />
            {importingPack
              ? t(language, "instances.importing")
              : t(language, "instances.importMrpack")}
          </button>
          <button
            type="button"
            onClick={() => setModalMode("import")}
            className="glass-panel flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition-all hover:border-emerald-400/60 hover:bg-white/10"
          >
            <Download className="h-4 w-4 text-emerald-400" />
            {t(language, "instances.importCfg")}
          </button>
        </div>
      </header>

      {error && (
        <div className="shrink-0 rounded-xl border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200 backdrop-blur-md">
          {error}
        </div>
      )}

      <CreateInstanceForm
        language={language}
        manifest={manifest}
        name={name}
        mcVersion={mcVersion}
        showSnapshots={showSnapshots}
        loaderType={loaderType}
        loaderVersions={loaderVersions}
        loaderVersion={loaderVersion}
        creating={creating}
        onNameChange={setName}
        onMcVersionChange={setMcVersion}
        onShowSnapshotsChange={setShowSnapshots}
        onLoaderTypeChange={setLoaderType}
        onLoaderVersionChange={setLoaderVersion}
        onSubmit={handleCreate}
      />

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
                  onOpenFolder={() =>
                    void tauriApi.openInstanceFolder(inst.id, null)
                  }
                  onEdit={() => setEditingInstance(inst)}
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
          onUpdateMods={handleUpdateMods}
        />
      </div>

      {editingInstance && (
        <EditInstanceModal
          instance={editingInstance}
          onClose={() => setEditingInstance(null)}
          onUpdated={async () => {
            await onRefresh();
          }}
          onDuplicated={async (created) => {
            setSelectedId(created.id);
            await onRefresh();
          }}
        />
      )}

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
