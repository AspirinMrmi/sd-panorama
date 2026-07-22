import { compare } from "bcryptjs";
import { bootstrapAdmin } from "../../prisma/bootstrap-admin";

const validEnvironment: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  BOOTSTRAP_ADMIN_LOGIN: "first.admin",
  BOOTSTRAP_ADMIN_NAME: "首位管理员",
  BOOTSTRAP_ADMIN_PASSWORD: "Strong-bootstrap-2026!",
};

function bootstrapClient(overrides?: {
  existingLogin?: { id: string } | null;
  activeAdmin?: { id: string } | null;
  team?: { id: string } | null;
}) {
  const transaction = {
    user: {
      findUnique: vi.fn().mockResolvedValue(overrides?.existingLogin ?? null),
      findFirst: vi.fn().mockResolvedValue(overrides?.activeAdmin ?? null),
      create: vi.fn().mockImplementation(({ data }) => ({ id: "admin-1", ...data })),
      update: vi.fn(),
    },
    team: {
      findFirst: vi.fn().mockResolvedValue(overrides?.team ?? { id: "team-1" }),
      create: vi.fn().mockResolvedValue({ id: "new-team" }),
    },
  };
  return {
    transaction,
    db: {
      $transaction: vi.fn((callback) => callback(transaction)),
    },
  };
}

describe("bootstrapAdmin", () => {
  it.each([
    "BOOTSTRAP_ADMIN_LOGIN",
    "BOOTSTRAP_ADMIN_NAME",
    "BOOTSTRAP_ADMIN_PASSWORD",
  ])("requires %s before starting a transaction", async (variableName) => {
    const { db } = bootstrapClient();

    await expect(
      bootstrapAdmin(db as never, {
        ...validEnvironment,
        [variableName]: undefined,
      }),
    ).rejects.toThrow(`${variableName} is required`);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("rejects a weak password before starting a transaction", async () => {
    const { db } = bootstrapClient();

    await expect(
      bootstrapAdmin(db as never, {
        ...validEnvironment,
        BOOTSTRAP_ADMIN_PASSWORD: "ChangeMe123!",
      }),
    ).rejects.toThrow("BOOTSTRAP_ADMIN_PASSWORD must be strong");
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("never updates an existing login", async () => {
    const { db, transaction } = bootstrapClient({
      existingLogin: { id: "existing-user" },
    });

    await expect(bootstrapAdmin(db as never, validEnvironment)).resolves.toEqual({
      status: "existing-login",
      userId: "existing-user",
    });
    expect(transaction.user.update).not.toHaveBeenCalled();
    expect(transaction.user.create).not.toHaveBeenCalled();
  });

  it("does not add another bootstrap account when an active admin exists", async () => {
    const { db, transaction } = bootstrapClient({
      activeAdmin: { id: "active-admin" },
    });

    await expect(bootstrapAdmin(db as never, validEnvironment)).resolves.toEqual({
      status: "active-admin-exists",
      userId: "active-admin",
    });
    expect(transaction.user.create).not.toHaveBeenCalled();
  });

  it("creates one active admin with the supplied strong password", async () => {
    const { db, transaction } = bootstrapClient();

    await expect(bootstrapAdmin(db as never, validEnvironment)).resolves.toEqual({
      status: "created",
      userId: "admin-1",
    });
    expect(transaction.user.create).toHaveBeenCalledOnce();
    const createData = transaction.user.create.mock.calls[0][0].data;
    expect(createData).toMatchObject({
      login: "first.admin",
      name: "首位管理员",
      role: "ADMIN",
      active: true,
      teamId: "team-1",
    });
    expect(createData.passwordHash).not.toBe(validEnvironment.BOOTSTRAP_ADMIN_PASSWORD);
    expect(
      await compare(
        validEnvironment.BOOTSTRAP_ADMIN_PASSWORD ?? "",
        createData.passwordHash,
      ),
    ).toBe(true);
  });
});
