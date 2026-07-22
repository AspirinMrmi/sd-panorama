import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NodeEditor } from "./node-editor";

const nodes = [
  {
    id: "node-1",
    name: "需求确认",
    sortOrder: 100,
    status: "IN_PROGRESS" as const,
    responsibleUserId: "member-1",
    responsibleUserName: "林悦",
    responsibleParty: null,
    requiresSdFollowUp: false,
    contextOnly: false,
    plannedCompletedAt: null,
    actualCompletedAt: null,
  },
  {
    id: "node-2",
    name: "方案评审",
    sortOrder: 200,
    status: "NOT_STARTED" as const,
    responsibleUserId: null,
    responsibleUserName: null,
    responsibleParty: "医学部",
    requiresSdFollowUp: true,
    contextOnly: false,
    plannedCompletedAt: null,
    actualCompletedAt: null,
  },
];

describe("NodeEditor", () => {
  it("reorders with keyboard controls and saves the full ordered ID list", async () => {
    const user = userEvent.setup();
    const reorderAction = vi.fn().mockResolvedValue({
      ok: true,
      result: {
        projectVersion: 5,
        nodes: [
          { id: "node-2", sortOrder: 100 },
          { id: "node-1", sortOrder: 200 },
        ],
      },
      audits: [],
    });

    render(
      <NodeEditor
        projectId="project-1"
        projectVersion={4}
        nodes={nodes}
        members={[{ id: "member-1", name: "林悦" }]}
        reorderAction={reorderAction}
      />,
    );

    const secondHandle = screen.getByRole("button", {
      name: "拖动排序：方案评审",
    });
    await user.click(secondHandle);
    await user.keyboard("{Space}{ArrowUp}{Space}");

    await waitFor(() =>
      expect(reorderAction).toHaveBeenCalledWith({
        projectId: "project-1",
        expectedVersion: 4,
        orderedIds: ["node-2", "node-1"],
      }),
    );
    expect(
      screen.getAllByTestId(/node-editor-row-/).map((row) => row.dataset.nodeId),
    ).toEqual(["node-2", "node-1"]);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "保存节点：方案评审" }),
      ).not.toBeDisabled(),
    );
  });

  it("cancels deletion without an action, then confirms exactly once", async () => {
    const user = userEvent.setup();
    const deleteAction = vi.fn().mockResolvedValue({
      ok: true,
      result: { projectVersion: 5, deletedNodeId: "node-2" },
      audits: [],
    });

    render(
      <NodeEditor
        projectId="project-1"
        projectVersion={4}
        nodes={nodes}
        members={[{ id: "member-1", name: "林悦" }]}
        deleteAction={deleteAction}
      />,
    );

    const deleteButton = screen.getByRole("button", {
      name: "删除节点：方案评审",
    });
    expect(deleteButton).not.toBeDisabled();
    await user.click(deleteButton);
    expect(screen.getByText("确认删除节点？")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "取消" }));
    expect(deleteAction).not.toHaveBeenCalled();
    expect(screen.getByTestId("node-editor-row-node-2")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "删除节点：方案评审" }));
    const dialog = screen.getByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "确认删除" }));

    await waitFor(() =>
      expect(deleteAction).toHaveBeenCalledWith({
        projectId: "project-1",
        nodeId: "node-2",
        expectedVersion: 4,
      }),
    );
    expect(deleteAction).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(screen.queryByTestId("node-editor-row-node-2")).not.toBeInTheDocument(),
    );
  });

  it("exposes responsibility, follow-up, and context controls in Chinese", () => {
    render(
      <NodeEditor
        projectId="project-1"
        projectVersion={4}
        nodes={nodes}
        members={[{ id: "member-1", name: "林悦" }]}
      />,
    );

    const firstRow = screen.getByTestId("node-editor-row-node-1");
    expect(within(firstRow).getByLabelText("节点名称")).toHaveValue("需求确认");
    expect(within(firstRow).getByLabelText("内部责任人")).toHaveValue("member-1");
    expect(within(firstRow).getByLabelText("外部责任方")).toBeVisible();
    expect(within(firstRow).getByLabelText("需要 SD 跟进")).not.toBeChecked();
    expect(within(firstRow).getByLabelText("仅作为上下文")).not.toBeChecked();
  });
});
