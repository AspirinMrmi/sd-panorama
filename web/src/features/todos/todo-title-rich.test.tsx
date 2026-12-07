import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TodoTitle } from "./components/todo-title";
import { TodoTitleEditor } from "./components/todo-title-editor";
import {
  normalizeTodoTitleRuns,
  parseStoredTitleRuns,
  tiptapDocToTodoTitle,
  titleRunsToTiptapDoc,
  type TodoTitleRun,
} from "./todo-title-rich";

describe("todo-title-rich", () => {
  describe("normalizeTodoTitleRuns", () => {
    it("trims boundary whitespace across runs, folds newlines, and merges equal-style adjacent runs", () => {
      const result = normalizeTodoTitleRuns([
        { text: "   ", bold: true },
        { text: "  重要", bold: true, color: "red" },
        { text: "事项", bold: true, color: "red" },
        { text: "\n跟进  ", italic: true },
        { text: "   ", bg: "yellow" },
      ]);

      expect(result).toEqual({
        title: "重要事项 跟进",
        titleRuns: [
          { text: "重要事项", bold: true, color: "red" },
          { text: " 跟进", italic: true },
        ],
      });
    });

    it("returns titleRuns: null when all runs lack formatting or become empty", () => {
      expect(
        normalizeTodoTitleRuns([
          { text: "  纯文本", bold: false },
          { text: "标题  " },
        ]),
      ).toEqual({
        title: "纯文本标题",
        titleRuns: null,
      });

      expect(normalizeTodoTitleRuns([{ text: "  \n\t ", bold: true }])).toEqual(
        {
          title: "",
          titleRuns: null,
        },
      );
    });
  });

  describe("parseStoredTitleRuns", () => {
    it("rejects non-arrays and malformed entries safely without throwing", () => {
      expect(parseStoredTitleRuns(null)).toBeNull();
      expect(parseStoredTitleRuns("plain")).toBeNull();
      expect(parseStoredTitleRuns([{ text: 123 }])).toBeNull();
      expect(parseStoredTitleRuns([null])).toBeNull();

      expect(
        parseStoredTitleRuns([
          { text: "A", bold: true, color: "invalid-color", bg: "yellow" },
          { text: "B", underline: true },
        ]),
      ).toEqual([
        { text: "A", bold: true, bg: "yellow" },
        { text: "B", underline: true },
      ]);
    });
  });

  describe("titleRunsToTiptapDoc & tiptapDocToTodoTitle", () => {
    it("omits empty paragraph content and round-trips all 6 formatting attributes", () => {
      expect(titleRunsToTiptapDoc("", null)).toEqual({
        type: "doc",
        content: [{ type: "paragraph" }],
      });

      const runs: TodoTitleRun[] = [
        { text: "加粗", bold: true },
        { text: "斜体", italic: true },
        { text: "下划", underline: true },
        { text: "删除", strike: true },
        { text: "红字", color: "red" },
        { text: "黄底", bg: "yellow" },
      ];

      const doc = titleRunsToTiptapDoc("加粗斜体下划删除红字黄底", runs);
      expect(tiptapDocToTodoTitle(doc)).toEqual({
        title: "加粗斜体下划删除红字黄底",
        titleRuns: runs,
      });
    });

    it("folds multiple paragraphs and hardBreaks into single-line spaces", () => {
      const parsed = tiptapDocToTodoTitle({
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "第一段", marks: [{ type: "bold" }] },
              { type: "hardBreak" },
              { type: "text", text: "续行" },
            ],
          },
          {
            type: "paragraph",
            content: [{ type: "text", text: "第二段" }],
          },
        ],
      });

      expect(parsed).toEqual({
        title: "第一段 续行 第二段",
        titleRuns: [
          { text: "第一段", bold: true },
          { text: " 续行 第二段" },
        ],
      });
    });
  });

  describe("<TodoTitle />", () => {
    it("renders plain fallback and all rich marks including combined underline + strike", () => {
      const { rerender, container } = render(
        <TodoTitle title="普通标题" titleRuns={null} />,
      );
      expect(container.textContent).toBe("普通标题");

      rerender(
        <TodoTitle
          title="组合样式普通"
          titleRuns={[
            {
              text: "组合",
              bold: true,
              italic: true,
              underline: true,
              strike: true,
              color: "blue",
              bg: "green",
            },
            { text: "普通" },
          ]}
        />,
      );

      const styled = screen.getByText("组合");
      expect(styled).toHaveClass(
        "font-bold",
        "italic",
        "[text-decoration-line:underline_line-through]",
      );
      expect(styled).toHaveAttribute("data-todo-color", "blue");
      expect(styled).toHaveAttribute("data-todo-bg", "green");
      expect(screen.getByText("普通")).toBeInTheDocument();
    });

    it("strips colors and highlights when done is true", () => {
      render(
        <TodoTitle
          title="完成态"
          titleRuns={[
            {
              text: "完成态",
              bold: true,
              italic: true,
              underline: true,
              strike: true,
              color: "red",
              bg: "yellow",
            },
          ]}
          done
        />,
      );

      const span = screen.getByText("完成态");
      expect(span).toHaveClass("font-bold", "italic");
      expect(span).not.toHaveAttribute("data-todo-color");
      expect(span).not.toHaveAttribute("data-todo-bg");
      expect(span.className).not.toContain("underline");
      expect(span.className).not.toContain("line-through");
    });
  });

  describe("<TodoTitleEditor />", () => {
    it("mounts Tiptap toolbar and supports formatting toggles in jsdom", async () => {
      if (typeof Range !== "undefined" && !Range.prototype.getClientRects) {
        Range.prototype.getClientRects = () =>
          ({
            length: 0,
            item: () => null,
            [Symbol.iterator]: function* () {},
          }) as DOMRectList;
      }
      if (
        typeof Range !== "undefined" &&
        !Range.prototype.getBoundingClientRect
      ) {
        Range.prototype.getBoundingClientRect = () => new DOMRect();
      }
      if (!document.elementFromPoint) {
        document.elementFromPoint = () => null;
      }

      const user = userEvent.setup();
      const onChange = vi.fn();

      render(
        <div>
          <span id="test-title-label">待办内容</span>
          <TodoTitleEditor
            id="test-title-editor"
            labelId="test-title-label"
            initialTitle="测试富文本"
            initialTitleRuns={[{ text: "测试富文本", bold: true }]}
            onChange={onChange}
          />
        </div>,
      );

      const textbox = await screen.findByRole("textbox", { name: "待办内容" });
      expect(textbox).toHaveTextContent("测试富文本");
      expect(screen.getByText("5/80")).toBeInTheDocument();

      const clearBtn = screen.getByRole("button", { name: "清除格式" });
      await waitFor(() => expect(clearBtn).toBeEnabled());

      await user.click(clearBtn);
      await waitFor(() =>
        expect(onChange).toHaveBeenLastCalledWith({
          title: "测试富文本",
          titleRuns: null,
        }),
      );

      // 打开文字颜色与文字底色面板，验证选项渲染与切换无异常
      await user.click(screen.getByRole("button", { name: "文字颜色" }));
      expect(
        await screen.findByRole("button", { name: "文字颜色：红色" }),
      ).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "文字颜色：红色" }));

      await user.click(screen.getByRole("button", { name: "文字底色" }));
      expect(
        await screen.findByRole("button", { name: "文字底色：黄色" }),
      ).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "文字底色：黄色" }));
    });
  });
});
