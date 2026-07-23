#!/usr/bin/env bash
#
# sd-panorama 数据库恢复脚本（仅用于应急！会把当前数据库覆盖掉）
# 用法：
#   从 COS 恢复： ./restore.sh cos://your-bucket-1234567890/sd-panorama/db/sd-panorama-20260723-030000.sql.gz
#   从本地文件： ./restore.sh /path/to/sd-panorama-20260723-030000.sql.gz
#
# 警告：恢复会清空并重建现有数据库，且不可撤销。请确认这是你想要的，并先对当前库做一次备份。
#
set -euo pipefail

if [ $# -ne 1 ]; then
  echo "用法: $0 <cos对象地址 或 本地备份文件路径>" >&2
  exit 1
fi
SRC="$1"

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.yml}"
PROJECT_DIR="${PROJECT_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
DB_SERVICE="${DB_SERVICE:-db}"
DB_NAME="${DB_NAME:-sd_projects}"
DB_USER="${DB_USER:-sd_user}"
COSCLI="${COSCLI:-coscli}"

echo "⚠️  恢复会覆盖当前数据库 ${DB_NAME}，且不可撤销。"
read -r -p "确定要继续吗？输入 YES 确认: " ANS
if [ "${ANS}" != "YES" ]; then
  echo "已取消。"
  exit 0
fi

# 把备份解压成本地明文 SQL
TMP_SQL="$(mktemp -t sd-restore-XXXXXX)"
if [[ "${SRC}" == cos://* ]]; then
  echo "[restore] 从 COS 下载并解压..."
  "${COSCLI}" cat "${SRC}" | gunzip > "${TMP_SQL}"
else
  echo "[restore] 解压本地文件..."
  gunzip -c "${SRC}" > "${TMP_SQL}"
fi

echo "[restore] 导入到数据库 ${DB_NAME} ..."
docker compose -f "${PROJECT_DIR}/${COMPOSE_FILE}" exec -T "${DB_SERVICE}" \
  psql -U "${DB_USER}" -d "${DB_NAME}" < "${TMP_SQL}"

rm -f "${TMP_SQL}"
echo "[restore] 恢复完成。"
