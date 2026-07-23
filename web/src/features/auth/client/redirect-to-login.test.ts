import {
  currentLoginPath,
  isUnauthenticatedActionResult,
} from "./redirect-to-login";

describe("currentLoginPath", () => {
  it("preserves the current browser path and query", () => {
    expect(currentLoginPath("/team-projects", "?exception=blocked&q=SD")).toBe(
      "/login?callbackUrl=%2Fteam-projects%3Fexception%3Dblocked%26q%3DSD",
    );
  });
});

describe("isUnauthenticatedActionResult", () => {
  it("matches only an explicit typed unauthenticated failure", () => {
    expect(
      isUnauthenticatedActionResult({ ok: false, code: "UNAUTHENTICATED" }),
    ).toBe(true);
    expect(isUnauthenticatedActionResult({ ok: false, code: "SAVE_FAILED" })).toBe(
      false,
    );
    expect(isUnauthenticatedActionResult({ ok: true })).toBe(false);
  });
});
