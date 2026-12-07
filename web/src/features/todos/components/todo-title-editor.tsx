"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import { Mark, mergeAttributes } from "@tiptap/core";
import Bold from "@tiptap/extension-bold";
import Document from "@tiptap/extension-document";
import Italic from "@tiptap/extension-italic";
import Paragraph from "@tiptap/extension-paragraph";
import Strike from "@tiptap/extension-strike";
import Text from "@tiptap/extension-text";
import Underline from "@tiptap/extension-underline";
import { UndoRedo } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import {
  Baseline,
  Bold as BoldIcon,
  Highlighter,
  Italic as ItalicIcon,
  RemoveFormatting,
  Strikethrough,
  Underline as UnderlineIcon,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  isTodoTitleBg,
  isTodoTitleColor,
  tiptapDocToTodoTitle,
  titleRunsToTiptapDoc,
  TODO_TITLE_BG_OPTIONS,
  TODO_TITLE_COLOR_OPTIONS,
  TODO_TITLE_MAX_LENGTH,
  type TodoTitleBg,
  type TodoTitleColor,
  type TodoTitleRun,
} from "@/features/todos/todo-title-rich";
import { cn } from "@/lib/utils";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    todoColor: {
      setTodoColor: (color: TodoTitleColor) => ReturnType;
      unsetTodoColor: () => ReturnType;
    };
    todoBg: {
      setTodoBg: (bg: TodoTitleBg) => ReturnType;
      unsetTodoBg: () => ReturnType;
    };
  }
}

const SingleLineDocument = Document.extend({
  content: "block",
});

const TodoColorMark = Mark.create({
  name: "todoColor",

  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (element) => {
          const value = element.getAttribute("data-todo-color");
          return isTodoTitleColor(value) ? value : null;
        },
        renderHTML: (attributes) =>
          isTodoTitleColor(attributes.color)
            ? { "data-todo-color": attributes.color }
            : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-todo-color]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setTodoColor:
        (color) =>
        ({ commands }) =>
          commands.setMark(this.name, { color }),
      unsetTodoColor:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },
});

