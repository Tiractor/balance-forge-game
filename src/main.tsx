import { registerSW } from "virtual:pwa-register";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./ui/styles.css";

// В web-сборке регистрирует Service Worker; в Capacitor-сборке подменяется заглушкой.
registerSW({ immediate: true });

const container = document.getElementById("root");
if (!container) {
  throw new Error("Не найден корневой элемент #root");
}
createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
