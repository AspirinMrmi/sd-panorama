import { expect, test } from "@playwright/test";

test("supervisor filters blocked projects by member group", async ({ page }) => {
  await page.goto("/team-projects?exception=blocked");

  await expect(
    page.getByRole("heading", { name: "团队在行项目" }),
  ).toBeVisible();
  await expect(page.getByText("王明 · 1 个项目 · 1 个异常")).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "节点状态：阻塞" }),
  ).toBeVisible();

  const toggle = page.getByRole("button", { name: "折叠王明的项目" });
  await toggle.click();
  await expect(page.getByRole("button", { name: "展开王明的项目" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(page.getByTestId("project-cell-e2e-member-blocked")).toHaveCount(0);
});

test("supervisor has the team template write entry", async ({ page }) => {
  await page.goto("/templates");

  await expect(page.getByRole("button", { name: "新建模板" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "编辑模板：标准 SD 流程" }),
  ).toBeVisible();
});
