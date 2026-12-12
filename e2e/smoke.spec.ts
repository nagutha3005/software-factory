import { expect, test } from "@playwright/test";

test("visitor goes from home to a product in German", async ({ page }) => {
  await page.goto("/de");
  await page.getByRole("link", { name: "Alle Produkte ansehen" }).click();
  await page.getByRole("link", { name: "EX 120.24" }).click();
  await expect(page.getByRole("heading", { name: "EX 120.24" })).toBeVisible();
});
