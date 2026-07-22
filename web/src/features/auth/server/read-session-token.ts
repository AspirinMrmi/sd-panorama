import { getToken } from "next-auth/jwt";
import { headers } from "next/headers";

const sessionCookieNames = [
  "__Secure-authjs.session-token",
  "authjs.session-token",
] as const;

export async function readSessionToken() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return null;
  const requestHeaders = new Headers(await headers());

  for (const cookieName of sessionCookieNames) {
    const token = await getToken({
      req: { headers: requestHeaders },
      secret,
      cookieName,
      salt: cookieName,
    });
    if (token) return token;
  }
  return null;
}
