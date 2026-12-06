import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TeamUserActions } from "./member-row-actions";
import { TeamOrgTree } from "./team-org-tree";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const base = { createdAt: new Date(), updatedAt: new Date(), departmentId: null };
const adminSelf = {
  id: "admin-1", name: "当前管理员", login: "admin", role: "ADMIN" as const,
  active: true, managerId: null, ...base,
};
const supervisor = {
  id: "sup-1", name: "李主管", login: "li.sup", role: "SUPERVISOR" as const,
  active: true, managerId: null, ...base,
};
const memberUnder = {
  id: "member-1", name: "王明", login: "wang.ming", role: "MEMBER" as const,
  active: true, managerId: "sup-1", ...base,
};
const unassigned = {
  id: "member-2", name: "赵六", login: "zhao.liu", role: "MEMBER" as const,
  active: true, managerId: null, ...base,
};

function actions(overrides: Partial<TeamUserActions> = {}): TeamUserActions {
  return {
    createUser: vi.fn().mockResolvedValue({ ok: true, user: memberUnder }),
    updateUserRole: vi.fn().mockResolvedValue({ ok: true, user: memberUnder }),
    resetPassword: vi.fn().mockResolvedValue({ ok: true, user: memberUnder }),
    setUserActive: vi.fn().mockResolvedValue({ ok: true, user: memberUnder }),
    deleteUser: vi.fn().mockResolvedValue({ ok: true, user: memberUnder }),
    updateUserManager: vi.fn().mockResolvedValue({ ok: true, user: memberUnder }),
    ...overrides,
  };
}

describe("TeamOrgTree", () => {
  beforeEach(() => vi.clearAllMocks());

  it("groups members under their supervisor and lists the unassigned", () => {
    render(
      <TeamOrgTree
        actorId="admin-1"
        users={[adminSelf, supervisor, memberUnder, unassigned]}
        managers={[{ id: "sup-1", name: "李主管" }]}
        departments={[]}
        actions={actions()}
      />,
    );

    expect(screen.getByRole("heading", { name: "组织架构" })).toBeVisible();
    expect(screen.getByText("李主管")).toBeVisible();
    expect(screen.getByText("王明")).toBeVisible();
    expect(screen.getByText("赵六")).toBeVisible();
    expect(screen.getByText("未指派成员")).toBeVisible();
    // 成员行的「调整直属主管」入口存在。
    expect(
      screen.getByRole("button", { name: "调整王明的直属主管" }),
    ).toBeInTheDocument();
    // 超管可新增成员（弹窗内可选派主管）。
    expect(screen.getByRole("button", { name: "新增成员" })).toBeVisible();
  });

  it("hides the unassigned group when every member has a manager", () => {
    render(
      <TeamOrgTree
        actorId="admin-1"
        users={[adminSelf, supervisor, memberUnder]}
        managers={[{ id: "sup-1", name: "李主管" }]}
        departments={[]}
        actions={actions()}
      />,
    );

    expect(screen.queryByText("未指派成员")).toBeNull();
    expect(screen.getByText("王明")).toBeVisible();
  });

  it("shows login and row actions on supervisor and admin cards and guards self actions", () => {
    render(
      <TeamOrgTree
        actorId="admin-1"
        users={[adminSelf, supervisor, memberUnder]}
        managers={[{ id: "sup-1", name: "李主管" }]}
        departments={[]}
        actions={actions()}
      />,
    );

    expect(screen.getByText("li.sup")).toBeVisible();
    expect(screen.getByText("admin")).toBeVisible();
    expect(
      screen.getByRole("button", { name: "重置李主管的密码" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "修改李主管的角色" }),
    ).toBeInTheDocument();

    // 管理员自身卡片支持重置自己密码，但禁止改角色/停用/删除自己。
    expect(
      screen.getByRole("button", { name: "重置当前管理员的密码" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "修改当前管理员的角色" })).toBeNull();
  });

  it("allows an admin to reset a supervisor password from the parent card", async () => {
    const user = userEvent.setup();
    const teamActions = actions({
      resetPassword: vi.fn().mockResolvedValue({ ok: true, user: supervisor }),
    });
    render(
      <TeamOrgTree
        actorId="admin-1"
        users={[adminSelf, supervisor, memberUnder]}
        managers={[{ id: "sup-1", name: "李主管" }]}
        departments={[]}
        actions={teamActions}
      />,
    );

    await user.click(screen.getByRole("button", { name: "重置李主管的密码" }));
    await user.type(screen.getByLabelText("新密码"), "NewSupervisor123!");
    await user.click(screen.getByRole("button", { name: "确认重置" }));

    await waitFor(() =>
      expect(teamActions.resetPassword).toHaveBeenCalledWith({
        userId: "sup-1",
        password: "NewSupervisor123!",
      }),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("renders disabled status badge on an inactive supervisor card", () => {
    render(
      <TeamOrgTree
        actorId="admin-1"
        users={[adminSelf, { ...supervisor, active: false }]}
        managers={[]}
        departments={[]}
        actions={actions()}
      />,
    );

    expect(screen.getByText("已停用")).toBeVisible();
  });
});
