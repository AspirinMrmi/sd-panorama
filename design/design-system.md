# SD 项目工作台 · 设计系统

> 版本 v1 · 2026-07-23
> 依据 `docs/superpowers/specs/2026-07-22-sd-project-management-design.md` §5 节点视觉规则、§12 视觉设计规范，结合现有实现提炼并系统化。
> 设计 token 已落地至 `web/src/app/globals.css`；设计稿见 `design/index.html`。

---

## 1. 设计原则

遵循 spec §12，整体定位为**高信息密度、安静克制的工作台**：

1. **中性色为主，状态色专用于业务状态。** 界面主体使用无色度中性灰；绿/蓝/红/琥珀仅出现在节点状态、异常计数等业务语义处。
2. **轻边框优先，阴影仅用于浮层。** 卡片、表格用 1px 边框分隔；阴影保留给 popover / dropdown / sheet / dialog，避免重装饰。
3. **稳定尺寸，拒绝跳动。** 项目行、时间轴节点列使用固定宽度（项目列 240px、节点列 160px），交互时不发生布局位移。
4. **桌面优先，1280px+。** MVP 不做完整移动端；较窄桌面下固定左侧项目列，时间轴横向滚动。
5. **圆角不超过 8px。** 基础组件有明确约束时（如全圆头像）除外。
6. **无装饰性渐变、超大标题、背景图形。** 信息密度高于视觉冲击。

---

## 2. Token 体系

所有 token 定义在 `web/src/app/globals.css`，通过 Tailwind 4 `@theme inline` 暴露为工具类（如 `bg-brand`、`text-status-done`、`shadow-sm`）。亮/暗双套。

### 2.1 品牌色 Brand

用于 Logo、选中导航下划线/文字、链接、进度条。与 `--primary`（近黑，主按钮）分离，保持克制。

| Token | 亮色值 | 暗色值 | 用途 | 类名 |
|---|---|---|---|---|
| `--brand` | `oklch(0.55 0.18 255)` | `oklch(0.65 0.16 255)` | 品牌主蓝 | `bg-brand` / `text-brand` |
| `--brand-fg` | `oklch(0.985 0 0)` | `oklch(0.145 0 0)` | 品牌色上的前景 | `text-brand-fg` |
| `--brand-muted` | `oklch(0.95 0.045 255)` | `oklch(0.3 0.05 255)` | 选中底色、品牌徽章背景 | `bg-brand-muted` |

### 2.2 业务状态色 Status（核心）

映射节点状态机（spec §5）。每色提供主色、前景、柔和背景三档，背景档用于徽章。

| 状态 | Token 主色 | 亮色值 | 类名（主/背景） | 图标（Lucide） |
|---|---|---|---|---|
| 已完成 Done | `--status-done` | `oklch(0.62 0.17 155)` 绿 | `bg-status-done` / `bg-status-done-bg text-status-done` | `Check` |
| 进行中 Active | `--status-active` | `oklch(0.55 0.18 255)` 蓝 | `bg-status-active` / `bg-status-active-bg text-status-active` | `LoaderCircle`（spin） |
| 阻塞 Blocked | `--status-blocked` | `oklch(0.55 0.22 27)` 红 | `bg-status-blocked` / `bg-status-blocked-bg text-status-blocked` | `CircleAlert` |
| 未开始 Idle | `--status-idle` | `oklch(0.7 0 0)` 灰 | `bg-status-idle` / `bg-status-idle-bg text-ink-500` | `Circle` |

**使用规则：**
- 状态色**只**用于节点状态圆点、状态徽章、异常计数、进度条。其余界面一律中性灰。
- 圆点组件（StatusIcon）：`size-7`（28px）+ `ring-[3px] ring-white` 白描边 + 进行中额外 `ring-4 ring-status-active-bg` 柔光。
- 徽章：`bg-status-*-bg text-status-*`，`text-xs font-medium`，圆角 `rounded`。

### 2.3 警示色 Warning

用于逾期、风险计数。

| Token | 亮色值 | 类名 |
|---|---|---|
| `--warning` | `oklch(0.68 0.16 70)` 琥珀 | `text-warning` / `bg-warning` |
| `--warning-bg` | `oklch(0.95 0.06 70)` | `bg-warning-bg text-warning` |

### 2.4 中性灰阶 Ink

无色度（oklch 色度 = 0），克制中性。Tailwind 内置 `slate/zinc/neutral` 仍可用，但推荐统一用 `ink-*`。

