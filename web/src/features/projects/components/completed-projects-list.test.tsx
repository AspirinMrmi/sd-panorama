import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { restoreProjectAction } from "@/features/projects/complete-actions";
import { redirectToLogin } from "@/features/auth/client/redirect-to-login";
import { CompletedProjectsList } from "./completed-projects-list";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/features/projects/complete-actions", () => ({
  restoreProjectAction: vi.fn(),
}));
vi.mock("@/features/projects/manage-actions", () => ({
  updateProjectMetadataAction: vi.fn(),
  addProjectNodeAction: vi.fn(),
  updateProjectNodeAction: vi.fn(),
  deleteProjectNodeAction: vi.fn(),
  reorderProjectNodesAction: vi.fn(),
}));
vi.mock("@/features/audit/actions", () => ({
  loadProjectAuditAction: vi.fn().mockResolvedValue({ ok: true, events: [] }),
}));
vi.mock("@/features/auth/client/redirect-to-login", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/features/auth/client/redirect-to-login")
  >();
  return { ...actual, redirectToLogin: vi.fn() };
});

const project = {
  id: "project-1",
  code: "SD-001",
  name: "抗体项目",
  customer: "启明生物",
  description: "",
  owner: { id: "member-1", name: "林悦" },
  version: 6,
  updatedAt: "2026-07-22T02:24:00.000Z",
  completedAt: "2026-07-22T18:30:00.000Z",
  nodes: [],
};

describe("CompletedProjectsList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows archive fields without a restore command to members", () => {
    render(
      <CompletedProjectsList
        projects={[project]}
        canRestore={false}
        canDelete={false}
        members={[]}
      />,
    );

    expect(screen.getByText("SD-001 抗体项目")).toBeVisible();
    expect(screen.getByText("启明生物")).toBeVisible();
    expect(screen.getByText("林悦")).toBeVisible();
    expect(screen.getByText("2026-07-23")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "恢复为进行中" }),
    ).not.toBeInTheDocument();
  });

  it("lets a supervisor confirm restoration and removes the project from archive", async () => {
    const user = userEvent.setup();
    vi.mocked(restoreProjectAction).mockResolvedValueOnce({
      ok: true,
      result: {
        projectId: "project-1",
        projectVersion: 7,
        status: "ACTIVE",
        completedAt: null,
      },
    });
    render(
      <CompletedProjectsList projects={[project]} canRestore canDelete={false} members={[]} />,
    );

    await user.click(screen.getByRole("button", { name: "恢复为进行中" }));
    const dialog = screen.getByRole("alertdialog");
    await user.click(
      within(dialog).getByRole("button", { name: "确认恢复" }),
    );

    expect(restoreProjectAction).toHaveBeenCalledWith({
      projectId: "project-1",
      expectedVersion: 6,
    });
    await waitFor(() =>
      expect(screen.queryByText("SD-001 抗体项目")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("暂无已完成项目")).toBeVisible();
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  it("preserves the archived row and restores the button after an action reject", async () => {
    const user = userEvent.setup();
    vi.mocked(restoreProjectAction).mockRejectedValueOnce(
      new Error("network failed"),
    );
    render(
      <CompletedProjectsList projects={[project]} canRestore canDelete={false} members={[]} />,
    );

    await user.click(screen.getByRole("button", { name: "恢复为进行中" }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "确认恢复",
      }),
    );

    expect(await screen.findByText("操作失败，请重试")).toBeVisible();
    expect(screen.getByText("SD-001 抗体项目")).toBeVisible();
    expect(screen.getByRole("button", { name: "确认恢复" })).toBeEnabled();
  });

  it("redirects to login when restoration reports an expired session", async () => {
    const user = userEvent.setup();
    vi.mocked(restoreProjectAction).mockResolvedValueOnce({
      ok: false,
      code: "UNAUTHENTICATED",
      message: "登录状态已失效，请重新登录",
    });
    render(
      <CompletedProjectsList projects={[project]} canRestore canDelete={false} members={[]} />,
    );

    await user.click(screen.getByRole("button", { name: "恢复为进行中" }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "确认恢复",
      }),
    );

    await waitFor(() => expect(redirectToLogin).toHaveBeenCalledOnce());
    expect(screen.queryByText("登录状态已失效，请重新登录")).not.toBeInTheDocument();
  });
});
