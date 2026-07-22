import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { restoreProjectAction } from "@/features/projects/complete-actions";
import { CompletedProjectsList } from "./completed-projects-list";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/features/projects/complete-actions", () => ({
  restoreProjectAction: vi.fn(),
}));

const project = {
  id: "project-1",
  name: "抗体项目",
  customer: "启明生物",
  owner: { id: "member-1", name: "林悦" },
  version: 6,
  completedAt: "2026-07-22T18:30:00.000Z",
};

describe("CompletedProjectsList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows archive fields without a restore command to members", () => {
    render(<CompletedProjectsList projects={[project]} canRestore={false} />);

    expect(screen.getByText("抗体项目")).toBeVisible();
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
    render(<CompletedProjectsList projects={[project]} canRestore />);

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
      expect(screen.queryByText("抗体项目")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("暂无已完成项目")).toBeVisible();
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  it("preserves the archived row and restores the button after an action reject", async () => {
    const user = userEvent.setup();
    vi.mocked(restoreProjectAction).mockRejectedValueOnce(
      new Error("network failed"),
    );
    render(<CompletedProjectsList projects={[project]} canRestore />);

    await user.click(screen.getByRole("button", { name: "恢复为进行中" }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "确认恢复",
      }),
    );

    expect(await screen.findByText("操作失败，请重试")).toBeVisible();
    expect(screen.getByText("抗体项目")).toBeVisible();
    expect(screen.getByRole("button", { name: "确认恢复" })).toBeEnabled();
  });
});
