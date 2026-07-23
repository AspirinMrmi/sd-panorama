# SD 项目管理工具

面向小型 SD 团队的桌面端项目工作台。应用使用 Next.js 16、Auth.js、Prisma 7 和 PostgreSQL，支持成员个人时间轴、主管团队视图、模板、归档与账号管理。

## 本地开发

要求 Node.js 24、npm 和 PostgreSQL 17。先安装依赖并生成 Prisma Client：

```bash
cd web
cp .env.example .env.local
npm ci
npm run db:generate
```

`web/.env.local` 中的主要变量：

- `DATABASE_URL`：本地开发 PostgreSQL 连接串。
- `TEST_DATABASE_URL`：只供 E2E 使用的独立 PostgreSQL 数据库，不得指向生产库或共享业务库。
- `E2E_ALLOW_DATABASE_RESET`：只有显式设为 `true` 才允许 E2E migrate、seed 或 fixture reset；平时保持 `false`。
- `SEED_DEMO_DATA`：只有显式设为 `true` 才允许 demo/E2E seed；目标数据库名还必须以 `_test` 或 `_demo` 结尾。
- `AUTH_SECRET`：至少 32 个随机字符，生产环境不得使用示例值。
- `AUTH_TRUST_HOST=true`：仅在可信反向代理正确覆盖 Host/Forwarded 头时启用。
- `APP_TIMEZONE=Asia/Shanghai`：首版固定团队时区。

环境准备完成后运行 `npm run dev`，默认地址为 `http://127.0.0.1:3000`。

## Migration

### 空数据库初始化

initial migration **仅适用于空数据库**。新建数据库第一次初始化时执行：

```bash
cd web
npm run db:migrate:deploy
export BOOTSTRAP_ADMIN_LOGIN='your-admin-login'
export BOOTSTRAP_ADMIN_NAME='首位管理员'
read -s BOOTSTRAP_ADMIN_PASSWORD
export BOOTSTRAP_ADMIN_PASSWORD
npm run bootstrap:admin
unset BOOTSTRAP_ADMIN_PASSWORD
```

`bootstrap:admin` 不含默认账号或密码，仅在指定 login 不存在且数据库中没有启用的管理员时创建账号；已有 login 永不更新。后续正常发布只执行已提交的 `npm run db:migrate:deploy`。生产环境禁止使用 `prisma db push`，也禁止运行 demo seed。

### 已有 db push 或非空数据库

不要对已有表但没有 Prisma migration 历史的数据库直接执行 initial migration，也不要直接启动会自动 deploy 的 Web 容器。必须先完成以下 baseline 流程：

1. 使用 `pg_dump` 创建可恢复备份，并在隔离环境验证备份可恢复。
2. 把 `DATABASE_URL` 指向待核对数据库，以只读 diff 检查当前 schema 与仓库 schema 是否一致：

```bash
cd web
npx prisma migrate diff \
  --from-config-datasource \
  --to-schema prisma/schema.prisma \
  --exit-code
```

退出码 `0` 才表示 schema 一致；退出码 `2` 表示存在 drift。发现 drift 时必须先人工审查并修复差异，禁止为了绕过检查而标记 migration 已应用。

3. 仅在确认 schema 完全一致且备份可靠后，为 existing schema 建立 migration baseline：

```bash
npx prisma migrate resolve --applied 20260722000000_init
npm run db:migrate:deploy
```

该操作只写入 migration 历史，不会替代备份、drift 审核或恢复演练。

## Demo / E2E Seed

`npm run db:seed` 仅用于自动化测试或隔离 demo 数据库。执行前必须同时满足：

- `SEED_DEMO_DATA=true`。
- 数据库名严格以 `_test` 或 `_demo` 结尾；`production`、`staging` 和普通业务库名会在任何 mutation 前拒绝。
- `_test` 数据库还必须设置 `E2E_ALLOW_DATABASE_RESET=true`。
- 与 `APPLICATION_DATABASE_URL` 指向同一 host、port 和 database 时拒绝。

Seed 用户使用稳定的 `e2e-*` ID 标识。若同名 login 已属于其他账号，seed 会在写入团队、用户或 fixture 前退出，绝不会覆盖其密码、角色、团队或启停状态。生产空库必须使用上一节的 `bootstrap:admin`。

## 测试

