import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { CreateProjectAction } from "@/features/projects/actions";
import { NewProjectDialog } from "./new-project-dialog";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

const templateId = "cm00000000000000000000001";

describe("NewProjectDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows inline validation without calling the action", async () => {
    const user = userEvent.setup();
    const action = vi.fn<CreateProjectAction>();
    render(
      <NewProjectDialog
        action={action}
        templates={[{ id: templateId, name: "标准流程" }]}
      />,
    );

    await user.click(screen.getByRole("button", { name: "新建项目" }));
    await user.click(screen.getByRole("button", { name: "创建项目" }));

    expect(screen.getByText("请输入项目编号")).toBeVisible();
    expect(screen.getByText("请输入项目名称")).toBeVisible();
    expect(screen.getByText("请输入客户名称")).toBeVisible();
    expect(action).not.toHaveBeenCalled();
  });

  it("submits exact FormData, closes, and opens the new project", async () => {
    const user = userEvent.setup();
    const action = vi
      .fn<CreateProjectAction>()
      .mockResolvedValue({ ok: true, projectId: "project-1" });
    render(
      <NewProjectDialog
        action={action}
        templates={[{ id: templateId, name: "标准流程" }]}
      />,
    );

    await user.click(screen.getByRole("button", { name: "新建项目" }));
    await user.type(screen.getByLabelText("项目编号"), "BCT-26071");
    await user.type(screen.getByLabelText("项目名称"), "抗体项目");
    await user.type(screen.getByLabelText("客户"), "启明生物");
    await user.type(screen.getByLabelText("项目描述"), "首批项目");
    await user.selectOptions(screen.getByLabelText("节点模板"), templateId);
    await user.click(screen.getByRole("button", { name: "创建项目" }));

    await waitFor(() => expect(action).toHaveBeenCalledOnce());
    const [previousState, submitted] = action.mock.calls[0];
    expect(previousState).toBeUndefined();
    expect(Object.fromEntries(submitted.entries())).toEqual({
      code: "BCT-26071",
      name: "抗体项目",
      customer: "启明生物",
      description: "首批项目",
      templateId,
    });
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/projects?open=project-1");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("offers creating a project without a template", async () => {
    const user = userEvent.setup();
    const action = vi
      .fn<CreateProjectAction>()
      .mockResolvedValue({ ok: true, projectId: "project-2" });
    render(<NewProjectDialog action={action} templates={[]} />);

    await user.click(screen.getByRole("button", { name: "新建项目" }));

    expect(
      screen.getByRole("option", { name: "不使用模板，从空白开始" }),
    ).toHaveValue("");
  });
});
