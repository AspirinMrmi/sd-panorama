import { expect, test as setup, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const developmentPassword = "ChangeMe123!";
const authFile = (role: "member" | "supervisor" | "admin") =>
  path.join(process.cwd(), "playwright", ".auth", `${role}.json`);

async function authenticate(
  page: Page,
  login: "member" | "supervisor" | "admin",
) {
  await page.goto("/login");
  await page.getByLabel("账号").fill(login);
  await page.getByLabel("密码").fill(developmentPassword);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(/\/projects$/);
  const storageStatePath = authFile(login);
  await mkdir(path.dirname(storageStatePath), { recursive: true });
  await page.context().storageState({ path: storageStatePath });
}

setup("authenticate member", async ({ page }) => {
  await authenticate(page, "member");
});

setup("authenticate supervisor", async ({ page }) => {
  await authenticate(page, "supervisor");
});

setup("authenticate admin", async ({ page }) => {
  await authenticate(page, "admin");
});
