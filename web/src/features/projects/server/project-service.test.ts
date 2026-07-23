import { db } from "@/lib/db";
import type { Actor } from "@/lib/authorization";
import { AuthorizationError } from "@/lib/authorization";
import {
  createTemplate,
  deleteTemplate,
  updateTemplate,
} from "@/features/templates/server/template-service";
import { createProject } from "./project-service";

type StoredTemplateNode = {
  id: string;
  templateId: string;
  name: string;
  sortOrder: number;
};

type StoredTemplate = {
  id: string;
  teamId: string;
  name: string;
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

const database = vi.hoisted(() => {
  const state = {
    templates: [] as StoredTemplate[],
    projects: [] as StoredProject[],
  };

  const transaction = {
    nodeTemplate: {
      findFirst: vi.fn(
        async ({ where }: { where: { id: string; teamId: string } }) => {
          const template = state.templates.find(
            (item) => item.id === where.id && item.teamId === where.teamId,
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
            teamId: string;
            nodes: {
              create: Array<{ name: string; sortOrder: number }>;
            };
          };
        }) => {
          const id = `cm0000000000000000000000${state.templates.length + 2}`;
          const template: StoredTemplate = {
            id,
            teamId: data.teamId,
            name: data.name,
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
            nodes: {
              create: Array<{ name: string; sortOrder: number }>;
            };
          };
        }) => {
          const template = state.templates.find((item) => item.id === where.id);
          if (!template) throw new Error("Template not found");

          template.name = data.name;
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

describe("project creation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    database.state.projects = [];
    database.state.templates = [
      {
        id: templateId,
        teamId: supervisor.teamId,
        name: "标准流程",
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

  it("rejects a duplicate project code within the team", async () => {
    const input = {
      code: "BCT-26074",
      name: "抗体项目",
      customer: "启明生物",
      description: "",
      templateId: null,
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
      templateId: null,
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

  it("creates a blank project with no nodes", async () => {
    const project = await createProject(supervisor, {
      code: "BCT-26075",
      name: "空白项目",
      customer: "启明生物",
      description: "",
      templateId: null,
    });

    expect(project.nodes).toEqual([]);
    expect(project.sourceTemplateId).toBeNull();
  });
});

describe("template mutations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    database.state.projects = [];
    database.state.templates = [];
  });

  it("creates trimmed nodes in stable sort increments", async () => {
    const template = await createTemplate(supervisor, {
      name: " 标准流程 ",
      nodes: [" 需求确认 ", "方案评审"],
    });

    expect(template.name).toBe("标准流程");
    expect(template.nodes.map(({ name, sortOrder }) => ({ name, sortOrder }))).toEqual([
      { name: "需求确认", sortOrder: 100 },
      { name: "方案评审", sortOrder: 200 },
    ]);
  });

  it("prevents a member from reaching the database", async () => {
    const member: Actor = { ...supervisor, role: "MEMBER" };

    await expect(
      createTemplate(member, { name: "标准流程", nodes: ["需求确认"] }),
    ).rejects.toBeInstanceOf(AuthorizationError);
    expect(database.fakeDb.$transaction).not.toHaveBeenCalled();
  });

  it("does not update or delete another team's template", async () => {
    database.state.templates = [
      {
        id: templateId,
        teamId: "team-2",
        name: "其他团队流程",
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
