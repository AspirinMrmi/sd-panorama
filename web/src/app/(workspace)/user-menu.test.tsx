import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { signOutAction } from "@/features/auth/actions/sign-out";
import { UserMenu } from "./user-menu";

vi.mock("@/features/auth/actions/sign-out", () => ({
  signOutAction: vi.fn(),
}));

it("keeps the sign-out item pending until the server action finishes", async () => {
  const user = userEvent.setup();
  let finishSignOut: (() => void) | undefined;
  vi.mocked(signOutAction).mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finishSignOut = resolve;
      }),
  );

  render(<UserMenu name="王明" role="MEMBER" />);

  await user.click(screen.getByRole("button", { name: "账户菜单" }));
  await user.click(screen.getByRole("menuitem", { name: "退出登录" }));

  expect(signOutAction).toHaveBeenCalledOnce();
  expect(screen.getByRole("menuitem", { name: "正在退出…" })).toHaveAttribute(
    "data-disabled",
  );

  finishSignOut?.();
  await waitFor(() =>
    expect(screen.getByRole("menuitem", { name: "退出登录" })).not.toHaveAttribute(
      "data-disabled",
    ),
  );
});
