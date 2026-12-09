import { expect, test } from "@playwright/test";

test("member sees the complete owned timeline and cannot open team projects", async ({
  page,
}) => {
  await page.goto("/projects");

  await expect(
    page.getByRole("heading", { name: "我的在行项目" }),
  ).toBeVisible();
  const project = page.getByTestId("project-cell-e2e-member-timeline");
  await expect(project).toContainText("E2E-MEMBER-TIMELINE");
  for (const nodeName of ["需求确认", "方案评审", "报价确认", "内部交接"]) {
    await expect(page.getByText(nodeName, { exact: true }).first()).toBeVisible();
  }

  await page.goto("/team-projects");
  await expect(page).toHaveURL(/\/projects$/);
});

test("member can create or fork templates while shared unowned templates remain read-only", async ({
  page,
}) => {
  await page.goto("/templates");

  await expect(page.getByRole("heading", { name: "节点模板" })).toBeVisible();
  await expect(page.getByText("标准 SD 流程", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "新建模板" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Fork 模板：标准 SD 流程" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /编辑模板/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /删除模板/ })).toHaveCount(0);
});

test("desktop timeline remains contained and keeps the project column fixed", async ({
  page,
}, testInfo) => {
  const viewports = [
    { width: 1280, height: 800 },
    { width: 1440, height: 1000 },
    { width: 1920, height: 1080 },
  ];

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await page.goto("/projects");

    const projectCell = page.getByTestId("project-cell-e2e-member-timeline");
    const timeline = page.getByRole("region", {
      name: "项目完整节点时间轴",
    });
    const firstNode = page.getByTestId("timeline-node-e2e-member-node-1");
    const before = await projectCell.boundingBox();
    const nodeBox = await firstNode.boundingBox();
    expect(before).not.toBeNull();
    expect(nodeBox).not.toBeNull();
    expect(nodeBox!.height).toBeLessThanOrEqual(144);

    await timeline.evaluate((element) => {
      element.scrollLeft = 320;
    });
    await expect.poll(() => timeline.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
    const after = await projectCell.boundingBox();
    expect(after).not.toBeNull();
    expect(after!.x).toBeCloseTo(before!.x, 0);

    for (const node of await page.getByTestId(/^timeline-node-e2e-member-node-/).all()) {
      const box = await node.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeLessThanOrEqual(144);
      expect(box!.width).toBeLessThanOrEqual(160);
    }

    await page.screenshot({
      path: testInfo.outputPath(`projects-${viewport.width}x${viewport.height}.png`),
      fullPage: true,
    });
  }
});
