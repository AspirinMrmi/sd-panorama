export const WORKSPACE_CALLBACK_HEADER = "x-workspace-callback-url";

const callbackFallback = "/projects";
const internalOrigin = "https://internal.invalid";

function isInternalRelativePath(value: string) {
  if (
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    value.includes("#") ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    return false;
  }

  try {
    return new URL(value, internalOrigin).origin === internalOrigin;
  } catch {
    return false;
  }
}

export function safeCallbackUrl(value: unknown) {
  if (typeof value !== "string" || value.trim() !== value || !value) {
    return callbackFallback;
  }

  let decoded = value;
  for (let depth = 0; depth < 6; depth += 1) {
    if (!isInternalRelativePath(decoded)) return callbackFallback;
    let next: string;
    try {
      next = decodeURIComponent(decoded);
    } catch {
      return callbackFallback;
    }
    if (next === decoded) return value;
    decoded = next;
  }

  return /%[0-9a-f]{2}/i.test(decoded) || !isInternalRelativePath(decoded)
    ? callbackFallback
    : value;
}

export function loginPath(callbackUrl: string) {
  return `/login?callbackUrl=${encodeURIComponent(safeCallbackUrl(callbackUrl))}`;
}
