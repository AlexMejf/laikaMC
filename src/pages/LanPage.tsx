import { useEffect, useState } from "react";
import { Link2, Radio, RefreshCw, Wifi } from "lucide-react";
import { LanActiveSessionCard } from "../components/LanActiveSessionCard";
import { t } from "../i18n";
import { tauriApi } from "../services/tauri";
import type {
  DetectedLanWorld,
  LauncherLanguage,
  P2pStatus,
} from "../types/launcher";

interface LanPageProps {
  language: LauncherLanguage;
  status: P2pStatus;
  onStatusChange: (next: P2pStatus) => void;
}

export function LanPage({ language, status, onStatusChange }: LanPageProps) {
  const [detected, setDetected] = useState<DetectedLanWorld[]>([]);
  const [scanning, setScanning] = useState(false);
  const [worldName, setWorldName] = useState("");
  const [manualPort, setManualPort] = useState("25565");
  const [roomCodeInput, setRoomCodeInput] = useState("");
  const [busyAction, setBusyAction] = useState<
    null | "host" | "join" | "stop"
  >(null);
  const [error, setError] = useState<string | null>(null);

  const handleScan = async () => {
    setScanning(true);
    setError(null);
    try {
      const worlds = await tauriApi.scanLanWorlds();
      setDetected(worlds);
    } catch (err) {
      setError(String(err));
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    if (status.mode === "idle") {
      void handleScan();
    }
  }, [status.mode]);

  const handleStartHost = async (name: string, portNum: number) => {
    setError(null);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      setError("Invalid port (1–65535)");
      return;
    }
    setBusyAction("host");
    try {
      const next = await tauriApi.startP2pHost(name, portNum);
      onStatusChange(next);
    } catch (err) {
      setError(String(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = roomCodeInput.trim();
    if (!trimmed) return;
    setError(null);
    setBusyAction("join");
    try {
      const next = await tauriApi.joinP2pRoom(trimmed);
      onStatusChange(next);
      setRoomCodeInput("");
    } catch (err) {
      setError(String(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleStop = async () => {
    setError(null);
    setBusyAction("stop");
    try {
      const next = await tauriApi.stopP2pSession();
      onStatusChange(next);
    } catch (err) {
      setError(String(err));
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5">
      <header className="pb-1">
        <div className="flex items-center gap-2.5">
          <Wifi className="h-6 w-6 text-emerald-400" />
          <h2 className="text-2xl font-bold tracking-tight text-white">
            {t(language, "lan.title")}
          </h2>
        </div>
        <p className="mt-1 text-sm text-zinc-300">
          {t(language, "lan.subtitle")}
        </p>
      </header>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {status.mode !== "idle" && (
        <LanActiveSessionCard
          language={language}
          status={status}
          stopping={busyAction === "stop"}
          onStop={() => void handleStop()}
        />
      )}

      {status.mode === "idle" && (
        <div className="grid gap-5 md:grid-cols-2">
          <section className="glass-panel flex flex-col gap-4 rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-bold text-white">
                  {t(language, "lan.hostTitle")}
                </h3>
              </div>
              <button
                type="button"
                disabled={scanning}
                onClick={() => void handleScan()}
                className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:border-emerald-400/60 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${scanning ? "animate-spin" : ""}`}
                />
                {scanning
                  ? t(language, "lan.scanning")
                  : t(language, "lan.scanWorlds")}
              </button>
            </div>

            <p className="text-xs text-zinc-400">
              {t(language, "lan.hostDesc")}
            </p>

            {detected.length > 0 ? (
              <div className="divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10 bg-zinc-950/60">
                {detected.map((world) => (
                  <div
                    key={world.port}
                    className="flex items-center justify-between gap-2 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">
                        {world.motd}
                      </p>
                      <p className="font-mono text-[11px] text-zinc-400">
                        LAN :{world.port}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        void handleStartHost(world.motd, world.port)
                      }
                      className="shrink-0 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                    >
                      {t(language, "lan.share")}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-white/10 bg-zinc-950/40 p-3 text-xs text-zinc-400">
                {t(language, "lan.noWorldsFound")}
              </p>
            )}

            <div className="space-y-3 border-t border-white/10 pt-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                {t(language, "lan.manualTitle")}
              </p>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={worldName}
                  onChange={(e) => setWorldName(e.target.value)}
                  placeholder={t(language, "lan.worldNamePlaceholder")}
                  className="col-span-2 rounded-xl border border-white/15 bg-zinc-950/70 px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
                />
                <input
                  type="number"
                  min={1}
                  max={65535}
                  value={manualPort}
                  onChange={(e) => setManualPort(e.target.value)}
                  placeholder="25565"
                  className="rounded-xl border border-white/15 bg-zinc-950/70 px-3 py-2 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  void handleStartHost(worldName, Number(manualPort))
                }
                className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50"
              >
                {busyAction === "host"
                  ? t(language, "lan.starting")
                  : t(language, "lan.startHosting")}
              </button>
            </div>
          </section>

          <section className="glass-panel flex flex-col gap-4 rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-white">
                {t(language, "lan.joinTitle")}
              </h3>
            </div>

            <p className="text-xs text-zinc-400">
              {t(language, "lan.joinDesc")}
            </p>

            <form
              onSubmit={(e) => void handleJoin(e)}
              className="flex flex-1 flex-col justify-between gap-3"
            >
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  {t(language, "lan.roomCode")}
                </label>
                <textarea
                  rows={4}
                  value={roomCodeInput}
                  onChange={(e) => setRoomCodeInput(e.target.value)}
                  placeholder={t(language, "lan.roomCodePlaceholder")}
                  className="w-full resize-none rounded-xl border border-white/15 bg-zinc-950/70 p-3 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={busyAction !== null || !roomCodeInput.trim()}
                className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50"
              >
                {busyAction === "join"
                  ? t(language, "lan.joining")
                  : t(language, "lan.joinRoom")}
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