```bash
cd web
npm test
npm run typecheck
npm run lint
npm run build
npx playwright install chromium
npx playwright test --list
SEED_DEMO_DATA=true E2E_ALLOW_DATABASE_RESET=true npm run test:e2e
```

`npm run test:e2e` 的 pretest 会读取 `.env.local` 或进程环境，自动对 `TEST_DATABASE_URL` 执行 `prisma migrate deploy` 和 seed，再启动连接同一数据库的 Next.js。任何命令执行前必须同时满足以下 guard：

- `E2E_ALLOW_DATABASE_RESET` 必须精确为 `true`。
- `SEED_DEMO_DATA` 必须精确为 `true`。
- 测试数据库名必须以 `_test` 结尾；`production`、`staging` 和普通业务库名均会被拒绝。
- `TEST_DATABASE_URL` 和应用库 URL 的 query 仅允许唯一的 `sslmode`、`schema`、`application_name`、`connect_timeout`。`schema` 经 query 解码后必须精确为小写 `public`；缺省也表示 `public`。其余三项只控制 TLS 模式、连接超时或连接标识，不改变 host、port、database 或用户身份。
- `host`、`hostaddr`、`port`、`db`、`dbname`、`database`、`service`、`user`、`password` 等 routing/身份覆盖，以及任何未知 key，均在 key 大小写和百分号解码后拒绝；任何重复 key 也拒绝。
- 原始 hostname 只要包含 `%` 就直接拒绝，包括大小写编码、双编码和非法编码，避免 URL parser 在 guard 前改变有效主机。
- 若提供 `APPLICATION_DATABASE_URL`，以它作为应用库；否则使用 `DATABASE_URL`。忽略账号、密码和已允许的非 routing query 后，只要小写且去 DNS 尾点的 host、默认化端口和解码后的数据库名相同就会被拒绝。

本地没有提供应用库 URL 时仍必须通过 permit 和 `_test` 命名检查，且操作者负责确认该 URL 是隔离测试实例。准备脚本不会回退到应用库 URL。Playwright config 和 completion reset helper 复用相同 guard，直接调用 `npx playwright test` 也不能绕过。

Playwright 使用真实登录、真实路由和 seeded PostgreSQL，不提供 API stub。套件使用 Chromium、默认视口 `1440x1000`、单 worker；completion 用例在每次 retry/repeat attempt 前由 Node 侧 helper 单独重置自己的 fixture。数据库环境可用时应额外执行：

```bash
SEED_DEMO_DATA=true E2E_ALLOW_DATABASE_RESET=true npm run test:e2e -- --repeat-each=2
```

默认由 Playwright 启动本地 WebServer，且不会复用偶然占用 3000 端口的服务。若要测试已经启动的外部服务，必须显式设置：

```bash
PLAYWRIGHT_EXTERNAL_SERVER=1 \
PLAYWRIGHT_BASE_URL=https://test.example.internal \
TEST_DATABASE_URL=postgresql://.../sd_projects_test \
SEED_DEMO_DATA=true \
E2E_ALLOW_DATABASE_RESET=true \
npm run test:e2e
```

外部服务必须由操作者确认使用同一个 `TEST_DATABASE_URL`，不能指向生产实例。

## Docker Compose 部署

在仓库根目录创建不提交的 `.env`，填写强随机且 URL-safe 的数据库密码和 Auth secret：

```bash
cp .env.example .env
docker compose build web
docker compose up -d
docker compose ps
```

`POSTGRES_PASSWORD` 与 `AUTH_SECRET` 为必填插值，缺失时 Compose 拒绝启动。`DATABASE_URL` 默认由相同的 `POSTGRES_USER`、`POSTGRES_PASSWORD`、`POSTGRES_DB` 构造，也可通过根 `.env` 中的 `DATABASE_URL` 安全覆盖；含特殊字符的密码必须先做 URL 编码。

根 `.env` 中的 `E2E_DB_USER`/`E2E_DB_PASSWORD` 只属于独立的 `db-e2e` 容器；它们与生产 `db` 的账号密码不是同一 PostgreSQL cluster。两个密码都应使用不同的 URL-safe 随机值。

