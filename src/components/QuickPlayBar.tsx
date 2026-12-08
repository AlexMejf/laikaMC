import { useState } from "react";
import { Play, Plus, Server, X } from "lucide-react";
import { useLanguage } from "../i18n";
import type { QuickPlayServer } from "../types/launcher";

interface QuickPlayBarProps {
  servers: QuickPlayServer[];
  disabled: boolean;
  onJoinServer: (address: string) => void;
  onAddServer: (name: string, address: string) => void;
  onRemoveServer: (id: string) => void;
}

export function QuickPlayBar({
  servers,
  disabled,
  onJoinServer,
  onAddServer,
  onRemoveServer,
}: QuickPlayBarProps) {
  const { tr } = useLanguage();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanAddr = address.trim();
    if (!cleanAddr) return;
    const cleanName = name.trim() || cleanAddr;
    onAddServer(cleanName, cleanAddr);
    setName("");
    setAddress("");
    setAdding(false);
  };

  return (
    <div className="glass-panel w-full max-w-md rounded-2xl p-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          <Server className="h-3.5 w-3.5 text-emerald-400" />
          {tr("home.quickPlay")}
        </span>
        <button
          type="button"
          onClick={() => setAdding((prev) => !prev)}
          className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 hover:border-emerald-400/50"
        >
          <Plus className="h-3 w-3" />
          {tr("home.addServer")}
        </button>
      </div>

      {adding && (
        <form onSubmit={handleSubmit} className="mb-2.5 grid grid-cols-1 gap-2 sm:grid-cols-12">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={tr("home.serverName")}
            className="rounded-lg border border-white/15 bg-zinc-950/75 px-2.5 py-1.5 text-xs text-white focus:border-emerald-400 focus:outline-none sm:col-span-4"
          />
          <input
            type="text"
            required
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder={tr("home.serverAddress")}
            className="rounded-lg border border-white/15 bg-zinc-950/75 px-2.5 py-1.5 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none sm:col-span-6"
          />
          <button
            type="submit"
            className="rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400 sm:col-span-2"
          >
            +
          </button>
        </form>
      )}

      {servers.length === 0 ? (
        <p className="text-[11px] text-zinc-400">{tr("home.noServers")}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {servers.map((srv) => (
            <div
              key={srv.id}
              className="group flex items-center overflow-hidden rounded-xl border border-white/10 bg-white/[0.04] transition-colors hover:border-emerald-400/50"
            >
              <button
                type="button"
                disabled={disabled}
                onClick={() => onJoinServer(srv.address)}
                title={srv.address}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-zinc-100 hover:bg-emerald-500/15 hover:text-emerald-200 disabled:opacity-45"
              >
                <Play className="h-3 w-3 fill-current text-emerald-400" />
                <span>{srv.name}</span>
              </button>
              <button
                type="button"
                onClick={() => onRemoveServer(srv.id)}
                className="border-l border-white/10 px-1.5 py-1.5 text-zinc-500 hover:bg-red-500/15 hover:text-red-300"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
