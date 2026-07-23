export {};

const { capturedConfig, nextAuthMock } = vi.hoisted(() => {
  const capturedConfig: { current?: Record<string, unknown> } = {};
  return {
    capturedConfig,
    nextAuthMock: vi.fn((config: Record<string, unknown>) => {
      capturedConfig.current = config;
      return {
        handlers: {},
        auth: vi.fn(),
        signIn: vi.fn(),
        signOut: vi.fn(),
      };
    }),
  };
});

vi.mock("next-auth", () => ({ default: nextAuthMock }));
vi.mock("next-auth/providers/credentials", () => ({
  default: vi.fn((config) => config),
}));
vi.mock("@/features/auth/authorize-credentials", () => ({
  authorizeCredentials: vi.fn(),
}));

await import("./auth");

type AuthCallbacks = {
  jwt: (input: {
    token: Record<string, unknown>;
    user?: { id?: string; sessionVersion?: number };
  }) => Record<string, unknown>;
  session: (input: {
    session: { user: Record<string, unknown>; expires: string };
    token: Record<string, unknown>;
  }) => { user: Record<string, unknown>; expires: string };
};

function callbacks() {
  return capturedConfig.current?.callbacks as AuthCallbacks;
}

describe("Auth callbacks", () => {
  it("stores only the stable user id and removes legacy authorization claims", () => {
    const token = callbacks().jwt({
      token: {
        id: "user-1",
        sub: "user-1",
        sessionVersion: 4,
        role: "ADMIN",
        teamId: "old-team",
      },
    });

    expect(token).toMatchObject({ id: "user-1", sub: "user-1", sessionVersion: 4 });
    expect(token).not.toHaveProperty("role");
    expect(token).not.toHaveProperty("teamId");
  });

  it("records the current session version when credentials create a JWT", () => {
    const token = callbacks().jwt({
      token: { sub: "user-1" },
      user: { id: "user-1", sessionVersion: 7 },
    });

    expect(token).toMatchObject({ id: "user-1", sessionVersion: 7 });
  });

  it("does not expose role or teamId through the client session", () => {
    const session = callbacks().session({
      session: {
        user: {
          id: "user-1",
          name: "林悦",
          role: "ADMIN",
          teamId: "old-team",
        },
        expires: "2099-01-01T00:00:00.000Z",
      },
      token: { id: "user-1", sessionVersion: 7 },
    });

    expect(session.user).toEqual({ id: "user-1", name: "林悦" });
    expect(session).not.toHaveProperty("sessionVersion");
  });
});
