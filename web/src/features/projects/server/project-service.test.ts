import { db } from "@/lib/db";
import type { Actor } from "@/lib/authorization";
import { AuthorizationError } from "@/lib/authorization";
import {
  createTemplate,
  deleteTemplate,
  updateTemplate,
} from "@/features/templates/server/template-service";
import type { TemplateVisibility } from "@/features/templates/server/template-scope";
import { createProject } from "./project-service";

type StoredUser = {
  id: string;
  departmentId: string | null;
  managerId?: string | null;
};

type StoredTemplateNode = {
  id: string;
  templateId: string;
  name: string;
  sortOrder: number;
};

type StoredTemplate = {
  id: string;
  teamId: string;
  ownerId: string | null;
  departmentId: string | null;
  visibility: TemplateVisibility;
  forkedFromId: string | null;
  name: string;
  description: string | null;
  nodes: StoredTemplateNode[];
};

type StoredProjectNode = {
  id: string;
  projectId: string;
  name: string;
  sortOrder: number;
  status: "IN_PROGRESS" | "NOT_STARTED";
};

type StoredProject = {
  id: string;
  teamId: string;
  ownerId: string;
  code: string;
  name: string;
  customer: string;
  description: string;
  sourceTemplateId: string | null;
  nodes: StoredProjectNode[];
};

function matchesTemplateWhere(
  template: StoredTemplate,
  where: Record<string, unknown>,
): boolean {
  for (const [key, expected] of Object.entries(where)) {
    if (key === "OR" && Array.isArray(expected)) {
      if (
        !expected.some((branch) =>
          matchesTemplateWhere(template, branch as Record<string, unknown>),
        )
      ) {
        return false;
      }
      continue;
    }

    if (
      key === "visibility" &&
      typeof expected === "object" &&
      expected !== null &&
      "in" in expected &&
      Array.isArray((expected as { in: unknown }).in)
    ) {
      if (!(expected as { in: string[] }).in.includes(template.visibility)) {
        return false;
      }
      continue;
    }

    if ((template as Record<string, unknown>)[key] !== expected) {
      return false;
    }
  }
  return true;
}

