import { render, screen } from "@testing-library/react";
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
});
