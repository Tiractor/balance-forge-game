import { Capacitor } from "@capacitor/core";

/**
 * Системная интеграция Capacitor (LDD v0.3.7 / §5.4 ТЗ):
 * статусная строка, заставка, экранная клавиатура и системная кнопка «назад».
 * В web-режиме и при отсутствии плагинов функция ничего не делает.
 */
export async function initNativeShell(onBack: () => boolean): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    return;
  }
  try {
    const [statusBar, splash, keyboard, app] = await Promise.all([
      import("@capacitor/status-bar"),
      import("@capacitor/splash-screen"),
      import("@capacitor/keyboard"),
      import("@capacitor/app"),
    ]);
    await statusBar.StatusBar.setStyle({ style: statusBar.Style.Dark });
    await statusBar.StatusBar.setBackgroundColor({ color: "#0d141c" });
    try {
      await keyboard.Keyboard.setResizeMode({ mode: keyboard.KeyboardResize.Body });
    } catch {
      // В Capacitor 9 на Android метод может быть не реализован — не прерываем инициализацию.
    }
    await splash.SplashScreen.hide();
    await app.App.addListener("backButton", () => {
      const handled = onBack();
      if (!handled) {
        void app.App.exitApp();
      }
    });
  } catch {
    // Плагины недоступны (например, запуск в браузере) — работаем как обычное веб-приложение.
  }
}
