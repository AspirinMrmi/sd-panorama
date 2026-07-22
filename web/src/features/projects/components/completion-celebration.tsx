"use client";

import confetti from "canvas-confetti";
import { CheckCircle2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function CompletionCelebration() {
  const [visible, setVisible] = useState(true);
  const animated = useRef(false);

  useEffect(() => {
    if (
      !animated.current &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      animated.current = true;
      confetti({
        particleCount: 80,
        spread: 64,
        origin: { y: 0.68 },
      });
    }

    const timer = window.setTimeout(() => setVisible(false), 2000);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed right-5 top-18 z-50 flex items-center gap-2 rounded border border-emerald-200 bg-white px-4 py-3 text-sm font-semibold text-emerald-800 shadow-md"
    >
      <CheckCircle2 className="size-5" aria-hidden="true" />
      项目已完成
    </div>
  );
}
