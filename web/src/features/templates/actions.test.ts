import { revalidatePath } from "next/cache";
import { createTemplate, deleteTemplate, updateTemplate } from "./server/template-service";
import { requireUser } from "@/lib/authorization";
import {
  createTemplateAction,
  deleteTemplateAction,
  updateTemplateAction,
} from "./actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/authorization", () => ({ requireUser: vi.fn() }));
vi.mock("./server/template-service", () => ({
  createTemplate: vi.fn(),
  updateTemplate: vi.fn(),
  deleteTemplate: vi.fn(),
  TemplateServiceError: class TemplateServiceError extends Error {
    constructor(readonly code: string) {
      super(code);
    }
  },
}));

const actor = { id: "supervisor-1", role: "SUPERVISOR" as const, teamId: "team-1" };
const template = {
  id: "cm00000000000000000000001",
  name: "标准流程",
  description: null,
  teamId: "team-1",
  ownerId: "supervisor-1",
  departmentId: "dept-1",
  visibility: "DEPARTMENT" as const,
  forkedFromId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  nodes: [],
};

describe("template actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireUser).mockResolvedValue(actor);
  });

  it("authenticates, delegates a valid create, and revalidates templates and project creation", async () => {
    vi.mocked(createTemplate).mockResolvedValue(template);

    await expect(
      createTemplateAction({ name: "标准流程", nodes: ["需求确认"] }),
    ).resolves.toEqual({ ok: true, template });

    expect(requireUser).toHaveBeenCalledOnce();
    expect(createTemplate).toHaveBeenCalledWith(actor, {
      name: "标准流程",
      nodes: ["需求确认"],
    });
    expect(revalidatePath).toHaveBeenNthCalledWith(1, "/templates");
    expect(revalidatePath).toHaveBeenNthCalledWith(2, "/projects");
  });

  it("forwards forkedFromId when forking a template", async () => {
    const forkedTemplate = {
      ...template,
      visibility: "PRIVATE" as const,
      departmentId: null,
      forkedFromId: "source-1",
    };
    vi.mocked(createTemplate).mockResolvedValue(forkedTemplate);

    await expect(
      createTemplateAction({
        name: "标准流程（副本）",
        forkedFromId: "source-1",
        nodes: ["需求确认"],
      }),
    ).resolves.toEqual({ ok: true, template: forkedTemplate });

    expect(createTemplate).toHaveBeenCalledWith(actor, {
      name: "标准流程（副本）",
      forkedFromId: "source-1",
      nodes: ["需求确认"],
    });
  });

  it("returns Chinese validation errors without a mutation", async () => {
    await expect(createTemplateAction({ name: "", nodes: [] })).resolves.toEqual({
      ok: false,
      code: "VALIDATION_ERROR",
      message: "请填写模板名称并至少保留一个节点",
    });
    expect(createTemplate).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("keeps the committed template action successful when cache refresh rejects", async () => {
    vi.mocked(updateTemplate).mockResolvedValue(template);
    vi.mocked(revalidatePath).mockImplementationOnce(() => {
      throw new Error("cache unavailable");
    });

    await expect(
      updateTemplateAction({
        id: "cm00000000000000000000001",
        name: "标准流程",
        nodes: ["需求确认"],
      }),
    ).resolves.toEqual({ ok: true, template, refreshFailed: true });
  });

  it("maps service rejections to Chinese results and does not revalidate", async () => {
    vi.mocked(deleteTemplate).mockRejectedValueOnce({ code: "TEMPLATE_NOT_FOUND" });

    await expect(
      deleteTemplateAction("cm00000000000000000000001"),
    ).resolves.toEqual({
      ok: false,
      code: "NOT_FOUND",
      message: "模板不存在或无权访问",
    });

    vi.mocked(createTemplate).mockRejectedValueOnce({
      code: "SOURCE_TEMPLATE_NOT_FOUND",
    });
    await expect(
      createTemplateAction({
        name: "副本",
        forkedFromId: "ghost",
        nodes: ["节点"],
      }),
    ).resolves.toEqual({
      ok: false,
      code: "SOURCE_NOT_FOUND",
      message: "所选源模板不存在或不支持 Fork",
    });

    vi.mocked(createTemplate).mockRejectedValueOnce({ code: "NO_DEPARTMENT" });
    await expect(
      createTemplateAction({ name: "原创", nodes: ["节点"] }),
    ).resolves.toEqual({
      ok: false,
      code: "NO_DEPARTMENT",
      message: "当前账号尚未归属部门，请联系管理员分配部门后再创建原创模板",
    });

    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("returns a distinct authentication result for a revoked session", async () => {
    vi.mocked(requireUser).mockRejectedValue({ code: "UNAUTHENTICATED" });

    await expect(
      createTemplateAction({ name: "标准流程", nodes: ["需求确认"] }),
    ).resolves.toEqual({
      ok: false,
      code: "UNAUTHENTICATED",
      message: "登录状态已失效，请重新登录",
    });
    expect(createTemplate).not.toHaveBeenCalled();
  });

  it("keeps an unexpected rejection classified as SAVE_FAILED", async () => {
    vi.mocked(createTemplate).mockRejectedValue(new Error("database offline"));

    await expect(
      createTemplateAction({ name: "标准流程", nodes: ["需求确认"] }),
    ).resolves.toEqual({
      ok: false,
      code: "SAVE_FAILED",
      message: "保存失败，请重试",
    });
  });
});
