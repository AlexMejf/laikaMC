import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Search, Upload, X } from "lucide-react";
import { useLanguage } from "../i18n";
import { tauriApi } from "../services/tauri";
import type { LauncherSettings, SkinCatalogItem } from "../types/launcher";

interface SkinCatalogPanelProps {
  settings: LauncherSettings;
  onSettingsReplaced: (updated: LauncherSettings) => void;
}

const QUICK_TAGS = ["knight", "cyberpunk", "anime", "astronaut", "ninja", "steve"];

export function SkinCatalogPanel({
  settings,
  onSettingsReplaced,
}: SkinCatalogPanelProps) {
  const { tr } = useLanguage();
  const [skinQuery, setSkinQuery] = useState("knight");
  const [catalog, setCatalog] = useState<SkinCatalogItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [applyingHash, setApplyingHash] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [variant, setVariant] = useState<"classic" | "slim">("classic");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoadingCatalog(true);
      setError(null);
      try {
        const items = await tauriApi.searchSkins(skinQuery, 18);
        if (!cancelled) setCatalog(items);
      } catch (err) {
        if (!cancelled) setError(String(err));
      } finally {
        if (!cancelled) setLoadingCatalog(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [skinQuery]);

  const handleApplySkin = async (item: SkinCatalogItem) => {
    setApplyingHash(item.textureHash);
    setError(null);
    setStatusMsg(null);
    try {
      const updated = await tauriApi.applySkin(item.textureHash);
      onSettingsReplaced(updated);
      setStatusMsg(`${tr("profile.skinApplied")} (${item.name})`);
    } catch (err) {
      setError(String(err));
    } finally {
      setApplyingHash(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    setStatusMsg(null);
    setUploading(true);

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const dataUrl = typeof reader.result === "string" ? reader.result : "";
        const updated = await tauriApi.uploadCustomSkin(dataUrl, variant);
        onSettingsReplaced(updated);
        setStatusMsg(tr("profile.uploadSkinSuccess"));
      } catch (err) {
        setError(String(err));
      } finally {
        setUploading(false);
      }
    };
    reader.onerror = () => {
      setError("Failed to read PNG file.");
      setUploading(false);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-col gap-2.5 rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-bold text-white">
            {tr("profile.uploadSkinTitle")}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-300">
            {tr("profile.uploadSkinDesc")}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <div className="flex rounded-lg border border-white/10 bg-zinc-950/70 p-0.5 text-[10px] font-semibold">
            <button
              type="button"
              onClick={() => setVariant("classic")}
              className={`rounded-md px-2 py-1 transition-colors ${
                variant === "classic"
                  ? "bg-white/15 text-white"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {tr("profile.variantClassic")}
            </button>
            <button
              type="button"
              onClick={() => setVariant("slim")}
              className={`rounded-md px-2 py-1 transition-colors ${
                variant === "slim"
                  ? "bg-white/15 text-white"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {tr("profile.variantSlim")}
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".png,image/png"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-zinc-950 shadow-md shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50"
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            {uploading
              ? tr("profile.uploadSkinUploading")
              : tr("profile.uploadSkinBtn")}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-zinc-950/70 px-3 py-2 focus-within:border-emerald-400">
        <Search className="h-4 w-4 shrink-0 text-zinc-400" />
        <input
          type="text"
          value={skinQuery}
          onChange={(e) => setSkinQuery(e.target.value)}
          placeholder={tr("profile.searchSkinsPlaceholder")}
          className="flex-1 bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
        />
        {skinQuery && (
          <button
            type="button"
            onClick={() => setSkinQuery("")}
            className="text-zinc-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {QUICK_TAGS.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => setSkinQuery(tag)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize transition-colors ${
              skinQuery.toLowerCase() === tag
                ? "bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-400/50"
                : "bg-white/5 text-zinc-300 hover:bg-white/10"
            }`}
          >
            {tag}
          </button>
        ))}
      </div>

      {statusMsg && (
        <p className="rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-3 py-2 text-xs text-emerald-200">
          {statusMsg}
        </p>
      )}
      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-950/60 px-3 py-2 text-xs text-red-200">
          {error}
        </p>
      )}

      <div className="grid flex-1 grid-cols-3 gap-2.5 overflow-y-auto pr-1">
        {loadingCatalog ? (
          <p className="col-span-3 py-10 text-center text-xs text-zinc-400">
            {tr("profile.loadingSkins")}
          </p>
        ) : catalog.length === 0 ? (
          <p className="col-span-3 py-10 text-center text-xs text-zinc-400">
            {tr("profile.noSkinsFound")}
          </p>
        ) : (
          catalog.map((item) => {
            const isActive = settings.selectedSkinHash === item.textureHash;
            return (
              <button
                key={item.uuid}
                type="button"
                disabled={applyingHash !== null}
                onClick={() => void handleApplySkin(item)}
                className={`group flex flex-col items-center rounded-xl border p-2.5 text-center transition-all ${
                  isActive
                    ? "border-emerald-400 bg-emerald-500/15"
                    : "border-white/10 bg-zinc-950/55 hover:border-emerald-400/50 hover:bg-white/10"
                }`}
              >
                <img
                  src={item.bodyUrl}
                  alt={item.name}
                  loading="lazy"
                  className="h-24 w-auto object-contain transition-transform group-hover:scale-105"
                />
                <span className="mt-2 w-full truncate text-[11px] font-semibold text-zinc-200">
                  {item.name}
                </span>
                <span className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] text-emerald-300">
                  {applyingHash === item.textureHash ? (
                    tr("profile.applyingSkin")
                  ) : isActive ? (
                    <>
                      <Check className="h-3 w-3" /> {tr("profile.activeSkin")}
                    </>
                  ) : (
                    tr("profile.useSkin")
                  )}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
