import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, X } from "lucide-react";
import laikaLogo from "../assets/laikaLogo.svg";
import { useLanguage } from "../i18n";

export function TitleBar() {
  const { tr } = useLanguage();
  const handleMinimize = () => {
    void getCurrentWindow().minimize();
  };

  const handleClose = () => {
    void getCurrentWindow().close();
  };

  return (
    <header
      data-tauri-drag-region
      className="flex h-10 shrink-0 items-center justify-between border-b border-white/10 bg-zinc-950/60 px-4 backdrop-blur-xl"
    >
      <div
        data-tauri-drag-region
        className="flex items-center gap-2 text-xs font-semibold tracking-wide text-zinc-300"
      >
        <span
          data-tauri-drag-region
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white p-0.5 shadow-sm ring-1 ring-white/40"
        >
          <img
            src={laikaLogo}
            alt="LaikaMC"
            data-tauri-drag-region
            className="h-full w-full object-contain"
          />
        </span>
        <span data-tauri-drag-region className="text-zinc-100">
          LaikaMC
        </span>
        <span
          data-tauri-drag-region
          className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[10px] text-zinc-400"
        >
          v0.1.0
        </span>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={handleMinimize}
          title={tr("titlebar.minimize")}
          className="flex h-7 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/10 hover:text-zinc-100"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleClose}
          title={tr("titlebar.close")}
          className="flex h-7 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-red-500/80 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
