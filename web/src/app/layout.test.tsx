import { renderToStaticMarkup } from "react-dom/server";
import { vi } from "vitest";

vi.mock("next/font/google", () => ({
  Geist: () => ({ variable: "geist-sans" }),
  Geist_Mono: () => ({ variable: "geist-mono" }),
}));

import RootLayout, { metadata } from "./layout";

describe("RootLayout", () => {
  it("uses Simplified Chinese metadata and document language", () => {
    expect(metadata).toMatchObject({
      title: "SD 项目工作台",
      description: "SD 项目管理工作台",
    });

    const html = renderToStaticMarkup(
      <RootLayout>
        <main>内容</main>
      </RootLayout>,
    );

    expect(html).toContain('<html lang="zh-CN"');
    expect(html).toContain('<section aria-label="Notifications alt+T"');
    expect(html).toContain('aria-live="polite"');
  });
});
