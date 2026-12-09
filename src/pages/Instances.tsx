import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, PackagePlus, Plus } from "lucide-react";
import { ConfigCodeModal } from "../components/ConfigCodeModal";
import { CreateInstanceWizardModal } from "../components/CreateInstanceWizardModal";
import { EditInstanceModal } from "../components/EditInstanceModal";
import { InstanceCard } from "../components/InstanceCard";
import { ModListPanel } from "../components/ModListPanel";
import { normalizeLanguage, t } from "../i18n";
import { tauriApi } from "../services/tauri";
import type {
  InstanceConfig,
  LauncherSettings,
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
  const [wizardOpen, setWizardOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(activeInstanceId);
  const [modalMode, setModalMode] = useState<"export" | "import" | null>(null);
  const [editingInstance, setEditingInstance] = useState<InstanceConfig | null>(null);
  const [importingPack, setImportingPack] = useState(false);
  const [importMenuOpen, setImportMenuOpen] = useState(false);
  const [exportedCode, setExportedCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mrpackInputRef = useRef<HTMLInputElement | null>(null);
  const importMenuRef = useRef<HTMLDivElement | null>(null);
  const language = normalizeLanguage(settings.language);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (
        importMenuRef.current &&
        !importMenuRef.current.contains(e.target as Node)
      ) {
        setImportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  useEffect(() => {
    tauriApi
      .getMinecraftVersions(false)
      .then((m) => setManifest(m))
      .catch((err) => setError(String(err)));
  }, []);

  const selectedInstance =
    instances.find((i) => i.id === selectedId) ?? instances[0] ?? null;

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
    <div className="mx-auto flex h-full max-w-5xl flex-col gap-5 overflow-hidden">
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="min-w-0">
          <h2 className="text-2xl font-bold tracking-tight text-white">
            {t(language, "instances.title")}
          </h2>
          <p className="mt-1 truncate text-sm text-zinc-300">
            {t(language, "instances.subtitle")}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <input
            ref={mrpackInputRef}
            type="file"
            accept=".mrpack"
            onChange={(e) => void handleImportMrpack(e)}
            className="hidden"
          />

          <div ref={importMenuRef} className="relative">
            <button
              type="button"
              disabled={importingPack}
              onClick={() => setImportMenuOpen((prev) => !prev)}
              className="glass-panel flex items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold text-white transition-all hover:border-emerald-400/60 hover:bg-white/10 disabled:opacity-50"
            >
              <Download className="h-4 w-4 text-emerald-400" />
              {importingPack
                ? t(language, "instances.importing")
                : t(language, "instances.import")}
              <ChevronDown
                className={`h-3.5 w-3.5 text-zinc-400 transition-transform ${
                  importMenuOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {importMenuOpen && (
              <div className="glass-panel absolute right-0 top-full z-30 mt-2 w-52 overflow-hidden rounded-xl border border-white/15 bg-zinc-950/95 p-1.5 shadow-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setImportMenuOpen(false);
                    mrpackInputRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-zinc-100 transition-colors hover:bg-white/10"
                >
                  <PackagePlus className="h-4 w-4 shrink-0 text-emerald-400" />
                  {t(language, "instances.importMrpack")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setImportMenuOpen(false);
                    setModalMode("import");
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-zinc-100 transition-colors hover:bg-white/10"
                >
                  <Download className="h-4 w-4 shrink-0 text-emerald-400" />
                  {t(language, "instances.importCfg")}
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setWizardOpen(true)}
            className="flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 transition-all hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" />
            {t(language, "instances.newInstance")}
          </button>
        </div>
      </header>

      {error && (
        <div className="shrink-0 rounded-xl border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200 backdrop-blur-md">
          {error}
        </div>
      )}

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

      {wizardOpen && (
        <CreateInstanceWizardModal
          manifest={manifest}
          settings={settings}
          onClose={() => setWizardOpen(false)}
          onCreated={async (created) => {
            setSelectedId(created.id);
            await onRefresh();
          }}
        />
      )}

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
