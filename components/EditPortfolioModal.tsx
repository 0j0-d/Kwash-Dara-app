"use client";

import { useEffect, useReducer } from "react";
import { X } from "lucide-react";

import type { StoredPortfolio } from "@/lib/portfolioStorage";
import { classifyWalletAddress } from "@/services/portfolioService";

const MAX_WALLETS = 10;

type EditPortfolioModalProps = {
  open: boolean;
  onClose: () => void;
  initial: StoredPortfolio;
  onSave: (next: StoredPortfolio) => void;
};

function kindLabel(kind: ReturnType<typeof classifyWalletAddress>): string {
  if (kind === "evm") return "EVM";
  if (kind === "solana") return "Solana";
  if (kind === "bitcoin") return "Bitcoin";
  if (kind === "sui") return "Sui";
  return "Other";
}

export function EditPortfolioModal({ open, onClose, initial, onSave }: EditPortfolioModalProps) {
  type ModalState = {
    name: string;
    wallets: string[];
    draft: string;
    hint: string | null;
  };
  type ModalAction =
    | { type: "reset"; payload: StoredPortfolio }
    | { type: "setName"; payload: string }
    | { type: "setDraft"; payload: string }
    | { type: "setHint"; payload: string | null }
    | { type: "addWallet"; payload: string }
    | { type: "removeWalletAt"; payload: number };

  const [state, dispatch] = useReducer(
    (s: ModalState, action: ModalAction): ModalState => {
      switch (action.type) {
        case "reset":
          return {
            name: action.payload.name,
            wallets: action.payload.wallets,
            draft: "",
            hint: null,
          };
        case "setName":
          return { ...s, name: action.payload };
        case "setDraft":
          return { ...s, draft: action.payload };
        case "setHint":
          return { ...s, hint: action.payload };
        case "addWallet":
          return { ...s, wallets: [...s.wallets, action.payload], draft: "", hint: null };
        case "removeWalletAt":
          return {
            ...s,
            wallets: s.wallets.filter((_, i) => i !== action.payload),
            hint: null,
          };
        default:
          return s;
      }
    },
    {
      name: initial.name,
      wallets: initial.wallets,
      draft: "",
      hint: null,
    }
  );
  const { name, wallets, draft, hint } = state;

  useEffect(() => {
    if (open) {
      dispatch({ type: "reset", payload: initial });
    }
  }, [open, initial]);

  if (!open) return null;

  const addWallet = () => {
    const t = draft.trim();
    if (!t) {
      dispatch({ type: "setHint", payload: "Enter an address." });
      return;
    }
    if (wallets.length >= MAX_WALLETS) {
      dispatch({ type: "setHint", payload: `You can add up to ${MAX_WALLETS} wallets.` });
      return;
    }
    const exists = wallets.some((w) => w.toLowerCase() === t.toLowerCase());
    if (exists) {
      dispatch({ type: "setHint", payload: "That address is already in the list." });
      return;
    }
    dispatch({ type: "addWallet", payload: t });
  };

  const removeAt = (index: number) => {
    dispatch({ type: "removeWalletAt", payload: index });
  };

  const handleSave = () => {
    const trimmedName = name.trim() || "My Portfolio";
    if (wallets.length === 0) {
      dispatch({ type: "setHint", payload: "Add at least one wallet." });
      return;
    }
    onSave({
      version: 1,
      name: trimmedName,
      wallets: wallets.map((w) => w.trim()).filter(Boolean),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-portfolio-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#273248] bg-[#121c2d] shadow-xl">
        <div className="flex items-center justify-between border-b border-[#273248] px-5 py-4">
          <h2 id="edit-portfolio-title" className="text-lg font-semibold text-white">
            Edit your portfolio
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#9aabba] hover:bg-[#1a2840] hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 px-5 py-4">
          <div>
            <label className="mb-1.5 block text-sm text-[#9aabba]" htmlFor="portfolio-name">
              Portfolio name
            </label>
            <input
              id="portfolio-name"
              value={name}
              onChange={(e) => dispatch({ type: "setName", payload: e.target.value })}
              className="h-11 w-full rounded-lg border border-[#273248] bg-[#0f1728] px-3 text-sm text-white outline-none focus:border-[#38e6b0]"
            />
          </div>

          <div>
            <p className="text-sm font-medium text-white">Add wallets</p>
            <p className="mt-1 text-xs leading-relaxed text-[#8a9aaa]">
              EVM, Solana, Bitcoin, and Sui wallets are aggregated into one live portfolio total.
              Unsupported formats are still saved but skipped from valuation.
            </p>
            <ul className="mt-3 max-h-48 space-y-2 overflow-y-auto">
              {wallets.map((w, i) => (
                <li
                  key={`${w}-${i}`}
                  className="flex min-h-[44px] items-center justify-between gap-2 rounded-lg border border-[#273248] bg-[#0f1728] px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-xs text-white sm:text-sm">{w}</p>
                    <p className="text-[11px] text-[#8a9aaa]">{kindLabel(classifyWalletAddress(w))}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeAt(i)}
                    className="flex h-11 min-h-[44px] shrink-0 items-center rounded-lg px-3 text-sm text-[#f16e7f] hover:bg-[#2b1f28]"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                value={draft}
                onChange={(e) => dispatch({ type: "setDraft", payload: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addWallet();
                  }
                }}
                placeholder="Enter a wallet address"
                className="h-11 min-h-[44px] flex-1 rounded-lg border border-[#273248] bg-[#0f1728] px-3 text-sm text-white outline-none placeholder:text-[#5c6b78] focus:border-[#38e6b0]"
              />
              <button
                type="button"
                onClick={addWallet}
                disabled={wallets.length >= MAX_WALLETS}
                className="h-11 min-h-[44px] shrink-0 rounded-lg border border-[#273248] px-4 text-sm font-medium text-[#38e6b0] hover:bg-[#1a2840] disabled:opacity-40"
              >
                Add
              </button>
            </div>
            {hint && <p className="text-sm text-[#f7a0ad]">{hint}</p>}
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-[#273248] px-5 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-11 min-h-[44px] rounded-lg border border-[#273248] px-5 text-sm font-medium text-[#9aabba] hover:bg-[#1a2840]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="h-11 min-h-[44px] rounded-lg bg-[#38e6b0] px-5 text-sm font-semibold text-[#06281c] hover:bg-[#45ecad]"
          >
            Save changes
          </button>
        </div>
      </div>
    </div>
  );
}

