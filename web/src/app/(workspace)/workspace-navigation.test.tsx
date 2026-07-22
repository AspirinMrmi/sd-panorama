import { render, screen } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { WorkspaceNavigation } from "./workspace-navigation";

vi.mock("next/navigation", () => ({ usePathname: vi.fn() }));

it("marks the completed route as current instead of the personal timeline", () => {
  vi.mocked(usePathname).mockReturnValue("/completed");

  render(
    <WorkspaceNavigation
      items={[
        { label: "我的项目", href: "/projects" },
        { label: "已完成项目", href: "/completed" },
      ]}
    />,
  );

  expect(screen.getByRole("link", { name: "已完成项目" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(screen.getByRole("link", { name: "我的项目" })).not.toHaveAttribute(
    "aria-current",
  );
});
