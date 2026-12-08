import { useState } from "react";
import { ExternalLink, Loader2, LogOut } from "lucide-react";
import { tauriApi } from "../services/tauri";
import type { LauncherSettings } from "../types/launcher";

interface MicrosoftAuthPanelProps {
  settings: LauncherSettings;
  onSettingsReplaced: (updated: LauncherSettings) => void;
  onDone: () => void;
}

export function MicrosoftAuthPanel({
  settings,
  onSettingsReplaced,
  onDone,
}: MicrosoftAuthPanelProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleBrowserLogin = async () => {
    setError(null);
    setBusy(true);
    try {
      const updated = await tauriApi.msaBrowserLogin(null);
      onSettingsReplaced(updated);
      onDone();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setError(null);
    setBusy(true);
    try {
      const updated = await tauriApi.msaLogout();
      onSettingsReplaced(updated);
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  if (settings.microsoftSession && !settings.offlineMode) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/35 p-4 text-xs text-emerald-100">
          <p className="font-bold text-white">
            Conectado con Microsoft: {settings.microsoftSession.username}
          </p>
          <p className="mt-1 font-mono text-[11px] text-emerald-300/90">
            UUID: {settings.microsoftSession.uuid}
          </p>
          <p className="mt-2 text-zinc-300">
            Tus tokens se renuevan automáticamente al lanzar Minecraft y puedes
            entrar a servidores oficiales/premium con tu skin oficial.
          </p>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleLogout()}
            className="flex items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-2 text-xs font-bold text-red-200 hover:bg-red-900/60"
          >
            <LogOut className="h-3.5 w-3.5" />
            Cerrar sesión Microsoft
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-xs leading-relaxed text-zinc-300">
        Se abrirá el inicio de sesión oficial de <strong>Microsoft</strong> en
        tu navegador y al confirmar regresarás automáticamente a{" "}
        <strong>LaikaMC</strong>.
      </p>

      <button
        type="button"
        disabled={busy}
        onClick={() => void handleBrowserLogin()}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50"
      >
        {busy ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Esperando confirmación en tu navegador...
          </>
        ) : (
          <>
            <ExternalLink className="h-4 w-4" />
            Iniciar sesión con Microsoft
          </>
        )}
      </button>

      {error && (
        <p className="break-words rounded-xl border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200">
          {error}
        </p>
      )}
    </div>
  );
}
