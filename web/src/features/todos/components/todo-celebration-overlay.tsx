"use client";

import confetti from "canvas-confetti";
import { Check } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { pickDailyEncouragementWithStorage } from "@/features/todos/encouragements";

export type TodoCelebrationOverlayProps = {
  open: boolean;
  completedCount: number;
  todayYmd: string;
  triggerKey: number;
  onClose: () => void;
};

const CONFETTI_COLORS = [
  "#0d9488",
  "#2dd4bf",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#3b82f6",
  "#8b5cf6",
];

const CONFETTI_Z_INDEX = 610;
const DISPLAY_DURATION_MS = 2800;
const FADE_OUT_MS = 380;

const SPARKLES = [
  {
    className: "-top-2 left-4 h-6 w-6 text-amber-500 sm:left-10",
    delay: "0s",
  },
  {
    className: "top-4 right-4 h-5 w-5 text-pink-500 sm:right-12",
    delay: "0.45s",
  },
  {
    className: "bottom-12 left-2 h-4 w-4 text-emerald-500 sm:left-6",
    delay: "0.85s",
  },
  {
    className: "bottom-10 right-2 h-5 w-5 text-violet-500 sm:right-8",
    delay: "1.15s",
  },
] as const;

function isReducedMotionPreferred(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function TodoCelebrationStage({
  completedCount,
  todayYmd,
  onClose,
}: Omit<TodoCelebrationOverlayProps, "open" | "triggerKey">) {
  const [quote] = useState(() => pickDailyEncouragementWithStorage(todayYmd));
  const [reducedMotion] = useState(() => isReducedMotionPreferred());
  const [isLeaving, setIsLeaving] = useState(false);

  const onCloseRef = useRef(onClose);
  const timersRef = useRef<number[]>([]);
  const closedRef = useRef(false);
  const confettiFiredRef = useRef(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const closeOnce = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    for (const timerId of timersRef.current) {
      window.clearTimeout(timerId);
    }
    timersRef.current = [];
    if (confettiFiredRef.current && typeof confetti.reset === "function") {
      confetti.reset();
      confettiFiredRef.current = false;
    }
    onCloseRef.current();
  }, []);

  useEffect(() => {
    closedRef.current = false;
    const timers: number[] = [];
    timersRef.current = timers;

    const schedule = (fn: () => void, delayMs: number) => {
      const id = window.setTimeout(fn, delayMs);
      timers.push(id);
      return id;
    };

    if (!reducedMotion) {
      confettiFiredRef.current = true;

      // 第 1 波（0ms）：左下 + 右下礼花炮 + 中上散射
      confetti({
        particleCount: 55,
        angle: 62,
        spread: 52,
        origin: { x: 0.06, y: 0.88 },
        colors: CONFETTI_COLORS,
        zIndex: CONFETTI_Z_INDEX,
      });
      confetti({
        particleCount: 55,
        angle: 118,
        spread: 52,
        origin: { x: 0.94, y: 0.88 },
        colors: CONFETTI_COLORS,
        zIndex: CONFETTI_Z_INDEX,
      });
      confetti({
        particleCount: 45,
        spread: 360,
        startVelocity: 26,
        origin: { x: 0.5, y: 0.34 },
        colors: CONFETTI_COLORS,
        zIndex: CONFETTI_Z_INDEX,
      });

      // 第 2 波（320ms）
      schedule(() => {
        confetti({
          particleCount: 35,
          spread: 360,
          origin: { x: 0.26, y: 0.3 },
          colors: CONFETTI_COLORS,
          zIndex: CONFETTI_Z_INDEX,
        });
        confetti({
          particleCount: 35,
          spread: 360,
          origin: { x: 0.74, y: 0.3 },
          colors: CONFETTI_COLORS,
          zIndex: CONFETTI_Z_INDEX,
        });
      }, 320);

      // 第 3 波（660ms）
      schedule(() => {
        confetti({
          particleCount: 45,
          spread: 360,
          origin: { x: 0.5, y: 0.24 },
          colors: CONFETTI_COLORS,
          zIndex: CONFETTI_Z_INDEX,
        });
      }, 660);

      // 停留 2800ms 后播放 380ms 淡出动画再调用 onClose()
      schedule(() => {
        setIsLeaving(true);
        schedule(() => {
          closeOnce();
        }, FADE_OUT_MS);
      }, DISPLAY_DURATION_MS);
    } else {
      confettiFiredRef.current = false;
      schedule(() => {
        closeOnce();
      }, DISPLAY_DURATION_MS);
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      closeOnce();
    };

    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      for (const timerId of timersRef.current) {
        window.clearTimeout(timerId);
      }
      timersRef.current = [];
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keydown", handleKeyDown);
      if (confettiFiredRef.current && typeof confetti.reset === "function") {
        confetti.reset();
        confettiFiredRef.current = false;
      }
    };
  }, [closeOnce, reducedMotion]);

  const motionStateClass = reducedMotion
    ? ""
    : isLeaving
      ? " is-leaving"
      : " is-entering";

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      onClick={closeOnce}
      className={`sd-todo-celebrate-backdrop${motionStateClass} fixed inset-0 z-[595] cursor-pointer p-6`}
    >
      <div className="relative flex h-full w-full items-center justify-center">
        <div
          className="sd-todo-aurora-glow pointer-events-none absolute h-[300px] w-[540px] max-w-[92vw] rounded-full"
          aria-hidden="true"
        />
        <div className="sd-todo-celebrate-stage relative flex max-w-3xl flex-col items-center px-6 py-8 text-center">
          {SPARKLES.map((sparkle, idx) => (
            <svg
              key={idx}
              className={`sd-todo-sparkle pointer-events-none absolute ${sparkle.className}`}
              style={reducedMotion ? undefined : { animationDelay: sparkle.delay }}
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2z" />
            </svg>
          ))}

          <div className="relative inline-flex items-center justify-center">
            {!reducedMotion && (
              <>
                <span
                  className="sd-todo-celebrate-ring pointer-events-none absolute inset-0 rounded-full"
                  aria-hidden="true"
                />
                <span
                  className="sd-todo-celebrate-ring sd-todo-celebrate-ring-delay pointer-events-none absolute inset-0 rounded-full"
                  aria-hidden="true"
                />
              </>
            )}
            <span className="sd-todo-celebrate-medal relative inline-flex h-16 w-16 items-center justify-center rounded-full text-white shadow-md">
              <Check className="size-8 stroke-[2.5]" aria-hidden="true" />
            </span>
          </div>

          <div className="sd-todo-celebrate-pill mt-6 inline-flex items-center gap-2 rounded-lg px-4 py-1 text-sm font-semibold">
            <span>今日待办已全部完成</span>{" "}
            <span aria-hidden="true">·</span>{" "}
            <span className="font-mono font-bold">
              {completedCount} / {completedCount} 项
            </span>
          </div>

          <p className="sd-todo-gradient-quote mt-5 px-2 text-3xl leading-tight font-black tracking-wide sm:text-5xl">
            {quote}
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * 全屏祝贺浮层：今日待办全部完成时播放 3 波礼花与炫彩流光渐变大字鼓励语。
 */
export function TodoCelebrationOverlay({
  open,
  completedCount,
  todayYmd,
  triggerKey,
  onClose,
}: TodoCelebrationOverlayProps) {
  if (!open) {
    return null;
  }

  return (
    <TodoCelebrationStage
      key={`${todayYmd}-${triggerKey}`}
      completedCount={completedCount}
      todayYmd={todayYmd}
      onClose={onClose}
    />
  );
}
