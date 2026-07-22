# Task 5 实施报告：个人项目全景时间轴

日期：2026-07-22
分支：`feat/sd-project-management-mvp`

## 实施结果

- 新增个人在行项目 Prisma 查询，查询条件中的 `teamId`、`ownerId` 均来自已认证 `Actor`，浏览器不传负责人 ID。
- 查询结果收敛为可序列化 `ProjectTimelineView[]`，包含项目、负责人、版本、更新时间及完整有序节点链。
- 新增工作台布局、角色可见导航、个人项目页、四行固定高度加载骨架和空状态。
- 时间轴采用固定 `240px` 项目列、最小 `960px` 节点区、`144px` 项目行和 `160px` 节点槽；完整展示节点名称、状态、Lucide 图标和日期。
- 已完成节点展示实际日期，其他节点展示计划日期；上下文节点弱化，需要本人跟进的他人负责节点显示蓝色描边和责任标签。
- 复用 Task 4 `NewProjectDialog`。状态和日期仅为视觉控件，本任务没有引入节点更新逻辑。

## RED 证据

先创建组件与查询测试，再执行：

```bash
cd /Users/harbor/Own/web
npm test -- src/features/timeline/components/project-timeline.test.tsx src/features/projects/server/project-queries.test.ts
```

结果：失败，两个测试套件均因目标模块尚不存在而停止：

```text
Failed to resolve import "./project-timeline"
Failed to resolve import "./project-queries"
Test Files  2 failed (2)
```

失败原因与预期一致，不是测试拼写或环境错误。

## GREEN 证据

实现后执行同一聚焦命令：

```text
Test Files  2 passed (2)
Tests       5 passed (5)
```

最终全量验证：

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

结果：

```text
Vitest:    14 files passed, 46 tests passed
Typecheck: exit 0
ESLint:    exit 0
Next build: exit 0, /projects 为动态服务端路由
```

## 自审结论

- 授权边界：个人查询固定使用 `actor.teamId` 和 `actor.id`，状态固定为 `ACTIVE`，节点按 `sortOrder` 升序。
- 数据边界：Prisma 关联对象在服务端映射为最小 DTO，没有把用户密码摘要等字段传入渲染树。
- 布局边界：固定列、行高、节点宽度、空槽和骨架尺寸一致，没有大块装饰卡片或内联编辑行为。
- 任务边界：Task 6 的状态/日期更新、乐观更新、事务和审计逻辑均未提前实现。

## 运行时限制

本地没有可用 PostgreSQL，因此没有执行真实登录后的数据库查询或浏览器端数据渲染。查询契约通过确定性 Prisma seam 验证，组件通过确定性项目 fixtures 验证，生产编译已通过；接入数据库后仍需做一次真实认证会话下的 `/projects` 冒烟检查。