const database = vi.hoisted(() => {
  const state = {
    users: [] as StoredUser[],
    templates: [] as StoredTemplate[],
    projects: [] as StoredProject[],
  };

  const transaction = {
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const user = state.users.find((item) => item.id === where.id);
        if (!user) return null;
        const manager = user.managerId
          ? state.users.find((item) => item.id === user.managerId)
          : null;
        return {
          departmentId: user.departmentId,
          manager: manager ? { departmentId: manager.departmentId } : null,
        };
      }),
    },
    nodeTemplate: {
      findFirst: vi.fn(
        async ({ where }: { where: Record<string, unknown> }) => {
          const template = state.templates.find((item) =>
            matchesTemplateWhere(item, where),
          );

          return template
            ? {
                ...structuredClone(template),
                nodes: structuredClone(template.nodes).sort(
                  (left, right) => left.sortOrder - right.sortOrder,
                ),
              }
            : null;
        },
      ),
      create: vi.fn(
        async ({
          data,
        }: {
          data: {
            name: string;
            description?: string | null;
            teamId: string;
            ownerId?: string | null;
            departmentId?: string | null;
            visibility?: TemplateVisibility;
            forkedFromId?: string | null;
            nodes: {
              create: Array<{ name: string; sortOrder: number }>;
            };
          };
        }) => {
          const id = `cm0000000000000000000000${state.templates.length + 2}`;
          const template: StoredTemplate = {
            id,
            teamId: data.teamId,
            ownerId: data.ownerId ?? null,
            departmentId: data.departmentId ?? null,
            visibility: data.visibility ?? "TEAM",
            forkedFromId: data.forkedFromId ?? null,
            name: data.name,
            description: data.description ?? null,
            nodes: data.nodes.create.map((node, index) => ({
              id: `created-template-node-${index + 1}`,
              templateId: id,
              ...node,
            })),
          };

          state.templates.push(template);
          return structuredClone(template);
        },
      ),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: {
            name: string;
            description?: string | null;
            visibility?: TemplateVisibility;
            forkedFromId?: string | null;
            nodes: {
              create: Array<{ name: string; sortOrder: number }>;
            };
          };
        }) => {
          const template = state.templates.find((item) => item.id === where.id);
          if (!template) throw new Error("Template not found");

          template.name = data.name;
          if ("description" in data) {
            template.description = data.description ?? null;
          }
          if (data.visibility !== undefined) {
            template.visibility = data.visibility;
          }
          if (data.forkedFromId !== undefined) {
            template.forkedFromId = data.forkedFromId;
          }
          template.nodes = data.nodes.create.map((node, index) => ({
            id: `updated-template-node-${index + 1}`,
            templateId: template.id,
            ...node,
          }));

          return structuredClone(template);
        },
      ),
      delete: vi.fn(async ({ where }: { where: { id: string } }) => {
        const index = state.templates.findIndex((item) => item.id === where.id);
        if (index < 0) throw new Error("Template not found");
        const [template] = state.templates.splice(index, 1);
        return structuredClone(template);
      }),
    },
    project: {
      findUnique: vi.fn(
        async ({
          where,
        }: {
          where: { teamId_code: { teamId: string; code: string } };
        }) =>
          state.projects.find(
            (project) =>
              project.teamId === where.teamId_code.teamId &&
              project.code === where.teamId_code.code,
          ) ?? null,
      ),
      create: vi.fn(
        async ({
          data,
        }: {
          data: Omit<StoredProject, "id" | "nodes"> & {
            nodes: {
              create: Array<
                Pick<StoredProjectNode, "name" | "sortOrder" | "status">
              >;
            };
          };
        }) => {
          const projectId = `project-${state.projects.length + 1}`;
          const project: StoredProject = {
            ...data,
            id: projectId,
            nodes: data.nodes.create.map((node, index) => ({
              ...node,
              id: `project-node-${index + 1}`,
              projectId,
            })),
          };

          state.projects.push(project);
          return structuredClone(project);
        },
      ),
    },
  };

  const fakeDb = {
    $transaction: vi.fn(
      async <T>(callback: (client: typeof transaction) => Promise<T>) => {
        const snapshot = structuredClone(state);

        try {
          return await callback(transaction);
        } catch (error) {
          state.users = snapshot.users;
          state.templates = snapshot.templates;
          state.projects = snapshot.projects;
          throw error;
        }
      },
    ),
    project: {
      findUniqueOrThrow: vi.fn(
        async ({ where }: { where: { id: string } }) => {
          const project = state.projects.find((item) => item.id === where.id);
          if (!project) throw new Error("Project not found");
          return structuredClone(project);
        },
      ),
    },
  };

  return { state, transaction, fakeDb };
});

vi.mock("@/lib/db", () => ({ db: database.fakeDb }));

const templateId = "cm00000000000000000000001";
const supervisor: Actor = {
  id: "supervisor-1",
  role: "SUPERVISOR",
  teamId: "team-1",
};
const memberDept1: Actor = {
  id: "member-1",
  role: "MEMBER",
  teamId: "team-1",
};
const memberOtherDept1: Actor = {
  id: "member-1b",
  role: "MEMBER",
  teamId: "team-1",
};
const memberDept2: Actor = {
  id: "member-2",
  role: "MEMBER",
  teamId: "team-1",
};
const memberNoDept: Actor = {
  id: "member-nodept",
  role: "MEMBER",
  teamId: "team-1",
};
const admin: Actor = {
  id: "admin-1",
  role: "ADMIN",
  teamId: "team-1",
};

