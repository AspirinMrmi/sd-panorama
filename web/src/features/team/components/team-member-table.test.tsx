import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { redirectToLogin } from "@/features/auth/client/redirect-to-login";
import type { TeamUserActions } from "./member-row-actions";
import { TeamMemberTable } from "./team-member-table";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/features/auth/client/redirect-to-login", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/features/auth/client/redirect-to-login")
  >();
  return { ...actual, redirectToLogin: vi.fn() };
});

const users = [
  {
    id: "admin-1",
    name: "当前管理员",
    login: "admin",
    role: "ADMIN" as const,
    active: true,
    managerId: null,
    departmentId: null,
    createdAt: new Date("2026-07-22T08:00:00.000Z"),
    updatedAt: new Date("2026-07-22T08:00:00.000Z"),
  },
  {
    id: "member-1",
    name: "王明",
    login: "wang.ming",
    role: "MEMBER" as const,
    active: true,
    managerId: null,
    departmentId: null,
    createdAt: new Date("2026-07-22T08:00:00.000Z"),
    updatedAt: new Date("2026-07-22T08:00:00.000Z"),
  },
];

const departments = [{ id: "dept-1", name: "一部" }];

function actions(overrides: Partial<TeamUserActions> = {}): TeamUserActions {
  return {
    createUser: vi.fn().mockResolvedValue({ ok: true, user: users[1] }),
    updateUserRole: vi.fn().mockResolvedValue({
      ok: true,
      user: { ...users[1], role: "SUPERVISOR" },
    }),
    resetPassword: vi.fn().mockResolvedValue({ ok: true, user: users[1] }),
    setUserActive: vi.fn().mockResolvedValue({
      ok: true,
      user: { ...users[1], active: false },
    }),
    deleteUser: vi.fn().mockResolvedValue({ ok: true, user: users[1] }),
    updateUserManager: vi.fn().mockResolvedValue({ ok: true, user: users[1] }),
    ...overrides,
  };
}

