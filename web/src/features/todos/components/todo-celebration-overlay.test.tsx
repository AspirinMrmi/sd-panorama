import { act, fireEvent, render, screen } from "@testing-library/react";
import confetti from "canvas-confetti";
import { ENCOURAGEMENT_MESSAGES } from "@/features/todos/encouragements";
import { TodoCelebrationOverlay } from "./todo-celebration-overlay";

vi.mock("canvas-confetti", () => ({
  default: Object.assign(vi.fn(), {
    reset: vi.fn(),
  }),
}));

const EXPECTED_COLORS = [
  "#0d9488",
  "#2dd4bf",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#3b82f6",
  "#8b5cf6",
];

function mockReducedMotion(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockReturnValue({
      matches,
      media: "(prefers-reduced-motion: reduce)",
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
}

describe("TodoCelebrationOverlay", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    window.localStorage.clear();
    mockReducedMotion(false);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders nothing and fires no confetti when open is false", () => {
    render(
      <TodoCelebrationOverlay
        open={false}
        completedCount={4}
        todayYmd="2026-12-06"
        triggerKey={0}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(confetti).not.toHaveBeenCalled();
  });

  it("fires 3 waves of confetti, renders gradient quote with no close-hint copy, and auto-closes at 2800ms + 380ms", () => {
    const onClose = vi.fn();
    render(
      <TodoCelebrationOverlay
        open={true}
        completedCount={5}
        todayYmd="2026-12-06"
        triggerKey={1}
        onClose={onClose}
      />,
    );

    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveAttribute("aria-atomic", "true");
    expect(status).toHaveClass("sd-todo-celebrate-backdrop", "is-entering");
    expect(status).toHaveTextContent("今日待办已全部完成 · 5 / 5 项");

    // 绝不渲染任何提示性关闭文案
    expect(status.textContent).not.toMatch(/点击任意处|按\s*Esc|关闭/i);
    expect(status.textContent).not.toContain("逾期");

    // 炫彩流光大字鼓励语来自 120 条鼓励语库
    const quoteEl = status.querySelector(".sd-todo-gradient-quote");
    expect(quoteEl).toBeInTheDocument();
    expect(quoteEl).toHaveClass("text-3xl", "sm:text-5xl", "font-black");
    expect(ENCOURAGEMENT_MESSAGES).toContain(quoteEl?.textContent);

    // 舞台装饰元素：极光底晕、4 枚星芒、渐变勋章与双层光环
    expect(status.querySelector(".sd-todo-aurora-glow")).toBeInTheDocument();
    expect(status.querySelectorAll(".sd-todo-sparkle")).toHaveLength(4);
    expect(status.querySelector(".sd-todo-celebrate-medal")).toBeInTheDocument();
    expect(status.querySelectorAll(".sd-todo-celebrate-ring")).toHaveLength(2);

    // 第 1 波（0ms）：3 次发射
    expect(confetti).toHaveBeenCalledTimes(3);
    expect(confetti).toHaveBeenNthCalledWith(1, {
      particleCount: 55,
      angle: 62,
      spread: 52,
      origin: { x: 0.06, y: 0.88 },
      colors: EXPECTED_COLORS,
      zIndex: 610,
    });
    expect(confetti).toHaveBeenNthCalledWith(2, {
      particleCount: 55,
      angle: 118,
      spread: 52,
      origin: { x: 0.94, y: 0.88 },
      colors: EXPECTED_COLORS,
      zIndex: 610,
    });
    expect(confetti).toHaveBeenNthCalledWith(3, {
      particleCount: 45,
      spread: 360,
      startVelocity: 26,
      origin: { x: 0.5, y: 0.34 },
      colors: EXPECTED_COLORS,
      zIndex: 610,
    });

    // 第 2 波（320ms）：+2 次发射
    act(() => vi.advanceTimersByTime(319));
    expect(confetti).toHaveBeenCalledTimes(3);
    act(() => vi.advanceTimersByTime(1));
    expect(confetti).toHaveBeenCalledTimes(5);
    expect(confetti).toHaveBeenNthCalledWith(4, {
      particleCount: 35,
      spread: 360,
      origin: { x: 0.26, y: 0.3 },
      colors: EXPECTED_COLORS,
      zIndex: 610,
    });
    expect(confetti).toHaveBeenNthCalledWith(5, {
      particleCount: 35,
      spread: 360,
      origin: { x: 0.74, y: 0.3 },
      colors: EXPECTED_COLORS,
      zIndex: 610,
    });

    // 第 3 波（660ms）：+1 次发射
    act(() => vi.advanceTimersByTime(339));
    expect(confetti).toHaveBeenCalledTimes(5);
    act(() => vi.advanceTimersByTime(1));
    expect(confetti).toHaveBeenCalledTimes(6);
    expect(confetti).toHaveBeenNthCalledWith(6, {
      particleCount: 45,
      spread: 360,
      origin: { x: 0.5, y: 0.24 },
      colors: EXPECTED_COLORS,
      zIndex: 610,
    });

    // 停留 2800ms 后进入淡出阶段 is-leaving
    act(() => vi.advanceTimersByTime(2800 - 660 - 1));
    expect(status).not.toHaveClass("is-leaving");
    expect(onClose).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(status).toHaveClass("is-leaving");
    expect(status).not.toHaveClass("is-entering");
    expect(onClose).not.toHaveBeenCalled();

    // 380ms 淡出完成后调用 onClose
    act(() => vi.advanceTimersByTime(379));
    expect(onClose).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("skips confetti and closes directly at 2800ms under prefers-reduced-motion", () => {
    mockReducedMotion(true);
    const onClose = vi.fn();

    render(
      <TodoCelebrationOverlay
        open={true}
        completedCount={3}
        todayYmd="2026-12-06"
        triggerKey={1}
        onClose={onClose}
      />,
    );

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("今日待办已全部完成 · 3 / 3 项");
    expect(status).not.toHaveClass("is-entering");
    expect(status.querySelectorAll(".sd-todo-celebrate-ring")).toHaveLength(0);

    const quoteEl = status.querySelector(".sd-todo-gradient-quote");
    expect(ENCOURAGEMENT_MESSAGES).toContain(quoteEl?.textContent);
    expect(confetti).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(2799));
    expect(onClose).not.toHaveBeenCalled();
    expect(confetti).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(status).not.toHaveClass("is-leaving");
  });

  it("closes immediately on backdrop click and cancels pending timers", () => {
    const onClose = vi.fn();
    render(
      <TodoCelebrationOverlay
        open={true}
        completedCount={2}
        todayYmd="2026-12-06"
        triggerKey={1}
        onClose={onClose}
      />,
    );

    expect(confetti).toHaveBeenCalledTimes(3);

    fireEvent.click(screen.getByRole("status"));
    expect(onClose).toHaveBeenCalledTimes(1);

    act(() => vi.advanceTimersByTime(4000));
    expect(confetti).toHaveBeenCalledTimes(3);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes immediately on Escape key and ignores non-Escape keys", () => {
    const onClose = vi.fn();
    render(
      <TodoCelebrationOverlay
        open={true}
        completedCount={2}
        todayYmd="2026-12-06"
        triggerKey={1}
        onClose={onClose}
      />,
    );

    fireEvent.keyDown(document, { key: "Enter" });
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    act(() => vi.advanceTimersByTime(4000));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("picks a new encouragement on triggerKey change and cleans up timers on unmount", () => {
    const onClose = vi.fn();
    const { rerender, unmount } = render(
      <TodoCelebrationOverlay
        open={true}
        completedCount={2}
        todayYmd="2026-12-06"
        triggerKey={1}
        onClose={onClose}
      />,
    );

    const firstQuote = screen
      .getByRole("status")
      .querySelector(".sd-todo-gradient-quote")?.textContent;

    rerender(
      <TodoCelebrationOverlay
        open={true}
        completedCount={3}
        todayYmd="2026-12-06"
        triggerKey={2}
        onClose={onClose}
      />,
    );

    const secondQuote = screen
      .getByRole("status")
      .querySelector(".sd-todo-gradient-quote")?.textContent;
    expect(secondQuote).not.toBe(firstQuote);
    expect(confetti).toHaveBeenCalledTimes(6);

    unmount();

    fireEvent.keyDown(document, { key: "Escape" });
    act(() => vi.advanceTimersByTime(4000));
    expect(onClose).not.toHaveBeenCalled();
    expect(confetti).toHaveBeenCalledTimes(6);
  });
});
