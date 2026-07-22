import { render, screen } from "@testing-library/react";
import LoginPage from "./page";

vi.mock("@/features/auth/actions/sign-in", () => ({ signInAction: vi.fn() }));

describe("LoginPage", () => {
  it("renders the localized credential form", () => {
    render(<LoginPage />);

    expect(screen.getByLabelText("账号")).toHaveAttribute("name", "login");
    expect(screen.getByLabelText("密码")).toHaveAttribute("name", "password");
    expect(screen.getByRole("button", { name: "登录" })).toBeInTheDocument();
  });
});
