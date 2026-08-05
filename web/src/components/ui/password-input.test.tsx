import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { PasswordInput } from "@/components/ui/password-input";

const DOT = "•";

function getHidden(container: HTMLElement): HTMLInputElement {
  return container.querySelector('input[type="hidden"]') as HTMLInputElement;
}

describe("PasswordInput 逐字符明文交互", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("空值时可见框为空，真实值经隐藏域提交", () => {
    const { container } = render(
      <PasswordInput aria-label="密码" name="password" />,
    );
    const input = screen.getByLabelText("密码") as HTMLInputElement;
    expect(input.type).toBe("text");
    expect(input).toHaveValue("");
    expect(getHidden(container).value).toBe("");
  });

  it("输入『a』时仅该字符明文，停手超时后变为圆点", () => {
    const { container } = render(
      <PasswordInput aria-label="密码" name="password" revealDuration={600} />,
    );
    const input = screen.getByLabelText("密码") as HTMLInputElement;

    fireEvent.change(input, { target: { value: "a" } });
    expect(input).toHaveValue("a"); // 仅最后字符明文
    expect(getHidden(container).value).toBe("a"); // 真实值始终正确

    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(input).toHaveValue(DOT); // 超时后变圆点
    expect(getHidden(container).value).toBe("a"); // 真实值不变
  });

  it("输入『ab』时只有最后一个字符明文，前面的已是圆点", () => {
    const { container } = render(
      <PasswordInput aria-label="密码" name="password" revealDuration={600} />,
    );
    const input = screen.getByLabelText("密码") as HTMLInputElement;

    fireEvent.change(input, { target: { value: "a" } });
    fireEvent.change(input, { target: { value: "ab" } }); // 第二个字符
    expect(input).toHaveValue(`${DOT}b`); // 仅 b 明文，a 已是圆点
    expect(getHidden(container).value).toBe("ab");

    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(input).toHaveValue(`${DOT}${DOT}`); // 全部圆点
  });

  it("失焦后立即变回全部圆点，不受计时器影响", () => {
    const { container } = render(
      <PasswordInput aria-label="密码" name="password" revealDuration={600} />,
    );
    const input = screen.getByLabelText("密码") as HTMLInputElement;

    fireEvent.change(input, { target: { value: "ab" } });
    expect(input).toHaveValue(`${DOT}b`);

    fireEvent.blur(input);
    expect(input).toHaveValue(`${DOT}${DOT}`);

    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(input).toHaveValue(`${DOT}${DOT}`);
    expect(getHidden(container).value).toBe("ab");
  });

  it("眼睛按钮手动显示时完整明文，隐藏后回到圆点", () => {
    const { container } = render(
      <PasswordInput aria-label="密码" name="password" />,
    );
    const input = screen.getByLabelText("密码") as HTMLInputElement;

    fireEvent.change(input, { target: { value: "ab" } });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(input).toHaveValue(`${DOT}${DOT}`);

    fireEvent.click(screen.getByRole("button", { name: "显示密码" }));
    expect(input).toHaveValue("ab"); // 手动完整明文
    expect(getHidden(container).value).toBe("ab");

    fireEvent.click(screen.getByRole("button", { name: "隐藏密码" }));
    expect(input).toHaveValue(`${DOT}${DOT}`);
  });

  it("退格可删掉最后一个字符（含明文态）", () => {
    const { container } = render(
      <PasswordInput aria-label="密码" name="password" revealDuration={600} />,
    );
    const input = screen.getByLabelText("密码") as HTMLInputElement;

    fireEvent.change(input, { target: { value: "ab" } });
    expect(getHidden(container).value).toBe("ab");
    // 模拟从 『•b』 退格，浏览器回显为单个圆点
    fireEvent.change(input, { target: { value: DOT } });
    expect(getHidden(container).value).toBe("a");
  });

  it("不破坏真实值：隐藏域始终是真实密码而非圆点", () => {
    const { container } = render(
      <PasswordInput aria-label="密码" name="password" />,
    );
    const input = screen.getByLabelText("密码") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "ChangeMe123!" } });
    expect(getHidden(container).value).toBe("ChangeMe123!");
  });
});
