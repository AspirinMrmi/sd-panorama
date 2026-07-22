import { render, screen } from "@testing-library/react";
import { AuditList } from "./audit-list";

it("renders localized audit summaries without raw values", () => {
  render(
    <AuditList
      events={[
        {
          id: "audit-1",
          actorName: "林悦",
          action: "PROJECT_METADATA_UPDATED",
          actionLabel: "编辑项目资料",
          summary: "项目名称：旧名称 → 新名称",
          createdAt: "2026-07-22T02:30:00.000Z",
        },
      ]}
    />,
  );

  expect(screen.getByText("编辑项目资料")).toBeVisible();
  expect(screen.getByText("项目名称：旧名称 → 新名称")).toBeVisible();
  expect(screen.getByText(/林悦/)).toBeVisible();
  expect(document.body).not.toHaveTextContent(/password|rawPayload|secret/i);
});
