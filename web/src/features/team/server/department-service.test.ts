import { AuthorizationError } from "@/lib/authorization";
import type { Actor } from "@/lib/authorization";
import {
  createDepartment,
  deleteDepartment,
  listDepartments,
  renameDepartment,
  resolveDepartment,
  DepartmentServiceError,
} from "./department-service";

type StoredDepartment = {
  id: string;
  name: string;
  teamId: string;
  createdAt: Date;
  updatedAt: Date;
};

type StoredUser = {
  id: string;
  departmentId: string | null;
  role: "MEMBER" | "SUPERVISOR" | "ADMIN";
  deletedAt: Date | null;
};

const { state, dbMock } = vi.hoisted(() => {
  const state = {
    departments: [] as StoredDepartment[],
    users: [] as StoredUser[],
    nextId: 1,
  };
  const matches = (dept: StoredDepartment, where: Record<string, unknown>) =>
    Object.entries(where).every(([key, value]) => {
      if (
        value &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        "in" in value &&
        Array.isArray((value as { in: unknown }).in)
      ) {
        return ((value as { in: unknown[] }).in as unknown[]).includes(
          dept[key as keyof StoredDepartment],
        );
      }
      return dept[key as keyof StoredDepartment] === value;
    });
  return {
    state,
    dbMock: {
      department: {
        findMany: vi.fn(async ({ where, orderBy }: { where?: Record<string, unknown>; orderBy?: unknown }) => {
          const list = state.departments.filter((department) =>
            where ? matches(department, where) : true,
          );
          if (orderBy) list.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
          return list.map((department) => ({ ...department }));
        }),
        findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
          const department = state.departments.find((candidate) =>
            matches(candidate, where),
          );
          return department ? { ...department } : null;
        }),
        count: vi.fn(async ({ where }: { where: Record<string, unknown> }) =>
          state.departments.filter((department) => matches(department, where)).length,
        ),
        create: vi.fn(async ({ data }: { data: StoredDepartment }) => {
          if (
            state.departments.some(
              (department) =>
                department.teamId === data.teamId && department.name === data.name,
            )
          ) {
            throw { code: "P2002" };
          }
          const now = new Date("2026-07-22T08:00:00.000Z");
          const department: StoredDepartment = {
            id: `dept-${state.nextId++}`,
            createdAt: now,
            updatedAt: now,
            ...data,
          };
          state.departments.push(department);
          return { ...department };
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<StoredDepartment> }) => {
          const department = state.departments.find((candidate) => candidate.id === where.id);
          if (!department) throw new Error("missing department");
          if (
            data.name &&
            state.departments.some(
              (other) =>
                other.id !== department.id &&
                other.teamId === department.teamId &&
                other.name === data.name,
            )
          ) {
            throw { code: "P2002" };
          }
          Object.assign(department, data);
          return { ...department };
        }),
        delete: vi.fn(async ({ where }: { where: { id: string } }) => {
          const index = state.departments.findIndex(
            (candidate) => candidate.id === where.id,
          );
          if (index === -1) throw new Error("missing department");
          const [removed] = state.departments.splice(index, 1);
          return { ...removed };
        }),
      },
      user: {
        count: vi.fn(async ({ where }: { where: Record<string, unknown> }) =>
          state.users.filter((user) =>
            Object.entries(where).every(([key, value]) => user[key as keyof StoredUser] === value),
          ).length,
        ),
      },
    },
  };
});

vi.mock("@/lib/db", () => ({ db: dbMock }));

const admin: Actor = { id: "admin-1", role: "ADMIN", teamId: "team-1" };
const supervisor: Actor = { id: "sup-1", role: "SUPERVISOR", teamId: "team-1" };

function addDepartment(overrides: Partial<StoredDepartment> = {}) {
  const now = new Date("2026-07-22T08:00:00.000Z");
  const department: StoredDepartment = {
    id: `seed-dept-${state.nextId++}`,
    name: "测试部门",
    teamId: "team-1",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
  state.departments.push(department);
  return department;
}

describe("department service", () => {
  beforeEach(() => {
    state.departments.length = 0;
    state.users.length = 0;
    state.nextId = 1;
    vi.clearAllMocks();
  });

  it("lists departments of the actor team", async () => {
    addDepartment({ id: "dept-1", name: "一部" });
    addDepartment({ id: "dept-2", name: "二部" });
    addDepartment({ id: "dept-x", name: "他队", teamId: "team-2" });

    const list = await listDepartments(admin);
    expect(list.map((department) => department.id).sort()).toEqual([
      "dept-1",
      "dept-2",
    ]);
  });

  it("creates a department", async () => {
    const created = await createDepartment(admin, { name: "一部" });
    expect(created).toMatchObject({ name: "一部", teamId: "team-1" });
  });

  it("rejects a duplicate department name", async () => {
    addDepartment({ id: "dept-1", name: "一部" });
    await expect(createDepartment(admin, { name: "一部" })).rejects.toEqual(
      new DepartmentServiceError("DEPARTMENT_EXISTS"),
    );
  });

  it("forbids a supervisor from creating a department", async () => {
    await expect(createDepartment(supervisor, { name: "一部" })).rejects.toBeInstanceOf(
      AuthorizationError,
    );
  });

  it("renames a department", async () => {
    addDepartment({ id: "dept-1", name: "一部" });
    const renamed = await renameDepartment(admin, {
      departmentId: "dept-1",
      name: "新一部",
    });
    expect(renamed).toMatchObject({ id: "dept-1", name: "新一部" });
  });

  it("rejects renaming a non-existent department", async () => {
    await expect(
      renameDepartment(admin, { departmentId: "ghost", name: "x" }),
    ).rejects.toEqual(new DepartmentServiceError("DEPARTMENT_NOT_FOUND"));
  });

  it("rejects renaming to a duplicate name", async () => {
    addDepartment({ id: "dept-1", name: "一部" });
    addDepartment({ id: "dept-2", name: "二部" });
    await expect(
      renameDepartment(admin, { departmentId: "dept-1", name: "二部" }),
    ).rejects.toEqual(new DepartmentServiceError("DEPARTMENT_EXISTS"));
  });

  it("deletes an empty department", async () => {
    addDepartment({ id: "dept-1", name: "一部" });
    await deleteDepartment(admin, { departmentId: "dept-1" });
    expect(state.departments).toHaveLength(0);
  });

  it("refuses to delete a department that still has supervisors", async () => {
    addDepartment({ id: "dept-1", name: "一部" });
    state.users.push({
      id: "sup-1",
      departmentId: "dept-1",
      role: "SUPERVISOR",
      deletedAt: null,
    });
    await expect(deleteDepartment(admin, { departmentId: "dept-1" })).rejects.toEqual(
      new DepartmentServiceError("DEPARTMENT_IN_USE"),
    );
  });

  it("resolves a same-team department id", async () => {
    addDepartment({ id: "dept-1", name: "一部" });
    await expect(resolveDepartment(admin, "dept-1")).resolves.toBe("dept-1");
  });

  it("rejects a cross-team or non-existent department", async () => {
    addDepartment({ id: "dept-x", name: "他队", teamId: "team-2" });
    await expect(resolveDepartment(admin, "dept-x")).rejects.toEqual(
      new DepartmentServiceError("DEPARTMENT_NOT_FOUND"),
    );
    await expect(resolveDepartment(admin, "ghost")).rejects.toEqual(
      new DepartmentServiceError("DEPARTMENT_NOT_FOUND"),
    );
  });
});
