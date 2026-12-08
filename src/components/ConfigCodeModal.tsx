import { useState } from "react";
import { Check, Copy, Download, X } from "lucide-react";
import { tauriApi } from "../services/tauri";
import type { ConfigCodePayload, InstanceConfig } from "../types/launcher";

interface ConfigCodeModalProps {
  mode: "export" | "import";
  exportedCode?: string;
  onClose: () => void;
  onImported?: (instance: InstanceConfig) => void;
}

export function ConfigCodeModal({
  mode,
  exportedCode = "",
  onClose,
  onImported,
}: ConfigCodeModalProps) {
  const [copied, setCopied] = useState(false);
  const [rawCode, setRawCode] = useState("");
  const [instanceName, setInstanceName] = useState("Instancia Importada");
  const [preview, setPreview] = useState<ConfigCodePayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(exportedCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handlePreview = async () => {
    setError(null);
    setPreview(null);
    try {
      const data = await tauriApi.previewConfigCode(rawCode);
      setPreview(data);
    } catch (err) {
      setError(String(err));
    }
  };

  const handleImport = async () => {
    setError(null);
    setLoading(true);
    try {
      const created = await tauriApi.importConfigCode(rawCode, instanceName);
      onImported?.(created);
      onClose();
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md">
      <div className="glass-panel w-full max-w-lg rounded-2xl p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
          <h2 className="text-base font-bold text-white">
            {mode === "export"
              ? "Código de Configuración (CFG1)"
              : "Importar Código de Configuración"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {mode === "export" ? (
          <div className="space-y-4">
            <p className="text-xs text-zinc-300">
              Comparte este código para replicar la versión, loader, RAM y mods
              sin transferir archivos.
            </p>
            <textarea
              readOnly
              value={exportedCode}
              rows={5}
              className="w-full rounded-xl border border-white/10 bg-zinc-950/70 p-3 font-mono text-xs text-emerald-300 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copiar Código
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Pega un código CFG1_...
              </label>
              <textarea
                value={rawCode}
                onChange={(e) => setRawCode(e.target.value)}
                rows={4}
                placeholder="CFG1_..."
                className="w-full rounded-xl border border-white/10 bg-zinc-950/70 p-3 font-mono text-xs text-zinc-100 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handlePreview}
                className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-zinc-100 hover:border-emerald-400/60 hover:bg-white/10"
              >
                Validar y Previsualizar
              </button>
            </div>

            {preview && (
              <div className="space-y-3 border-t border-white/10 pt-4">
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="block text-zinc-400">Minecraft</span>
                    <span className="font-mono font-bold text-white">
                      {preview.mc}
                    </span>
                  </div>
                  <div>
                    <span className="block text-zinc-400">Loader</span>
                    <span className="font-mono font-bold text-white">
                      {preview.loader.type} {preview.loader.version ?? ""}
                    </span>
                  </div>
                  <div>
                    <span className="block text-zinc-400">Mods / RAM</span>
                    <span className="font-mono font-bold text-white">
                      {preview.mods.length} mods · {preview.jvm.maxRamMb}MB
                    </span>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    Nombre de la nueva instancia
                  </label>
                  <input
                    type="text"
                    value={instanceName}
                    onChange={(e) => setInstanceName(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-zinc-950/70 px-3 py-2 text-sm text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleImport}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  {loading
                    ? "Creando instancia y descargando mods..."
                    : "Confirmar e Instalar"}
                </button>
              </div>
            )}

            {error && (
              <p className="rounded-xl border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200">
                {error}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
