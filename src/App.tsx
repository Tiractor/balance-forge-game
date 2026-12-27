import { useEffect } from "react";
import { AchievementNotification } from "./ui/components/AchievementNotification";
import { PurchaseModal } from "./ui/components/PurchaseModal";
import { ResultsModal } from "./ui/components/ResultsModal";
import { SimulationOverlay } from "./ui/components/SimulationOverlay";
import { initNativeShell } from "./ui/native";
import { AchievementsScreen } from "./ui/screens/AchievementsScreen";
import { CampaignScreen } from "./ui/screens/CampaignScreen";
import { FinaleScreen } from "./ui/screens/FinaleScreen";
import { HomeScreen } from "./ui/screens/HomeScreen";
import { LevelScreen } from "./ui/screens/LevelScreen";
import { ProfileScreen } from "./ui/screens/ProfileScreen";
import { SettingsScreen } from "./ui/screens/SettingsScreen";
import { useProgressStore } from "./ui/state/progressStore";
import { useUiStore } from "./ui/state/uiStore";
import { useWorkspaceStore } from "./ui/state/workspaceStore";

export function App() {
  const screen = useUiStore((state) => state.screen);
  const loaded = useProgressStore((state) => state.loaded);
  const load = useProgressStore((state) => state.load);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void initNativeShell(() => {
      const currentScreen = useUiStore.getState().screen;
      if (currentScreen === "level") {
        useWorkspaceStore.getState().closeLevel();
        useUiStore.getState().navigate("campaign");
        return true;
      }
      if (currentScreen !== "home") {
        useUiStore.getState().navigate("home");
        return true;
      }
      return false;
    });
  }, []);

  if (!loaded) {
    return <div className="app-loading">Загрузка Balance Forge…</div>;
  }

  return (
    <div className="app">
      <main className="app__content">
        {screen === "home" && <HomeScreen />}
        {screen === "campaign" && <CampaignScreen />}
        {screen === "level" && <LevelScreen />}
        {screen === "profile" && <ProfileScreen />}
        {screen === "achievements" && <AchievementsScreen />}
        {screen === "settings" && <SettingsScreen />}
        {screen === "finale" && <FinaleScreen />}
      </main>
      <SimulationOverlay />
      <ResultsModal />
      <PurchaseModal />
      <AchievementNotification />
    </div>
  );
}