describe("TeamMemberTable", () => {
  beforeEach(() => vi.clearAllMocks());

  it("renders safe account columns and no sensitive fields", () => {
    render(<TeamMemberTable actorId="admin-1" actorRole="ADMIN" users={users} actions={actions()} />);

    expect(screen.getByRole("columnheader", { name: "姓名" })).toBeVisible();
    expect(screen.getByRole("columnheader", { name: "登录账号" })).toBeVisible();
    expect(screen.getByRole("columnheader", { name: "角色" })).toBeVisible();
    expect(screen.getByRole("columnheader", { name: "状态" })).toBeVisible();
    expect(screen.getByText("wang.ming")).toBeVisible();
    expect(screen.queryByText(/passwordHash|old-hash|beforeValue|afterValue/)).toBeNull();
  });

  it("renders a drag handle for every member row", () => {
    render(<TeamMemberTable actorId="admin-1" actorRole="ADMIN" users={users} actions={actions()} />);

    expect(
      screen.getByRole("button", { name: "拖动排序 当前管理员" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "拖动排序 王明" })).toBeInTheDocument();
  });

  it("creates a member through an accessible dialog and refreshes", async () => {
    const user = userEvent.setup();
    const teamActions = actions();
    render(
      <TeamMemberTable
        actorId="admin-1"
        actorRole="ADMIN"
        users={users}
        actions={teamActions}
        departments={departments}
      />,
    );

    await user.click(screen.getByRole("button", { name: "新增成员" }));
    const dialog = screen.getByRole("dialog", { name: "新增成员" });
    await user.type(within(dialog).getByLabelText("姓名"), "林悦");
    await user.type(within(dialog).getByLabelText("登录账号"), "lin.yue");
    await user.type(within(dialog).getByLabelText("初始密码"), "ChangeMe123!");
    await user.click(within(dialog).getByLabelText("角色"));
    await user.click(screen.getByRole("option", { name: "主管" }));
    await user.click(within(dialog).getByLabelText("所属部门"));
    await user.click(screen.getByRole("option", { name: "一部" }));
    await user.click(within(dialog).getByRole("button", { name: "创建账号" }));

    await waitFor(() =>
      expect(teamActions.createUser).toHaveBeenCalledWith({
        name: "林悦",
        login: "lin.yue",
        password: "ChangeMe123!",
        role: "SUPERVISOR",
        departmentId: "dept-1",
      }),
    );
    expect(refresh).toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "新增成员" })).toBeNull();
  });

  it("restores pending, preserves input, and shows Chinese feedback when action rejects", async () => {
    const user = userEvent.setup();
    const teamActions = actions({
      createUser: vi.fn().mockRejectedValue(new Error("network failed")),
    });
    render(<TeamMemberTable actorId="admin-1" actorRole="ADMIN" users={users} actions={teamActions} />);

    await user.click(screen.getByRole("button", { name: "新增成员" }));
    await user.type(screen.getByLabelText("姓名"), "保留姓名");
    await user.type(screen.getByLabelText("登录账号"), "keep.input");
    await user.type(screen.getByLabelText("初始密码"), "ChangeMe123!");
    await user.click(screen.getByRole("button", { name: "创建账号" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("提交失败，请稍后重试");
    expect(screen.getByLabelText("姓名")).toHaveValue("保留姓名");
    expect(screen.getByLabelText("登录账号")).toHaveValue("keep.input");
    expect(screen.getByRole("button", { name: "创建账号" })).toBeEnabled();
  });

  it("changes a role and resets a password through member dialogs", async () => {
    const user = userEvent.setup();
    const teamActions = actions();
    render(
      <TeamMemberTable
        actorId="admin-1"
        actorRole="ADMIN"
        users={users}
        actions={teamActions}
        departments={departments}
      />,
    );

    const memberRow = screen.getByRole("row", { name: /王明/ });
    await user.click(within(memberRow).getByRole("button", { name: "修改王明的角色" }));
    await user.click(screen.getByLabelText("新角色"));
    await user.click(screen.getByRole("option", { name: "主管" }));
    await user.click(screen.getByLabelText("所属部门"));
    await user.click(screen.getByRole("option", { name: "一部" }));
    await user.click(screen.getByRole("button", { name: "保存角色" }));
    await waitFor(() =>
      expect(teamActions.updateUserRole).toHaveBeenCalledWith({
        userId: "member-1",
        role: "SUPERVISOR",
        departmentId: "dept-1",
      }),
    );

    await user.click(within(memberRow).getByRole("button", { name: "重置王明的密码" }));
    await user.type(screen.getByLabelText("新密码"), "A-new-password-123");
    await user.click(screen.getByRole("button", { name: "确认重置" }));
    await waitFor(() =>
      expect(teamActions.resetPassword).toHaveBeenCalledWith({
        userId: "member-1",
        password: "A-new-password-123",
      }),
    );
  });

  it("shows the bcrypt byte-limit error without submitting a reset", async () => {
    const user = userEvent.setup();
    const teamActions = actions();
    render(<TeamMemberTable actorId="admin-1" actorRole="ADMIN" users={users} actions={teamActions} />);

    const memberRow = screen.getByRole("row", { name: /王明/ });
    await user.click(within(memberRow).getByRole("button", { name: "重置王明的密码" }));
    await user.type(screen.getByLabelText("新密码"), "密".repeat(25));
    await user.click(screen.getByRole("button", { name: "确认重置" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "密码不能超过 72 个 UTF-8 字节",
    );
    expect(teamActions.resetPassword).not.toHaveBeenCalled();
  });

  it("confirms activation changes with an AlertDialog", async () => {
    const user = userEvent.setup();
    const teamActions = actions();
    render(<TeamMemberTable actorId="admin-1" actorRole="ADMIN" users={users} actions={teamActions} />);

    const memberRow = screen.getByRole("row", { name: /王明/ });
    await user.click(within(memberRow).getByRole("button", { name: "停用王明" }));
    const alert = screen.getByRole("alertdialog", { name: "停用账号" });
    await user.click(within(alert).getByRole("button", { name: "确认停用" }));

    await waitFor(() =>
      expect(teamActions.setUserActive).toHaveBeenCalledWith({
        userId: "member-1",
        active: false,
      }),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("does not offer self disable or self demotion controls", () => {
    render(<TeamMemberTable actorId="admin-1" actorRole="ADMIN" users={users} actions={actions()} />);
    const ownRow = screen.getByRole("row", { name: /当前管理员/ });

    expect(within(ownRow).queryByRole("button", { name: /修改.*角色/ })).toBeNull();
    expect(within(ownRow).queryByRole("button", { name: /停用/ })).toBeNull();
    expect(within(ownRow).queryByRole("button", { name: /删除/ })).toBeNull();
  });

  it("deletes a member through an AlertDialog", async () => {
    const user = userEvent.setup();
    const teamActions = actions();
    render(<TeamMemberTable actorId="admin-1" actorRole="ADMIN" users={users} actions={teamActions} />);

    const memberRow = screen.getByRole("row", { name: /王明/ });
    await user.click(within(memberRow).getByRole("button", { name: "删除王明" }));
    const alert = screen.getByRole("alertdialog", { name: "删除成员" });
    await user.click(within(alert).getByRole("button", { name: "确认删除" }));

    await waitFor(() =>
      expect(teamActions.deleteUser).toHaveBeenCalledWith({ userId: "member-1" }),
    );
    expect(refresh).toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog", { name: "删除成员" })).toBeNull();
  });

  it("redirects to login when a member action reports an expired session", async () => {
    const user = userEvent.setup();
    const teamActions = actions({
      createUser: vi.fn().mockResolvedValue({
        ok: false,
        code: "UNAUTHENTICATED",
        message: "登录状态已失效，请重新登录",
      }),
    });
    render(<TeamMemberTable actorId="admin-1" actorRole="ADMIN" users={users} actions={teamActions} />);

    await user.click(screen.getByRole("button", { name: "新增成员" }));
    await user.type(screen.getByLabelText("姓名"), "林悦");
    await user.type(screen.getByLabelText("登录账号"), "lin.yue");
    await user.type(screen.getByLabelText("初始密码"), "ChangeMe123!");
    await user.click(screen.getByRole("button", { name: "创建账号" }));

    await waitFor(() => expect(redirectToLogin).toHaveBeenCalledOnce());
    expect(screen.queryByText("登录状态已失效，请重新登录")).not.toBeInTheDocument();
  });

  it("hides admin-only controls for a supervisor viewing an administrator", async () => {
    const user = userEvent.setup();
    render(
      <TeamMemberTable
        actorId="supervisor-1"
        actorRole="SUPERVISOR"
        users={users}
        actions={actions()}
      />,
    );

    const adminRow = screen.getByRole("row", { name: /当前管理员/ });
    expect(within(adminRow).queryByRole("button", { name: /修改.*角色/ })).toBeNull();
    expect(within(adminRow).queryByRole("button", { name: /重置.*密码/ })).toBeNull();
    expect(within(adminRow).queryByRole("button", { name: /停用/ })).toBeNull();
    expect(within(adminRow).queryByRole("button", { name: /删除/ })).toBeNull();

    await user.click(screen.getByRole("button", { name: "新增成员" }));
    const dialog = screen.getByRole("dialog", { name: "新增成员" });
    await user.click(within(dialog).getByLabelText("角色"));
    expect(screen.queryByRole("option", { name: "管理员" })).toBeNull();
    expect(screen.getByRole("option", { name: "成员" })).toBeVisible();
    expect(screen.getByRole("option", { name: "主管" })).toBeVisible();
  });

  it("lets a supervisor reset a member password through the dialog", async () => {
    const user = userEvent.setup();
    const teamActions = actions();
    render(
      <TeamMemberTable
        actorId="supervisor-1"
        actorRole="SUPERVISOR"
        users={users}
        actions={teamActions}
      />,
    );

    const memberRow = screen.getByRole("row", { name: /王明/ });
    await user.click(within(memberRow).getByRole("button", { name: "重置王明的密码" }));
    await user.type(screen.getByLabelText("新密码"), "A-new-password-123");
    await user.click(screen.getByRole("button", { name: "确认重置" }));

    await waitFor(() =>
      expect(teamActions.resetPassword).toHaveBeenCalledWith({
        userId: "member-1",
        password: "A-new-password-123",
      }),
    );
  });
});
