import { render, screen } from "@testing-library/react";
import { EmptyState } from "./empty-state";

it("renders the title and decorative illustration", () => {
  const { container } = render(<EmptyState title="暂无数据" />);

  expect(screen.getByText("暂无数据")).toBeVisible();
  const img = container.querySelector("img");
  expect(img).toHaveAttribute("src", "/illustrations/no-data.svg");
  expect(img).toHaveAttribute("alt", "");
});

it("renders a description and action when provided", () => {
  render(
    <EmptyState title="还没有在行项目" description="新建一个项目开始吧">
      <button type="button">新建项目</button>
    </EmptyState>,
  );

  expect(screen.getByText("还没有在行项目")).toBeVisible();
  expect(screen.getByText("新建一个项目开始吧")).toBeVisible();
  expect(screen.getByRole("button", { name: "新建项目" })).toBeVisible();
});

it("omits the description block when no description is given", () => {
  render(<EmptyState title="暂无项目" />);

  expect(
    screen.queryByText("新建一个项目开始吧"),
  ).not.toBeInTheDocument();
});
