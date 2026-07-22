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

  it("announces completion, offers both next steps, and ends animation after two seconds", () => {
    mockReducedMotion(false);
    render(<CompletionCelebration />);

    const status = screen.getByRole("status");
    const icon = status.querySelector("svg");
    expect(status).toHaveTextContent("项目已完成");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(icon).toHaveClass("animate-pulse");
    expect(screen.getByRole("link", { name: "查看已完成项目" })).toHaveAttribute(
      "href",
      "/completed",
    );
    expect(screen.getByRole("link", { name: "返回在行项目" })).toHaveAttribute(
      "href",
      "/projects",
    );
    expect(confetti).toHaveBeenCalledWith(
      expect.objectContaining({ ticks: 120 }),
    );

    act(() => vi.advanceTimersByTime(1999));
    expect(screen.getByRole("status")).toHaveAttribute(
      "data-celebrating",
      "true",
    );
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByRole("status")).toHaveAttribute(
      "data-celebrating",
      "false",
    );
    expect(icon).not.toHaveClass("animate-pulse");
    expect(screen.getByRole("link", { name: "查看已完成项目" })).toBeVisible();
  });

  it("keeps the static success status but skips animation under reduced motion", () => {
    mockReducedMotion(true);
    render(<CompletionCelebration />);

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("项目已完成");
    expect(status.querySelector("svg")).not.toHaveClass("animate-pulse");
    expect(confetti).not.toHaveBeenCalled();
  });
});
