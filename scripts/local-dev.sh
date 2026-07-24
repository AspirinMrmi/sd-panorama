#!/usr/bin/env bash
# SD 项目管理工具 — 本地开发一键启动脚本
# 用法：
#   bash scripts/local-dev.sh          首次 / 日常启动（自动装依赖、起库、迁移、首次灌演示数据、启动 dev）
#   bash scripts/local-dev.sh --seed   重置并重新导入演示数据
#   bash scripts/local-dev.sh --stop   仅停止本地 Prisma Dev 数据库
#
# 基于“方式一：Prisma Dev”：在本机拉起轻量 PostgreSQL（无需 Docker / 系统 PG），
# 自动解析真实连接串、建库、生成 AUTH_SECRET、迁移、首次灌演示数据，最后前台启动 Next.js dev。
set -euo pipefail

# ---------- 定位目录 ----------
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WEB_DIR="$SCRIPT_DIR/../web"
cd "$WEB_DIR"

# ---------- 优先使用 fnm 的 Node 24 ----------
if command -v fnm >/dev/null 2>&1; then
  eval "$(fnm env --shell bash)" || true
  fnm use 24.9.0 >/dev/null 2>&1 || true
fi
echo "▸ node: $(node -v)   npm: $(npm -v)"

# ---------- 参数 ----------
FORCE_SEED=0
STOP_ONLY=0
for arg in "$@"; do
  case "$arg" in
    --seed) FORCE_SEED=1 ;;
    --stop) STOP_ONLY=1 ;;
  esac
done

PRISMA_DEV_NAME="sd-mvp"
DB_NAME="sd_projects_demo"
DB_TEST_NAME="sd_projects_test"

# ---------- 仅停止 ----------
if [ "$STOP_ONLY" = "1" ]; then
  echo "▸ 停止本地数据库 (prisma dev stop $PRISMA_DEV_NAME)"
  npx prisma dev stop "$PRISMA_DEV_NAME" || true
  exit 0
fi

# ---------- 依赖 ----------
if [ ! -d node_modules ]; then
  echo "▸ 安装依赖 (npm install)"
  npm install
fi
echo "▸ 生成 Prisma Client"
npm run db:generate >/dev/null

# ---------- 启动本地数据库 (Prisma Dev) ----------
if npx prisma dev ls 2>/dev/null | grep -q "$PRISMA_DEV_NAME"; then
  echo "▸ 本地数据库已在运行"
else
  echo "▸ 启动本地数据库 (prisma dev -d --name $PRISMA_DEV_NAME)"
  npx prisma dev -d --name "$PRISMA_DEV_NAME" >/dev/null 2>&1 || true
fi

# ---------- 等待就绪并解析真实连接串 ----------
# prisma dev ls 含 api_key(JWT)，其 payload 编码了真正的 TCP postgres 连接串（端口/账号以它为准）
LS_OUT=""
for i in $(seq 1 60); do
  LS_OUT=$(npx prisma dev ls 2>/dev/null)
  echo "$LS_OUT" | grep -q 'api_key=' && break
  sleep 1
done
if ! echo "$LS_OUT" | grep -q 'api_key='; then
  echo "✗ 未能获取本地数据库连接信息，请检查: npx prisma dev ls" >&2
  exit 1
fi

while IFS=' ' read -r key val; do
  export "$key=$val"
