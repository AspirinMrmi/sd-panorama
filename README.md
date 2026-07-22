# SD 项目管理工具

面向小型 SD 团队的桌面端项目工作台。应用使用 Next.js 16、Auth.js、Prisma 7 和 PostgreSQL，支持成员个人时间轴、主管团队视图、模板、归档与账号管理。

## 本地开发

要求 Node.js 24、npm 和 PostgreSQL 17。环境变量放在 `web/.env.local`：

```bash
cd web
cp .env.example .env.local
npm ci
npm run db:generate
npm run db:migrate:deploy
npm run db:seed
npm run dev
```

默认地址为 `http://127.0.0.1:3000`。必须设置：

- `DATABASE_URL`：PostgreSQL 连接串。
- `AUTH_SECRET`：至少 32 个随机字符，生产环境不得使用示例值。
- `AUTH_TRUST_HOST=true`：仅在可信反向代理正确覆盖 Host/Forwarded 头时启用。
- `APP_TIMEZONE=Asia/Shanghai`：首版固定团队时区。

已有数据库升级统一执行 `npm run db:migrate:deploy`。开发新 schema 时创建并提交 migration；生产部署禁止使用 `prisma db push`。

## Seed 账号

`npm run db:seed` 可重复执行，会创建或更新以下试用账号，初始密码均为 `ChangeMe123!`：

| 账号 | 角色 |
| --- | --- |
| `member` | SD 成员 |
| `supervisor` | SD 主管 |
| `admin` | 系统管理员 |

首次登录后必须由管理员立即重置全部 seed 密码。不得在生产环境保留默认密码。Seed 还会重置固定的 `e2e-*` 验收 fixture，因此只应在开发、测试或专用验收数据库执行，不能对生产库执行。

## 测试

```bash
cd web
npm test
npm run typecheck
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e:prepare
npm run test:e2e
```

Playwright 使用真实登录、真实应用路由和 seeded PostgreSQL，不提供 API stub。浏览器仅运行 Chromium，默认视口为 `1440x1000`，测试串行执行以避免共享 fixture 污染，并覆盖 `1280x800`、`1440x1000`、`1920x1080` 截图。

## Docker Compose 部署

在仓库根目录创建 `.env`，写入强随机 `AUTH_SECRET`，然后执行：

```bash
docker compose build web
docker compose up -d
docker compose ps
```

Web 容器使用 `node:24-bookworm-slim` 多阶段构建并以非 root 用户运行。每次启动先执行已提交的 `prisma migrate deploy`，成功后才启动 Next.js；不会自动 seed，也不会执行 `db push`。数据库健康后 Web 才启动，Web 健康检查为 `GET /api/health`。

需要试用数据时，只在空白或专用测试环境执行：

```bash
docker compose run --rm web npm run db:seed
```

## 云数据库与私有部署

云部署可把 `DATABASE_URL` 替换为托管 PostgreSQL 连接串，并按供应商要求启用 TLS，例如连接串参数 `sslmode=require`。数据库网络策略应只允许应用运行环境访问。

私有部署应将 Web 与 PostgreSQL 放在内网，仅由 Nginx、Caddy 或同类反向代理暴露 Web。公网入口必须终止 TLS、限制请求体和速率，并正确传递 `Host`、`X-Forwarded-Host`、`X-Forwarded-Proto`。不要把 3000 或 5432 端口直接暴露到公网。

## 备份、恢复与健康检查

部署方负责数据库备份、保留周期、异地副本、加密和恢复演练。应使用与 PostgreSQL 版本匹配的 `pg_dump`/`pg_restore`，在隔离环境定期验证恢复结果、migration 状态和应用登录。代码仓库和容器卷不是数据库备份。

`GET /api/health` 在应用和数据库均可用时返回 `200 {"status":"ok"}`，数据库不可用时只返回 `503 {"status":"unavailable"}`，不会泄露连接串、异常或 secret。

## 功能边界

MVP 不包含 Excel 导入或导出，也没有 Excel 路由、服务或依赖。当前同样不包含 PPT、通知、CRM 集成、节点依赖图和完整移动端工作流。

## 当前机器的 Task12 验证限制

2026-07-22 的实现环境没有 Docker/Docker Compose，也没有 PostgreSQL、`psql` 或用户态容器运行时：

- `npm run test:e2e`：`NOT RUN`。Playwright WebServer 启动后，`/api/health` 因 `127.0.0.1:5432` 无 PostgreSQL 持续不可用，按要求停止等待；未进入登录或业务用例。
- `DATABASE_URL=postgresql://sd_user:sd_password@127.0.0.1:5432/sd_projects npm run test:e2e:prepare`：`NOT RUN`。命令在 `prisma migrate deploy` 返回 `Error: Schema engine error`；`nc -vz 127.0.0.1 5432` 返回 `Connection refused`，因此未执行 seed。
- `docker compose config --quiet/build/up/ps`：`NOT RUN`。系统中无 `docker` 命令，未安装任何系统依赖。

这些限制不代表 E2E、migration 或容器通过；应在 CI 或具备 seeded PostgreSQL 与 Docker 的环境重新执行上述命令。
