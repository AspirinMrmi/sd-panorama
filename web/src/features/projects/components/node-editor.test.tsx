import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { redirectToLogin } from "@/features/auth/client/redirect-to-login";
import { NodeEditor } from "./node-editor";

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
}));
vi.mock("@/features/auth/client/redirect-to-login", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/features/auth/client/redirect-to-login")
  >();
  return { ...actual, redirectToLogin: vi.fn() };
});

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
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });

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
    await user.click(screen.getByLabelText("新节点名称"));
  });

  it("cancels deletion without an action, then confirms exactly once", async () => {
    const user = userEvent.setup();
    const deleteAction = vi.fn().mockResolvedValue({
      ok: true,
      result: { projectVersion: 5, deletedNodeId: "node-2" },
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
    expect(within(firstRow).getByLabelText("内部责任人")).toHaveTextContent("林悦");
    expect(within(firstRow).getByLabelText("外部责任方")).toBeVisible();
    expect(within(firstRow).getByLabelText("需要 SD 跟进")).not.toBeChecked();
    expect(within(firstRow).getByLabelText("仅作为上下文")).not.toBeChecked();
  });

  it("rolls keyboard reorder back and restores controls when the action rejects", async () => {
    const user = userEvent.setup();
    const reorderAction = vi.fn().mockRejectedValue(new Error("network down"));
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
      expect(
        screen.getAllByTestId(/node-editor-row-/).map((row) => row.dataset.nodeId),
      ).toEqual(["node-1", "node-2"]),
    );
    expect(
      screen.getByRole("button", { name: "删除节点：方案评审" }),
    ).not.toBeDisabled();
    expect(toast.error).toHaveBeenCalledWith("操作失败，请重试");
  });

  it("keeps the new-node draft and restores controls when add rejects", async () => {
    const user = userEvent.setup();
    const addAction = vi.fn().mockRejectedValue(new Error("network down"));
    render(
      <NodeEditor
        projectId="project-1"
        projectVersion={4}
        nodes={nodes}
        members={[]}
        addAction={addAction}
      />,
    );

    await user.type(screen.getByLabelText("新节点名称"), "商务确认");
    await user.click(screen.getByRole("button", { name: "新增节点" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "新增节点" })).not.toBeDisabled(),
    );
    expect(screen.getByLabelText("新节点名称")).toHaveValue("商务确认");
    expect(screen.getAllByTestId(/node-editor-row-/)).toHaveLength(2);
    expect(toast.error).toHaveBeenCalledWith("操作失败，请重试");
  });

  it("keeps node edits and restores controls when save rejects", async () => {
    const user = userEvent.setup();
    const updateAction = vi.fn().mockRejectedValue(new Error("network down"));
    render(
      <NodeEditor
        projectId="project-1"
        projectVersion={4}
        nodes={nodes}
        members={[{ id: "member-1", name: "林悦" }]}
        updateAction={updateAction}
      />,
    );

    const firstRow = screen.getByTestId("node-editor-row-node-1");
    const nameInput = within(firstRow).getByLabelText("节点名称");
    await user.clear(nameInput);
    await user.type(nameInput, "更新后的需求确认");
    await user.click(
      within(firstRow).getByRole("button", { name: "保存节点：需求确认" }),
    );

    await waitFor(() =>
      expect(
        within(firstRow).getByRole("button", { name: "保存节点：需求确认" }),
      ).not.toBeDisabled(),
    );
    expect(nameInput).toHaveValue("更新后的需求确认");
    expect(toast.error).toHaveBeenCalledWith("操作失败，请重试");
  });

  it("keeps the node and restores controls when delete rejects", async () => {
    const user = userEvent.setup();
    const deleteAction = vi.fn().mockRejectedValue(new Error("network down"));
    render(
      <NodeEditor
        projectId="project-1"
        projectVersion={4}
        nodes={nodes}
        members={[]}
        deleteAction={deleteAction}
      />,
    );

    await user.click(screen.getByRole("button", { name: "删除节点：方案评审" }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "确认删除",
      }),
    );

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "删除节点：方案评审" }),
      ).not.toBeDisabled(),
    );
    expect(screen.getByTestId("node-editor-row-node-2")).toBeVisible();
    expect(toast.error).toHaveBeenCalledWith("操作失败，请重试");
  });

  it("announces keyboard sorting in Chinese with node names instead of IDs", async () => {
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
    });
    render(
      <NodeEditor
        projectId="project-1"
        projectVersion={4}
        nodes={nodes}
        members={[]}
        reorderAction={reorderAction}
      />,
    );

    expect(
      await screen.findByText(/按空格键选中节点/),
    ).toBeInTheDocument();
    const secondHandle = screen.getByRole("button", {
      name: "拖动排序：方案评审",
    });
    await user.click(secondHandle);
    await user.keyboard("{Space}{ArrowUp}{Space}");

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "已将“方案评审”放到第 1 位",
      ),
    );
    expect(screen.getByRole("status")).not.toHaveTextContent("node-2");
  });

  it("keeps a committed reorder without receiving audit data", async () => {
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
    });
    render(
      <NodeEditor
        projectId="project-1"
        projectVersion={4}
        nodes={nodes}
        members={[]}
        reorderAction={reorderAction}
      />,
    );

    const secondHandle = screen.getByRole("button", {
      name: "拖动排序：方案评审",
    });
    await user.click(secondHandle);
    await user.keyboard("{Space}{ArrowUp}{Space}");

    await waitFor(() =>
      expect(
        screen.getAllByTestId(/node-editor-row-/).map((row) => row.dataset.nodeId),
      ).toEqual(["node-2", "node-1"]),
    );
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("redirects to login when a node mutation reports an expired session", async () => {
    const user = userEvent.setup();
    const addAction = vi.fn().mockResolvedValue({
      ok: false,
      code: "UNAUTHENTICATED",
      message: "登录状态已失效，请重新登录",
    });
    render(
      <NodeEditor
        projectId="project-1"
        projectVersion={4}
        nodes={nodes}
        members={[]}
        addAction={addAction}
      />,
    );

    await user.type(screen.getByLabelText("新节点名称"), "商务确认");
    await user.click(screen.getByRole("button", { name: "新增节点" }));

    await waitFor(() => expect(redirectToLogin).toHaveBeenCalledOnce());
    expect(toast.error).not.toHaveBeenCalled();
  });
});
