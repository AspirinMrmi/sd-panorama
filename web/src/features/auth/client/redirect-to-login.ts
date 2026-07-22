"use client";

import { loginPath } from "@/features/auth/callback-url";

export function currentLoginPath(
  pathname = window.location.pathname,
  search = window.location.search,
) {
  return loginPath(`${pathname}${search}`);
}

export function redirectToLogin() {
  window.location.assign(currentLoginPath());
}

export function isUnauthenticatedActionResult(result: unknown) {
  return (
    typeof result === "object" &&
    result !== null &&
    "ok" in result &&
    result.ok === false &&
    "code" in result &&
    result.code === "UNAUTHENTICATED"
  );
}
