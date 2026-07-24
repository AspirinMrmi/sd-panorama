import { expect, test } from "@playwright/test";

test("admin can manage accounts but gains no supervisor project access", async ({
  page,
}) => {
  await page.goto("/team");
  await expect(
    page.getByRole("heading", { name: /团队管理/ }),
  ).toBeVisible();

  await page.goto("/team-projects");
  await expect(page).toHaveURL(/\/projects$/);
  await expect(
    page.getByRole("heading", { name: "我的在行项目" }),
  ).toBeVisible();
});
