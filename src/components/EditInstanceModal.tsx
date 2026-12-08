import { useEffect, useState } from "react";
import {
  Copy,
  FolderOpen,
  Globe2,
  Save,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useLanguage } from "../i18n";
import { tauriApi } from "../services/tauri";
import type {
  InstanceConfig,
  ScreenshotEntry,
  WorldEntry,
} from "../types/launcher";
import { InstanceFilesTab } from "./InstanceFilesTab";

interface EditInstanceModalProps {
  instance: InstanceConfig;
  onClose: () => void;
  onUpdated: (updated: InstanceConfig) => Promise<void>;
  onDuplicated: (created: InstanceConfig) => Promise<void>;
}

export function EditInstanceModal({
  instance,
  onClose,
  onUpdated,
  onDuplicated,
}: EditInstanceModalProps) {
  const [tab, setTab] = useState<"general" | "files">("general");
  const [name, setName] = useState(instance.name);
  const [overrideRam, setOverrideRam] = useState(Boolean(instance.overrideRam));
  const [minRamMb, setMinRamMb] = useState(instance.minRamMb || 1024);
  const [maxRamMb, setMaxRamMb] = useState(instance.maxRamMb || 4096);
  const [jvmArgs, setJvmArgs] = useState(instance.jvmArgs ?? "");
  const [fullscreen, setFullscreen] = useState(Boolean(instance.fullscreen));
  const [windowWidth, setWindowWidth] = useState(
    instance.windowWidth ? String(instance.windowWidth) : ""
  );
  const [windowHeight, setWindowHeight] = useState(
    instance.windowHeight ? String(instance.windowHeight) : ""
  );

  const [worlds, setWorlds] = useState<WorldEntry[]>([]);
  const [screenshots, setScreenshots] = useState<ScreenshotEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [backingUp, setBackingUp] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { tr } = useLanguage();

  useEffect(() => {
    if (tab !== "files") return;
    void Promise.all([
      tauriApi.listInstanceWorlds(instance.id),
      tauriApi.listInstanceScreenshots(instance.id),
    ])
      .then(([w, s]) => {
        setWorlds(w);
        setScreenshots(s);
      })
      .catch((err) => setError(String(err)));
  }, [tab, instance.id]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const w = Number(windowWidth);
      const h = Number(windowHeight);
      const updated = await tauriApi.updateInstance({
        instanceId: instance.id,
        name: name.trim(),
        minRamMb,
        maxRamMb,
        overrideRam,
        jvmArgs: jvmArgs.trim() || null,
        windowWidth: !fullscreen && w >= 320 ? w : null,
        windowHeight: !fullscreen && h >= 240 ? h : null,
        fullscreen,
      });
      await onUpdated(updated);
      onClose();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicate = async () => {
    setBusy(true);
    setError(null);
    try {
      const copy = await tauriApi.duplicateInstance(instance.id);
      await onDuplicated(copy);
      onClose();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleBackupWorld = async (worldName: string) => {
    setBackingUp(worldName);
    setError(null);
    setStatusMsg(null);
    try {
      const zipName = await tauriApi.backupInstanceWorld(
        instance.id,
        worldName
      );
      setStatusMsg(`Backup saved to backups/${zipName}`);
    } catch (err) {
      setError(String(err));
    } finally {
      setBackingUp(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md">
      <div className="glass-panel flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/15 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-white">
              {instance.name}
            </h3>
            <p className="font-mono text-[11px] text-zinc-400">
              MC {instance.mcVersion} · {instance.loaderType.toUpperCase()}
              {instance.loaderVersion ? ` ${instance.loaderVersion}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-5 py-2.5">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setTab("general")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                tab === "general"
                  ? "bg-emerald-500 text-zinc-950"
                  : "bg-white/5 text-zinc-300 hover:bg-white/10"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {tr("edit.general")}
            </button>
            <button
              type="button"
              onClick={() => setTab("files")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                tab === "files"
                  ? "bg-emerald-500 text-zinc-950"
                  : "bg-white/5 text-zinc-300 hover:bg-white/10"
              }`}
            >
              <Globe2 className="h-3.5 w-3.5" />
              {tr("edit.files")}
            </button>
          </div>

          <button
            type="button"
            onClick={() => void tauriApi.openInstanceFolder(instance.id, null)}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-emerald-400/60"
          >
            <FolderOpen className="h-3.5 w-3.5 text-emerald-400" />
            {tr("edit.openFolder")}
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {error && (
            <p className="mb-3 rounded-xl border border-red-500/40 bg-red-950/60 p-2.5 text-xs text-red-200">
              {error}
            </p>
          )}
          {statusMsg && (
            <p className="mb-3 rounded-xl border border-emerald-500/40 bg-emerald-950/60 p-2.5 text-xs text-emerald-200">
              {statusMsg}
            </p>
          )}

          {tab === "general" ? (
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  {tr("edit.instanceName")}
                </label>
                <input
                  type="text"
                  required
                  maxLength={64}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-zinc-950/70 px-3 py-2 text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>

              {instance.loaderType !== "horizon" && (
                <>
                  <label className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
                    <div>
                      <span className="block text-xs font-semibold text-white">
                        {tr("edit.customRam")}
                      </span>
                      <span className="text-[11px] text-zinc-400">
                        {tr("edit.customRamDesc")}
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={overrideRam}
                      onChange={(e) => setOverrideRam(e.target.checked)}
                      className="h-4 w-4 accent-emerald-500"
                    />
                  </label>

                  {overrideRam && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs text-zinc-300">
                          {tr("edit.minRam")}
                        </label>
                        <input
                          type="number"
                          min={512}
                          max={65536}
                          step={256}
                          value={minRamMb}
                          onChange={(e) => setMinRamMb(Number(e.target.value))}
                          className="w-full rounded-xl border border-white/15 bg-zinc-950/70 px-3 py-2 font-mono text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-zinc-300">
                          {tr("edit.maxRam")}
                        </label>
                        <input
                          type="number"
                          min={512}
                          max={65536}
                          step={256}
                          value={maxRamMb}
                          onChange={(e) => setMaxRamMb(Number(e.target.value))}
                          className="w-full rounded-xl border border-white/15 bg-zinc-950/70 px-3 py-2 font-mono text-xs text-white"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-300">
                      {tr("edit.jvmArgs")}
                    </label>
                    <input
                      type="text"
                      value={jvmArgs}
                      onChange={(e) => setJvmArgs(e.target.value)}
                      placeholder="e.g. -XX:+UseG1GC -XX:MaxGCPauseMillis=50"
                      className="w-full rounded-xl border border-white/15 bg-zinc-950/70 px-3 py-2 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                    <label className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white">
                        {tr("edit.fullscreen")}
                      </span>
                      <input
                        type="checkbox"
                        checked={fullscreen}
                        onChange={(e) => setFullscreen(e.target.checked)}
                        className="h-4 w-4 accent-emerald-500"
                      />
                    </label>
                    {!fullscreen && (
                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <input
                          type="number"
                          min={320}
                          placeholder={tr("edit.widthPlaceholder")}
                          value={windowWidth}
                          onChange={(e) => setWindowWidth(e.target.value)}
                          className="rounded-xl border border-white/15 bg-zinc-950/70 px-3 py-1.5 font-mono text-xs text-white"
                        />
                        <input
                          type="number"
                          min={240}
                          placeholder={tr("edit.heightPlaceholder")}
                          value={windowHeight}
                          onChange={(e) => setWindowHeight(e.target.value)}
                          className="rounded-xl border border-white/15 bg-zinc-950/70 px-3 py-1.5 font-mono text-xs text-white"
                        />
                      </div>
                    )}
                  </div>
                </>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDuplicate()}
                  className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-emerald-400/60 disabled:opacity-40"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {tr("edit.duplicate")}
                </button>
                <button
                  type="submit"
                  disabled={busy || !name.trim()}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-40"
                >
                  <Save className="h-3.5 w-3.5" />
                  {tr("edit.saveChanges")}
                </button>
              </div>
            </form>
          ) : (
            <InstanceFilesTab
              instanceId={instance.id}
              worlds={worlds}
              screenshots={screenshots}
              backingUp={backingUp}
              onBackupWorld={(w) => void handleBackupWorld(w)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
