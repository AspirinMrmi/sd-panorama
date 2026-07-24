import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TeamProjectFilters } from "./team-project-filters";

const memberInputOf = (container: HTMLElement) =>
  container.querySelector<HTMLInputElement>('input[name="member"]');

it("renders Chinese URL-backed member, exception, and keyword filters", () => {
  const { container } = render(
    <TeamProjectFilters
      filters={{ member: "clz0000000000000000000001", q: "抗体" }}
      members={[
        { id: "clz0000000000000000000001", name: "林悦" },
        { id: "clz0000000000000000000002", name: "陈序" },
      ]}
    />,
  );

  const memberInput = memberInputOf(container);
  expect(memberInput).not.toBeNull();
  expect(memberInput).toHaveValue("clz0000000000000000000001");
  expect(screen.getByRole("searchbox", { name: "搜索项目" })).toHaveValue(
    "抗体",
  );
  expect(screen.getByRole("link", { name: "仅看阻塞" })).toHaveAttribute(
    "href",
    "/team-projects?member=clz0000000000000000000001&q=%E6%8A%97%E4%BD%93&exception=blocked",
  );
  expect(screen.getByRole("link", { name: "仅看逾期" })).toHaveAttribute(
    "href",
    "/team-projects?member=clz0000000000000000000001&q=%E6%8A%97%E4%BD%93&exception=overdue",
  );
  expect(screen.getByRole("button", { name: "应用筛选" })).toBeVisible();
});

it("does not submit the __all__ sentinel when '全部成员' is selected", async () => {
  const user = userEvent.setup();
  const { container } = render(
    <TeamProjectFilters
      filters={{}}
      members={[{ id: "clz0000000000000000000001", name: "林悦" }]}
    />,
  );

  expect(memberInputOf(container)).toHaveValue("");

  await user.click(screen.getByRole("combobox", { name: "团队成员" }));
  await user.click(screen.getByRole("option", { name: "全部成员" }));

  expect(memberInputOf(container)).toHaveValue("");
});
