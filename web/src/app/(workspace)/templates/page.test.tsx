import { render, screen } from "@testing-library/react";
import { requireUser } from "@/lib/authorization";
import { listTemplates } from "@/features/templates/server/template-queries";
import TemplatesPage from "./page";

vi.mock("@/lib/authorization", () => ({ requireUser: vi.fn() }));
vi.mock("@/features/templates/server/template-queries", () => ({
  listTemplates: vi.fn(),
}));

const templates = [
  {
    id: "template-1",
    name: "我的个人流程",
    description: null,
    nodes: [{ id: "node-1", name: "需求确认", sortOrder: 100 }],
  },
];

describe("TemplatesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireUser).mockResolvedValue({
      id: "member-1",
      role: "MEMBER",
      teamId: "team-1",
    });
    vi.mocked(listTemplates).mockResolvedValue(templates);
  });

  it("is reachable at the templates route and lets members manage their own templates", async () => {
    render(await TemplatesPage());

    expect(listTemplates).toHaveBeenCalledWith({
      id: "member-1",
      role: "MEMBER",
      teamId: "team-1",
    });
    expect(screen.getByRole("heading", { name: "节点模板" })).toBeVisible();
    expect(screen.getByText("我的个人流程")).toBeVisible();
    expect(screen.getByRole("button", { name: "新建模板" })).toBeVisible();
    expect(
      screen.getByRole("button", { name: "编辑模板：我的个人流程" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "删除模板：我的个人流程" }),
    ).toBeVisible();
  });
});