| Token | 值 | 用途 |
|---|---|---|
| `--ink-50` | `oklch(0.97 0 0)` | 表头底、hover 底 |
| `--ink-100` | `oklch(0.922 0 0)` | 边框、分隔线 |
| `--ink-200` | `oklch(0.82 0 0)` | 次要边框、滚动条 |
| `--ink-300` | `oklch(0.7 0 0)` | 未开始色（= status-idle）、停用 |
| `--ink-500` | `oklch(0.556 0 0)` | 次要文字、辅助文字 |
| `--ink-700` | `oklch(0.27 0 0)` | 正文 |
| `--ink-900` | `oklch(0.145 0 0)` | 主文字、主按钮底 |

### 2.5 表面层级 Surface

| Token | 亮色 | 用途 |
|---|---|---|
| `--surface-1` | `oklch(0.985 0 0)` | 页面底色（极浅灰） |
| `--surface-2` | `oklch(1 0 0)` | 卡片、表格、Header（白） |
| `--surface-3` | `oklch(1 0 0)` | 浮层（白 + 阴影） |

### 2.6 圆角 Radius

基础 `--radius: 0.5rem`（8px，spec 上限）。映射：

| 类名 | 值 | 用途 |
|---|---|---|
| `rounded-xs` | 3px | 小徽章、tag |
| `rounded-sm` | 4px | 输入框、按钮内元素 |
| `rounded-md` | 6px | 按钮、输入框、下拉项 |
| `rounded-lg` | 8px | 卡片、表格、Sheet（上限） |
| `rounded-full` | 9999px | 头像、状态圆点（例外） |

### 2.7 阴影 Shadow

仅浮层使用，3 级克制。

| 类名 | 用途 |
|---|---|
| `shadow-xs` | 状态圆点、轻提示 |
| `shadow-sm` | dropdown、popover |
| `shadow-md` | Sheet 抽屉、Dialog |

### 2.8 字体与字号

- 字族：`--font-sans: "PingFang SC","Microsoft YaHei",Arial,sans-serif`；`--font-mono: "SFMono-Regular",Consolas,monospace`（用于编号、账号、日期）。
- 字号语义：

| 语义 | 类名 | 用途 |
|---|---|---|
| 页面标题 | `text-xl`（20px）/ `text-2xl`（24px） | 各页 H1 |
| 区块标题 | `text-base`（16px） | Sheet/Dialog 标题 |
| 正文 / 表格 | `text-sm`（14px） | 主要内容 |
| 辅助 / 标签 | `text-xs`（12px） | 徽章、表头、副文案 |
| 元信息 | `text-[11px]` / `text-[10px]` | 时间戳、ID |

### 2.9 间距 Spacing

采用 Tailwind 4 基准 4px scale。推荐档位：`1(4) / 2(8) / 3(12) / 4(16) / 6(24) / 8(32)`。页面水平边距统一 `px-8`（32px），卡片内边距 `p-4`（16px）。

### 2.10 层级 z-index

| Token | 值 | 用途 |
|---|---|---|
| `--z-dropdown` | 100 | UserMenu 等下拉 |
| `--z-popover` | 200 | 日期选择、Select |
| `--z-sheet` | 300 | 项目详情抽屉 |
| `--z-modal` | 400 | Dialog、AlertDialog |
| `--z-toast` | 500 | sonner 提示 |

### 2.11 过渡

统一 `transition-colors`，时长 100–150ms。进行中图标 spin 动画 1s linear infinite。禁止大面积位移动画。

---

## 3. 组件规范

所有组件基于 shadcn/ui（`style: radix-nova`，`src/components/ui/`）。以下为关键组件的设计约束。

### 3.1 Button

| 变体 | 样式 | 用途 |
|---|---|---|
| primary | `bg-ink-900 text-white hover:bg-ink-700` | 主操作（登录、新建、保存） |
| secondary | `bg-surface-2 border border-ink-100 text-ink-700 hover:bg-ink-50` | 次要操作（取消、筛选） |
| brand | `bg-brand text-brand-fg hover:opacity-90` | 品牌强调（少用） |
| destructive | `bg-status-blocked-bg text-status-blocked` | 危险操作（退出登录、停用） |
| ghost | `text-ink-500 hover:bg-ink-50` | 行内动作、图标按钮 |
| disabled | `bg-ink-100 text-ink-300 cursor-not-allowed` | 禁用态 |

- 高度 `h-9`（36px），圆角 `rounded-md`，内边距 `px-4`。
- 带图标时 `inline-flex items-center gap-1.5`，图标 14px。
- loading 态用 `LoaderCircle` spin + 文案「正在…」，`disabled` 防重复点击。

### 3.2 Badge · 状态徽章

- 节点状态：`bg-status-*-bg text-status-*`。
- 角色：成员 `bg-ink-100 text-ink-700`；主管 `bg-brand-muted text-brand`；管理员 `bg-ink-900 text-white`。
- 账号状态：启用 `bg-ink-100` + 绿点 `bg-status-done`；停用 `border border-ink-200` + 灰点 `bg-ink-300`。
- 异常计数：阻塞 `bg-status-blocked-bg text-status-blocked` + 红点；逾期 `bg-warning-bg text-warning` + 琥珀点。
- 统一 `text-xs font-medium px-2 py-0.5 rounded`。

