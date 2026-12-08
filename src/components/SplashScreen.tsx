import bgWallpaper from "../assets/bg.webp";
import laikaLogo from "../assets/laikaLogo.svg";

interface SplashScreenProps {
  exiting: boolean;
}

export function SplashScreen({ exiting }: SplashScreenProps) {
  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-zinc-950 transition-all duration-500 ease-out ${
        exiting ? "pointer-events-none scale-[1.03] opacity-0" : "scale-100 opacity-100"
      }`}
    >
      <div
        className="pointer-events-none absolute inset-0 scale-[1.03] bg-cover bg-center blur-[2px] brightness-[0.72]"
        style={{ backgroundImage: `url(${bgWallpaper})` }}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-zinc-950/35 via-zinc-950/20 to-zinc-950/70" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.16),transparent_60%)]" />

      <div className="animate-splash-pop relative z-10 flex flex-col items-center gap-5 px-6">
        <div className="flex h-20 w-20 items-center justify-center rounded-[22px] bg-white p-2 shadow-2xl shadow-black/50 ring-1 ring-white/80">
          <img
            src={laikaLogo}
            alt="LaikaMC"
            className="h-full w-full object-contain"
          />
        </div>

        <div className="flex flex-col items-center rounded-3xl border border-white/15 bg-white/[0.06] px-10 py-5 shadow-2xl shadow-black/40 backdrop-blur-xl">
          <h1 className="glass-wordmark select-none text-5xl font-black tracking-[0.22em] sm:text-6xl">
            LAIKAMC
          </h1>
          <span className="mt-2 font-mono text-[11px] font-semibold uppercase tracking-[0.32em] text-white/75">
            by AexStudio
          </span>
        </div>

        <div className="mt-1 h-1 w-48 overflow-hidden rounded-full border border-white/10 bg-white/10 backdrop-blur-md">
          <div className="animate-splash-bar h-full w-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-300 to-emerald-400 shadow-[0_0_14px_rgba(52,211,153,0.8)]" />
        </div>
      </div>
    </div>
  );
}
