import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WeeklyReport } from "./weekly-report";

const mockAction = vi.hoisted(() => vi.fn());
const mockDomToCanvas = vi.hoisted(() => vi.fn());
const mockPdfSave = vi.hoisted(() => vi.fn());
const mockPdfAddImage = vi.hoisted(() => vi.fn());
const mockPdfAddPage = vi.hoisted(() => vi.fn());

vi.mock("../actions", () => ({
  generateWeeklyReportAction: mockAction,
}));

vi.mock("modern-screenshot", () => ({
  domToCanvas: mockDomToCanvas,
}));

vi.mock("jspdf", () => ({
  default: class {
    internal = { pageSize: { getWidth: () => 210, getHeight: () => 297 } };
    addImage = mockPdfAddImage;
    addPage = mockPdfAddPage;
    save = mockPdfSave;
  },
}));

const MARKDOWN = "# 本周周报\n\n- 项目 A（进行中）\n- 项目 B（阻塞）\n";

function stubClipboard() {
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    configurable: true,
  });
}

describe("WeeklyReport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubClipboard();
  });

  it("renders the report as friendly HTML instead of raw markdown", async () => {
    mockAction.mockResolvedValue({
      ok: true,
      report: MARKDOWN,
      weekLabel: "2026-07-20 ~ 2026-07-26",
      generatedAt: new Date().toISOString(),
    });

    render(<WeeklyReport hasSubordinates />);
    await userEvent.click(
      screen.getByRole("button", { name: "生成本周周报" }),
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "本周周报" }),
    ).toBeVisible();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByText("# 本周周报")).not.toBeInTheDocument();
  });

  it("copies the raw markdown text", async () => {
    mockAction.mockResolvedValue({
      ok: true,
      report: MARKDOWN,
      weekLabel: "2026-07-20 ~ 2026-07-26",
      generatedAt: new Date().toISOString(),
    });

    render(<WeeklyReport hasSubordinates />);
    await userEvent.click(
      screen.getByRole("button", { name: "生成本周周报" }),
    );
    await screen.findByRole("heading", { level: 1, name: "本周周报" });

    await userEvent.click(screen.getByRole("button", { name: /复制/ }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(MARKDOWN);
  });

  it("shows the empty state when there are no subordinates", () => {
    render(<WeeklyReport hasSubordinates={false} />);
    expect(
      screen.getByText("当前团队暂无在行项目，暂无可汇总数据"),
    ).toBeVisible();
  });

  it("exports the rendered report as a PDF file", async () => {
    mockDomToCanvas.mockResolvedValue({
      width: 800,
      height: 1200,
      toDataURL: () => "data:image/png;base64,xx",
    });
    mockAction.mockResolvedValue({
      ok: true,
      report: MARKDOWN,
      weekLabel: "2026-07-20 ~ 2026-07-26",
      generatedAt: new Date().toISOString(),
    });

    render(<WeeklyReport hasSubordinates />);
    await userEvent.click(
      screen.getByRole("button", { name: "生成本周周报" }),
    );
    await screen.findByRole("heading", { level: 1, name: "本周周报" });

    await userEvent.click(screen.getByRole("button", { name: /下载 PDF/ }));

    expect(mockDomToCanvas).toHaveBeenCalledTimes(1);
    expect(mockPdfSave).toHaveBeenCalledWith("周报_2026-07-20_2026-07-26.pdf");
  });
});
