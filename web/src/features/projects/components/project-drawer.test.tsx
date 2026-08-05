import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { redirectToLogin } from "@/features/auth/client/redirect-to-login";
import type { LoadProjectAuditAction } from "@/features/audit/actions";
import { updateProjectMetadataAction } from "@/features/projects/manage-actions";
import { ProjectDrawer } from "./project-drawer";

vi.mock("@/features/auth/client/redirect-to-login", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/features/auth/client/redirect-to-login")
  >();
  return { ...actual, redirectToLogin: vi.fn() };
});
vi.mock("@/features/projects/manage-actions", () => ({
  updateProjectMetadataAction: vi.fn(),
  addProjectNodeAction: vi.fn(),
  updateProjectNodeAction: vi.fn(),
  deleteProjectNodeAction: vi.fn(),
  reorderProjectNodesAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/features/projects/delete-actions", () => ({
  deleteProjectAction: vi.fn(),
}));

const project = {
  id: "project-1",
  code: "SD-001",
  name: "抗体项目",
  customer: "启明生物",
  description: "抗体药物开发支持",
  owner: { id: "member-1", name: "林悦" },
  version: 2,
  updatedAt: "2026-07-22T02:24:00.000Z",
  nodes: [],
};

const events = [
  {
    id: "audit-1",
    actorName: "林悦",
    action: "PROJECT_METADATA_UPDATED",
    actionLabel: "编辑项目资料",
    summary: "项目名称：旧名称 → 新名称",
    createdAt: "2026-07-22T02:30:00.000Z",
  },
];

const latestEvents = [
  {
    ...events[0],
    id: "audit-2",
    summary: "项目名称：抗体项目 → 更新后的抗体项目",
  },
];

function renderDrawer(
  loadAuditAction: LoadProjectAuditAction,
  initialProject = project,
) {
  const onProjectChanged = vi.fn();
  const view = render(
    <ProjectDrawer
      project={initialProject}
      members={[]}
      loadAuditAction={loadAuditAction}
      onProjectChanged={onProjectChanged}
    />,
  );
  return {
    ...view,
    rerenderProject(nextProject: typeof project) {
      view.rerender(
        <ProjectDrawer
          project={nextProject}
          members={[]}
          loadAuditAction={loadAuditAction}
          onProjectChanged={onProjectChanged}
        />,
      );
    },
  };
}

