import { useEffect, useState } from "react";
import { Check, Globe, RefreshCw, Save } from "lucide-react";
import { LanguageFlagIcon } from "../components/LanguageFlagIcon";
import { StorageSettingsCard } from "../components/StorageSettingsCard";
import { UpdatesCard } from "../components/UpdatesCard";
import { LANGUAGE_META, normalizeLanguage, t } from "../i18n";
import { tauriApi } from "../services/tauri";
import type {
  JavaInstallation,
  LauncherLanguage,
  LauncherSettings,
} from "../types/launcher";

interface SettingsProps {
  settings: LauncherSettings;
  onSave: (updated: LauncherSettings) => Promise<void>;
}

export function Settings({ settings, onSave }: SettingsProps) {
  const [draft, setDraft] = useState<LauncherSettings>(settings);
  const [javaList, setJavaList] = useState<JavaInstallation[]>([]);
  const [systemRamMb, setSystemRamMb] = useState<number>(8192);
  const [defaultDataDir, setDefaultDataDir] = useState<string>("");
  const [detecting, setDetecting] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const language = normalizeLanguage(draft.language);

  const handleLanguageChange = async (nextLang: LauncherLanguage) => {
    const nextDraft = { ...draft, language: nextLang };
    setDraft(nextDraft);
    setError(null);
    try {
      await onSave(nextDraft);
    } catch (err) {
      setError(String(err));
    }
  };

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const scanJava = async () => {
    setDetecting(true);
    try {
      const found = await tauriApi.detectJava();
      setJavaList(found);
    } catch (err) {
      setError(String(err));
    } finally {
      setDetecting(false);
    }
  };

  useEffect(() => {
    void scanJava();
    tauriApi
      .getSystemMemoryMb()
      .then((mb) => setSystemRamMb(mb))
      .catch(() => setSystemRamMb(8192));
    tauriApi
      .getDefaultDataDir()
      .then((dir) => setDefaultDataDir(dir))
      .catch(() => {});
  }, []);

  const maxSliderMb = Math.max(2048, Math.floor(systemRamMb / 512) * 512);
  const formatRam = (mb: number) => `${(mb / 1024).toFixed(1)} GB (${mb} MB)`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    try {
      await onSave(draft);
      setSavedMsg(t(language, "settings.saved"));
    } catch (err) {
      setError(String(err));
    }
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <header className="pb-1">
        <h2 className="text-2xl font-bold tracking-tight text-white">
          {t(language, "settings.title")}
        </h2>
        <p className="mt-1 text-sm text-zinc-300">
          {t(language, "settings.subtitle")}
        </p>
      </header>

      <form onSubmit={handleSubmit} className="space-y-5">
        <section className="glass-panel space-y-3 rounded-2xl p-5">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-emerald-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              {t(language, "settings.language")}
            </h3>
          </div>
          <p className="text-xs text-zinc-400">
            {t(language, "settings.languageDesc")}
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {LANGUAGE_META.map((opt) => {
              const active = language === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => void handleLanguageChange(opt.code)}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                    active
                      ? "border-emerald-400/70 bg-emerald-500/15 text-white shadow-md shadow-emerald-500/10"
                      : "border-white/10 bg-zinc-950/50 text-zinc-300 hover:border-white/25 hover:bg-white/5"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <LanguageFlagIcon language={opt.code} />
                    <div>
                      <span className="block text-sm font-semibold leading-tight">
                        {opt.nativeName}
                      </span>
                      <span className="text-[11px] text-zinc-400">
                        {opt.label}
                      </span>
                    </div>
                  </div>
                  {active && (
                    <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <StorageSettingsCard
          language={language}
          dataDirOverride={draft.dataDirOverride}
          defaultDataDir={defaultDataDir}
          onChange={(nextPath) =>
            setDraft({ ...draft, dataDirOverride: nextPath })
          }
          onError={(msg) => setError(msg)}
        />

        <UpdatesCard />

        <section className="glass-panel space-y-4 rounded-2xl p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            {t(language, "settings.launchBehavior")}
          </h3>
          <label className="flex items-center justify-between gap-4">
            <div>
              <span className="block text-sm font-semibold text-white">
                {t(language, "settings.hideOnLaunch")}
              </span>
              <span className="text-xs text-zinc-400">
                {t(language, "settings.hideOnLaunchDesc")}
              </span>
            </div>
            <input
              type="checkbox"
              checked={draft.hideOnLaunch}
              onChange={(e) =>
                setDraft({ ...draft, hideOnLaunch: e.target.checked })
              }
              className="h-5 w-5 accent-emerald-500"
            />
          </label>
        </section>

        <section className="glass-panel space-y-4 rounded-2xl p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            {t(language, "settings.auth")}
          </h3>
          <label className="flex items-center justify-between gap-4">
            <div>
              <span className="block text-sm font-semibold text-white">
                {t(language, "settings.offlineMode")}
              </span>
              <span className="text-xs text-zinc-400">
                {t(language, "settings.offlineModeDesc")}
              </span>
            </div>
            <input
              type="checkbox"
              checked={draft.offlineMode}
              onChange={(e) =>
                setDraft({ ...draft, offlineMode: e.target.checked })
              }
              className="h-5 w-5 accent-emerald-500"
            />
          </label>

          {draft.offlineMode && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                {t(language, "settings.offlineUser")}
              </label>
              <input
                type="text"
                value={draft.offlineUsername}
                onChange={(e) =>
                  setDraft({ ...draft, offlineUsername: e.target.value })
                }
                maxLength={16}
                className="w-full rounded-xl border border-white/15 bg-zinc-950/70 px-3 py-2 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>
          )}
        </section>

        <section className="glass-panel space-y-4 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              {t(language, "settings.jvmMemory")}
            </h3>
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[11px] text-emerald-300">
              {t(language, "settings.systemRam")}: {(systemRamMb / 1024).toFixed(1)} GB
            </span>
          </div>

          <label className="flex items-center justify-between gap-4">
            <div>
              <span className="block text-sm font-semibold text-white">
                {t(language, "settings.manualRam")}
              </span>
              <span className="text-xs text-zinc-400">
                {t(language, "settings.manualRamDesc")}
              </span>
            </div>
            <input
              type="checkbox"
              checked={draft.customRamEnabled}
              onChange={(e) =>
                setDraft({ ...draft, customRamEnabled: e.target.checked })
              }
              className="h-5 w-5 accent-emerald-500"
            />
          </label>

          {draft.customRamEnabled && (
            <div className="space-y-4 border-t border-white/10 pt-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-zinc-300">{t(language, "settings.minRam")}</span>
                  <span className="font-mono font-semibold text-emerald-300">
                    {formatRam(Math.min(draft.defaultMinRamMb, maxSliderMb))}
                  </span>
                </div>
                <input
                  type="range"
                  min={512}
                  max={maxSliderMb}
                  step={512}
                  value={Math.min(draft.defaultMinRamMb, maxSliderMb)}
                  onChange={(e) => {
                    const nextMin = Number(e.target.value);
                    setDraft({
                      ...draft,
                      defaultMinRamMb: nextMin,
                      defaultMaxRamMb: Math.max(draft.defaultMaxRamMb, nextMin),
                    });
                  }}
                  className="w-full cursor-pointer accent-emerald-500"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-zinc-300">{t(language, "settings.maxRam")}</span>
                  <span className="font-mono font-semibold text-emerald-300">
                    {formatRam(Math.min(draft.defaultMaxRamMb, maxSliderMb))}
                  </span>
                </div>
                <input
                  type="range"
                  min={512}
                  max={maxSliderMb}
                  step={512}
                  value={Math.min(draft.defaultMaxRamMb, maxSliderMb)}
                  onChange={(e) => {
                    const nextMax = Number(e.target.value);
                    setDraft({
                      ...draft,
                      defaultMaxRamMb: nextMax,
                      defaultMinRamMb: Math.min(draft.defaultMinRamMb, nextMax),
                    });
                  }}
                  className="w-full cursor-pointer accent-emerald-500"
                />
              </div>
            </div>
          )}
        </section>

        <section className="glass-panel space-y-4 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              {t(language, "settings.javaRuntime")}
            </h3>
            <button
              type="button"
              onClick={scanJava}
              disabled={detecting}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1 text-xs text-zinc-200 hover:border-emerald-400/60"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {detecting
                ? t(language, "settings.scanning")
                : t(language, "settings.detect")}
            </button>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-zinc-300">
              {t(language, "settings.javaPathLabel")}
            </label>
            <input
              type="text"
              value={draft.javaPathOverride ?? ""}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  javaPathOverride: e.target.value.trim() || null,
                })
              }
              placeholder={t(language, "settings.javaAutoPlaceholder")}
              className="w-full rounded-xl border border-white/15 bg-zinc-950/70 px-3 py-2 font-mono text-xs text-white"
            />
          </div>

          {javaList.length > 0 && (
            <div className="divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10 bg-zinc-950/60">
              {javaList.map((j) => (
                <div
                  key={j.path}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-emerald-400">
                      Java {j.majorVersion}
                    </span>{" "}
                    <span className="text-zinc-300">({j.rawVersion})</span>
                    <p className="truncate font-mono text-[11px] text-zinc-400">
                      {j.path}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({ ...draft, javaPathOverride: j.path })
                    }
                    className="shrink-0 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-200 hover:border-emerald-400/60"
                  >
                    {t(language, "settings.use")}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {savedMsg && (
          <p className="rounded-xl border border-emerald-500/40 bg-emerald-950/60 p-3 text-xs text-emerald-200">
            {savedMsg}
          </p>
        )}
        {error && (
          <p className="rounded-xl border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200">
            {error}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            className="flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-2.5 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400"
          >
            <Save className="h-4 w-4" />
            {t(language, "settings.save")}
          </button>
        </div>
      </form>
    </div>
  );
}
