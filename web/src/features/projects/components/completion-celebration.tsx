"use client";

import confetti from "canvas-confetti";
import { ArrowLeft, CheckCircle2, ListChecks } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export function CompletionCelebration() {
  const [celebrating, setCelebrating] = useState(true);
  const [motionAllowed, setMotionAllowed] = useState(false);
  const animated = useRef(false);

  useEffect(() => {
    if (
      !animated.current &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      animated.current = true;
      setMotionAllowed(true);
      confetti({
        particleCount: 80,
        spread: 64,
        origin: { y: 0.68 },
        ticks: 120,
      });
    }

    const timer = window.setTimeout(() => setCelebrating(false), 2000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-celebrating={celebrating}
      className="fixed right-5 top-18 z-50 w-64 rounded border border-emerald-200 bg-surface-2 p-3 text-emerald-800 shadow-md"
    >
      <div className="flex items-center gap-2 text-sm font-semibold">
        <CheckCircle2
          className={
            celebrating && motionAllowed ? "size-5 animate-pulse" : "size-5"
          }
          aria-hidden="true"
        />
        项目已完成
      </div>
      <div className="mt-3 grid gap-1 text-xs font-medium">
        <Link
          href="/completed"
          className="flex items-center gap-1.5 rounded px-2 py-1.5 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <ListChecks className="size-3.5" aria-hidden="true" />
          查看已完成项目
        </Link>
        <Link
          href="/projects"
          className="flex items-center gap-1.5 rounded px-2 py-1.5 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          返回在行项目
        </Link>
      </div>
    </div>
  );
}
