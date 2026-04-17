"use client";

import type { PortfolioTab, PortfolioTabId } from "@/lib/mockData";

type PortfolioNavigationProps = {
  tabs: PortfolioTab[];
  activeTab: PortfolioTabId;
  onTabChange: (tabId: PortfolioTabId) => void;
};

export function PortfolioNavigation({ tabs, activeTab, onTabChange }: PortfolioNavigationProps) {
  return (
    <nav className="rounded-xl border border-[#262e35] bg-[#151d24] p-1">
      <ul className="flex flex-wrap gap-1">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <li key={tab.id}>
              <button
                type="button"
                disabled={!tab.enabled}
                onClick={() => onTabChange(tab.id)}
                className={`h-11 min-h-[44px] rounded-lg px-4 text-sm font-medium transition ${
                  isActive ? "bg-[#113528] text-[#24e394]" : "text-[#9aabba] hover:bg-[#1a242d] hover:text-white"
                } ${!tab.enabled ? "cursor-not-allowed opacity-45" : "cursor-pointer"}`}
              >
                {tab.label}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