PostgreSQL 不发布宿主机 5432 端口，只在 Compose 内部网络供 Web 访问。Web 镜像基于 `node:24-bookworm-slim`，统一安装 Prisma 所需 OpenSSL/CA，使用 production dependencies 和非 root 用户运行。entrypoint 先执行 `prisma migrate deploy`，成功后以 `exec` 启动 Next.js，保证停止信号传给主进程；不会自动 seed，也不会执行 `db push`。

生产首次部署可在实际 runner 中执行一次 bootstrap，三个变量均须由部署方提供，密码不得使用示例值：

```bash
docker compose run --rm \
  -e BOOTSTRAP_ADMIN_LOGIN \
  -e BOOTSTRAP_ADMIN_NAME \
  -e BOOTSTRAP_ADMIN_PASSWORD \
  web npm run bootstrap:admin
```

Runner 包含 Prisma CLI、tsx、bootstrap 脚本、`prisma.config.ts`、`tsconfig.json` 和生成的 Prisma Client。接入已有非空库前必须先完成上文 baseline，不能直接启动容器。Demo seed 只能连接另建的 `_demo`/`_test` 数据库，并显式设置对应安全开关。

### Compose 一键 E2E

准备根 `.env` 后可运行一次性真实应用 E2E：

```bash
docker compose --profile e2e run --rm e2e
```

该命令只启动目标 `e2e` 及其依赖 `db-e2e`。测试镜像固定为与 lockfile `@playwright/test` 匹配的官方 `v1.61.1-noble`，包含 Chromium、dev dependencies、源码、Prisma schema/migrations 和测试。容器内 Playwright WebServer 启动真实 Next.js，并只连接 `db-e2e/sd_projects_test`；profile 显式设置 `SEED_DEMO_DATA=true` 和 reset permit，prepare 会先 migrate 和幂等 seed。它不连接或修改生产 `db`，`db-e2e` 也没有宿主端口。

`--rm` 会在测试退出后删除 E2E runner。测试数据库容器及其容器内数据使用以下命令清理，不会删除生产 `postgres_data` 卷：

```bash
docker compose --profile e2e rm -sf db-e2e
```

默认 `docker compose up -d` 不启用 `e2e` profile，因此不会启动 `db-e2e` 或 E2E runner。

## 云数据库与私有部署

云部署可将 `DATABASE_URL` 覆盖为托管 PostgreSQL 连接串，并按供应商要求启用 TLS，例如连接串参数 `sslmode=require`。数据库网络策略应只允许应用运行环境访问。

私有部署应将 Web 与 PostgreSQL 放在内网，仅由 Nginx、Caddy 或同类反向代理暴露 Web。公网入口必须终止 TLS、限制请求体和速率，并正确传递 `Host`、`X-Forwarded-Host`、`X-Forwarded-Proto`。不要把 3000 或 5432 端口直接暴露到公网。

## 备份、恢复与健康检查

部署方负责数据库备份、保留周期、异地副本、加密和恢复演练。应使用与 PostgreSQL 版本匹配的 `pg_dump`/`pg_restore`，在隔离环境定期验证恢复结果、migration 状态和应用登录。代码仓库和容器卷不是数据库备份。

`GET /api/health` 在应用和数据库均可用时返回 `200 {"status":"ok"}`，数据库不可用时只返回 `503 {"status":"unavailable"}`，不会泄露连接串、异常或 secret。

## 功能边界

MVP 不包含 Excel 导入或导出，也没有 Excel 路由、服务或依赖。当前同样不包含 PPT、通知、CRM 集成、节点依赖图和完整移动端工作流。

## 当前机器的 Task12 验证限制

2026-07-22 的实现环境没有 Docker/Docker Compose，也没有 PostgreSQL、`psql` 或用户态容器运行时：

- 完整认证 E2E、retry/repeat 与三档截图：`NOT RUN`。本机没有可连接的 `TEST_DATABASE_URL`。
- Migration deploy 与 seed 实际数据库执行：`NOT RUN`。`nc -vz 127.0.0.1 5432` 返回 `Connection refused`。
- `docker compose config --quiet/build/up/ps`：`NOT RUN`。系统中无 `docker` 命令，未安装任何系统依赖。
- Compose profile E2E 与 `db-e2e` 清理：`NOT RUN`。同样受无 Docker 运行时限制。

这些限制不代表 E2E、migration、seed 或容器运行通过；应在 CI 或具备专用 PostgreSQL 与 Docker 的环境重新执行上述命令。
