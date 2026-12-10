import { RotateCcw, Wifi } from "lucide-react";
import { t } from "../i18n";
import type { LauncherLanguage } from "../types/launcher";

interface NetworkSettingsCardProps {
  language: LauncherLanguage;
  customRelayUrl: string | null;
  onChange: (nextUrl: string | null) => void;
}

export function NetworkSettingsCard({
  language,
  customRelayUrl,
  onChange,
}: NetworkSettingsCardProps) {
  const hasCustom = Boolean(customRelayUrl && customRelayUrl.trim().length > 0);

  return (
    <section className="glass-panel space-y-3 rounded-2xl p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wifi className="h-4 w-4 text-emerald-400" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            {t(language, "settings.p2pTitle")}
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              hasCustom
                ? "bg-amber-500/20 text-amber-300"
                : "bg-emerald-500/15 text-emerald-300"
            }`}
          >
            {hasCustom
              ? t(language, "settings.p2pRelayModeCustom")
              : t(language, "settings.p2pRelayModeDefault")}
          </span>
          {hasCustom && (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:border-emerald-400/60 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              {t(language, "settings.reset")}
            </button>
          )}
        </div>
      </div>

      <p className="text-xs text-zinc-400">{t(language, "settings.p2pDesc")}</p>

      <div>
        <label className="mb-1.5 block text-xs text-zinc-300">
          {t(language, "settings.p2pRelayLabel")}
        </label>
        <input
          type="url"
          value={customRelayUrl ?? ""}
          onChange={(e) => onChange(e.target.value.trim() || null)}
          placeholder={t(language, "settings.p2pRelayPlaceholder")}
          className="w-full rounded-xl border border-white/15 bg-zinc-950/70 px-3 py-2 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
        />
      </div>
    </section>
  );
}
