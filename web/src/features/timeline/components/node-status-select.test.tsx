import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { redirectToLogin } from "@/features/auth/client/redirect-to-login";
import {
  updateNodeAction,
  type UpdateNodeActionResult,
} from "@/features/timeline/actions";
import { NodeStatusSelect } from "./node-status-select";

vi.mock("@/features/timeline/actions", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/features/timeline/actions")
  >();
  return { ...actual, updateNodeAction: vi.fn() };
});
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@/features/auth/client/redirect-to-login", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/features/auth/client/redirect-to-login")
  >();
  return { ...actual, redirectToLogin: vi.fn() };
});

const baseProps = {
  projectId: "project-1",
  projectVersion: 1,
  nodeId: "node-1",
  onCommitted: vi.fn(),
};

function deferredAction() {
  let resolve!: (result: UpdateNodeActionResult) => void;
  const promise = new Promise<UpdateNodeActionResult>((done) => {
    resolve = done;
  });
  vi.mocked(updateNodeAction).mockReturnValueOnce(promise);
  return { resolve };
}

describe("NodeStatusSelect", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("updates immediately and rolls back with a Chinese Sonner error", async () => {
    const user = userEvent.setup();
    const pending = deferredAction();
    render(<NodeStatusSelect {...baseProps} value="IN_PROGRESS" />);

    await user.click(screen.getByRole("combobox", { name: "节点状态：进行中" }));
    await user.click(screen.getByRole("option", { name: "已完成" }));

    expect(screen.getByTestId("node-status-icon")).toHaveAttribute(
      "data-status",
      "COMPLETED",
    );
    expect(updateNodeAction).toHaveBeenCalledWith({
      projectId: "project-1",
      nodeId: "node-1",
      expectedVersion: 1,
      status: "COMPLETED",
    });

    pending.resolve({
      ok: false,
      code: "SAVE_FAILED",
      message: "保存失败，请重试",
    });

    await waitFor(() =>
      expect(screen.getByTestId("node-status-icon")).toHaveAttribute(
        "data-status",
        "IN_PROGRESS",
      ),
    );
    expect(toast.error).toHaveBeenCalledWith("保存失败，请重试");
  });

  it("does not reopen a completed node until confirmation", async () => {
    const user = userEvent.setup();
    vi.mocked(updateNodeAction).mockResolvedValue({
      ok: true,
      result: {
        projectVersion: 2,
        changedNodes: [
          {
            id: "node-1",
            status: "IN_PROGRESS",
            plannedCompletedAt: null,
            actualCompletedAt: null,
          },
        ],
        shouldPromptProjectCompletion: false,
      },
    });
    render(<NodeStatusSelect {...baseProps} value="COMPLETED" />);

    await user.click(screen.getByRole("combobox", { name: "节点状态：已完成" }));
    await user.click(screen.getByRole("option", { name: "进行中" }));

    expect(updateNodeAction).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "确认撤销完成" }));

    expect(updateNodeAction).toHaveBeenCalledWith({
      projectId: "project-1",
      nodeId: "node-1",
      expectedVersion: 1,
      status: "IN_PROGRESS",
    });
  });

  it("redirects to login when the session expires during an edit", async () => {
    const user = userEvent.setup();
    vi.mocked(updateNodeAction).mockResolvedValue({
      ok: false,
      code: "UNAUTHENTICATED",
      message: "登录状态已失效，请重新登录",
    });
    render(<NodeStatusSelect {...baseProps} value="IN_PROGRESS" />);

    await user.click(screen.getByRole("combobox", { name: "节点状态：进行中" }));
    await user.click(screen.getByRole("option", { name: "已完成" }));

    await waitFor(() => expect(redirectToLogin).toHaveBeenCalledOnce());
    expect(toast.error).not.toHaveBeenCalled();
  });
});
