import { loginPasswordSchema, passwordSchema } from "./user-schemas";

describe("bcrypt-compatible password schemas", () => {
  it("accepts 72 UTF-8 bytes and rejects a longer ASCII password in Chinese", () => {
    expect(passwordSchema.safeParse("a".repeat(72)).success).toBe(true);

    const result = passwordSchema.safeParse("a".repeat(73));
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("密码不能超过 72 个 UTF-8 字节");
    }
  });

  it("counts multi-byte Unicode by UTF-8 bytes", () => {
    expect(passwordSchema.safeParse("密".repeat(24)).success).toBe(true);
    expect(passwordSchema.safeParse("密".repeat(25)).success).toBe(false);
  });

  it("keeps legacy short passwords eligible for login while rejecting truncation", () => {
    expect(loginPasswordSchema.safeParse("old-pass").success).toBe(true);
    expect(loginPasswordSchema.safeParse("a".repeat(73)).success).toBe(false);
  });
});
