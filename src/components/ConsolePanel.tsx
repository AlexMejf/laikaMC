import { useState } from "react";
import { Check, Copy, ExternalLink, Terminal, UploadCloud } from "lucide-react";
import { t } from "../i18n";
import { tauriApi } from "../services/tauri";
import type { LauncherLanguage } from "../types/launcher";

interface ConsolePanelProps {
  language: LauncherLanguage;
  logs: string[];
  showLogs: boolean;
  onToggleShow: () => void;
  onClear: () => void;
}

function classifyLogLine(line: string): string {
  const lower = line.toLowerCase();
  if (
    lower.includes("[stderr]") ||
    lower.includes("error") ||
    lower.includes("exception") ||
    lower.includes("fatal") ||
    lower.includes("crash")
  ) {
    return "text-red-300 bg-red-500/10 px-1 rounded";
  }
  if (lower.includes("warn")) {
    return "text-amber-300";
  }
  return "text-zinc-300";
}

export function ConsolePanel({
  language,
  logs,
  showLogs,
  onToggleShow,
  onClear,
}: ConsolePanelProps) {
  const [copied, setCopied] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(logs.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleUploadMclogs = async () => {
    setUploading(true);
    setUploadErr(null);
    try {
      const url = await tauriApi.uploadCrashLog(logs.join("\n"));
      setUploadedUrl(url);
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        // ignore clipboard errors
      }
    } catch (err) {
      setUploadErr(String(err));
    } finally {
      setUploading(false);
    }
  };

  return (
    <section className="glass-subtle w-full max-w-xl overflow-hidden rounded-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2">
        <button
          type="button"
          onClick={onToggleShow}
          className="flex items-center gap-2 text-xs font-semibold text-zinc-200 hover:text-white"
        >
          <Terminal className="h-3.5 w-3.5 text-emerald-400" />
          {showLogs
            ? t(language, "home.hideConsole")
            : `${t(language, "home.showConsole")} (${logs.length})`}
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-zinc-300 hover:text-white"
          >
            {copied ? (
              <Check className="h-3 w-3 text-emerald-400" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            {copied ? t(language, "home.copied") : t(language, "home.copy")}
          </button>

          <button
            type="button"
            disabled={uploading}
            onClick={() => void handleUploadMclogs()}
            className="flex items-center gap-1 rounded-md border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
          >
            <UploadCloud className="h-3 w-3" />
            {uploading ? t(language, "home.uploading") : "mclo.gs"}
          </button>

          <button
            type="button"
            onClick={onClear}
            className="text-xs text-zinc-400 hover:text-white"
          >
            {t(language, "home.clear")}
          </button>
        </div>
      </div>

      {uploadedUrl && (
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-emerald-950/50 px-4 py-1.5 text-[11px] text-emerald-200">
          <span className="truncate">
            {t(language, "home.logUploaded")} {uploadedUrl}
          </span>
          <a
            href={uploadedUrl}
            target="_blank"
            rel="noreferrer"
            className="flex shrink-0 items-center gap-1 font-bold text-emerald-300 hover:underline"
          >
            {t(language, "home.open")}
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      )}

      {uploadErr && (
        <div className="border-b border-white/10 bg-red-950/60 px-4 py-1.5 text-[11px] text-red-200">
          {uploadErr}
        </div>
      )}

      {showLogs && (
        <div className="max-h-52 space-y-0.5 overflow-auto bg-zinc-950/75 p-3 font-mono text-[11px] leading-relaxed">
          {logs.map((line, idx) => (
            <div key={idx} className={`break-all ${classifyLogLine(line)}`}>
              {line}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
