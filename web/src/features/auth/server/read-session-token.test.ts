import { getToken } from "next-auth/jwt";
import { headers } from "next/headers";
import { readSessionToken } from "./read-session-token";

vi.mock("next-auth/jwt", () => ({ getToken: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn() }));

describe("readSessionToken", () => {
  const originalSecret = process.env.AUTH_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.AUTH_SECRET = "test-auth-secret-at-least-32-characters";
    vi.mocked(headers).mockResolvedValue(new Headers({ cookie: "cookie=value" }) as never);
  });

  afterAll(() => {
    if (originalSecret === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = originalSecret;
  });

  it("reads a secure Auth.js cookie before falling back to the local cookie", async () => {
    vi.mocked(getToken)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "user-1", sessionVersion: 4 });

    await expect(readSessionToken()).resolves.toMatchObject({
      id: "user-1",
      sessionVersion: 4,
    });
    expect(vi.mocked(getToken).mock.calls.map(([input]) => input.cookieName)).toEqual([
      "__Secure-authjs.session-token",
      "authjs.session-token",
    ]);
  });

  it("fails closed before decoding when AUTH_SECRET is unavailable", async () => {
    delete process.env.AUTH_SECRET;

    await expect(readSessionToken()).resolves.toBeNull();
    expect(getToken).not.toHaveBeenCalled();
  });
});
