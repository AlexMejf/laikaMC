import { Check, Globe } from "lucide-react";
import { LANGUAGE_META, t } from "../i18n";
import type { LauncherLanguage } from "../types/launcher";
import { LanguageFlagIcon } from "./LanguageFlagIcon";

interface LanguageSettingsCardProps {
  language: LauncherLanguage;
  onSelect: (lang: LauncherLanguage) => void;
}

export function LanguageSettingsCard({
  language,
  onSelect,
}: LanguageSettingsCardProps) {
  return (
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
              onClick={() => onSelect(opt.code)}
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
                  <span className="text-[11px] text-zinc-400">{opt.label}</span>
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
  );
}
