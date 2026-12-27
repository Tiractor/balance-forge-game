import { create } from "zustand";
import { persist } from "zustand/middleware";

interface SettingsState {
  reviewerMode: boolean;
  setReviewerMode: (value: boolean) => void;
}

/** Настройки интерфейса хранятся в localStorage (GDD §10.2). */
export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      reviewerMode: false,
      setReviewerMode: (value) => set({ reviewerMode: value }),
    }),
    { name: "balance-forge-settings" },
  ),
);
