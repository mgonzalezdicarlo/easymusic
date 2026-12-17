import { expect, type Page } from "@playwright/test";

/** Creates a unique account through the UI, then completes the first-run prompt. */
export async function signUpAndOnboard(page: Page) {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;

  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("E2E User");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("correct-horse-battery");

  const signUpResponsePromise = page.waitForResponse(
    (res) =>
      res.url().includes("/api/auth/sign-up/email") &&
      res.request().method() === "POST",
  );

  await page.getByRole("button", { name: "Create account" }).click();

  const signUpResponse = await signUpResponsePromise;
  expect(signUpResponse.status(), "Sign-up endpoint should succeed").toBe(200);

  await expect(page).toHaveURL(/\/dashboard$/);

  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Get started" }).click();
  await expect(dialog).toBeHidden();

  return email;
}
