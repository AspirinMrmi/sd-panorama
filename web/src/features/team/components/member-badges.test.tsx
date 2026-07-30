import { render, screen } from "@testing-library/react";
import { RoleBadge, MemberStatusBadge } from "./member-badges";

describe("RoleBadge", () => {
  it("renders the admin role with its label", () => {
    render(<RoleBadge role="ADMIN" />);
    expect(screen.getByText("管理员")).toBeVisible();
  });

  it("renders the supervisor role with its label", () => {
    render(<RoleBadge role="SUPERVISOR" />);
    expect(screen.getByText("主管")).toBeVisible();
  });

  it("renders the member role with its label", () => {
    render(<RoleBadge role="MEMBER" />);
    expect(screen.getByText("成员")).toBeVisible();
  });
});

describe("MemberStatusBadge", () => {
  it("renders the enabled label for an active member", () => {
    render(<MemberStatusBadge active={true} />);
    expect(screen.getByText("已启用")).toBeVisible();
  });

  it("renders the disabled label for an inactive member", () => {
    render(<MemberStatusBadge active={false} />);
    expect(screen.getByText("已停用")).toBeVisible();
  });
});
