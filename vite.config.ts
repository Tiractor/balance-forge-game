import { URL, fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

function resolveWebBase(value: string | undefined): string {
  const raw = value?.trim();
  if (!raw || raw === "/") return "/";
  if (/^https?:\/\//i.test(raw)) return raw.endsWith("/") ? raw : `${raw}/`;
  const path = raw.replace(/^\/+|\/+$/g, "");
  return path ? `/${path}/` : "/";
}

/**
 * Режимы сборки (LDD v0.3.13):
 * - web (по умолчанию): PWA + Service Worker; базовый путь берётся из VITE_BASE_PATH
 *   (по умолчанию "/", для GitHub Pages project site — "/<repository>/");
 * - capacitor (`vite build --mode capacitor` или `VITE_BUILD_TARGET=capacitor`):
 *   base './', dist-capacitor, Service Worker и PWA-регистрация отключены.
 */
export default defineConfig(({ mode }) => {
  const isCapacitor = mode === "capacitor" || process.env.VITE_BUILD_TARGET === "capacitor";
  const base = isCapacitor ? "./" : resolveWebBase(process.env.VITE_BASE_PATH);
  const alias: Record<string, string> = {
    "@": fileURLToPath(new URL("./src", import.meta.url)),
  };
  if (isCapacitor) {
    alias["virtual:pwa-register"] = fileURLToPath(
      new URL("./src/virtual-pwa-stub.ts", import.meta.url),
    );
  }
  return {
    base,
    plugins: [
      react(),
      ...(isCapacitor
        ? []
        : [
            VitePWA({
              registerType: "autoUpdate",
              manifest: {
                name: "Balance Forge",
                short_name: "Balance Forge",
                description: "Образовательная игра о балансировке игровых систем",
                lang: "ru",
                theme_color: "#101820",
                background_color: "#101820",
                display: "standalone",
                id: base,
                start_url: base,
                scope: base,
                icons: [
                  {
                    src: `${base}icon.svg`,
                    sizes: "any",
                    type: "image/svg+xml",
                    purpose: "any",
                  },
                ],
              },
              workbox: {
                globPatterns: ["**/*.{js,css,html,svg,json}"],
              },
              devOptions: {
                enabled: false,
              },
            }),
          ]),
    ],
    resolve: {
      alias,
    },
    build: isCapacitor ? { outDir: "dist-capacitor", emptyOutDir: true } : undefined,
    worker: {
      format: "es",
    },
    test: {
      environment: "node",
      include: [
        "tests/unit/**/*.test.ts",
        "tests/property/**/*.test.ts",
        "tests/golden/**/*.test.ts",
      ],
      testTimeout: 60000,
    },
  };
});
