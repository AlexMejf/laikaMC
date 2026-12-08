import { Box, Feather, Hammer, Search, Wrench, Zap } from "lucide-react";
import { useLanguage } from "../i18n";
import type { LoaderType, VersionManifest } from "../types/launcher";

const LOADER_CARDS: Array<{
  id: LoaderType;
  label: string;
  descKey: string;
  badgeKey?: string;
  accent: string;
  icon: typeof Box;
}> = [
  {
    id: "fabric",
    label: "Fabric",
    descKey: "wizard.fabricDesc",
    badgeKey: "wizard.recommended",
    accent: "text-emerald-300 border-emerald-400/35 bg-emerald-500/10",
    icon: Feather,
  },
  {
    id: "vanilla",
    label: "Vanilla",
    descKey: "wizard.vanillaDesc",
    accent: "text-sky-300 border-sky-400/35 bg-sky-500/10",
    icon: Box,
  },
  {
    id: "neoforge",
    label: "NeoForge",
    descKey: "wizard.neoforgeDesc",
    accent: "text-orange-300 border-orange-400/35 bg-orange-500/10",
    icon: Hammer,
  },
  {
    id: "forge",
    label: "Forge",
    descKey: "wizard.forgeDesc",
    accent: "text-amber-300 border-amber-400/35 bg-amber-500/10",
    icon: Wrench,
  },
  {
    id: "horizon",
    label: "Rust Edition (Horizon)",
    descKey: "wizard.horizonDesc",
    accent: "text-teal-300 border-teal-400/35 bg-teal-500/10",
    icon: Zap,
  },
];

const POPULAR_MC_VERSIONS = [
  "1.21.4",
  "1.21.1",
  "1.20.4",
  "1.20.1",
  "1.19.4",
  "1.16.5",
  "1.12.2",
];

export function WizardEngineStep({
  loaderType,
  onSelect,
}: {
  loaderType: LoaderType;
  onSelect: (id: LoaderType) => void;
}) {
  const { tr } = useLanguage();
  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold text-zinc-200">
        {tr("wizard.chooseEngine")}
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {LOADER_CARDS.map((card) => {
          const Icon = card.icon;
          const selected = loaderType === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onSelect(card.id)}
              className={`group flex flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-all hover:-translate-y-0.5 ${
                selected
                  ? "border-emerald-400/70 bg-emerald-500/15 shadow-lg shadow-emerald-500/10"
                  : "border-white/10 bg-zinc-950/55 hover:border-white/25 hover:bg-white/[0.06]"
              } ${card.id === "horizon" ? "sm:col-span-2" : ""}`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border ${card.accent}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="text-sm font-bold text-white">
                    {card.label}
                  </span>
                </div>
                {card.badgeKey && (
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                    {tr(card.badgeKey)}
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed text-zinc-400 group-hover:text-zinc-300">
                {tr(card.descKey)}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function WizardVersionStep({
  manifest,
  mcVersion,
  showSnapshots,
  versionQuery,
  onToggleSnapshots,
  onQueryChange,
  onSelectVersion,
}: {
  manifest: VersionManifest | null;
  mcVersion: string;
  showSnapshots: boolean;
  versionQuery: string;
  onToggleSnapshots: (v: boolean) => void;
  onQueryChange: (q: string) => void;
  onSelectVersion: (v: string) => void;
}) {
  const { tr } = useLanguage();
  const available =
    manifest?.versions.filter((v) =>
      showSnapshots ? true : v.type === "release"
    ) ?? [];
  const filtered = available.filter((v) =>
    v.id.toLowerCase().includes(versionQuery.trim().toLowerCase())
  );
  const popular = [
    ...(manifest?.latest.release ? [manifest.latest.release] : []),
    ...POPULAR_MC_VERSIONS,
  ].filter(
    (id, idx, arr) =>
      arr.indexOf(id) === idx && available.some((v) => v.id === id)
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-zinc-200">
          {tr("wizard.chooseVersion")}
        </p>
        <label className="flex items-center gap-1.5 text-xs text-zinc-300">
          <input
            type="checkbox"
            checked={showSnapshots}
            onChange={(e) => onToggleSnapshots(e.target.checked)}
            className="accent-emerald-500"
          />
          {tr("instances.snapshots")}
        </label>
      </div>

      {popular.length > 0 && !versionQuery && (
        <div className="space-y-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            {tr("wizard.popularVersions")}
          </span>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {popular.map((ver) => (
              <button
                key={ver}
                type="button"
                onClick={() => onSelectVersion(ver)}
                className={`rounded-xl border px-3 py-2.5 text-center font-mono text-xs font-bold transition-all ${
                  mcVersion === ver
                    ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                    : "border-white/10 bg-zinc-950/60 text-zinc-200 hover:border-emerald-400/50 hover:bg-white/[0.06]"
                }`}
              >
                {ver}
                {ver === manifest?.latest.release && (
                  <span className="mt-0.5 block font-sans text-[9px] font-semibold uppercase text-emerald-400">
                    Latest
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-zinc-950/70 px-3 py-2">
          <Search className="h-3.5 w-3.5 text-zinc-400" />
          <input
            type="text"
            value={versionQuery}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={tr("wizard.searchVersion")}
            className="flex-1 bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
          />
        </div>
        <div className="grid max-h-44 grid-cols-3 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-4">
          {filtered.slice(0, 80).map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => onSelectVersion(v.id)}
              className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs transition-colors ${
                mcVersion === v.id
                  ? "border-emerald-400 bg-emerald-500/20 font-bold text-emerald-200"
                  : "border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25 hover:text-white"
              }`}
            >
              {v.id}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
