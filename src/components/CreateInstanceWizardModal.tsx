import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Plus, X } from "lucide-react";
import { useLanguage } from "../i18n";
import { tauriApi } from "../services/tauri";
import type {
  InstanceConfig,
  LauncherSettings,
  LoaderType,
  VersionManifest,
} from "../types/launcher";
import { GlassSelect } from "./GlassSelect";
import { WizardEngineStep, WizardVersionStep } from "./WizardStepCards";

interface CreateInstanceWizardModalProps {
  manifest: VersionManifest | null;
  settings: LauncherSettings;
  onClose: () => void;
  onCreated: (created: InstanceConfig) => Promise<void>;
}

function suggestName(loader: LoaderType, mc: string): string {
  if (loader === "horizon") return "Horizon 26.3";
  const label =
    loader === "neoforge"
      ? "NeoForge"
      : loader.charAt(0).toUpperCase() + loader.slice(1);
  return `${label} ${mc}`;
}

export function CreateInstanceWizardModal({
  manifest,
  settings,
  onClose,
  onCreated,
}: CreateInstanceWizardModalProps) {
  const { tr } = useLanguage();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loaderType, setLoaderType] = useState<LoaderType>("fabric");
  const [mcVersion, setMcVersion] = useState(manifest?.latest.release ?? "1.21.4");
  const [showSnapshots, setShowSnapshots] = useState(false);
  const [versionQuery, setVersionQuery] = useState("");
  const [loaderVersions, setLoaderVersions] = useState<string[]>([]);
  const [loaderVersion, setLoaderVersion] = useState("");
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!nameTouched) {
      setName(suggestName(loaderType, loaderType === "horizon" ? "26.3" : mcVersion));
    }
  }, [loaderType, mcVersion, nameTouched]);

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
      setLoaderVersions(["nightly"]);
      setLoaderVersion("nightly");
    } else {
      setLoaderVersions([]);
      setLoaderVersion("");
    }
  }, [loaderType, mcVersion]);

  const handleSelectEngine = (id: LoaderType) => {
    setLoaderType(id);
    if (id === "horizon") {
      setMcVersion("26.3");
      setStep(3);
    } else {
      if (mcVersion === "26.3" && manifest?.latest.release) {
        setMcVersion(manifest.latest.release);
      }
      setStep(2);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = name.trim();
    if (!finalName || !mcVersion) return;
    setCreating(true);
    setError(null);
    try {
      const created = await tauriApi.createInstance({
        name: finalName,
        mcVersion: loaderType === "horizon" ? "26.3" : mcVersion,
        loaderType,
        loaderVersion: loaderType === "vanilla" ? null : loaderVersion || null,
        minRamMb: settings.defaultMinRamMb,
        maxRamMb: settings.defaultMaxRamMb,
      });
      await onCreated(created);
      onClose();
    } catch (err) {
      setError(String(err));
    } finally {
      setCreating(false);
    }
  };

  const stepsMeta = [
    { num: 1, label: tr("wizard.step1") },
    { num: 2, label: tr("wizard.step2") },
    { num: 3, label: tr("wizard.step3") },
  ] as const;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="glass-panel flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <h2 className="text-base font-bold text-white">{tr("wizard.title")}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-center gap-2 border-b border-white/10 bg-zinc-950/40 px-6 py-3">
          {stepsMeta.map((s, idx) => {
            const done = step > s.num;
            const active = step === s.num;
            return (
              <div key={s.num} className="flex flex-1 items-center gap-2">
                <button
                  type="button"
                  disabled={s.num > step || (s.num === 2 && loaderType === "horizon")}
                  onClick={() => setStep(s.num)}
                  className={`flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                    active
                      ? "bg-emerald-500 text-zinc-950"
                      : done
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-white/5 text-zinc-500"
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : <span>{s.num}</span>}
                  <span>{s.label}</span>
                </button>
                {idx < stepsMeta.length - 1 && (
                  <div className="h-px flex-1 bg-white/10" />
                )}
              </div>
            );
          })}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          {error && (
            <p className="mb-4 rounded-xl border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200">
              {error}
            </p>
          )}

          {step === 1 && (
            <WizardEngineStep
              loaderType={loaderType}
              onSelect={handleSelectEngine}
            />
          )}

          {step === 2 && (
            <WizardVersionStep
              manifest={manifest}
              mcVersion={mcVersion}
              showSnapshots={showSnapshots}
              versionQuery={versionQuery}
              onToggleSnapshots={setShowSnapshots}
              onQueryChange={setVersionQuery}
              onSelectVersion={(ver) => {
                setMcVersion(ver);
                setStep(3);
              }}
            />
          )}

          {step === 3 && (
            <form id="wizard-create-form" onSubmit={handleCreate} className="space-y-4">
              <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  {tr("wizard.summary")}
                </span>
                <p className="mt-0.5 font-mono text-sm font-bold text-white">
                  MC {loaderType === "horizon" ? "26.3" : mcVersion} ·{" "}
                  {loaderType.toUpperCase()}
                  {loaderVersion ? ` (${loaderVersion})` : ""}
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  {tr("wizard.nameAndFinish")}
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={64}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setNameTouched(true);
                  }}
                  className="w-full rounded-xl border border-white/15 bg-zinc-950/75 px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>

              {(loaderType === "fabric" ||
                loaderType === "neoforge" ||
                loaderType === "forge") && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    {tr("instances.loaderVersion")}
                  </label>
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
                </div>
              )}
            </form>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-white/10 bg-zinc-950/40 px-6 py-3.5">
          {step > 1 ? (
            <button
              type="button"
              onClick={() =>
                setStep(step === 3 && loaderType === "horizon" ? 1 : ((step - 1) as 1 | 2))
              }
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {tr("wizard.back")}
            </button>
          ) : (
            <div />
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() =>
                setStep(step === 1 && loaderType === "horizon" ? 3 : ((step + 1) as 2 | 3))
              }
              className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
            >
              {tr("wizard.next")}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="submit"
              form="wizard-create-form"
              disabled={creating || !name.trim()}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-45"
            >
              <Plus className="h-4 w-4" />
              {creating ? tr("wizard.creating") : tr("wizard.createNow")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
