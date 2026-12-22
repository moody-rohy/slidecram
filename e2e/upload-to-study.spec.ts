import { expect, test } from "@playwright/test";

test("a student uploads slides, gets a deck and studies it", async ({ page }) => {
  const uploads: string[] = [];
  const errors: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") uploads.push(r.postDataBuffer()?.toString("latin1") ?? "");
  });
  page.on("pageerror", (e) => errors.push(e.message));

  // Upload
  await page.goto("/");
  await page.locator("#pdf").setInputFiles("public/sample/intro-to-data-structures.pdf");

  // Deck
  await page.waitForURL(/\/deck\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: "intro-to-data-structures" })).toBeVisible();
  await expect(page.getByText(/^5 cards from 16 slides/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Binary tree" })).toBeVisible();

  // The slide behind a card
  await page.getByRole("button", { name: /^Show the text of slide/ }).first().click();
  await expect(page.getByRole("dialog")).toContainText("data structure");
  await page.getByRole("button", { name: "Close" }).click();

  // The file itself never left the browser, only its text did
  expect(uploads.some((body) => body.includes("data structure"))).toBe(true);
  expect(uploads.some((body) => body.includes("%PDF"))).toBe(false);

  // Study: know the first card, miss the second
  await page.getByRole("link", { name: "Review 5 today" }).click();
  await expect(page.getByText("0 due, 5 new today")).toBeVisible();
  await page.getByRole("button", { name: "Show answer" }).click();
  await page.getByRole("button", { name: "Knew it" }).click();
  await page.getByRole("button", { name: "Show answer" }).click();
  await page.getByRole("button", { name: "Didn’t know" }).click();
  await expect(page.getByRole("button", { name: "Show answer" })).toBeVisible();

  // Progress is remembered on the homepage
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Review 3", exact: true })).toBeVisible();
  // The title has room to be read, also on a phone
  const title = page.getByRole("link", { name: "intro-to-data-structures" });
  expect(await title.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(errors).toEqual([]);
});
