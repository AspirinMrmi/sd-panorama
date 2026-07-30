"use client";

import { useRef, useState, useTransition } from "react";
import { Check, Copy, Download, Loader2 } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import jsPDF from "jspdf";
import { domToCanvas } from "modern-screenshot";
import { generateWeeklyReportAction } from "../actions";
import { EmptyState } from "@/components/empty-state";

type WeeklyReportProps = {
  hasSubordinates: boolean;
};

/**
 * 渲染样式刻意与系统主体保持一致：
 * - 正文采用 prose-sm（14px），与工作台 text-sm 主体字号一致，不再放大到 16px。
 * - 标题仅比正文略大（h1=16px / h2、h3=14px 且加粗），避免出现"标题过大、字号超出主体"的失衡。
 */
const PROSE_CLASS =
  "prose prose-sm max-w-none rounded-lg border border-border bg-surface-2 p-4 " +
  "text-foreground " +
  "prose-headings:mt-3 prose-headings:mb-1.5 prose-headings:font-semibold prose-headings:text-foreground " +
  "prose-h1:text-base prose-h2:text-sm prose-h3:text-sm " +
  "prose-p:text-foreground prose-li:text-foreground prose-strong:text-foreground " +
  "prose-pre:bg-slate-900 prose-pre:text-slate-100 prose-pre:text-xs " +
  "prose-a:text-brand prose-th:text-left prose-table:text-sm";

export function WeeklyReport({ hasSubordinates }: WeeklyReportProps) {
  const [isPending, startTransition] = useTransition();
  const [report, setReport] = useState<string | null>(null);
  const [weekLabel, setWeekLabel] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  function handleGenerate() {
    setError(null);
    startTransition(async () => {
      const result = await generateWeeklyReportAction();
      if (result.ok) {
        setReport(result.report);
        setWeekLabel(result.weekLabel);
      } else {
        setError(result.message);
      }
    });
  }

  async function handleCopy() {
    if (!report) return;
    await navigator.clipboard.writeText(report);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleDownloadPdf() {
    const node = reportRef.current;
    if (!node || !report) return;
    setIsExporting(true);
    try {
      // modern-screenshot 走浏览器原生渲染（SVG foreignObject），能正确处理
      // Tailwind v4 的 oklch / lab 颜色；html2canvas 自带颜色解析器会把这类
      // 颜色抛成 "unsupported color function" 错误。
      const canvas = await domToCanvas(node, {
        scale: 2,
        backgroundColor: "#ffffff",
      });

      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF("p", "mm", "a4");
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const imgWidth = pageWidth;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;

      let heightLeft = imgHeight;
      let position = 0;
      pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;
      while (heightLeft > 0) {
        position -= pageHeight;
        pdf.addPage();
        pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      const fileName = `周报_${weekLabel.replace(/ ~ /g, "_")}.pdf`;
      pdf.save(fileName);
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <article className="rounded-lg border border-border bg-surface-2 p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-foreground">本周团队周报</h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            基于团队在行项目与异常统计，由大模型一键生成
          </p>
        </div>
        <button
          type="button"
          onClick={handleGenerate}
          disabled={isPending}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-brand bg-brand px-3 py-1.5 text-sm font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : null}
          {isPending ? "生成中…" : "生成本周周报"}
        </button>
      </div>

      {error ? (
        <p className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      {!report && !error && !isPending ? (
        <EmptyState
          className="mt-6 rounded-lg border border-dashed border-border bg-muted"
          title={
            hasSubordinates
              ? "点击右上角「生成本周周报」即可一键生成"
              : "当前团队暂无在行项目，暂无可汇总数据"
          }
        />
      ) : null}

      {report ? (
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              统计区间：{weekLabel}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isExporting}
                className="inline-flex items-center gap-1 text-xs text-brand hover:underline disabled:opacity-60"
              >
                {isExporting ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                ) : (
                  <Download className="size-3.5" aria-hidden />
                )}
                {isExporting ? "导出中…" : "下载 PDF"}
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 text-xs text-brand hover:underline"
              >
                {copied ? (
                  <Check className="size-3.5" aria-hidden />
                ) : (
                  <Copy className="size-3.5" aria-hidden />
                )}
                {copied ? "已复制" : "复制"}
              </button>
            </div>
          </div>
          <div className="max-h-[60vh] overflow-auto">
            <div ref={reportRef} className={`pdf-capture ${PROSE_CLASS}`}>
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{report}</ReactMarkdown>
            </div>
          </div>
        </div>
      ) : null}
    </article>
  );
}
