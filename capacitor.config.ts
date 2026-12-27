import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Конфигурация Capacitor 9 (LDD v0.3.13, DECISIONS §7.7).
 * webDir указывает на отдельную сборку `pnpm build:capacitor` (VITE_BUILD_TARGET=capacitor).
 */
const config: CapacitorConfig = {
  appId: "com.balanceforge.app",
  appName: "Balance Forge",
  webDir: "dist-capacitor",
  plugins: {
    SplashScreen: {
      backgroundColor: "#0D141C",
      launchAutoHide: true,
      showSpinner: false,
    },
  },
};

export default config;
