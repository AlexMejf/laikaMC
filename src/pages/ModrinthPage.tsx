import { ModrinthBrowser } from "../components/ModrinthBrowser";
import type { InstanceConfig } from "../types/launcher";

interface ModrinthPageProps {
  activeInstance: InstanceConfig | null;
  onModInstalled: () => void;
}

export function ModrinthPage({
  activeInstance,
  onModInstalled,
}: ModrinthPageProps) {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <header className="flex items-center justify-between pb-1">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">
            Explorar
          </h2>
          <p className="mt-1 text-sm text-zinc-300">
            Instala mods, plugins, shaders y resourcepacks con resolución
            automática de dependencias.
          </p>
        </div>
        {activeInstance && (
          <div className="glass-panel rounded-xl px-3.5 py-2 text-right font-mono text-xs">
            <span className="block text-zinc-400">Instalando en:</span>
            <span className="font-bold text-emerald-300">
              {activeInstance.name} ({activeInstance.mcVersion} ·{" "}
              {activeInstance.loaderType})
            </span>
          </div>
        )}
      </header>

      <ModrinthBrowser
        activeInstance={activeInstance}
        onModInstalled={onModInstalled}
      />
    </div>
  );
}
