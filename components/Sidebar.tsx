import Link from "next/link";
import {
  BarChart3,
  Bookmark,
  Coins,
  Gem,
  Home,
  Image as ImageIcon,
  Layers,
  Network,
  Settings,
  Sparkles,
} from "lucide-react";

export type SidebarSection = "home" | "portfolio" | "nft" | "defi" | "earn" | "settings";

const navItems: Array<{
  key: SidebarSection | "tokens" | "chains";
  label: string;
  icon: typeof Home;
  href?: string;
}> = [
  { key: "home", label: "Home", icon: Home },
  { key: "tokens", label: "Tokens", icon: Coins },
  { key: "chains", label: "Chains", icon: Network },
  { key: "portfolio", label: "Portfolio", icon: BarChart3 },
  { key: "nft", label: "NFT", icon: ImageIcon },
  { key: "defi", label: "DeFi Positions", icon: Layers },
  { key: "earn", label: "Earn More", icon: Gem, href: "/earn" },
];

type SidebarProps = {
  activeSection?: SidebarSection;
  onSelectSection?: (section: SidebarSection) => void;
};

const navButtonBase =
  "flex w-full min-h-[40px] items-center gap-3 rounded-xl px-3 py-2 text-left text-xs font-medium transition";
const navButtonIdle = "text-[#a7b4c2] hover:bg-white/5 hover:text-white";
const navButtonActive = "bg-[#1a2840] text-[#38e6b0] ring-1 ring-[#6f7dff]/30";

export function Sidebar({ activeSection = "portfolio", onSelectSection }: SidebarProps) {
  return (
    <aside className="fixed left-0 top-0 flex h-screen w-52 flex-col border-r border-[#273248] bg-[#0c1422] text-sm text-gray-400">
      <Link
        href="/"
        className="flex h-14 shrink-0 items-center gap-3 border-b border-[#273248] px-4 outline-offset-2 transition hover:bg-white/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#6f7dff]/50"
        aria-label="Dumore — Home"
      >
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#6f7dff] to-[#38e6b0] shadow-[0_0_0_1px_rgba(111,125,255,0.25)]">
          <Sparkles className="h-4 w-4 text-[#0f1728]" />
        </div>
        <p className="text-sm font-semibold tracking-tight text-white">Dumore</p>
      </Link>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
        {navItems.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => {
              if (item.href) {
                window.location.href = item.href;
                return;
              }
              if (
                item.key === "home" ||
                item.key === "portfolio" ||
                item.key === "nft" ||
                item.key === "defi" ||
                item.key === "earn"
              ) {
                onSelectSection?.(item.key);
              }
            }}
            className={`${navButtonBase} ${
              item.key === activeSection ? navButtonActive : navButtonIdle
            }`}
          >
            <item.icon className="h-4 w-4 shrink-0 opacity-90" />
            {item.label}
          </button>
        ))}
      </nav>

      <div className="shrink-0 border-t border-[#273248] px-3 pb-4 pt-3">
        <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#6e7e95]">
          Workspace
        </p>
        <div className="space-y-1 rounded-2xl border border-[#273248] bg-[#0a1220]/90 p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
          <button
            type="button"
            className={`${navButtonBase} ${navButtonIdle}`}
            title="Watchlists"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#121c2d] ring-1 ring-[#273248]">
              <Bookmark className="h-4 w-4 text-[#6f7dff]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] text-white">Watchlists</span>
              <span className="mt-0.5 block text-[10px] font-normal leading-tight text-[#6e7e95]">
                Saved views & alerts
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => onSelectSection?.("settings")}
            className={`${navButtonBase} ${
              activeSection === "settings" ? navButtonActive : navButtonIdle
            }`}
            title="Settings"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#121c2d] ring-1 ring-[#273248]">
              <Settings className="h-4 w-4 text-[#91a0b8]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] text-white">Settings</span>
              <span className="mt-0.5 block text-[10px] font-normal leading-tight text-[#6e7e95]">
                Wallets & currency
              </span>
            </span>
          </button>
        </div>
      </div>
    </aside>
  );
}
