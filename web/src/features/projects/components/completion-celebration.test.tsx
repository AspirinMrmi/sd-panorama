import { act, render, screen } from "@testing-library/react";
import confetti from "canvas-confetti";
import { CompletionCelebration } from "./completion-celebration";

vi.mock("canvas-confetti", () => ({ default: vi.fn() }));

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

describe("CompletionCelebration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("announces completion, runs confetti exactly once, and unmounts after two seconds", () => {
    mockReducedMotion(false);
    render(<CompletionCelebration />);

    expect(screen.getByRole("status")).toHaveTextContent("项目已完成");
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    expect(confetti).toHaveBeenCalledOnce();

    act(() => vi.advanceTimersByTime(1999));
    expect(screen.getByRole("status")).toBeVisible();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("keeps the static success status but skips animation under reduced motion", () => {
    mockReducedMotion(true);
    render(<CompletionCelebration />);

    expect(screen.getByRole("status")).toHaveTextContent("项目已完成");
    expect(confetti).not.toHaveBeenCalled();
  });
});