### 3.3 StatusIcon · 节点状态圆点

时间轴节点核心视觉。`size-7` 圆点 + 白描边 + 图标白。

| 状态 | 底色 | 描边 | 额外 | 图标 |
|---|---|---|---|---|
| 未开始 | `bg-status-idle` | `ring-[3px] ring-white` | — | `Circle`（小） |
| 进行中 | `bg-status-active` | `ring-[3px] ring-white` | `ring-4 ring-status-active-bg` 柔光 | `LoaderCircle` spin |
| 阻塞 | `bg-status-blocked` | `ring-[3px] ring-white` | — | `CircleAlert` |
| 已完成 | `bg-status-done` | `ring-[3px] ring-white` | — | `Check` |

配套属性：`contextOnly` → 整体 `opacity-55`；`requiresSdFollowUp` 且非本人负责 → 显示 `text-[10px] ring-1 ring-status-active/40` 「XX 负责 · SD 跟进」。

### 3.4 Input / Select

- 高度 `h-8`（紧凑 `h-7`），圆角 `rounded-md`（6px，对齐 Ant Design 默认控件），边框 `border border-input`。
- 聚焦（**对标 Ant Design Select**）：`focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/15`，呈现品牌色细光晕（非粗黑边，回归 Ant 的 focus glow 语言）。
- 错误态：`aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/25`，下方 `text-xs text-destructive` 提示。
- Select 触发器：`flex items-center justify-between` + 右侧 `ChevronDown`；**展开时箭头 `data-[state=open]:rotate-180`**（Ant 交互）；hover 边框转品牌色 `hover:border-brand`；下拉**恒从下方展开**（`side="bottom"` + 关闭碰撞翻转 `avoidCollisions={false}`），位置统一。
- 下拉浮层：`rounded-lg bg-popover` + **Ant 风格多层投影** `shadow-[0_6px_16px_0_rgba(0,0,0,.08),0_3px_6px_-4px_rgba(0,0,0,.12),0_9px_28px_8px_rgba(0,0,0,.05)]`（暗色另有加深版 `dark:shadow-[…rgba(0,0,0,.36)…]`）。
- 选项：hover / 键盘高亮用中性灰 `bg-muted`；**选中项** `bg-brand-muted text-brand` + 右侧品牌色 `CheckIcon`（与 Ant 选中蓝一致，此处以品牌色替代蓝）。
- 标签 `text-xs text-muted-foreground font-medium`。

### 3.5 Table

- 容器 `rounded-lg bg-surface-2 border border-ink-100 overflow-hidden`。
- 表头 `bg-ink-50/50 border-b border-ink-100`，`text-xs font-medium text-ink-500 px-4 py-2.5`。
- 行 `divide-y divide-ink-100`，hover `bg-surface-1`。
- 单元格 `px-4 py-3 text-sm`。
- 账号/编号/日期用 `font-mono text-xs text-ink-500`。

### 3.6 Progress · 进度条

`h-1.5 rounded-full bg-ink-100` 轨道 + `bg-status-done` 填充。宽度 = 已完成前缀节点数 / 总数。色用 `status-done`，不用 brand。

### 3.7 UserMenu · 头像下拉

- 触发：**点击**（非 hover，避免闪烁）。
- 头像：`size-7 rounded-full bg-brand-muted text-brand text-[11px] font-bold`，hover `bg-brand text-brand-fg`，`aria-label` + `aria-expanded`。
- 内容：`w-52 rounded-lg bg-surface-3 border border-ink-100 shadow-md p-1 z-[100]`。
- Label 显示姓名 + 角色标签；`Separator` 后跟 destructive「退出登录」项。
- 退出用 `useTransition` 显示「正在退出…」并禁用。

### 3.8 Sheet · 项目详情抽屉

- 右侧滑出，宽 `680px`，`bg-surface-2 shadow-md border-l border-ink-100 z-[300]`。
- 头部：项目名 + 副标题（编号 · 客户 · 负责人）+ 关闭按钮。
- 三 Tab：项目资料 / 节点设置 / 操作记录，选中 `border-b-2 border-brand text-ink-900 font-medium`。
- 节点设置支持 dnd-kit 拖拽排序，每行：拖动手柄 / 名称 / 内部责任人 select / 外部责任方 input / 「需要 SD 跟进」「仅作上下文」复选 / 保存+删除。
- 操作记录：时间 + actionLabel + actorName + summary，上限 100 条。

### 3.9 Timeline · 项目时间轴

主视图。`grid grid-cols-[240px_1fr]`。

