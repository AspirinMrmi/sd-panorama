import { hash } from "bcryptjs";
import { authorizeCredentials } from "./authorize-credentials";

const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn() }));

vi.mock("@/lib/db", () => ({ db: { user: { findUnique } } }));

describe("authorizeCredentials", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects an inactive user even when the password is correct", async () => {
    findUnique.mockResolvedValue({
      id: "user-1",
      name: "停用成员",
      login: "inactive.member",
      passwordHash: await hash("ChangeMe123!", 4),
      role: "MEMBER",
      teamId: "team-1",
      active: false,
    });

    await expect(
      authorizeCredentials({ login: "inactive.member", password: "ChangeMe123!" }),
    ).resolves.toBeNull();
  });

  it("returns only safe session fields for an active user", async () => {
    findUnique.mockResolvedValue({
      id: "user-1",
      name: "正常成员",
      login: "active.member",
      passwordHash: await hash("ChangeMe123!", 4),
      role: "MEMBER",
      teamId: "team-1",
      active: true,
    });

    await expect(
      authorizeCredentials({ login: "active.member", password: "ChangeMe123!" }),
    ).resolves.toEqual({
      id: "user-1",
      name: "正常成员",
      role: "MEMBER",
      teamId: "team-1",
    });
  });
});
