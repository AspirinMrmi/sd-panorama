import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { redirectToLogin } from "@/features/auth/client/redirect-to-login";
import { ProjectForm } from "./project-form";

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
}));
vi.mock("@/features/auth/client/redirect-to-login", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/features/auth/client/redirect-to-login")
  >();
  return { ...actual, redirectToLogin: vi.fn() };
});

const project = {
  id: "project-1",
  version: 4,
  code: "SD-001",
  name: "原项目",
  customer: "启明生物",
  description: "项目说明",
};

beforeEach(() => {
  vi.clearAllMocks();
});

it("commits metadata without bundling audit data into the mutation result", async () => {
  const user = userEvent.setup();
  const result = {
    projectVersion: 5,
    project: {
      code: "SD-001",
      name: "更新后的项目",
      customer: "启明生物",
      description: "项目说明",
    },
  };
  const action = vi.fn().mockResolvedValue({
    ok: true,
    result,
  });
  const onSaved = vi.fn();
  render(
    <ProjectForm
      project={project}
      action={action}
      onSaved={onSaved}
    />,
  );

  const name = screen.getByLabelText("项目名称");
  await user.clear(name);
  await user.type(name, "更新后的项目");
  await user.click(screen.getByRole("button", { name: "保存项目资料" }));

  await waitFor(() => expect(onSaved).toHaveBeenCalledWith(result));
  expect(toast.success).toHaveBeenCalledWith("项目资料已保存");
  expect(toast.error).not.toHaveBeenCalled();
});

it("recovers after the metadata action rejects and allows retrying", async () => {
  const user = userEvent.setup();
  const result = {
    projectVersion: 5,
    project: {
      code: "SD-001",
      name: "更新后的项目",
      customer: "启明生物",
      description: "项目说明",
    },
  };
  const action = vi
    .fn()
    .mockRejectedValueOnce(new Error("network unavailable"))
    .mockResolvedValueOnce({ ok: true, result });
  const onSaved = vi.fn();
  render(
    <ProjectForm
      project={project}
      action={action}
      onSaved={onSaved}
    />,
  );

  const name = screen.getByLabelText("项目名称");
  await user.clear(name);
  await user.type(name, "更新后的项目");
  await user.click(screen.getByRole("button", { name: "保存项目资料" }));

  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith("操作失败，请重试"),
  );
  expect(name).toHaveValue("更新后的项目");
  expect(onSaved).not.toHaveBeenCalled();
  expect(
    screen.getByRole("button", { name: "保存项目资料" }),
  ).toBeEnabled();

  await user.click(screen.getByRole("button", { name: "保存项目资料" }));

  await waitFor(() => expect(action).toHaveBeenCalledTimes(2));
  expect(onSaved).toHaveBeenCalledWith(result);
});

it("redirects to login instead of showing a save error for an expired session", async () => {
  const user = userEvent.setup();
  const action = vi.fn().mockResolvedValue({
    ok: false,
    code: "UNAUTHENTICATED",
    message: "登录状态已失效，请重新登录",
  });
  render(<ProjectForm project={project} action={action} onSaved={vi.fn()} />);

  await user.click(screen.getByRole("button", { name: "保存项目资料" }));

  await waitFor(() => expect(redirectToLogin).toHaveBeenCalledOnce());
  expect(toast.error).not.toHaveBeenCalled();
});
