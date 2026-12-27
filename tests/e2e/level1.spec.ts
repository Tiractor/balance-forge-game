import { expect, test } from "@playwright/test";

test("уровень 1: диагностика, изменение ATK, предпроверка, сдача и сохранение прогресса", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Balance Forge" })).toBeVisible();

  await page.getByRole("button", { name: "Кампания", exact: true }).click();
  const levelCard = page.locator("article.level-card", { hasText: "First Assignment" });
  await levelCard.getByRole("button", { name: "Открыть" }).click();

  await expect(page.getByRole("heading", { name: "First Assignment", level: 1 })).toBeVisible();
  // v0.3: Project Context и диагностический вопрос.
  await expect(page.locator(".brief-context")).toContainText("Project Context");
  await page.getByRole("button", { name: "ATK", exact: true }).click();
  await expect(page.locator(".diagnostic-question")).toContainText("ответ принят");

  const enemyCard = page.locator(".unit-card", { hasText: "Тренировочный противник" });
  const atkInput = enemyCard.getByLabel("ATK: числовое значение");
  await atkInput.fill("17");
  await atkInput.press("Enter");
  await expect(page.locator(".patch-plan")).toContainText("ATK");
  await expect(page.locator(".patch-plan")).toContainText("C = 2");

  await page.getByRole("button", { name: "Проверить", exact: true }).click();
  await expect(page.locator(".analytics-panel .metric-card").first()).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.locator(".analytics-panel")).toContainText("Win Rate");

  await page.getByRole("button", { name: "Сдать решение" }).click();
  const results = page.getByRole("dialog", { name: "Результаты уровня" });
  await expect(results).toBeVisible({ timeout: 20_000 });
  await expect(results).toContainText("Уровень пройден");
  await expect(results).toContainText("Звёзд: 3 из 3");

  await page.reload();
  await expect(page.getByText("3 / 30")).toBeVisible({ timeout: 15_000 });
});

test("уровень 1: сдача заблокирована без выбранной гипотезы", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Кампания", exact: true }).click();
  const levelCard = page.locator("article.level-card", { hasText: "First Assignment" });
  await levelCard.getByRole("button", { name: "Открыть" }).click();
  await expect(page.getByRole("heading", { name: "First Assignment", level: 1 })).toBeVisible();

  await page.getByRole("button", { name: "Сдать решение" }).click();
  await expect(page.locator(".error-banner")).toContainText("выберите гипотезу");
});