done < <(echo "$LS_OUT" | node -e '
let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>{
  let tcp="";
  const m=s.match(/api_key=([A-Za-z0-9_.\-]+)/);
  if(m){try{const p=m[1].split(".")[1];const j=JSON.parse(Buffer.from(p.replace(/-/g,"+").replace(/_/g,"/"),"base64").toString());tcp=j.databaseUrl;}catch(e){}}
  if(!tcp){const t=s.match(/postgres:\/\/[^"\s]+\@localhost:\d+\/[^?\s]+/);if(t)tcp=t[0];}
  if(!tcp){process.stderr.write("NO_TCP\n");process.exit(1);}
  const mm=tcp.match(/^(postgres:\/\/[^@]+@[^/]+\/)/);const prefix=mm?mm[1]:tcp;
  process.stdout.write("DEV_BASE "+tcp+"\n");
  process.stdout.write("DATABASE_URL "+prefix+"sd_projects_demo?sslmode=disable"+"\n");
  process.stdout.write("TEST_DATABASE_URL "+prefix+"sd_projects_test?sslmode=disable"+"\n");
});')

if [ -z "${DATABASE_URL:-}" ]; then
  echo "✗ 解析数据库连接失败，请检查: npx prisma dev ls" >&2
  exit 1
fi
export AUTH_TRUST_HOST=true APP_TIMEZONE=Asia/Shanghai E2E_ALLOW_DATABASE_RESET=false \
  DEEPSEEK_API_KEY=${DEEPSEEK_API_KEY:-} \
  DEEPSEEK_BASE_URL=${DEEPSEEK_BASE_URL:-https://api.deepseek.com} \
  DEEPSEEK_MODEL=${DEEPSEEK_MODEL:-deepseek-chat}
echo "▸ 数据库: ${DATABASE_URL}"

# ---------- 等待真正可连接（避免端口已分配但后端未就绪的竞态）----------
node --input-type=module <<'NODE'
import pg from "pg";
const { Client } = pg;
const base = process.env.DEV_BASE;
let ok = false;
for (let i = 0; i < 60; i++) {
  const c = new Client({ connectionString: base, connectionTimeoutMillis: 2000 });
  try { await c.connect(); await c.end(); ok = true; break; }
  catch (e) { await new Promise(r => setTimeout(r, 1000)); }
}
if (!ok) { console.log("✗ 数据库一直无法连接"); process.exit(1); }
NODE

# ---------- 创建演示 / 测试库（若不存在）----------
node --input-type=module <<'NODE'
import pg from "pg";
const { Client } = pg;
const client = new Client({ connectionString: process.env.DEV_BASE });
await client.connect();
for (const db of ["sd_projects_demo", "sd_projects_test"]) {
  const r = await client.query("SELECT 1 FROM pg_database WHERE datname=$1", [db]);
  if (r.rowCount === 0) {
    await client.query(`CREATE DATABASE "${db}"`);
    console.log("  已创建数据库", db);
  } else {
    console.log("  数据库已存在", db);
  }
}
await client.end();
NODE

# ---------- 写 web/.env.local（仅首次）----------
FIRST_RUN=0
if [ ! -f .env.local ]; then
  FIRST_RUN=1
  SECRET=$(openssl rand -hex 32)
  cat > .env.local <<EOF
DATABASE_URL=${DATABASE_URL}
TEST_DATABASE_URL=${TEST_DATABASE_URL}
E2E_ALLOW_DATABASE_RESET=false
SEED_DEMO_DATA=true
BOOTSTRAP_ADMIN_LOGIN=
BOOTSTRAP_ADMIN_NAME=
BOOTSTRAP_ADMIN_PASSWORD=
AUTH_SECRET=${SECRET}
AUTH_TRUST_HOST=true
APP_TIMEZONE=Asia/Shanghai
DEEPSEEK_API_KEY=
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-chat
EOF
  echo "▸ 已生成 web/.env.local"
else
  echo "▸ web/.env.local 已存在，跳过生成"
fi

# ---------- 迁移 ----------
echo "▸ 执行数据库迁移"
npm run db:migrate:deploy

# ---------- 演示数据（仅首次或 --seed）----------
if [ "$FIRST_RUN" = "1" ] || [ "$FORCE_SEED" = "1" ]; then
  echo "▸ 导入演示数据"
  SEED_DEMO_DATA=true npm run db:seed
else
  echo "▸ 跳过演示数据（已初始化；--seed 可强制重置）"
fi

# ---------- 启动 dev ----------
echo ""
echo "=================================================="
echo " 本地开发已就绪"
echo " 应用:   http://localhost:3000"
echo " 健康检查: http://localhost:3000/api/health"
echo " 演示账号: member / supervisor / admin   密码: ChangeMe123!"
echo " 停止数据库: bash scripts/local-dev.sh --stop"
echo "=================================================="
echo ""
exec npm run dev
