import { useEffect, useState } from "react";
import { Save, Settings, Shield, Sparkles, User, X } from "lucide-react";
import { useLanguage } from "../i18n";
import type { LauncherSettings } from "../types/launcher";
import { MicrosoftAuthPanel } from "./MicrosoftAuthPanel";
import { ProfileSettingsPanel } from "./ProfileSettingsPanel";
import { SkinAvatar } from "./SkinAvatar";
import { SkinCatalogPanel } from "./SkinCatalogPanel";

interface ProfileModalProps {
  settings: LauncherSettings;
  onSave: (updated: LauncherSettings) => Promise<void>;
  onSettingsReplaced: (updated: LauncherSettings) => void;
  onClose: () => void;
}

export function ProfileModal({
  settings,
  onSave,
  onSettingsReplaced,
  onClose,
}: ProfileModalProps) {
  const [tab, setTab] = useState<"profile" | "microsoft" | "catalog">(
    settings.offlineMode ? "profile" : "microsoft"
  );
  const [showSettings, setShowSettings] = useState(false);
  const [username, setUsername] = useState(settings.offlineUsername);
  const [offlineSkins, setOfflineSkins] = useState(
    settings.offlineSkinsEnabled
  );
  const { tr } = useLanguage();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isMsaActive = !settings.offlineMode && Boolean(settings.microsoftSession);
  const isUnauthenticated = !settings.offlineMode && !isMsaActive;
  const previewName = isMsaActive
    ? settings.microsoftSession?.username ?? "Player"
    : settings.offlineMode
    ? username.trim() || "Player"
    : tr("profile.notSignedIn");
  const activeKey = isMsaActive
    ? settings.selectedSkinHash || previewName
    : settings.selectedSkinHash || previewName;

  useEffect(() => {
    setUsername(settings.offlineUsername);
    setOfflineSkins(settings.offlineSkinsEnabled);
    if (!settings.offlineMode && tab === "profile") {
      setTab("microsoft");
    }
  }, [settings, tab]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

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

  const handleToggleOfflineMode = async (enabled: boolean) => {
    await onSave({
      ...settings,
      offlineMode: enabled,
    });
    if (enabled) {
      setTab("profile");
    } else if (tab === "profile") {
      setTab("microsoft");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md">
      <div className="glass-panel flex max-h-[85vh] w-full max-w-xl flex-col rounded-2xl p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
          <h2 className="text-base font-bold text-white">
            {tr("profile.title")}
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowSettings((prev) => !prev)}
              title={tr("profile.settingsTitle")}
              className={`rounded-lg p-1.5 transition-colors ${
                showSettings
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "text-zinc-400 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Settings className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {showSettings ? (
          <ProfileSettingsPanel
            settings={settings}
            onToggleOfflineMode={handleToggleOfflineMode}
            onSettingsReplaced={onSettingsReplaced}
            onBack={() => setShowSettings(false)}
          />
        ) : (
          <>
            <div className="mb-4 flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-emerald-400/40 bg-zinc-900/80 text-xl font-black text-emerald-300 shadow-lg shadow-emerald-500/15">
                <SkinAvatar
                  skinKey={activeKey}
                  fallbackLabel={previewName}
                  size={96}
                  unauthenticated={isUnauthenticated}
                />
              </div>
              <div className="min-w-0">
                <p className="truncate text-base font-bold text-white">
                  {previewName}
                </p>
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-emerald-300">
                  <Shield className="h-3 w-3" />
                  {isMsaActive
                    ? tr("profile.officialAccount")
                    : isUnauthenticated
                    ? tr("profile.signInPrompt")
                    : settings.selectedSkinHash
                    ? tr("profile.customSkinBadge")
                    : tr("profile.offlineBadge")}
                </span>
              </div>
            </div>

            <div
              className={`mb-4 grid gap-1.5 rounded-xl bg-zinc-950/60 p-1 ${
                settings.offlineMode ? "grid-cols-3" : "grid-cols-2"
              }`}
            >
              {settings.offlineMode && (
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
              )}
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
            ) : tab === "profile" && settings.offlineMode ? (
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
                      {tr("profile.autoOfflineSkins")}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-zinc-400">
                      {tr("profile.autoOfflineSkinsDesc")}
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
              <SkinCatalogPanel
                settings={settings}
                onSettingsReplaced={onSettingsReplaced}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
