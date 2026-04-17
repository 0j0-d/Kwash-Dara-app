import { Activity, Coins, Globe, Home, Layers3, ListTree, Settings, Wallet } from "lucide-react";

export type SidebarSection = "home" | "portfolio" | "nft" | "activity" | "settings";

const navItems: Array<{
  key: SidebarSection | "tokens" | "chains";
  label: string;
  icon: typeof Home;
}> = [
  { key: "home", label: "Home", icon: Home },
  { key: "tokens", label: "Tokens", icon: Coins },
  { key: "chains", label: "Chains", icon: Globe },
  { key: "portfolio", label: "Portfolio", icon: Wallet },
  { key: "nft", label: "NFT", icon: Layers3 },
];

type SidebarProps = {
  activeSection?: SidebarSection;
  onSelectSection?: (section: SidebarSection) => void;
};

export function Sidebar({ activeSection = "portfolio", onSelectSection }: SidebarProps) {
  return (
    <aside className="fixed left-0 top-0 flex h-screen w-64 flex-col border-r border-[#262e35] bg-[#151d24] text-sm text-gray-400">
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-[#262e35] px-5">
        <div className="h-8 w-8 rounded-md bg-gradient-to-br from-[#24e394] to-[#2f6cff]" />
        <p className="text-sm font-semibold text-white">Portfolio</p>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => {
              if (item.key === "home" || item.key === "portfolio" || item.key === "nft") {
                onSelectSection?.(item.key);
              }
            }}
            className={`flex w-full items-center gap-3 rounded-lg p-3 text-left transition hover:bg-white/5 hover:text-white ${
              item.key === activeSection ? "bg-[#1e2832] text-[#24e394]" : "text-[#a7b4c2]"
            }`}
          >
            <item.icon className="h-4 w-4 shrink-0" />
            {item.label}
          </button>
        ))}
      </nav>

      <div className="shrink-0 space-y-1 border-t border-[#262e35] px-3 py-4">
        <button
          type="button"
          className="flex w-full items-center gap-3 rounded-lg p-3 text-left text-[#a7b4c2] transition hover:bg-white/5 hover:text-white"
        >
          <ListTree className="h-4 w-4 shrink-0" />
          Watchlists
        </button>
        <button
          type="button"
          onClick={() => onSelectSection?.("activity")}
          className={`flex w-full items-center gap-3 rounded-lg p-3 text-left transition hover:bg-white/5 hover:text-white ${
            activeSection === "activity" ? "bg-[#1e2832] text-[#24e394]" : "text-[#a7b4c2]"
          }`}
        >
          <Activity className="h-4 w-4 shrink-0" />
          Chain activity
        </button>
        <button
          type="button"
          onClick={() => onSelectSection?.("settings")}
          className={`flex w-full items-center gap-3 rounded-lg p-3 text-left transition hover:bg-white/5 hover:text-white ${
            activeSection === "settings" ? "bg-[#1e2832] text-[#24e394]" : "text-[#a7b4c2]"
          }`}
        >
          <Settings className="h-4 w-4 shrink-0" />
          Settings
        </button>
      </div>
    </aside>
  );
}
