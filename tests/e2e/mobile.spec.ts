import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await expect(page.getByText("Meus Controles", { exact: true })).toBeVisible();
});

test("keeps form fields readable and within the mobile viewport", async ({ page }) => {
  await page.locator(".category-pill-gas").click();
  await page.locator('nav button[aria-label="Registrar compra"]').click();

  const visibleInputs = page.locator("input:not([type=hidden]):visible");
  await expect(visibleInputs.first()).toBeVisible();
  const fontSizes = await visibleInputs.evaluateAll((inputs) =>
    inputs.map((input) => Number.parseFloat(getComputedStyle(input).fontSize)),
  );
  expect(fontSizes.length).toBeGreaterThan(0);
  expect(fontSizes.every((size) => size >= 16)).toBe(true);

  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
});

test("shows settings controls without horizontal overflow", async ({ page }) => {
  await page.getByRole("button", { name: "Ajustes" }).click();
  await expect(page.getByRole("heading", { name: "Ajustes" })).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
});

test("saves monthly limits and restores them after reload", async ({ page }) => {
  await page.getByRole("button", { name: "Definir limites" }).click();
  await page.locator(".monthly-budget-form input").first().fill("500");
  await page.getByRole("button", { name: "Salvar limites" }).click();
  await expect(page.locator(".monthly-budget-row").first()).toContainText("500");
  await page.reload();
  await expect(page.getByRole("button", { name: "Editar limites" })).toBeVisible();
  await expect(page.locator(".monthly-budget-row").first()).toBeVisible();
});

test("announces offline state", async ({ page, context }) => {
  await context.setOffline(true);
  await expect(page.getByText(/Sem conexão/)).toBeVisible();
  await context.setOffline(false);
});
