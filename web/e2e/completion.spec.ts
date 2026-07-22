import { expect, test, type Page } from "@playwright/test";
import { resetCompletionFixtureForAttempt } from "./support/database";

test.describe.configure({ mode: "serial" });

async function completeFinalNode(page: Page, nodeId: string) {
  const node = page.getByTestId(`timeline-node-${nodeId}`);
  await node.getByRole("combobox", { name: "节点状态：进行中" }).click();
  await page.getByRole("option", { name: "已完成" }).click();
  await expect(
    page.getByText("所有节点已完成，确认 SD 工作已结束？"),
  ).toBeVisible();
}

test("final node completion requires confirmation and celebrates", async ({
  page,
}) => {
  await resetCompletionFixtureForAttempt("standard");
  await page.goto("/projects");
  await completeFinalNode(page, "e2e-completion-final");

  await page.getByRole("button", { name: "确认完成" }).click();

  await expect(page.getByRole("status")).toContainText("项目已完成");
  await expect(page.getByTestId("project-cell-e2e-member-completion")).toHaveCount(0);
  await expect(page.locator("canvas")).toHaveCount(1);
});

test("reduced motion keeps static completion feedback without confetti", async ({
  page,
}) => {
  await resetCompletionFixtureForAttempt("reducedMotion");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/projects");
  await completeFinalNode(page, "e2e-completion-reduced-final");

  await page.getByRole("button", { name: "确认完成" }).click();

  await expect(page.getByRole("status")).toContainText("项目已完成");
  await expect(page.locator("canvas")).toHaveCount(0);
});