function seedDefaultUsers() {
  database.state.users = [
    { id: "supervisor-1", departmentId: "dept-1" },
    { id: "supervisor-2", departmentId: "dept-2" },
    { id: "member-1", departmentId: null, managerId: "supervisor-1" },
    { id: "member-1b", departmentId: null, managerId: "supervisor-1" },
    { id: "member-2", departmentId: null, managerId: "supervisor-2" },
    { id: "member-nodept", departmentId: null, managerId: null },
    { id: "admin-1", departmentId: null },
  ];
}

describe("project creation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seedDefaultUsers();
    database.state.projects = [];
    database.state.templates = [
      {
        id: templateId,
        teamId: supervisor.teamId,
        ownerId: null,
        departmentId: null,
        visibility: "TEAM",
        forkedFromId: null,
        name: "标准流程",
        description: null,
        nodes: ["需求确认", "方案评审", "报价确认"].map((name, index) => ({
          id: `template-node-${index + 1}`,
          templateId,
          name,
          sortOrder: (index + 1) * 100,
        })),
      },
    ];
  });

  it("copies a template and starts only the first node", async () => {
    const project = await createProject(supervisor, {
      code: "BCT-26071",
      name: "抗体项目",
      customer: "启明生物",
      description: "",
      templateId,
    });

    expect(project.ownerId).toBe(supervisor.id);
    expect(project.sourceTemplateId).toBe(templateId);
    expect(project.nodes.map((node) => node.status)).toEqual([
      "IN_PROGRESS",
      "NOT_STARTED",
      "NOT_STARTED",
    ]);
    expect(project.nodes.map((node) => node.name)).toEqual([
      "需求确认",
      "方案评审",
      "报价确认",
    ]);
  });

  it("keeps project nodes unchanged after its template changes", async () => {
    const project = await createProject(supervisor, {
      code: "BCT-26072",
      name: "抗体项目",
      customer: "启明生物",
      description: "",
      templateId,
    });

    await updateTemplate(supervisor, {
      id: templateId,
      name: "标准流程",
      nodes: ["新节点"],
    });
    const stored = await db.project.findUniqueOrThrow({
      where: { id: project.id },
      include: { nodes: true },
    });

    expect(stored.nodes.map((node) => node.name)).toContain("需求确认");
  });

  it("does not load a template from another team", async () => {
    database.state.templates[0].teamId = "team-2";

    await expect(
      createProject(supervisor, {
        code: "BCT-26073",
        name: "跨团队项目",
        customer: "启明生物",
        description: "",
        templateId,
      }),
    ).rejects.toMatchObject({ code: "TEMPLATE_NOT_FOUND" });
    expect(database.state.projects).toHaveLength(0);
  });

  it("allows using own private fork or same-department template but blocks other department or other private fork", async () => {
    database.state.templates.push(
      {
        id: "dept-1-tpl",
        teamId: "team-1",
        ownerId: memberDept1.id,
        departmentId: "dept-1",
        visibility: "DEPARTMENT",
        forkedFromId: null,
        name: "一部模板",
        description: null,
        nodes: [{ id: "n1", templateId: "dept-1-tpl", name: "立项", sortOrder: 100 }],
      },
      {
        id: "dept-2-tpl",
        teamId: "team-1",
        ownerId: memberDept2.id,
        departmentId: "dept-2",
        visibility: "DEPARTMENT",
        forkedFromId: null,
        name: "二部模板",
        description: null,
        nodes: [{ id: "n2", templateId: "dept-2-tpl", name: "立项", sortOrder: 100 }],
      },
      {
        id: "private-fork-1",
        teamId: "team-1",
        ownerId: memberDept1.id,
        departmentId: null,
        visibility: "PRIVATE",
        forkedFromId: templateId,
        name: "我的私有副本",
        description: null,
        nodes: [{ id: "n3", templateId: "private-fork-1", name: "自用节点", sortOrder: 100 }],
      },
    );

    const ownForkProject = await createProject(memberDept1, {
      code: "BCT-FORK-1",
      name: "Fork项目",
      customer: "启明生物",
      description: "",
      templateId: "private-fork-1",
    });
    expect(ownForkProject.nodes.map((n) => n.name)).toEqual(["自用节点"]);

    const sameDeptProject = await createProject(memberOtherDept1, {
      code: "BCT-DEPT-1",
      name: "同部门项目",
      customer: "启明生物",
      description: "",
      templateId: "dept-1-tpl",
    });
    expect(sameDeptProject.nodes.map((n) => n.name)).toEqual(["立项"]);

    await expect(
      createProject(memberOtherDept1, {
        code: "BCT-PRIV-X",
        name: "越权私有",
        customer: "启明生物",
        description: "",
        templateId: "private-fork-1",
      }),
    ).rejects.toMatchObject({ code: "TEMPLATE_NOT_FOUND" });

    await expect(
      createProject(memberDept1, {
        code: "BCT-DEPT-X",
        name: "跨部门",
        customer: "启明生物",
        description: "",
        templateId: "dept-2-tpl",
      }),
    ).rejects.toMatchObject({ code: "TEMPLATE_NOT_FOUND" });
  });

  it("rejects a duplicate project code within the team", async () => {
    const input = {
      code: "BCT-26074",
      name: "抗体项目",
      customer: "启明生物",
      description: "",
      templateId,
    };

    await createProject(supervisor, input);

    await expect(createProject(supervisor, input)).rejects.toMatchObject({
      code: "PROJECT_CODE_EXISTS",
    });
  });

  it("maps an insert-time unique constraint race to a duplicate project code", async () => {
    const input = {
      code: "BCT-26076",
      name: "并发项目",
      customer: "启明生物",
      description: "",
      templateId,
    };
    database.transaction.project.create.mockRejectedValueOnce({
      code: "P2002",
    });

    await expect(createProject(supervisor, input)).rejects.toMatchObject({
      code: "PROJECT_CODE_EXISTS",
    });
    expect(database.transaction.project.findUnique).toHaveBeenCalledWith({
      where: {
        teamId_code: { teamId: supervisor.teamId, code: input.code },
      },
      select: { id: true },
    });
    expect(database.transaction.project.create).toHaveBeenCalledOnce();
    expect(database.state.projects).toHaveLength(0);
  });
});

