import { loginPath, safeCallbackUrl } from "./callback-url";

describe("safeCallbackUrl", () => {
  it.each([
    "/projects",
    "/projects?exception=blocked",
    "/team-projects?q=%E6%8A%97%E4%BD%93",
  ])("keeps an internal path and query: %s", (value) => {
    expect(safeCallbackUrl(value)).toBe(value);
  });

  it.each([
    "//evil.example/steal",
    "https://evil.example/steal",
    "http:%2F%2Fevil.example",
    "/\\evil.example/steal",
    "/%5Cevil.example/steal",
    "%2F%2Fevil.example/steal",
    "/%2F%2Fevil.example/steal",
    "/%252F%252Fevil.example/steal",
    "/projects#fragment",
    "/projects\r\nX-Injected: yes",
    "",
  ])("rejects an open-redirect or encoded bypass: %s", (value) => {
    expect(safeCallbackUrl(value)).toBe("/projects");
  });
});

describe("loginPath", () => {
  it("encodes the complete internal path as one callback parameter", () => {
    expect(loginPath("/projects?exception=blocked&q=SD 项目")).toBe(
      "/login?callbackUrl=%2Fprojects%3Fexception%3Dblocked%26q%3DSD%20%E9%A1%B9%E7%9B%AE",
    );
  });
});
