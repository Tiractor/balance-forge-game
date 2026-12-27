/**
 * Заглушка PWA-регистрации для Capacitor-сборки (LDD v0.3.13).
 * В Android-сборке Service Worker не используется: приложение работает из локальных ассетов.
 */
export function registerSW(_options?: { immediate?: boolean }): (
  reload?: boolean,
) => Promise<void> {
  return () => Promise.resolve();
}
