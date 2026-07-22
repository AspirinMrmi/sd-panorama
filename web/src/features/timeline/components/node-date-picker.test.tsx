import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import {
  updateNodeAction,
  type UpdateNodeActionResult,
} from "@/features/timeline/actions";
import { NodeDatePicker } from "./node-date-picker";

vi.mock("@/features/timeline/actions", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/features/timeline/actions")
  >();
  return { ...actual, updateNodeAction: vi.fn() };
});
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const baseProps = {
  projectId: "project-1",
  projectVersion: 1,
  nodeId: "node-1",
  plannedCompletedAt: null,
  actualCompletedAt: null,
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

describe("NodeDatePicker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-07-22T02:30:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("optimistically saves a planned day in Asia/Shanghai and rolls back", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const pending = deferredAction();
    render(<NodeDatePicker {...baseProps} status="NOT_STARTED" />);

    await user.click(screen.getByRole("button", { name: "未排期" }));
    await user.click(screen.getByRole("button", { name: /2026年7月23日/ }));

    expect(screen.getByRole("button", { name: "计划 2026-07-23" })).toBeVisible();
    expect(updateNodeAction).toHaveBeenCalledWith({
      projectId: "project-1",
      nodeId: "node-1",
      expectedVersion: 1,
      plannedCompletedAt: new Date("2026-07-22T16:00:00.000Z"),
    });

    pending.resolve({
      ok: false,
      code: "SAVE_FAILED",
      message: "保存失败，请重试",
    });

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "未排期" })).toBeVisible(),
    );
    expect(toast.error).toHaveBeenCalledWith("保存失败，请重试");
  });

  it("edits actualCompletedAt for completed nodes without changing the plan", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.mocked(updateNodeAction).mockResolvedValue({
      ok: true,
      result: {
        projectVersion: 2,
        changedNodes: [
          {
            id: "node-1",
            status: "COMPLETED",
            plannedCompletedAt: new Date("2026-07-25T16:00:00.000Z"),
            actualCompletedAt: new Date("2026-07-23T16:00:00.000Z"),
          },
        ],
        shouldPromptProjectCompletion: false,
      },
    });
    render(
      <NodeDatePicker
        {...baseProps}
        status="COMPLETED"
        plannedCompletedAt={new Date("2026-07-25T16:00:00.000Z")}
        actualCompletedAt={new Date("2026-07-21T16:00:00.000Z")}
      />,
    );

    expect(screen.getByRole("button", { name: "实际 2026-07-22" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "实际 2026-07-22" }));
    await user.click(screen.getByRole("button", { name: /2026年7月24日/ }));

    expect(updateNodeAction).toHaveBeenCalledWith({
      projectId: "project-1",
      nodeId: "node-1",
      expectedVersion: 1,
      actualCompletedAt: new Date("2026-07-23T16:00:00.000Z"),
    });
  });
});