describe("template mutations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seedDefaultUsers();
    database.state.projects = [];
    database.state.templates = [];
  });

  it("creates trimmed department-scoped template for supervisor or member", async () => {
    const supervisorTemplate = await createTemplate(supervisor, {
      name: " 标准流程 ",
      nodes: [" 需求确认 ", "方案评审"],
    });

    expect(supervisorTemplate.name).toBe("标准流程");
    expect(supervisorTemplate.visibility).toBe("DEPARTMENT");
    expect(supervisorTemplate.departmentId).toBe("dept-1");
    expect(supervisorTemplate.ownerId).toBe(supervisor.id);
    expect(
      supervisorTemplate.nodes.map(({ name, sortOrder }) => ({ name, sortOrder })),
    ).toEqual([
      { name: "需求确认", sortOrder: 100 },
      { name: "方案评审", sortOrder: 200 },
    ]);

    const memberTemplate = await createTemplate(memberDept1, {
      name: "成员流程",
      nodes: ["需求确认"],
    });
    expect(memberTemplate.visibility).toBe("DEPARTMENT");
    expect(memberTemplate.departmentId).toBe("dept-1");
    expect(memberTemplate.ownerId).toBe(memberDept1.id);
  });

  it("blocks original template creation for unassigned member but allows forking a TEAM template", async () => {
    database.state.templates = [
      {
        id: templateId,
        teamId: "team-1",
        ownerId: null,
        departmentId: null,
        visibility: "TEAM",
        forkedFromId: null,
        name: "团队公共流程",
        description: null,
        nodes: [{ id: "tn-1", templateId, name: "需求确认", sortOrder: 100 }],
      },
    ];

    await expect(
      createTemplate(memberNoDept, { name: "未分配部门原创", nodes: ["节点1"] }),
    ).rejects.toMatchObject({ code: "NO_DEPARTMENT" });

    const forked = await createTemplate(memberNoDept, {
      name: "我的私有分支",
      forkedFromId: templateId,
      nodes: ["需求确认"],
    });
    expect(forked.visibility).toBe("PRIVATE");
    expect(forked.departmentId).toBeNull();
    expect(forked.forkedFromId).toBe(templateId);
    expect(forked.ownerId).toBe(memberNoDept.id);
  });

  it("creates TEAM-scoped template for ADMIN", async () => {
    const template = await createTemplate(admin, {
      name: "全团队公共模板",
      nodes: ["节点A"],
    });

    expect(template.visibility).toBe("TEAM");
    expect(template.departmentId).toBeNull();
    expect(template.ownerId).toBe(admin.id);
  });

  it("forks same-department or TEAM originals as PRIVATE and rejects private or cross-department sources", async () => {
    database.state.templates = [
      {
        id: "dept1-orig",
        teamId: "team-1",
        ownerId: memberDept1.id,
        departmentId: "dept-1",
        visibility: "DEPARTMENT",
        forkedFromId: null,
        name: "一部原创",
        description: null,
        nodes: [{ id: "n1", templateId: "dept1-orig", name: "A", sortOrder: 100 }],
      },
      {
        id: "dept2-orig",
        teamId: "team-1",
        ownerId: memberDept2.id,
        departmentId: "dept-2",
        visibility: "DEPARTMENT",
        forkedFromId: null,
        name: "二部原创",
        description: null,
        nodes: [{ id: "n2", templateId: "dept2-orig", name: "B", sortOrder: 100 }],
      },
      {
        id: "priv-copy",
        teamId: "team-1",
        ownerId: memberDept1.id,
        departmentId: null,
        visibility: "PRIVATE",
        forkedFromId: "dept1-orig",
        name: "私有Fork",
        description: null,
        nodes: [{ id: "n3", templateId: "priv-copy", name: "C", sortOrder: 100 }],
      },
    ];

    const forked = await createTemplate(memberOtherDept1, {
      name: "一部原创（副本）",
      forkedFromId: "dept1-orig",
      nodes: ["A", "D"],
    });
    expect(forked.visibility).toBe("PRIVATE");
    expect(forked.departmentId).toBeNull();
    expect(forked.forkedFromId).toBe("dept1-orig");
    expect(forked.ownerId).toBe(memberOtherDept1.id);

    await expect(
      createTemplate(memberOtherDept1, {
        name: "二部副本",
        forkedFromId: "dept2-orig",
        nodes: ["B"],
      }),
    ).rejects.toMatchObject({ code: "SOURCE_TEMPLATE_NOT_FOUND" });

    await expect(
      createTemplate(memberDept1, {
        name: "套娃Fork",
        forkedFromId: "priv-copy",
        nodes: ["C"],
      }),
    ).rejects.toMatchObject({ code: "SOURCE_TEMPLATE_NOT_FOUND" });
  });

  it("enforces ownership on shared originals and hides private or cross-department templates", async () => {
    database.state.templates = [
      {
        id: "dept1-orig",
        teamId: "team-1",
        ownerId: memberDept1.id,
        departmentId: "dept-1",
        visibility: "DEPARTMENT",
        forkedFromId: null,
        name: "一部原创",
        description: null,
        nodes: [{ id: "n1", templateId: "dept1-orig", name: "A", sortOrder: 100 }],
      },
      {
        id: "dept2-orig",
        teamId: "team-1",
        ownerId: memberDept2.id,
        departmentId: "dept-2",
        visibility: "DEPARTMENT",
        forkedFromId: null,
        name: "二部原创",
        description: null,
        nodes: [{ id: "n2", templateId: "dept2-orig", name: "B", sortOrder: 100 }],
      },
      {
        id: "priv-copy",
        teamId: "team-1",
        ownerId: memberDept1.id,
        departmentId: null,
        visibility: "PRIVATE",
        forkedFromId: "dept1-orig",
        name: "私有Fork",
        description: null,
        nodes: [{ id: "n3", templateId: "priv-copy", name: "C", sortOrder: 100 }],
      },
    ];

    await expect(
      updateTemplate(memberOtherDept1, {
        id: "dept1-orig",
        name: "越权修改",
        nodes: ["X"],
      }),
    ).rejects.toBeInstanceOf(AuthorizationError);

    await expect(deleteTemplate(supervisor, "dept1-orig")).rejects.toBeInstanceOf(
      AuthorizationError,
    );

    await expect(
      updateTemplate(memberOtherDept1, {
        id: "priv-copy",
        name: "不可见私有",
        nodes: ["X"],
      }),
    ).rejects.toMatchObject({ code: "TEMPLATE_NOT_FOUND" });

    await expect(deleteTemplate(memberDept1, "dept2-orig")).rejects.toMatchObject({
      code: "TEMPLATE_NOT_FOUND",
    });
  });

  it("allows supervisor and admin to edit or delete legacy unowned TEAM templates while blocking members", async () => {
    database.state.templates = [
      {
        id: templateId,
        teamId: "team-1",
        ownerId: null,
        departmentId: null,
        visibility: "TEAM",
        forkedFromId: null,
        name: "历史公共模板",
        description: null,
        nodes: [{ id: "n1", templateId, name: "A", sortOrder: 100 }],
      },
    ];

    await expect(
      updateTemplate(memberDept1, {
        id: templateId,
        name: "成员篡改",
        nodes: ["X"],
      }),
    ).rejects.toBeInstanceOf(AuthorizationError);

    const updated = await updateTemplate(supervisor, {
      id: templateId,
      name: "历史公共模板-更新",
      nodes: ["A1"],
    });
    expect(updated.name).toBe("历史公共模板-更新");

    await expect(deleteTemplate(admin, templateId)).resolves.toMatchObject({
      id: templateId,
    });
  });

  it("keeps updateTemplate strictly scoped to name, description, and nodes without changing visibility", async () => {
    database.state.templates = [
      {
        id: "priv-copy",
        teamId: "team-1",
        ownerId: memberDept1.id,
        departmentId: null,
        visibility: "PRIVATE",
        forkedFromId: templateId,
        name: "我的副本",
        description: null,
        nodes: [{ id: "n1", templateId: "priv-copy", name: "A", sortOrder: 100 }],
      },
    ];

    const updated = await updateTemplate(memberDept1, {
      id: "priv-copy",
      name: "我的副本-改",
      nodes: ["A", "B"],
      // Runtime-injected extra fields must be stripped by updateTemplateSchema
      ...({ forkedFromId: undefined, visibility: "TEAM" } as Record<string, unknown>),
    } as Parameters<typeof updateTemplate>[1]);

    expect(updated.visibility).toBe("PRIVATE");
    expect(updated.forkedFromId).toBe(templateId);
    expect(updated.departmentId).toBeNull();
  });

  it("does not update or delete another team's template", async () => {
    database.state.templates = [
      {
        id: templateId,
        teamId: "team-2",
        ownerId: null,
        departmentId: null,
        visibility: "TEAM",
        forkedFromId: null,
        name: "其他团队流程",
        description: null,
        nodes: [],
      },
    ];

    await expect(
      updateTemplate(supervisor, {
        id: templateId,
        name: "已篡改",
        nodes: ["新节点"],
      }),
    ).rejects.toMatchObject({ code: "TEMPLATE_NOT_FOUND" });
    await expect(deleteTemplate(supervisor, templateId)).rejects.toMatchObject({
      code: "TEMPLATE_NOT_FOUND",
    });
    expect(database.state.templates[0].name).toBe("其他团队流程");
  });
});
