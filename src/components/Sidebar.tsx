import { Boxes, Compass, Home, Settings, Wifi } from "lucide-react";
import { t } from "../i18n";
import type { LauncherLanguage, NavTab } from "../types/launcher";

interface SidebarProps {
  activeTab: NavTab;
  language: LauncherLanguage;
  p2pActive?: boolean;
  onSelect: (tab: NavTab) => void;
}

const NAV_ITEMS: Array<{ id: NavTab; labelKey: string; icon: typeof Home }> = [
  { id: "home", labelKey: "nav.home", icon: Home },
  { id: "instances", labelKey: "nav.instances", icon: Boxes },
  { id: "modrinth", labelKey: "nav.explore", icon: Compass },
  { id: "lan", labelKey: "nav.lan", icon: Wifi },
  { id: "settings", labelKey: "nav.settings", icon: Settings },
];

export function Sidebar({
  activeTab,
  language,
  p2pActive = false,
  onSelect,
}: SidebarProps) {
  return (
    <aside className="flex w-52 shrink-0 flex-col border-r border-white/10 bg-zinc-950/50 backdrop-blur-2xl">
      <nav className="flex flex-1 flex-col gap-1.5 p-3">
        {NAV_ITEMS.map(({ id, labelKey, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-all ${
                isActive
                  ? "bg-emerald-500/90 text-zinc-950 shadow-lg shadow-emerald-500/20"
                  : "text-zinc-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="flex-1">{t(language, labelKey)}</span>
              {id === "lan" && p2pActive && (
                <span
                  className={`h-2 w-2 rounded-full ${
                    isActive ? "bg-zinc-950" : "bg-emerald-400 animate-pulse"
                  }`}
                />
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 px-4 py-3 text-[11px] text-zinc-400">
        LaikaMC · Launcher
      </div>
    </aside>
  );
}
