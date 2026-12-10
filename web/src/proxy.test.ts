// @vitest-environment node

import { encode } from "next-auth/jwt";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import {
  NextRequest,
  type NextFetchEvent,
  type NextMiddleware,
} from "next/server";

const authSecret = "task-3-proxy-regression-secret-32chars";
const sessionCookieName = "authjs.session-token";

let proxy: typeof import("./proxy").default;
let config: typeof import("./proxy").config;
let originalAuthSecret: string | undefined;

beforeAll(async () => {
  originalAuthSecret = process.env.AUTH_SECRET;
  process.env.AUTH_SECRET = authSecret;

  const proxyModule = await import("./proxy");
  proxy = proxyModule.default;
  config = proxyModule.config;
});

afterAll(() => {
  if (originalAuthSecret === undefined) {
    delete process.env.AUTH_SECRET;
  } else {
    process.env.AUTH_SECRET = originalAuthSecret;
  }
});

function protectedRequest(path = "/projects", cookie?: string) {
  return new NextRequest(`http://localhost${path}`, {
    headers: {
      host: "localhost",
      "x-forwarded-proto": "http",
      ...(cookie ? { cookie } : {}),
    },
  });
}

async function runProxy(request: NextRequest) {
  const middleware = proxy as unknown as NextMiddleware;
  const response = await middleware(request, {} as NextFetchEvent);
  if (!(response instanceof Response)) throw new Error("Proxy did not return a response");
  return response;
}

describe("workspace proxy", () => {
  it("redirects an unauthenticated projects request to login with path and query", async () => {
    const response = await runProxy(
      protectedRequest("/projects?exception=blocked&q=SD"),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost/login?callbackUrl=%2Fprojects%3Fexception%3Dblocked%26q%3DSD",
    );
  });

  it("protects the templates workspace route", async () => {
    const response = await runProxy(protectedRequest("/templates"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost/login?callbackUrl=%2Ftemplates",
    );
    expect(
      unstable_doesMiddlewareMatch({ config, url: "http://localhost/templates" }),
    ).toBe(true);
  });

  it("protects the todos workspace route", async () => {
    const response = await runProxy(protectedRequest("/todos?view=list"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost/login?callbackUrl=%2Ftodos%3Fview%3Dlist",
    );
    expect(
      unstable_doesMiddlewareMatch({ config, url: "http://localhost/todos" }),
    ).toBe(true);
    expect(
      unstable_doesMiddlewareMatch({
        config,
        url: "http://localhost/todos/detail",
      }),
    ).toBe(true);
  });

  it("allows an authenticated todos request to proceed", async () => {
    const token = await encode({
      secret: authSecret,
      salt: sessionCookieName,
      token: {
        id: "u1",
        sub: "u1",
        name: "王明",
        role: "MEMBER",
        teamId: "t1",
      },
    });

    const response = await runProxy(
      protectedRequest("/todos", `${sessionCookieName}=${token}`),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(
      response.headers.get(
        "x-middleware-request-x-workspace-callback-url",
      ),
    ).toBe("/todos");
  });

  it("allows an authenticated projects request to proceed", async () => {
    const token = await encode({
      secret: authSecret,
      salt: sessionCookieName,
      token: {
        id: "u1",
        sub: "u1",
        name: "王明",
        role: "MEMBER",
        teamId: "t1",
      },
    });

    const response = await runProxy(
      protectedRequest(
        "/projects?exception=overdue",
        `${sessionCookieName}=${token}`,
      ),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(
      response.headers.get(
        "x-middleware-request-x-workspace-callback-url",
      ),
    ).toBe("/projects?exception=overdue");
  });

  it("runs for projects but not login, Auth API, or static asset requests", () => {
    expect(
      unstable_doesMiddlewareMatch({ config, url: "http://localhost/projects" }),
    ).toBe(true);
    expect(
      unstable_doesMiddlewareMatch({ config, url: "http://localhost/login" }),
    ).toBe(false);
    expect(
      unstable_doesMiddlewareMatch({
        config,
        url: "http://localhost/api/auth/session",
      }),
    ).toBe(false);
    expect(
      unstable_doesMiddlewareMatch({
        config,
        url: "http://localhost/_next/static/chunks/app.js",
      }),
    ).toBe(false);
  });

  it("allows unauthenticated workspace requests through only when DEMO_MODE=true", async () => {
    const previousDemoMode = process.env.DEMO_MODE;
    try {
      process.env.DEMO_MODE = "true";
      const allowed = await runProxy(protectedRequest("/projects"));
      expect(allowed.status).toBe(200);
      expect(allowed.headers.get("location")).toBeNull();
      expect(allowed.headers.get("x-middleware-next")).toBe("1");

      delete process.env.DEMO_MODE;
      const redirected = await runProxy(protectedRequest("/projects"));
      expect(redirected.status).toBe(307);
      expect(redirected.headers.get("location")).toBe(
        "http://localhost/login?callbackUrl=%2Fprojects",
      );
    } finally {
      if (previousDemoMode === undefined) delete process.env.DEMO_MODE;
      else process.env.DEMO_MODE = previousDemoMode;
    }
  });
});