describe("ProjectDrawer audit loading and tabs", () => {
  beforeEach(() => vi.clearAllMocks());

  it("loads one project only on first audit activation and caches across reopen", async () => {
    const user = userEvent.setup();
    const loadAuditAction = vi.fn<LoadProjectAuditAction>().mockResolvedValue({
      ok: true,
      events,
    });
    renderDrawer(loadAuditAction);

    expect(loadAuditAction).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole("button", { name: "打开项目详情：SD-001 抗体项目" }),
    );
    expect(loadAuditAction).not.toHaveBeenCalled();
    await user.click(screen.getByRole("tab", { name: "操作记录" }));

    expect(await screen.findByText("编辑项目资料")).toBeVisible();
    expect(loadAuditAction).toHaveBeenCalledOnce();
    expect(loadAuditAction).toHaveBeenCalledWith("project-1");

    await user.click(screen.getByRole("button", { name: "关闭" }));
    await user.click(
      screen.getByRole("button", { name: "打开项目详情：SD-001 抗体项目" }),
    );
    expect(await screen.findByText("编辑项目资料")).toBeVisible();
    expect(loadAuditAction).toHaveBeenCalledOnce();
  });

  it("shows an inline error and retries a failed audit load", async () => {
    const user = userEvent.setup();
    const loadAuditAction = vi
      .fn<LoadProjectAuditAction>()
      .mockResolvedValueOnce({
        ok: false,
        code: "SAVE_FAILED",
        message: "操作记录加载失败，请重试",
      })
      .mockResolvedValueOnce({ ok: true, events });
    renderDrawer(loadAuditAction);

    await user.click(
      screen.getByRole("button", { name: "打开项目详情：SD-001 抗体项目" }),
    );
    await user.click(screen.getByRole("tab", { name: "操作记录" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "操作记录加载失败，请重试",
    );

    await user.click(screen.getByRole("button", { name: "重试加载操作记录" }));
    expect(await screen.findByText("编辑项目资料")).toBeVisible();
    expect(loadAuditAction).toHaveBeenCalledTimes(2);
  });

  it("shows a loading state while the audit request is pending", async () => {
    const user = userEvent.setup();
    let resolve!: (result: Awaited<ReturnType<LoadProjectAuditAction>>) => void;
    const loadAuditAction = vi.fn<LoadProjectAuditAction>().mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    renderDrawer(loadAuditAction);

    await user.click(
      screen.getByRole("button", { name: "打开项目详情：SD-001 抗体项目" }),
    );
    await user.click(screen.getByRole("tab", { name: "操作记录" }));
    expect(screen.getByRole("status")).toHaveTextContent("正在加载操作记录");

    resolve({ ok: true, events: [] });
    expect(await screen.findByText("暂无操作记录")).toBeVisible();
  });

  it("redirects on an expired session without rendering it as a load error", async () => {
    const user = userEvent.setup();
    const loadAuditAction = vi.fn<LoadProjectAuditAction>().mockResolvedValue({
      ok: false,
      code: "UNAUTHENTICATED",
      message: "登录状态已失效，请重新登录",
    });
    renderDrawer(loadAuditAction);

    await user.click(
      screen.getByRole("button", { name: "打开项目详情：SD-001 抗体项目" }),
    );
    await user.click(screen.getByRole("tab", { name: "操作记录" }));

    await waitFor(() => expect(redirectToLogin).toHaveBeenCalledOnce());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("refreshes an already loaded audit cache after a mutation succeeds", async () => {
    const user = userEvent.setup();
    const loadAuditAction = vi.fn<LoadProjectAuditAction>().mockResolvedValue({
      ok: true,
      events,
    });
    vi.mocked(updateProjectMetadataAction).mockResolvedValue({
      ok: true,
      result: {
        projectVersion: 3,
        project: {
          code: "SD-001",
          name: "更新后的抗体项目",
          customer: "启明生物",
          description: "抗体药物开发支持",
        },
      },
    });
    renderDrawer(loadAuditAction);

    await user.click(
      screen.getByRole("button", { name: "打开项目详情：SD-001 抗体项目" }),
    );
    await user.click(screen.getByRole("tab", { name: "操作记录" }));
    await screen.findByText("编辑项目资料");
    await user.click(screen.getByRole("tab", { name: "项目资料" }));
    const name = screen.getByLabelText("项目名称");
    await user.clear(name);
    await user.type(name, "更新后的抗体项目");
    await user.click(screen.getByRole("button", { name: "保存项目资料" }));

    await waitFor(() => expect(loadAuditAction).toHaveBeenCalledTimes(2));
  });

  it("reloads a stale audit once when the visible project version changes", async () => {
    const user = userEvent.setup();
    const loadAuditAction = vi
      .fn<LoadProjectAuditAction>()
      .mockResolvedValueOnce({ ok: true, events })
      .mockResolvedValueOnce({ ok: true, events: latestEvents });
    const view = renderDrawer(loadAuditAction);

    await user.click(
      screen.getByRole("button", { name: "打开项目详情：SD-001 抗体项目" }),
    );
    await user.click(screen.getByRole("tab", { name: "操作记录" }));
    expect(await screen.findByText(events[0].summary)).toBeVisible();

    view.rerenderProject({ ...project, version: 3 });

    expect(await screen.findByText(latestEvents[0].summary)).toBeVisible();
    expect(loadAuditAction).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(events[0].summary)).not.toBeInTheDocument();
  });

  it("invalidates a closed drawer cache and reloads it on reopen", async () => {
    const user = userEvent.setup();
    const loadAuditAction = vi
      .fn<LoadProjectAuditAction>()
      .mockResolvedValueOnce({ ok: true, events })
      .mockResolvedValueOnce({ ok: true, events: latestEvents });
    const view = renderDrawer(loadAuditAction);

    await user.click(
      screen.getByRole("button", { name: "打开项目详情：SD-001 抗体项目" }),
    );
    await user.click(screen.getByRole("tab", { name: "操作记录" }));
    expect(await screen.findByText(events[0].summary)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "关闭" }));

    view.rerenderProject({ ...project, version: 3 });
    expect(loadAuditAction).toHaveBeenCalledOnce();
    await user.click(
      screen.getByRole("button", { name: "打开项目详情：SD-001 抗体项目" }),
    );

    expect(await screen.findByText(latestEvents[0].summary)).toBeVisible();
    expect(loadAuditAction).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(events[0].summary)).not.toBeInTheDocument();
  });

  it("uses roving focus and linked tab and panel IDs", async () => {
    const user = userEvent.setup();
    const loadAuditAction = vi.fn<LoadProjectAuditAction>().mockResolvedValue({
      ok: true,
      events: [],
    });
    renderDrawer(loadAuditAction);
    await user.click(
      screen.getByRole("button", { name: "打开项目详情：SD-001 抗体项目" }),
    );

    const metadataTab = screen.getByRole("tab", { name: "项目资料" });
    metadataTab.focus();
    await user.keyboard("{ArrowRight}");
    const nodesTab = screen.getByRole("tab", { name: "节点设置" });
    expect(nodesTab).toHaveFocus();
    expect(nodesTab).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{End}");

    const auditTab = screen.getByRole("tab", { name: "操作记录" });
    const panel = screen.getByRole("tabpanel");
    expect(auditTab).toHaveFocus();
    expect(auditTab).toHaveAttribute("aria-selected", "true");
    expect(auditTab.id).not.toBe("");
    expect(panel).toHaveAttribute("aria-labelledby", auditTab.id);
    expect(auditTab).toHaveAttribute("aria-controls", panel.id);

    await user.keyboard("{ArrowLeft}");
    expect(nodesTab).toHaveFocus();
    await user.keyboard("{Home}");
    expect(metadataTab).toHaveFocus();
    expect(metadataTab).toHaveAttribute("aria-selected", "true");
  });
});