const TodoBgMark = Mark.create({
  name: "todoBg",

  addAttributes() {
    return {
      bg: {
        default: null,
        parseHTML: (element) => {
          const value = element.getAttribute("data-todo-bg");
          return isTodoTitleBg(value) ? value : null;
        },
        renderHTML: (attributes) =>
          isTodoTitleBg(attributes.bg) ? { "data-todo-bg": attributes.bg } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "mark[data-todo-bg]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["mark", mergeAttributes(HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setTodoBg:
        (bg) =>
        ({ commands }) =>
          commands.setMark(this.name, { bg }),
      unsetTodoBg:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },
});

export type TodoTitleEditorProps = {
  id: string;
  labelId: string;
  initialTitle: string;
  initialTitleRuns: TodoTitleRun[] | null;
  disabled?: boolean;
  onChange: (value: { title: string; titleRuns: TodoTitleRun[] | null }) => void;
  onSubmitRequest?: () => void;
};

/**
 * 抽屉内单行富文本待办标题编辑器：基于 Tiptap，支持加粗/斜体/下划线/删除线/语义文字色/语义底色与清除格式。
 */
export function TodoTitleEditor({
  id,
  labelId,
  initialTitle,
  initialTitleRuns,
  disabled = false,
  onChange,
  onSubmitRequest,
}: TodoTitleEditorProps) {
  const [plainLength, setPlainLength] = useState(initialTitle.length);
  const [colorOpen, setColorOpen] = useState(false);
  const [bgOpen, setBgOpen] = useState(false);
  const [, bumpToolbar] = useReducer((count: number) => count + 1, 0);

  const onChangeRef = useRef(onChange);
  const onSubmitRequestRef = useRef(onSubmitRequest);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
  useEffect(() => {
    onSubmitRequestRef.current = onSubmitRequest;
  }, [onSubmitRequest]);

  const overLimit = plainLength > TODO_TITLE_MAX_LENGTH;

  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    extensions: [
      SingleLineDocument,
      Paragraph,
      Text,
      Bold,
      Italic,
      Underline,
      Strike,
      UndoRedo,
      TodoColorMark,
      TodoBgMark,
    ],
    content: titleRunsToTiptapDoc(initialTitle, initialTitleRuns),
    editorProps: {
      attributes: {
        id,
        role: "textbox",
        "aria-labelledby": labelId,
        "aria-required": "true",
        "aria-multiline": "false",
        class:
          "min-h-[42px] px-3 py-2 text-sm leading-relaxed text-foreground outline-none break-words",
      },
      handleKeyDown: (_view, event) => {
        if (event.key === "Enter" && !event.isComposing && event.keyCode !== 229) {
          event.preventDefault();
          onSubmitRequestRef.current?.();
          return true;
        }
        return false;
      },
      handlePaste: (view, event) => {
        const html = event.clipboardData?.getData("text/html") ?? "";
        if (html.includes("data-pm-slice")) {
          return false;
        }
        const rawPlain = event.clipboardData?.getData("text/plain") ?? "";
        if (!rawPlain) {
          return html.length > 0;
        }
        const plain = rawPlain.replace(/\r?\n+/g, " ");
        view.dispatch(view.state.tr.insertText(plain));
        return true;
      },
      transformPastedText: (text) => text.replace(/\r?\n+/g, " "),
    },
    onUpdate: ({ editor: instance }) => {
      const next = tiptapDocToTodoTitle(instance.getJSON());
      setPlainLength(next.title.length);
      onChangeRef.current(next);
    },
    onTransaction: () => {
      bumpToolbar();
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled);
  }, [editor, disabled]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.view.dom.setAttribute("aria-invalid", overLimit ? "true" : "false");
  }, [editor, overLimit]);

  const activeBold = editor?.isActive("bold") ?? false;
  const activeItalic = editor?.isActive("italic") ?? false;
  const activeUnderline = editor?.isActive("underline") ?? false;
  const activeStrike = editor?.isActive("strike") ?? false;
  const rawActiveColor = editor?.getAttributes("todoColor").color;
  const activeColor = isTodoTitleColor(rawActiveColor) ? rawActiveColor : null;
  const rawActiveBg = editor?.getAttributes("todoBg").bg;
  const activeBg = isTodoTitleBg(rawActiveBg) ? rawActiveBg : null;

  function handleClearFormatting() {
    if (!editor) return;
    const { empty, from, to } = editor.state.selection;
    if (empty) {
      editor
        .chain()
        .focus()
        .selectAll()
        .unsetAllMarks()
        .setTextSelection(from)
        .run();
    } else {
      editor.chain().focus().setTextSelection({ from, to }).unsetAllMarks().run();
    }
  }

  return (
    <div
      className={cn(
        "sd-todo-title-editor rounded-md border bg-surface-2 transition-[color,box-shadow] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50",
        overLimit ? "border-status-blocked" : "border-input",
        disabled && "opacity-60",
      )}
    >
      <div
        role="toolbar"
        aria-label="标题格式工具栏"
        className="flex items-center justify-between gap-1 rounded-t-md border-b border-border bg-muted/60 px-1.5 py-1"
      >
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={disabled || !editor}
            aria-label="加粗"
            title="加粗 (Ctrl/Cmd+B)"
            aria-pressed={activeBold}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor?.chain().focus().toggleBold().run()}
            className={cn(
              "inline-flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:pointer-events-none disabled:opacity-50",
              activeBold && "bg-background text-foreground shadow-xs",
            )}
          >
            <BoldIcon className="size-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={disabled || !editor}
            aria-label="斜体"
            title="斜体 (Ctrl/Cmd+I)"
            aria-pressed={activeItalic}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor?.chain().focus().toggleItalic().run()}
            className={cn(
              "inline-flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:pointer-events-none disabled:opacity-50",
              activeItalic && "bg-background text-foreground shadow-xs",
            )}
          >
            <ItalicIcon className="size-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={disabled || !editor}
            aria-label="下划线"
            title="下划线 (Ctrl/Cmd+U)"
            aria-pressed={activeUnderline}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor?.chain().focus().toggleUnderline().run()}
            className={cn(
              "inline-flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:pointer-events-none disabled:opacity-50",
              activeUnderline && "bg-background text-foreground shadow-xs",
            )}
          >
            <UnderlineIcon className="size-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={disabled || !editor}
            aria-label="删除线"
            title="删除线"
            aria-pressed={activeStrike}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor?.chain().focus().toggleStrike().run()}
            className={cn(
              "inline-flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:pointer-events-none disabled:opacity-50",
              activeStrike && "bg-background text-foreground shadow-xs",
            )}
          >
            <Strikethrough className="size-3.5" aria-hidden="true" />
          </button>

          <span className="mx-0.5 h-3.5 w-px bg-border" aria-hidden="true" />

          <Popover open={colorOpen} onOpenChange={setColorOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                disabled={disabled || !editor}
                aria-label="文字颜色"
                title="文字颜色"
                aria-expanded={colorOpen}
                onMouseDown={(e) => e.preventDefault()}
                className={cn(
                  "relative inline-flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:pointer-events-none disabled:opacity-50",
                  activeColor && "bg-background text-foreground shadow-xs",
                )}
              >
                <Baseline className="size-3.5" aria-hidden="true" />
                <span
                  aria-hidden="true"
                  className="absolute right-1 bottom-0.5 left-1 h-0.5 rounded-full"
                  style={{
                    backgroundColor: activeColor
                      ? `var(--todo-fg-${activeColor})`
                      : "currentColor",
                  }}
                />
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-auto p-2"
              onOpenAutoFocus={(e) => e.preventDefault()}
              onCloseAutoFocus={(e) => e.preventDefault()}
            >
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="文字颜色：默认"
                  title="默认文字颜色"
                  aria-pressed={activeColor === null}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor?.chain().focus().unsetTodoColor().run();
                    setColorOpen(false);
                  }}
                  className={cn(
                    "inline-flex h-5 items-center rounded border border-border px-1.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                    activeColor === null && "border-foreground text-foreground",
                  )}
                >
                  默认
                </button>
                {TODO_TITLE_COLOR_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-label={`文字颜色：${opt.label}`}
                    title={opt.label}
                    aria-pressed={activeColor === opt.value}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      editor?.chain().focus().setTodoColor(opt.value).run();
                      setColorOpen(false);
                    }}
                    className={cn(
                      "size-5 rounded-full border border-black/15 transition-transform hover:scale-110 dark:border-white/20",
                      activeColor === opt.value &&
                        "ring-2 ring-foreground ring-offset-1 ring-offset-popover",
                    )}
                    style={{ backgroundColor: `var(--todo-fg-${opt.value})` }}
                  />
                ))}
              </div>
            </PopoverContent>
          </Popover>

          <Popover open={bgOpen} onOpenChange={setBgOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                disabled={disabled || !editor}
                aria-label="文字底色"
                title="文字底色"
                aria-expanded={bgOpen}
                onMouseDown={(e) => e.preventDefault()}
                className={cn(
                  "relative inline-flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:pointer-events-none disabled:opacity-50",
                  activeBg && "bg-background text-foreground shadow-xs",
                )}
              >
                <Highlighter className="size-3.5" aria-hidden="true" />
                <span
                  aria-hidden="true"
                  className="absolute right-1 bottom-0.5 left-1 h-0.5 rounded-full"
                  style={{
                    backgroundColor: activeBg
                      ? `var(--todo-bg-${activeBg})`
                      : "transparent",
                  }}
                />
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-auto p-2"
              onOpenAutoFocus={(e) => e.preventDefault()}
              onCloseAutoFocus={(e) => e.preventDefault()}
            >
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="文字底色：无"
                  title="无底色"
                  aria-pressed={activeBg === null}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor?.chain().focus().unsetTodoBg().run();
                    setBgOpen(false);
                  }}
                  className={cn(
                    "inline-flex h-5 items-center rounded border border-border px-1.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                    activeBg === null && "border-foreground text-foreground",
                  )}
                >
                  无底色
                </button>
                {TODO_TITLE_BG_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-label={`文字底色：${opt.label}`}
                    title={opt.label}
                    aria-pressed={activeBg === opt.value}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      editor?.chain().focus().setTodoBg(opt.value).run();
                      setBgOpen(false);
                    }}
                    className={cn(
                      "size-5 rounded-full border border-border transition-transform hover:scale-110",
                      activeBg === opt.value &&
                        "ring-2 ring-foreground ring-offset-1 ring-offset-popover",
                    )}
                    style={{ backgroundColor: `var(--todo-bg-${opt.value})` }}
                  />
                ))}
              </div>
            </PopoverContent>
          </Popover>

          <button
            type="button"
            disabled={disabled || !editor}
            aria-label="清除格式"
            title="清除格式"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleClearFormatting}
            className="inline-flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
          >
            <RemoveFormatting className="size-3.5" aria-hidden="true" />
          </button>
        </div>

        <span
          className={cn(
            "pr-1 font-mono text-[11px] tabular-nums",
            overLimit
              ? "font-medium text-status-blocked"
              : "text-muted-foreground",
          )}
        >
          {plainLength}/{TODO_TITLE_MAX_LENGTH}
        </span>
      </div>

      <EditorContent editor={editor} />
    </div>
  );
}
