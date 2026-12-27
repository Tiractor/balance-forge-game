import { create } from "zustand";

export type Screen =
  | "home"
  | "campaign"
  | "level"
  | "profile"
  | "achievements"
  | "settings"
  | "finale";

interface UiState {
  screen: Screen;
  purchaseModalOpen: boolean;
  pendingLevelId: string | null;
  navigate: (screen: Screen) => void;
  openPurchaseModal: (pendingLevelId?: string) => void;
  closePurchaseModal: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  screen: "home",
  purchaseModalOpen: false,
  pendingLevelId: null,
  navigate: (screen) => set({ screen }),
  openPurchaseModal: (pendingLevelId) =>
    set({ purchaseModalOpen: true, pendingLevelId: pendingLevelId ?? null }),
  closePurchaseModal: () => set({ purchaseModalOpen: false, pendingLevelId: null }),
}));
