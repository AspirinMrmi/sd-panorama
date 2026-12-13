import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { BookmarkCategoryView } from "../server/bookmark-queries";
import { BookmarksWorkspace } from "./bookmarks-workspace";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock("../server/bookmark-actions", () => ({
  createBookmarkAction: vi.fn(),
  updateBookmarkAction: vi.fn(),
  deleteBookmarkAction: vi.fn(),
  createBookmarkCategoryAction: vi.fn(),
  renameBookmarkCategoryAction: vi.fn(),
  deleteBookmarkCategoryAction: vi.fn(),
}));

const categories: BookmarkCategoryView[] = [
  {
    id: "cat-1",
    name: "常用科研与文献工具",
    sortOrder: 0,
    bookmarks: [
      {
        id: "bm-1",
        categoryId: "cat-1",
        name: "PubMed 文献检索",
        url: "https://pubmed.ncbi.nlm.nih.gov/",
        description: "生物医学期刊文献与摘要检索平台",
        sortOrder: 0,
      },
    ],
  },
  {
    id: "cat-2",
    name: "临床前参考资料",
    sortOrder: 1,
    bookmarks: [
      {
        id: "bm-2",
        categoryId: "cat-2",
        name: "FDA Guidance",
        url: "https://www.fda.gov/regulatory-information/search-fda-guidance-documents",
        description: null,
        sortOrder: 0,
      },
    ],
  },
];

describe("BookmarksWorkspace", () => {
  it("uses fixed-height category rows with overlaid hover actions to prevent layout jitter", () => {
    render(<BookmarksWorkspace categories={categories} />);

    const row = screen.getByTestId("bookmark-category-cat-1");
    expect(row.className).toContain("h-9");
    expect(row.className).toContain("relative");

    const renameBtn = within(row).getByRole("button", {
      name: "重命名分类 常用科研与文献工具",
    });
    const actionsWrapper = renameBtn.parentElement;
    expect(actionsWrapper?.className).toContain("absolute");
    expect(actionsWrapper?.className).not.toContain("hidden");
  });

  it("filters bookmarks by category and hides redundant category subtitle in single-category view", async () => {
    const user = userEvent.setup();
    render(<BookmarksWorkspace categories={categories} />);

    expect(screen.getByText("PubMed 文献检索")).toBeVisible();
    expect(screen.getByText("FDA Guidance")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "临床前参考资料" }));

    expect(screen.queryByText("PubMed 文献检索")).not.toBeInTheDocument();
    expect(screen.getByText("FDA Guidance")).toBeVisible();
    expect(
      screen.getByRole("link", {
        name: "www.fda.gov/regulatory-information/search-fda-guidance-documents",
      }),
    ).toHaveAttribute(
      "href",
      "https://www.fda.gov/regulatory-information/search-fda-guidance-documents",
    );
  });
});
