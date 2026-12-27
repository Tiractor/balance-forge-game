import { expect, test } from "@playwright/test";

test("достижения: уведомление, коллекция и сохранение после перезагрузки", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Кампания", exact: true }).click();
  const levelCard = page.locator("article.level-card", { hasText: "First Assignment" });
  await levelCard.getByRole("button", { name: "Открыть" }).click();

  await page.getByRole("button", { name: "ATK", exact: true }).click();
  const enemyCard = page.locator(".unit-card", { hasText: "Тренировочный противник" });
  const atkInput = enemyCard.getByLabel("ATK: числовое значение");
  await atkInput.fill("17");
  await atkInput.press("Enter");
  await page.getByRole("button", { name: "Сдать решение" }).click();

  const results = page.getByRole("dialog", { name: "Результаты уровня" });
  await expect(results).toBeVisible({ timeout: 30_000 });
  await expect(results).toContainText("Звёзд: 3 из 3");
  await expect(results.locator(".campaign-progress")).toContainText("Уровней: 1 / 10");

  const toast = page.locator(".achievement-toast", { hasText: "First Contract" });
  await expect(toast).toBeVisible();
  await expect(toast).toContainText("Достижение получено");
  await expect(toast).toContainText("Награда:");
  await toast.getByRole("button", { name: /Закрыть уведомление/ }).click();
  await expect(toast).toHaveCount(0);

  await results.getByRole("button", { name: "Коллекция достижений" }).click();
  await expect(page.getByRole("heading", { name: "Коллекция достижений", level: 1 })).toBeVisible();
  await expect(page.locator(".achievements-overview")).toContainText("2 / 7");
  const unlockedCard = page.locator(".achievement-card--unlocked", { hasText: "First Contract" });
  await expect(unlockedCard).toContainText("получено");
  await expect(unlockedCard).toContainText("Получено:");
  const lockedCard = page.locator(".achievement-card--locked", { hasText: "Master Balancer" });
  await expect(lockedCard).toContainText("не получено");
  await expect(lockedCard).toContainText("Завершить всю кампанию");

  await page.reload();
  await expect(page.getByRole("heading", { name: "Balance Forge", level: 1 })).toBeVisible();
  await expect(page.locator(".home-stats")).toContainText("2 / 7");
  await page.getByRole("button", { name: /Достижения/ }).click();
  await expect(page.getByRole("heading", { name: "Коллекция достижений", level: 1 })).toBeVisible();
  await expect(
    page.locator(".achievement-card--unlocked", { hasText: "First Contract" }),
  ).toHaveCount(1);
});

test("достижения: коллекция на мобильной ширине без горизонтальной прокрутки", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: /Достижения/ }).click();
  await expect(page.getByRole("heading", { name: "Коллекция достижений", level: 1 })).toBeVisible();
  await expect(page.locator(".achievement-card")).toHaveCount(7);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, "горизонтальный overflow").toBeLessThanOrEqual(1);
});
