import { useState } from "react";
import { Check, Copy, Power, Users } from "lucide-react";
import { t } from "../i18n";
import type { LauncherLanguage, P2pStatus } from "../types/launcher";

interface LanActiveSessionCardProps {
  language: LauncherLanguage;
  status: P2pStatus;
  stopping: boolean;
  onStop: () => void;
}

export function LanActiveSessionCard({
  language,
  status,
  stopping,
  onStop,
}: LanActiveSessionCardProps) {
  const [copiedField, setCopiedField] = useState<null | "code" | "addr">(null);
  const localAddress = status.localPort ? `127.0.0.1:${status.localPort}` : null;

  const copyText = async (value: string, field: "code" | "addr") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section className="glass-panel space-y-4 rounded-2xl border border-emerald-400/35 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="relative flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-400" />
          </span>
          <div>
            <span className="inline-block rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              {status.mode === "hosting"
                ? t(language, "lan.activeHostBadge")
                : t(language, "lan.activeJoinBadge")}
            </span>
            <h3 className="mt-1 text-lg font-bold text-white">
              {status.worldName ?? "Minecraft LAN"}
            </h3>
          </div>
        </div>

        <button
          type="button"
          disabled={stopping}
          onClick={onStop}
          className="flex items-center gap-1.5 rounded-xl border border-red-400/40 bg-red-500/20 px-4 py-2 text-xs font-bold text-red-200 transition-colors hover:bg-red-500/30 disabled:opacity-50"
        >
          <Power className="h-3.5 w-3.5" />
          {status.mode === "hosting"
            ? t(language, "lan.stopRoom")
            : t(language, "lan.disconnect")}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-300">
        <span className="flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-1.5">
          <Users className="h-3.5 w-3.5 text-emerald-400" />
          {t(language, "lan.connectedPeers")}:{" "}
          <strong className="font-mono text-white">
            {status.connectedPeers}
          </strong>
        </span>
        {status.targetPort && (
          <span className="rounded-lg bg-white/5 px-3 py-1.5 font-mono">
            {t(language, "lan.port")}: {status.targetPort}
          </span>
        )}
        {status.relayUrl && (
          <span className="flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-1.5 font-mono text-[11px] text-zinc-300">
            {t(language, "lan.relayLabel")}: {status.relayUrl}
            {status.customRelay && (
              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                {t(language, "lan.relayCustomBadge")}
              </span>
            )}
          </span>
        )}
      </div>

      {status.mode === "hosting" && status.roomCode && (
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-zinc-300">
            {t(language, "lan.roomCode")}
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              readOnly
              value={status.roomCode}
              className="min-w-0 flex-1 rounded-xl border border-white/15 bg-zinc-950/75 px-3 py-2 font-mono text-xs text-emerald-200 select-all focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void copyText(status.roomCode!, "code")}
              className="flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
            >
              {copiedField === "code" ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  {t(language, "lan.copied")}
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  {t(language, "lan.copyCode")}
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {status.mode === "joined" && localAddress && (
        <div className="space-y-2.5">
          <p className="rounded-xl border border-emerald-500/30 bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-200">
            {t(language, "lan.autoLanHint")}
          </p>
          <div className="flex items-center gap-2">
            <div className="flex-1 rounded-xl border border-white/15 bg-zinc-950/75 px-3 py-2 text-xs">
              <span className="text-zinc-400">
                {t(language, "lan.localAddress")}:{" "}
              </span>
              <span className="font-mono font-bold text-white select-all">
                {localAddress}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void copyText(localAddress, "addr")}
              className="flex shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:border-emerald-400/60"
            >
              {copiedField === "addr" ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  {t(language, "lan.copied")}
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  {t(language, "lan.copyCode")}
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
