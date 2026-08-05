"use client";

import { Eye, EyeOff } from "lucide-react";
import { forwardRef, useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

// 单个圆点占位符。真实密码里极少出现该字符，故用它区分「被遮挡」与「明文」。
const DOT = "•";

type PasswordInputProps = Omit<
  React.ComponentProps<typeof Input>,
  "type" | "value" | "defaultValue"
> & {
  /** 刚输入的字符以明文展示的保持时长（毫秒）。超时后该字符自动变回圆点。默认 600ms。 */
  revealDuration?: number;
};

/**
 * 从「被遮挡的显示串」反推真实密码。
 * 显示串中每个圆点 DOT 对应一个未变化的真实字符（沿用旧值），
 * 非圆点则视为用户这次输入/保留的明文字符。
 * 这样在 type=text 的受控输入框里也能支持退格、追加等编辑。
 */
function recoverReal(oldReal: string, display: string): string {
  let result = "";
  for (let i = 0; i < display.length; i += 1) {
    const ch = display[i];
    result += ch !== DOT ? ch : (oldReal[i] ?? "");
  }
  return result;
}

/** 计算展示串：manualShow 时全明文；否则仅最后一个字符明文（peeking 时），其余圆点。 */
function toDisplay(real: string, peeking: boolean, manualShow: boolean): string {
  if (manualShow) return real;
  if (!real) return "";
  if (!peeking) return DOT.repeat(real.length);
  return DOT.repeat(real.length - 1) + real.slice(-1);
}

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  function PasswordInput(
    {
      className,
      name,
      revealDuration = 600,
      onChange,
      onBlur,
      ...props
    },
    ref,
  ) {
    const [realValue, setRealValue] = useState("");
    // 眼睛按钮的持久手动开关（完全明文）
    const [manualShow, setManualShow] = useState(false);
    // 仅最后一个字符短暂明文：每次输入即开启，停手超时后自动关闭
    const [peeking, setPeeking] = useState(false);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearTimer = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    // 卸载时清理定时器
    useEffect(() => clearTimer, []);

    const restartTimer = () => {
      clearTimer();
      timerRef.current = setTimeout(() => setPeeking(false), revealDuration);
    };

    const display = toDisplay(realValue, peeking, manualShow);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const nextReal = recoverReal(realValue, e.target.value);
      setRealValue(nextReal);
      setPeeking(true);
      restartTimer();
      // 向上透传真实密码，而非被遮挡的展示串
      if (onChange) {
        const evt = {
          ...e,
          target: { ...e.target, value: nextReal },
          currentTarget: { ...e.currentTarget, value: nextReal },
        } as unknown as React.ChangeEvent<HTMLInputElement>;
        onChange(evt);
      }
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      setPeeking(false);
      clearTimer();
      onBlur?.(e);
    };

    const handleToggle = () => {
      const next = !manualShow;
      setManualShow(next);
      // 收起时立即终止临时明文，避免仍被 peeking 短暂顶住
      if (!next) {
        setPeeking(false);
        clearTimer();
      }
    };

    return (
      <div className="relative">
        <Input
          ref={ref}
          type="text"
          name={undefined}
          className={cn("pr-9", className)}
          value={display}
          onChange={handleChange}
          onBlur={handleBlur}
          {...props}
        />
        {/* 真实密码通过同名隐藏域提交，保证表单序列化拿到的是明文而非圆点 */}
        <input type="hidden" name={name} value={realValue} />
        <button
          type="button"
          onClick={handleToggle}
          className="absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground transition-colors hover:text-muted-foreground focus-visible:outline-none dark:hover:text-slate-300"
          aria-label={manualShow ? "隐藏密码" : "显示密码"}
          tabIndex={-1}
        >
          {manualShow ? (
            <EyeOff className="size-4" aria-hidden="true" />
          ) : (
            <Eye className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>
    );
  },
);
