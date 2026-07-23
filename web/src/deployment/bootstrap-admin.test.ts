import { compare, truncates } from "bcryptjs";
import { bootstrapAdmin } from "../../prisma/bootstrap-admin";
import { loginPasswordSchema } from "@/features/team/user-schemas";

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
    ["BOOTSTRAP_ADMIN_LOGIN", "BOOTSTRAP_ADMIN_LOGIN 为必填项"],
    ["BOOTSTRAP_ADMIN_NAME", "BOOTSTRAP_ADMIN_NAME 为必填项"],
    ["BOOTSTRAP_ADMIN_PASSWORD", "BOOTSTRAP_ADMIN_PASSWORD 为必填项"],
  ])("requires %s in Chinese before starting a transaction", async (
    variableName,
    message,
  ) => {
    const { db } = bootstrapClient();

    await expect(
      bootstrapAdmin(db as never, {
        ...validEnvironment,
        [variableName]: undefined,
      }),
    ).rejects.toThrow(message);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("rejects a weak password before starting a transaction", async () => {
    const { db } = bootstrapClient();

    await expect(
      bootstrapAdmin(db as never, {
        ...validEnvironment,
        BOOTSTRAP_ADMIN_PASSWORD: "ChangeMe123!",
      }),
    ).rejects.toThrow("管理员密码强度不足");
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it.each([
    ["72-byte ASCII", `Aa1!${"x".repeat(68)}`],
    ["72-byte multi-byte", `Aa1!${"密".repeat(22)}é`],
  ])("accepts a strong %s password", async (_caseName, password) => {
    expect(Buffer.byteLength(password, "utf8")).toBe(72);
    expect(truncates(password)).toBe(false);
    const { db, transaction } = bootstrapClient();

    await expect(
      bootstrapAdmin(db as never, {
        ...validEnvironment,
        BOOTSTRAP_ADMIN_PASSWORD: password,
      }),
    ).resolves.toMatchObject({ status: "created" });
    expect(transaction.user.create).toHaveBeenCalledOnce();
  });

  it.each([
    ["73-byte ASCII", `Aa1!${"x".repeat(69)}`, 73],
    ["73-byte multi-byte", `Aa1!${"密".repeat(22)}éa`, 73],
    ["101-byte ASCII", `Aa1!${"x".repeat(97)}`, 101],
  ])("rejects a %s password before starting a transaction", async (
    _caseName,
    password,
    byteLength,
  ) => {
    expect(Buffer.byteLength(password, "utf8")).toBe(byteLength);
    expect(truncates(password)).toBe(true);
    const { db } = bootstrapClient();

    await expect(
      bootstrapAdmin(db as never, {
        ...validEnvironment,
        BOOTSTRAP_ADMIN_PASSWORD: password,
      }),
    ).rejects.toThrow("密码不能超过 72 个 UTF-8 字节");
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("rejects different suffixes after the same 72-byte prefix", async () => {
    const prefix = `Aa1!${"x".repeat(68)}`;
    const first = bootstrapClient();
    const second = bootstrapClient();

    await expect(
      bootstrapAdmin(first.db as never, {
        ...validEnvironment,
        BOOTSTRAP_ADMIN_PASSWORD: `${prefix}A`,
      }),
    ).rejects.toThrow("密码不能超过 72 个 UTF-8 字节");
    await expect(
      bootstrapAdmin(second.db as never, {
        ...validEnvironment,
        BOOTSTRAP_ADMIN_PASSWORD: `${prefix}B`,
      }),
    ).rejects.toThrow("密码不能超过 72 个 UTF-8 字节");
    expect(first.db.$transaction).not.toHaveBeenCalled();
    expect(second.db.$transaction).not.toHaveBeenCalled();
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
    const suppliedPassword = " Strong-bootstrap-2026! ";
    const environment = {
      ...validEnvironment,
      BOOTSTRAP_ADMIN_PASSWORD: suppliedPassword,
    };
    const { db, transaction } = bootstrapClient();

    await expect(bootstrapAdmin(db as never, environment)).resolves.toEqual({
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
    expect(loginPasswordSchema.safeParse(suppliedPassword).success).toBe(true);
    expect(createData.passwordHash).not.toBe(suppliedPassword);
    expect(await compare(suppliedPassword, createData.passwordHash)).toBe(true);
    expect(await compare(suppliedPassword.trim(), createData.passwordHash)).toBe(
      false,
    );
  });
});