- 左列（240px）：项目卡，含编号（brand 可点开 Drawer）、名称、客户·负责人、更新时间、阻塞徽章。
- 右列：横向滚动 `scroll-x`，每个节点列 `w-40 shrink-0 border-l border-ink-100`，居中显示 StatusIcon + 日期/状态文字。
- 表头 `bg-ink-50/50`，节点列标题「节点 N · 名称」。
- 行 hover `bg-surface-1`。

### 3.10 Dialog / AlertDialog

- `z-[400]`，遮罩 `bg-ink-900/20`。
- 内容 `bg-surface-3 rounded-lg shadow-md border border-ink-100`。
- 二次确认（删除、撤销完成、状态反转、启停）用 AlertDialog。

### 3.11 Sonner · Toast

`z-[500]`，用于保存成功/失败提示。成功用 `status-done`，失败用 `status-blocked`。

---

## 4. 布局规范

### 4.1 Workspace 整体

- `min-w-[1180px] flex-col`。
- Header `h-13`（52px）`bg-surface-2 border-b border-ink-100`：左 Logo（`bg-brand text-brand-fg` 方块）+ 站名；中导航 `ml-10 gap-7`；右 UserMenu。
- 导航项选中 `border-b-2 border-brand text-brand font-medium`，未选中 `text-ink-500 hover:text-ink-900`。
- 主区 `px-8 py-6`，背景 `bg-surface-1`。

### 4.2 导航项角色过滤

| 项 | 路由 | 可见角色 |
|---|---|---|
| 我的项目 | `/projects` | 全部 |
| 团队项目 | `/team-projects` | SUPERVISOR |
| 已完成项目 | `/completed` | 全部 |
| 节点模板 | `/templates` | 全部（仅 SUPERVISOR 可编辑） |
| 团队管理 | `/team` | ADMIN |

### 4.3 登录页

`grid grid-cols-[1fr_30rem]`。左 `bg-ink-900` 品牌区（Logo + 大标题 + 简介 + 数据指标）；右 `bg-surface-2` 表单区居中。

---

## 5. 可访问性与交互约定

1. **键盘可达**：所有交互元素 `<button>`，焦点 `focus-visible:ring-2 focus-visible:ring-brand`。
2. **aria**：头像 `aria-label="账户菜单"` `aria-expanded`；图标按钮提供 `title` 或 `aria-label`。
3. **悬浮提示**：不熟悉的 Lucide 图标配 `Tooltip`（spec §12）。
4. **乐观更新**：时间轴修改即时反馈，失败回滚 + 简短可执行错误提示。
5. **二次确认**：删除、撤销完成、状态反转、启停均需 AlertDialog。
6. **登录失效**：保留当前路径，重登后返回原页。
7. **权限失败**：服务端返回明确提示，不依赖前端隐藏。
8. **颜色对比**：状态色主色对白前景满足 WCAG AA；徽章用 bg 档 + 主色文字保证对比。

---

## 6. 暗色模式

- `@custom-variant dark (&:is(.dark *))`，根元素加 `.dark` 切换。
- 所有 token 均有暗色值（见 `globals.css` `.dark` 块）。
- 状态色暗色降饱和、提亮度，背景档改为低透明度叠加（`/ 0.18`）。
- 表面层级：`surface-1` 最深（页面底）、`surface-2` 卡片、`surface-3` 浮层最浅。
- 阴影暗色加深（`oklch(0 0 0 / 0.3~0.5)`）。

> MVP 暂以亮色为主，暗色 token 已就位供后续启用。

---

## 7. Token 与代码映射

| 关注点 | 位置 |
|---|---|
| Token 定义 | `web/src/app/globals.css`（`:root` / `.dark`） |
| Tailwind 暴露 | `web/src/app/globals.css`（`@theme inline`） |
| shadcn 组件 | `web/src/components/ui/` |
| 状态机实现 | `web/src/features/timeline/`（`status-icon.tsx`、`node-status-select.tsx`） |
| 设计稿 | `design/index.html`（浏览器打开预览，需联网加载 Tailwind CDN） |

### 落地建议（后续）

当前组件内仍有少量内联色值（如 `bg-blue-50`、`text-blue-700`、`bg-emerald-600`），建议逐步迁移至 token 类：

| 内联值 | 迁移到 |
|---|---|
| `bg-blue-50` / `bg-blue-100` | `bg-brand-muted` |
| `text-blue-600` / `text-blue-700` | `text-brand` |
| `bg-blue-600` | `bg-status-active` |
| `bg-emerald-600` / `bg-emerald-500` | `bg-status-done` |
| `bg-red-600` | `bg-status-blocked` |
| `bg-slate-300` | `bg-status-idle` |
| `ring-blue-100` / `ring-blue-300` | `ring-status-active-bg` / `ring-status-active/40` |

迁移后即可统一通过 token 调色，并天然支持暗色模式。
