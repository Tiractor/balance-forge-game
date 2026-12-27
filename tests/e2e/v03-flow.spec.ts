import { expect, test } from "@playwright/test";

/** v0.3: навигация, редактор, симуляция, результаты и мобильные вкладки на разных viewport. */
const VIEWPORTS = [
  { name: "desktop 1440×900", width: 1440, height: 900, mobileTabs: false },
  { name: "tablet 1024×768", width: 1024, height: 768, mobileTabs: false },
  { name: "mobile 360×800", width: 360, height: 800, mobileTabs: true },
  { name: "mobile 390×844", width: 390, height: 844, mobileTabs: true },
];

for (const viewport of VIEWPORTS) {
  test(`v0.3 smoke: ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Balance Forge" })).toBeVisible();

    await page.getByRole("button", { name: "Кампания", exact: true }).click();
    const levelCard = page.locator("article.level-card", { hasText: "First Assignment" });
    await levelCard.getByRole("button", { name: "Открыть" }).click();
    await expect(page.getByRole("heading", { name: "First Assignment", level: 1 })).toBeVisible();

    if (viewport.mobileTabs) {
      const tabs = page.locator(".mobile-tabs");
      await expect(tabs).toBeVisible();
      await tabs.getByRole("button", { name: "Параметры" }).click();
      await expect(page.locator(".parameter-editor")).toBeVisible();
      await tabs.getByRole("button", { name: "Симуляция" }).click();
      await expect(page.locator(".simulation-panel")).toBeVisible();
      await tabs.getByRole("button", { name: "Аналитика" }).click();
      await tabs.getByRole("button", { name: "История" }).click();
      await expect(page.locator(".history-panel")).toBeVisible();
      await tabs.getByRole("button", { name: "Задание" }).click();
    }

    // Горизонтальная прокрутка запрещена (AGENTS §18).
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, "горизонтальный overflow").toBeLessThanOrEqual(1);

    if (viewport.mobileTabs) {
      await page.locator(".mobile-tabs").getByRole("button", { name: "Задание" }).click();
    }
    await page.getByRole("button", { name: "ATK", exact: true }).click();
    if (viewport.mobileTabs) {
      await page.locator(".mobile-tabs").getByRole("button", { name: "Параметры" }).click();
    }
    const enemyCard = page.locator(".unit-card", { hasText: "Тренировочный противник" });
    const atkInput = enemyCard.getByLabel("ATK: числовое значение");
    await atkInput.fill("17");
    await atkInput.press("Enter");

    if (viewport.mobileTabs) {
      await page.locator(".mobile-tabs").getByRole("button", { name: "Симуляция" }).click();
    }
    await page.getByRole("button", { name: "Сдать решение" }).click();
    const results = page.getByRole("dialog", { name: "Результаты уровня" });
    await expect(results).toBeVisible({ timeout: 30_000 });
    await expect(results).toContainText("Звёзд: 3 из 3");
    await results.getByRole("button", { name: "Повторить" }).click();
  });
}
