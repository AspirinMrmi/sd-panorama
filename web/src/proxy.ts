import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  loginPath,
  WORKSPACE_CALLBACK_HEADER,
} from "@/features/auth/callback-url";
import { isDemoMode } from "@/features/demo/demo-config";

export default auth((request) => {
  const callbackUrl = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  if (!request.auth && !isDemoMode()) {
    return NextResponse.redirect(new URL(loginPath(callbackUrl), request.url));
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(WORKSPACE_CALLBACK_HEADER, callbackUrl);
  return NextResponse.next({ request: { headers: requestHeaders } });
});

export const config = {
  matcher: [
    "/projects/:path*",
    "/todos/:path*",
    "/team-projects/:path*",
    "/completed/:path*",
    "/templates/:path*",
    "/team/:path*",
  ],
};
