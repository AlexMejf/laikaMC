import { useEffect, useState } from "react";
import { Check, Save, Search, Shield, Sparkles, User, X } from "lucide-react";
import { useLanguage } from "../i18n";
import { tauriApi } from "../services/tauri";
import type { LauncherSettings, SkinCatalogItem } from "../types/launcher";
import { MicrosoftAuthPanel } from "./MicrosoftAuthPanel";

interface ProfileModalProps {
  settings: LauncherSettings;
  onSave: (updated: LauncherSettings) => Promise<void>;
  onSettingsReplaced: (updated: LauncherSettings) => void;
  onClose: () => void;
}

const QUICK_TAGS = ["knight", "cyberpunk", "anime", "astronaut", "ninja", "steve"];

export function ProfileModal({
  settings,
  onSave,
  onSettingsReplaced,
  onClose,
}: ProfileModalProps) {
  const [tab, setTab] = useState<"profile" | "microsoft" | "catalog">(
    !settings.offlineMode && settings.microsoftSession ? "microsoft" : "profile"
  );
  const [username, setUsername] = useState(settings.offlineUsername);
  const [offlineSkins, setOfflineSkins] = useState(
    settings.offlineSkinsEnabled
  );
  const [skinQuery, setSkinQuery] = useState("knight");
  const [catalog, setCatalog] = useState<SkinCatalogItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [applyingHash, setApplyingHash] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const { tr } = useLanguage();
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isMsaActive = !settings.offlineMode && Boolean(settings.microsoftSession);
  const previewName = isMsaActive
    ? settings.microsoftSession?.username ?? "Player"
    : username.trim() || "Player";
  const activeKey = isMsaActive
    ? previewName
    : settings.selectedSkinHash || previewName;

  useEffect(() => {
    setAvatarFailed(false);
  }, [activeKey]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  useEffect(() => {
    if (tab !== "catalog") return;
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
  }, [tab, skinQuery]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onSave({
        ...settings,
        offlineMode: true,
        offlineUsername: username.trim(),
        offlineSkinsEnabled: offlineSkins,
      });
      onClose();
    } catch (err) {
      setError(String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleApplySkin = async (item: SkinCatalogItem) => {
    setApplyingHash(item.textureHash);
    setError(null);
    setStatusMsg(null);
    try {
      const updated = await tauriApi.applySkin(item.textureHash);
      onSettingsReplaced(updated);
      setStatusMsg(`Skin "${item.name}" applied to your profile & instances.`);
    } catch (err) {
      setError(String(err));
    } finally {
      setApplyingHash(null);
    }
  };

  const avatarUrl = `https://mc-heads.net/avatar/${encodeURIComponent(activeKey)}/96`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md">
      <div className="glass-panel flex max-h-[85vh] w-full max-w-xl flex-col rounded-2xl p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
          <h2 className="text-base font-bold text-white">
            {tr("profile.title")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-4 flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-emerald-400/40 bg-zinc-900/80 text-xl font-black text-emerald-300 shadow-lg shadow-emerald-500/15">
            {!avatarFailed ? (
              <img
                src={avatarUrl}
                alt={previewName}
                onError={() => setAvatarFailed(true)}
                className="h-full w-full object-cover [image-rendering:pixelated]"
              />
            ) : (
              previewName[0].toUpperCase()
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-white">
              {previewName}
            </p>
            <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-emerald-300">
              <Shield className="h-3 w-3" />
              {isMsaActive
                ? "Microsoft (Official)"
                : settings.selectedSkinHash
                ? "Custom Skin"
                : "Offline Mode"}
            </span>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-xl bg-zinc-950/60 p-1">
          <button
            type="button"
            onClick={() => {
              setTab("profile");
              setError(null);
            }}
            className={`rounded-lg py-1.5 text-xs font-bold transition-colors ${
              tab === "profile"
                ? "bg-emerald-500 text-zinc-950"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            {tr("profile.modeOffline")}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("microsoft");
              setError(null);
            }}
            className={`rounded-lg py-1.5 text-xs font-bold transition-colors ${
              tab === "microsoft"
                ? "bg-emerald-500 text-zinc-950"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            {tr("profile.modeMicrosoft")}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("catalog");
              setError(null);
            }}
            className={`rounded-lg py-1.5 text-xs font-bold transition-colors ${
              tab === "catalog"
                ? "bg-emerald-500 text-zinc-950"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            {tr("profile.tabSkins")}
          </button>
        </div>

        {tab === "microsoft" ? (
          <MicrosoftAuthPanel
            settings={settings}
            onSettingsReplaced={onSettingsReplaced}
            onDone={onClose}
          />
        ) : tab === "profile" ? (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
                <User className="h-3.5 w-3.5 text-emerald-400" />
                {tr("settings.offlineUser")}
              </label>
              <input
                type="text"
                autoFocus
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={16}
                placeholder="e.g. Alex_MC"
                className="w-full rounded-xl border border-white/15 bg-zinc-950/75 px-3.5 py-2.5 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-zinc-950/50 p-3">
              <div>
                <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                  Automatic skins on Fabric / NeoForge
                </span>
                <span className="mt-0.5 block text-[11px] text-zinc-400">
                  Applies your chosen catalog skin with no account or sign-in
                  required.
                </span>
              </div>
              <input
                type="checkbox"
                checked={offlineSkins}
                onChange={(e) => setOfflineSkins(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
            </label>

            {error && (
              <p className="rounded-xl border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/10 hover:text-white"
              >
                {tr("profile.cancel")}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {tr("profile.save")}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-zinc-950/70 px-3 py-2 focus-within:border-emerald-400">
              <Search className="h-4 w-4 shrink-0 text-zinc-400" />
              <input
                type="text"
                value={skinQuery}
                onChange={(e) => setSkinQuery(e.target.value)}
                placeholder="Search skins (e.g. knight, anime, cyberpunk)..."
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
                  Loading skin catalog...
                </p>
              ) : catalog.length === 0 ? (
                <p className="col-span-3 py-10 text-center text-xs text-zinc-400">
                  No skins found for "{skinQuery}".
                </p>
              ) : (
                catalog.map((item) => {
                  const isActive =
                    settings.selectedSkinHash === item.textureHash;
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
                          "Applying..."
                        ) : isActive ? (
                          <>
                            <Check className="h-3 w-3" /> Active
                          </>
                        ) : (
                          "Use skin"
                        )}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
