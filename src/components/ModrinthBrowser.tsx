import { useEffect, useState } from "react";
import { Download, Search, X } from "lucide-react";
import { useLanguage } from "../i18n";
import { tauriApi } from "../services/tauri";
import type {
  InstanceConfig,
  ModrinthSearchHit,
  ProjectVersion,
} from "../types/launcher";
import { VersionPickerModal } from "./VersionPickerModal";

interface ModrinthBrowserProps {
  activeInstance: InstanceConfig | null;
  onModInstalled: () => void;
}

const JAVA_CATEGORIES = [
  { id: "mod", label: "Mods" },
  { id: "modpack", label: "Modpacks" },
  { id: "plugin", label: "Plugins" },
  { id: "shader", label: "Shaders" },
  { id: "resourcepack", label: "Resourcepacks" },
];

const HORIZON_CATEGORIES = [
  { id: "mod", label: "Mods (.hmod)" },
  { id: "shader", label: "Shaders" },
  { id: "resourcepack", label: "Resourcepacks" },
  { id: "datapack", label: "Datapacks" },
];

export function ModrinthBrowser({
  activeInstance,
  onModInstalled,
}: ModrinthBrowserProps) {
  const { tr } = useLanguage();
  const isHorizon = activeInstance?.loaderType === "horizon";
  const categories = isHorizon ? HORIZON_CATEGORIES : JAVA_CATEGORIES;
  const [query, setQuery] = useState("");
  const [projectType, setProjectType] = useState("mod");
  const [onlyCompatible, setOnlyCompatible] = useState(true);
  const [results, setResults] = useState<ModrinthSearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pickerProject, setPickerProject] = useState<ModrinthSearchHit | null>(
    null
  );
  const [pickerVersions, setPickerVersions] = useState<ProjectVersion[]>([]);
  const [installingVersionId, setInstallingVersionId] = useState<string | null>(
    null
  );

  useEffect(() => {
    if (!categories.some((c) => c.id === projectType)) {
      setProjectType("mod");
    }
  }, [isHorizon, projectType]);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const resp = await tauriApi.searchModrinth({
          query,
          projectType,
          mcVersion:
            isHorizon || onlyCompatible
              ? activeInstance?.mcVersion ?? null
              : null,
          loader:
            isHorizon || onlyCompatible
              ? activeInstance?.loaderType ?? null
              : null,
          limit: 20,
          offset: 0,
        });
        if (!cancelled) {
          setResults(resp.hits);
        }
      } catch (err) {
        if (!cancelled) {
          setError(String(err));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, projectType, onlyCompatible, isHorizon, activeInstance?.id]);

  const handleInstall = async (hit: ModrinthSearchHit) => {
    const isModpack =
      projectType === "modpack" || hit.project_type === "modpack";
    if (!isModpack && !activeInstance) {
      setError(tr("explore.selectInstance"));
      return;
    }
    setInstallingId(hit.project_id);
    setError(null);
    setStatusMsg(null);
    try {
      if (isModpack) {
        const created = await tauriApi.installModpackProject(
          hit.project_id,
          null,
          hit.title
        );
        setStatusMsg(
          `Created modpack instance "${created.name}" (MC ${created.mcVersion} · ${created.loaderType}).`
        );
        onModInstalled();
        return;
      }
      const installed = await tauriApi.installModrinthMod(
        activeInstance!.id,
        hit.project_id
      );
      setStatusMsg(
        `Installed ${hit.title} (${installed.length} file(s) including dependencies).`
      );
      onModInstalled();
    } catch {
      try {
        const allVersions = await tauriApi.getProjectAllVersions(
          hit.project_id
        );
        setPickerProject(hit);
        setPickerVersions(allVersions);
      } catch (innerErr) {
        setError(String(innerErr));
      }
    } finally {
      setInstallingId(null);
    }
  };

  const handleInstallSpecificVersion = async (versionId: string) => {
    if (!activeInstance || !pickerProject) return;
    setInstallingVersionId(versionId);
    setError(null);
    try {
      const installed = await tauriApi.installModrinthMod(
        activeInstance.id,
        pickerProject.project_id,
        versionId
      );
      setStatusMsg(
        `Installed ${pickerProject.title} (${installed.length} file(s)).`
      );
      setPickerProject(null);
      setPickerVersions([]);
      onModInstalled();
    } catch (err) {
      setError(String(err));
    } finally {
      setInstallingVersionId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setProjectType(cat.id)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all ${
                projectType === cat.id
                  ? "bg-emerald-500 text-zinc-950 shadow-md shadow-emerald-500/20"
                  : "glass-subtle text-zinc-200 hover:bg-white/10"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {isHorizon ? (
          <span className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 font-mono text-[11px] font-semibold text-emerald-300">
            Rust Edition Catalog (26.3)
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setOnlyCompatible((prev) => !prev)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
              onlyCompatible
                ? "border border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                : "glass-subtle text-zinc-300 hover:bg-white/10"
            }`}
          >
            {onlyCompatible ? tr("explore.compatibleOnly") : "All versions"}
          </button>
        )}
      </div>

      <div className="glass-panel flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 focus-within:border-emerald-400">
        <Search className="h-4 w-4 shrink-0 text-zinc-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tr("explore.searchPlaceholder")}
          className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-400 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
            title="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {statusMsg && (
        <p className="rounded-xl border border-emerald-500/40 bg-emerald-950/60 p-3 text-xs text-emerald-200 backdrop-blur-md">
          {statusMsg}
        </p>
      )}
      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200 backdrop-blur-md">
          {error}
        </p>
      )}

      {loading ? (
        <p className="py-8 text-center text-sm text-zinc-300">
          {tr("explore.loading")}
        </p>
      ) : results.length === 0 ? (
        <p className="py-8 text-center text-sm text-zinc-400">
          {tr("explore.noResults")}
        </p>
      ) : (
        <div className="glass-panel divide-y divide-white/10 overflow-hidden rounded-2xl">
          {results.map((hit) => {
            const isInstalled = activeInstance?.installedMods.some(
              (m) => m.projectId === hit.project_id
            );
            return (
              <div
                key={hit.project_id}
                className="flex items-center justify-between gap-4 p-4 transition-colors hover:bg-white/[0.05]"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  {hit.icon_url ? (
                    <img
                      src={hit.icon_url}
                      alt={hit.title}
                      className="h-10 w-10 shrink-0 rounded-xl border border-white/10 bg-zinc-900/80 object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-zinc-900/80 text-xs font-bold text-zinc-400">
                      MOD
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-sm font-bold text-white">
                        {hit.title}
                      </h3>
                      <span className="text-xs text-zinc-400">
                        {tr("explore.by")} {hit.author}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-zinc-300">
                      {hit.description}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={
                    (projectType !== "modpack" && !activeInstance) ||
                    installingId === hit.project_id
                  }
                  onClick={() => handleInstall(hit)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all ${
                    isInstalled
                      ? "border border-emerald-400/50 bg-emerald-500/15 text-emerald-300"
                      : "bg-emerald-500 text-zinc-950 shadow-md shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-40"
                  }`}
                >
                  <Download className="h-3.5 w-3.5" />
                  {installingId === hit.project_id
                    ? tr("explore.installing")
                    : tr("explore.install")}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {pickerProject && activeInstance && (
        <VersionPickerModal
          projectTitle={pickerProject.title}
          targetMcVersion={activeInstance.mcVersion}
          targetLoader={activeInstance.loaderType}
          versions={pickerVersions}
          installingVersionId={installingVersionId}
          onInstallVersion={(vid) => void handleInstallSpecificVersion(vid)}
          onClose={() => {
            setPickerProject(null);
            setPickerVersions([]);
          }}
        />
      )}
    </div>
  );
}
