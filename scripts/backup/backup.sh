#!/usr/bin/env bash
#
# sd-panorama 数据库自动备份脚本（方案 A：单机 Docker 自管 PostgreSQL）
# 作用：每天把 PostgreSQL 数据导出并压缩，上传到腾讯云 COS（异地备份）。
# 保留策略由 COS 存储桶的「生命周期规则」控制（见 README），脚本本身只负责导出 + 上传。
#
# 前置条件：
#   1) 服务器上已用 docker compose 启动本项目（db 服务在运行）
#   2) 已安装 coscli 并完成配置（coscli config，写入 SecretId/SecretKey/地域）
#   3) 已创建 COS 存储桶，并在控制台设置生命周期过期天数
#
# 用法（建议由 crontab 调用，详见 README）：
#   COS_BUCKET=your-bucket-1234567890 ./backup.sh
#
set -euo pipefail

# ---------- 可配置项（环境变量覆盖，带默认值）----------
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.yml}"
PROJECT_DIR="${PROJECT_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
DB_SERVICE="${DB_SERVICE:-db}"
DB_NAME="${DB_NAME:-sd_projects}"
DB_USER="${DB_USER:-sd_user}"

COS_BUCKET="${COS_BUCKET:?未设置 COS_BUCKET：请传入你的 COS 存储桶名，如 my-bucket-1234567890}"
COS_PREFIX="${COS_PREFIX:-sd-panorama/db}"
COSCLI="${COSCLI:-/usr/local/bin/coscli}"

# ---------- 开始 ----------
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
LOCAL_DUMP="/tmp/sd-panorama-${TIMESTAMP}.sql.gz"
REMOTE_KEY="${COS_PREFIX}/sd-panorama-${TIMESTAMP}.sql.gz"

echo "[$(date '+%F %T')] 开始备份：数据库=${DB_NAME} 服务=${DB_SERVICE}"

# 1) 在 db 容器内执行 pg_dump，管道压缩到本地临时文件
echo "[$(date '+%F %T')] 导出并压缩..."
docker compose -f "${PROJECT_DIR}/${COMPOSE_FILE}" exec -T "${DB_SERVICE}" \
  pg_dump --no-owner --clean --if-exists -U "${DB_USER}" "${DB_NAME}" \
  | gzip > "${LOCAL_DUMP}"

echo "[$(date '+%F %T')] 本地文件大小：$(du -h "${LOCAL_DUMP}" | cut -f1)"

# 2) 上传到 COS
echo "[$(date '+%F %T')] 上传到 cos://${COS_BUCKET}/${REMOTE_KEY}"
"${COSCLI}" cp "${LOCAL_DUMP}" "cos://${COS_BUCKET}/${REMOTE_KEY}"

# 3) 清理本地临时文件
rm -f "${LOCAL_DUMP}"

echo "[$(date '+%F %T')] 备份完成：${REMOTE_KEY}"
