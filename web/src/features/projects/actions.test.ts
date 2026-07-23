import { revalidatePath } from "next/cache";
import { requireUser, type Actor } from "@/lib/authorization";
import {
  createProject,
  ProjectServiceError,
} from "@/features/projects/server/project-service";
import { createProjectAction } from "./actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/authorization", () => ({ requireUser: vi.fn() }));
vi.mock("@/features/projects/server/project-service", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/features/projects/server/project-service")
  >();

  return { ...actual, createProject: vi.fn() };
});
const actor: Actor = {
  id: "supervisor-1",
  role: "SUPERVISOR",
  teamId: "team-1",
};
const templateId = "cm00000000000000000000001";

describe("createProjectAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireUser).mockResolvedValue(actor);
    vi.mocked(createProject).mockResolvedValue({ id: "project-1" } as never);
  });

  it("authenticates, validates, creates, and revalidates projects", async () => {
    const formData = new FormData();
    formData.set("code", " BCT-26071 ");
    formData.set("name", " 抗体项目 ");
    formData.set("customer", " 启明生物 ");
    formData.set("description", " 首批项目 ");
    formData.set("templateId", templateId);

    const result = await createProjectAction(undefined, formData);

    expect(requireUser).toHaveBeenCalledOnce();
    expect(createProject).toHaveBeenCalledWith(actor, {
      code: "BCT-26071",
      name: "抗体项目",
      customer: "启明生物",
      description: "首批项目",
      templateId,
    });
    expect(revalidatePath).toHaveBeenCalledWith("/projects");
    expect(result).toEqual({ ok: true, projectId: "project-1" });
  });

  it("returns a validation message without calling the service", async () => {
    const result = await createProjectAction(undefined, new FormData());

    expect(result).toEqual({
      ok: false,
      code: "VALIDATION_ERROR",
      message: "请检查项目表单后重试",
    });
    expect(createProject).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("maps duplicate codes to a user-facing message", async () => {
    vi.mocked(createProject).mockRejectedValue(
      new ProjectServiceError("PROJECT_CODE_EXISTS"),
    );
    const formData = new FormData();
    formData.set("code", "BCT-26071");
    formData.set("name", "抗体项目");
    formData.set("customer", "启明生物");
    formData.set("description", "");
    formData.set("templateId", templateId);

    const result = await createProjectAction(undefined, formData);

    expect(result).toEqual({
      ok: false,
      code: "PROJECT_CODE_EXISTS",
      message: "项目编号已存在",
    });
  });

  it("returns a distinct result when authentication expires during creation", async () => {
    vi.mocked(requireUser).mockRejectedValue({ code: "UNAUTHENTICATED" });
    const formData = new FormData();
    formData.set("code", "BCT-26071");
    formData.set("name", "抗体项目");
    formData.set("customer", "启明生物");

    await expect(createProjectAction(undefined, formData)).resolves.toEqual({
      ok: false,
      code: "UNAUTHENTICATED",
      message: "登录状态已失效，请重新登录",
    });
    expect(createProject).not.toHaveBeenCalled();
  });

  it("does not misclassify a database failure as authentication", async () => {
    vi.mocked(createProject).mockRejectedValue(new Error("database offline"));
    const formData = new FormData();
    formData.set("code", "BCT-26071");
    formData.set("name", "抗体项目");
    formData.set("customer", "启明生物");
    formData.set("templateId", templateId);

    await expect(createProjectAction(undefined, formData)).resolves.toEqual({
      ok: false,
      code: "SAVE_FAILED",
      message: "创建项目失败，请稍后重试",
    });
  });
});
