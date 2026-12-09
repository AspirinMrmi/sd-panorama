import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { redirectToLogin } from "@/features/auth/client/redirect-to-login";
import { TemplateEditor } from "./template-editor";
import { TemplateList } from "./template-list";

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
}));
vi.mock("@/features/auth/client/redirect-to-login", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/features/auth/client/redirect-to-login")
  >();
  return { ...actual, redirectToLogin: vi.fn() };
});

const template = {
  id: "template-1",
  name: "标准 SD 流程",
  description: null,
  visibility: "TEAM" as const,
  ownerId: null,
  ownerName: null,
  departmentId: null,
  departmentName: null,
  forkedFromId: null,
  forkedFromName: null,
  canManage: true,
  nodes: [
    { id: "template-node-1", name: "需求确认", sortOrder: 100 },
    { id: "template-node-2", name: "方案评审", sortOrder: 200 },
    { id: "template-node-3", name: "报价确认", sortOrder: 300 },
  ],
};

async function settlePointerSensor() {
  // PointerSensor releases its click-capture listener 50ms after activation.
  await new Promise((resolve) => setTimeout(resolve, 60));
}

describe("Template management UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    document.body.removeAttribute("data-scroll-locked");
    document.body.style.pointerEvents = "";
  });

  it("renders a member preview with ordered nodes, create/fork controls, and no edit/delete on unowned template", () => {
    render(
      <TemplateList
        role="MEMBER"
        actorId="member-1"
        templates={[{ ...template, canManage: false }]}
      />,
    );

    expect(screen.getByText("标准 SD 流程")).toBeVisible();
    expect(
      screen.getAllByTestId(/template-node-preview-/).map((row) => row.textContent),
    ).toEqual(["1需求确认", "2方案评审", "3报价确认"]);
    expect(screen.getByText("团队公共模板 · 新建项目时选用")).toBeVisible();
    expect(screen.getByRole("button", { name: "新建模板" })).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Fork 模板：标准 SD 流程" }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "编辑模板：标准 SD 流程" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "删除模板：标准 SD 流程" })).not.toBeInTheDocument();
  });

  it("saves keyboard-reordered nodes in their new order", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue({ ok: true, template });
    render(<TemplateEditor template={template} onSave={onSave} />);

    const secondHandle = screen.getByRole("button", { name: "拖动排序：方案评审" });
    await user.click(secondHandle);
    await settlePointerSensor();
    await user.keyboard("{Space}{ArrowUp}{Space}");

    expect(
      screen.getAllByTestId(/template-editor-row-/).map((row) => row.dataset.nodeId),
    ).toEqual(["template-node-2", "template-node-1", "template-node-3"]);
    expect(screen.getByText(/按空格键选中节点/)).toBeInTheDocument();
    expect(screen.getByRole("status")).not.toHaveTextContent("template-node-2");

    await user.click(screen.getByRole("button", { name: "保存模板" }));
    expect(
      screen.queryByText("请填写模板名称并至少保留一个节点"),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        id: "template-1",
        name: "标准 SD 流程",
        description: undefined,
        nodes: ["方案评审", "需求确认", "报价确认"],
      }),
    );
  });

  it("renders the description field and forwards a trimmed value on save", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue({ ok: true, template });
    render(
      <TemplateEditor
        template={{ ...template, description: "适用于 XX 类项目" }}
        onSave={onSave}
      />,
    );

    const field = screen.getByLabelText("模板描述");
    expect(field).toHaveValue("适用于 XX 类项目");

    await user.clear(field);
    await user.type(field, "  标准 SD 接手流程  ");
    await user.click(screen.getByRole("button", { name: "保存模板" }));

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        id: "template-1",
        name: "标准 SD 流程",
        description: "标准 SD 接手流程",
        nodes: ["需求确认", "方案评审", "报价确认"],
      }),
    );
  });

  it("shows the template description instead of the fallback in the card", () => {
    render(
      <TemplateList
        role="MEMBER"
        templates={[{ ...template, description: "适用于新药上市前资料" }]}
      />,
    );

    expect(screen.getByText("适用于新药上市前资料")).toBeVisible();
    expect(
      screen.queryByText("团队公共模板 · 新建项目时选用"),
    ).not.toBeInTheDocument();
  });

  it("keeps the draft and restores controls when saving rejects", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockRejectedValue(new Error("network down"));
    render(<TemplateEditor template={template} onSave={onSave} />);

    const name = screen.getByLabelText("模板名称");
    await user.clear(name);
    await user.type(name, "更新后的流程");
    await user.click(screen.getByRole("button", { name: "保存模板" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "保存模板" })).not.toBeDisabled(),
    );
    expect(name).toHaveValue("更新后的流程");
    expect(toast.error).toHaveBeenCalledWith("操作失败，请重试");
  });

  it("syncs the keyboard-reordered nodes back to the visible template list after save", async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn().mockResolvedValue({
      ok: true,
      template: {
        ...template,
        nodes: [template.nodes[1], template.nodes[0], template.nodes[2]],
      },
    });
    render(
      <TemplateList role="SUPERVISOR" templates={[template]} onUpdate={onUpdate} />,
    );

    await user.click(screen.getByRole("button", { name: "编辑模板：标准 SD 流程" }));
    const secondHandle = screen.getByRole("button", { name: "拖动排序：方案评审" });
    await user.click(secondHandle);
    await settlePointerSensor();
    await user.keyboard("{Space}{ArrowUp}{Space}");
    await user.click(screen.getByRole("button", { name: "保存模板" }));

    await waitFor(() =>
      expect(onUpdate).toHaveBeenCalledWith({
        id: "template-1",
        name: "标准 SD 流程",
        description: undefined,
        nodes: ["方案评审", "需求确认", "报价确认"],
      }),
    );
    await waitFor(() =>
      expect(
        screen.getAllByTestId(/template-node-preview-/).map((row) => row.textContent),
      ).toEqual(["1方案评审", "2需求确认", "3报价确认"]),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("cancels template deletion, then confirms with the project-isolation notice", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn().mockResolvedValue({ ok: true, id: "template-1" });
    render(
      <TemplateList role="SUPERVISOR" templates={[template]} onDelete={onDelete} />,
    );

    await user.click(
      screen.getByRole("button", { name: "删除模板：标准 SD 流程" }),
    );
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("已有项目不受影响")).toBeVisible();
    await user.click(within(dialog).getByRole("button", { name: "取消" }));
    expect(onDelete).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("button", { name: "删除模板：标准 SD 流程" }),
    );
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "确认删除",
      }),
    );
    await waitFor(() => expect(onDelete).toHaveBeenCalledWith("template-1"));
    expect(screen.queryByText("标准 SD 流程")).not.toBeInTheDocument();
  });

  it("keeps the template and restores deletion controls when deletion rejects", async () => {
    const user = userEvent.setup();
    let rejectDelete: (error: Error) => void = () => undefined;
    const onDelete = vi.fn(
      () =>
        new Promise<never>((_resolve, reject) => {
          rejectDelete = reject;
        }),
    );
    render(
      <TemplateList role="SUPERVISOR" templates={[template]} onDelete={onDelete} />,
    );

    const deleteButton = screen.getByRole("button", {
      name: "删除模板：标准 SD 流程",
    });
    await user.click(deleteButton);
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "确认删除",
      }),
    );
    expect(deleteButton).toBeDisabled();
    rejectDelete(new Error("network down"));

    await waitFor(() =>
      expect(deleteButton).not.toBeDisabled(),
    );
    expect(screen.getByText("标准 SD 流程")).toBeVisible();
    expect(toast.error).toHaveBeenCalledWith("操作失败，请重试");
  });

  it("redirects to login when template save reports an expired session", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue({
      ok: false,
      code: "UNAUTHENTICATED",
      message: "登录状态已失效，请重新登录",
    });
    render(<TemplateEditor template={template} onSave={onSave} />);

    await user.click(screen.getByRole("button", { name: "保存模板" }));

    await waitFor(() => expect(redirectToLogin).toHaveBeenCalledOnce());
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("redirects to login when template deletion reports an expired session", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn().mockResolvedValue({
      ok: false,
      code: "UNAUTHENTICATED",
      message: "登录状态已失效，请重新登录",
    });
    render(
      <TemplateList role="SUPERVISOR" templates={[template]} onDelete={onDelete} />,
    );

    await user.click(screen.getByRole("button", { name: "删除模板：标准 SD 流程" }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "确认删除",
      }),
    );

    await waitFor(() => expect(redirectToLogin).toHaveBeenCalledOnce());
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("forks an original template from the create dialog selector into 我的 Fork without polluting 模板库", async () => {
    const user = userEvent.setup();
    const sharedTemplate = {
      ...template,
      visibility: "DEPARTMENT" as const,
      ownerId: "colleague-1",
      ownerName: "林悦",
      departmentId: "dept-1",
      departmentName: "SD 一部",
      description: "部门默认流程",
      canManage: false,
    };
    const onCreate = vi.fn().mockResolvedValue({
      ok: true,
      template: {
        id: "forked-1",
        name: "标准 SD 流程（副本）",
        description: "部门默认流程",
        teamId: "team-1",
        ownerId: "member-1",
        owner: { id: "member-1", name: "陈序" },
        departmentId: null,
        department: null,
        visibility: "PRIVATE" as const,
        forkedFromId: sharedTemplate.id,
        forkedFrom: { id: sharedTemplate.id, name: sharedTemplate.name },
        createdAt: new Date(),
        updatedAt: new Date(),
        nodes: sharedTemplate.nodes,
      },
    });

    render(
      <TemplateList
        actorId="member-1"
        role="MEMBER"
        templates={[sharedTemplate]}
        onCreate={onCreate}
      />,
    );

    await user.click(screen.getByRole("button", { name: "新建模板" }));
    await user.click(screen.getByRole("combobox", { name: "基于已有模板 Fork" }));
    await user.click(
      screen.getByRole("option", { name: "标准 SD 流程（林悦 · 3 节点）" }),
    );

    expect(screen.getByLabelText("模板名称")).toHaveValue("标准 SD 流程（副本）");
    expect(screen.getByLabelText("模板描述")).toHaveValue("部门默认流程");
    expect(
      screen.getByText("Fork 模板 · 仅自己可见，新建项目时可选用，不进入模板库"),
    ).toBeVisible();

    await user.click(screen.getByRole("button", { name: "保存模板" }));

    await waitFor(() =>
      expect(onCreate).toHaveBeenCalledWith({
        forkedFromId: "template-1",
        name: "标准 SD 流程（副本）",
        description: "部门默认流程",
        nodes: ["需求确认", "方案评审", "报价确认"],
      }),
    );

    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "我的 Fork" })).toHaveAttribute(
        "aria-selected",
        "true",
      ),
    );
    expect(screen.getByText("标准 SD 流程（副本）")).toBeVisible();
    expect(screen.getByText("仅自己可见")).toBeVisible();
    expect(screen.getByText("基于「标准 SD 流程」Fork")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Fork 模板：标准 SD 流程（副本）" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "模板库" }));
    expect(screen.queryByText("标准 SD 流程（副本）")).not.toBeInTheDocument();
  });

  it("resets copied fields and omits forkedFromId when switching back to blank original mode", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue({ ok: true, template });

    render(
      <TemplateEditor
        actorId="member-1"
        role="MEMBER"
        forkSources={[{ ...template, description: "源模板描述", canManage: false }]}
        onSave={onSave}
      />,
    );

    await user.click(screen.getByRole("combobox", { name: "基于已有模板 Fork" }));
    await user.click(
      screen.getByRole("option", { name: "标准 SD 流程（团队公共 · 3 节点）" }),
    );
    expect(screen.getByLabelText("模板名称")).toHaveValue("标准 SD 流程（副本）");

    await user.click(screen.getByRole("combobox", { name: "基于已有模板 Fork" }));
    await user.click(
      screen.getByRole("option", { name: "从空白新建（原创模板）" }),
    );

    expect(screen.getByLabelText("模板名称")).toHaveValue("");
    expect(screen.getByLabelText("模板描述")).toHaveValue("");
    expect(screen.queryAllByTestId(/template-editor-row-/)).toHaveLength(0);
    expect(
      screen.getByText("原创模板 · 保存后将在本部门模板库共享复用"),
    ).toBeVisible();

    await user.type(screen.getByLabelText("模板名称"), "全新原创流程");
    await user.click(screen.getByRole("button", { name: "添加节点" }));
    await user.type(screen.getByLabelText("节点名称"), "立项确认");
    await user.click(screen.getByRole("button", { name: "保存模板" }));

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        name: "全新原创流程",
        description: undefined,
        nodes: ["立项确认"],
      }),
    );
  });

  it("opens the prefilled Fork dialog when clicking Fork on a library template card", async () => {
    const user = userEvent.setup();
    render(
      <TemplateList
        actorId="member-1"
        role="MEMBER"
        templates={[{ ...template, canManage: false }]}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Fork 模板：标准 SD 流程" }));

    expect(screen.getByRole("dialog", { name: "Fork 模板" })).toBeVisible();
    expect(screen.getByLabelText("模板名称")).toHaveValue("标准 SD 流程（副本）");
  });

  it("renders private fork card metadata and actions inside 我的 Fork tab", async () => {
    const user = userEvent.setup();
    render(
      <TemplateList
        actorId="member-1"
        role="MEMBER"
        templates={[
          { ...template, canManage: false },
          {
            id: "fork-1",
            name: "我的自用流程",
            description: null,
            visibility: "PRIVATE",
            ownerId: "member-1",
            ownerName: "陈序",
            departmentId: null,
            departmentName: null,
            forkedFromId: "template-1",
            forkedFromName: "标准 SD 流程",
            canManage: true,
            nodes: [{ id: "fn-1", name: "自定义步骤", sortOrder: 100 }],
          },
        ]}
      />,
    );

    await user.click(screen.getByRole("tab", { name: "我的 Fork" }));

    expect(screen.getByText("我的自用流程")).toBeVisible();
    expect(screen.getByText("仅自己可见")).toBeVisible();
    expect(screen.getByText("基于「标准 SD 流程」Fork")).toBeVisible();
    expect(screen.getByText("个人 Fork 模板 · 仅自己新建项目时选用")).toBeVisible();
    expect(
      screen.getByRole("button", { name: "编辑模板：我的自用流程" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "删除模板：我的自用流程" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Fork 模板：我的自用流程" }),
    ).not.toBeInTheDocument();
  });
});
