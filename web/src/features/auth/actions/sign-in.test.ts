import { CredentialsSignin } from "next-auth";
import { signIn } from "@/auth";
import { signInAction } from "./sign-in";

vi.mock("next-auth", () => {
  class AuthError extends Error {
    type: string;

    constructor(type = "AuthError") {
      super(type);
      this.type = type;
    }
  }

  class CredentialsSignin extends AuthError {
    constructor() {
      super("CredentialsSignin");
    }
  }

  return { AuthError, CredentialsSignin };
});
vi.mock("@/auth", () => ({ signIn: vi.fn() }));

describe("signInAction", () => {
  const signInMock = vi.mocked(signIn);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("submits credentials and redirects to projects", async () => {
    const formData = new FormData();
    formData.set("login", "member");
    formData.set("password", "ChangeMe123!");

    await signInAction(undefined, formData);

    expect(signInMock).toHaveBeenCalledWith("credentials", {
      login: "member",
      password: "ChangeMe123!",
      redirectTo: "/projects",
    });
  });

  it("returns one non-enumerating message for credential failures", async () => {
    signInMock.mockRejectedValue(new CredentialsSignin());

    const result = await signInAction(undefined, new FormData());

    expect(result).toEqual({ error: "账号或密码错误" });
  });
});
