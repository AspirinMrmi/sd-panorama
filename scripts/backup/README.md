# 数据库自动备份（方案 A：单机 Docker 自管 PostgreSQL）

## 这个脚本干嘛的

每天定时把 PostgreSQL 里的数据导出、压缩，自动上传到腾讯云对象存储 COS（异地备份）。
设置好之后你**完全不用每天手动操作**，系统会每天自动跑。

> 为什么需要它？Docker 数据卷只是把数据放在服务器磁盘的固定目录，**它不是备份**。
> 磁盘损坏、误删数据卷、服务器被回收，数据就没了。所以必须另存一份到别处——这里选 COS（云上的另一块存储）。

## 你需要提前准备 3 件事（一次性）

1. 一个 **COS 存储桶**：腾讯云控制台 → 对象存储 COS → 创建桶，地域选和你的服务器同一个（比如广州）。
2. 一对 **API 密钥**：访问管理 → API 密钥 → 新建密钥，得到 `SecretId` / `SecretKey`（请勿泄露）。
3. 在服务器上装好 **`coscli`**（腾讯云命令行工具）。

## 一次性设置步骤（在 Lighthouse 服务器上做）

```bash
# 1) 进入项目目录（假设你已把 sd-panorama 克隆到服务器）
cd /path/to/sd-panorama

# 2) 安装 coscli（单文件，放到 /usr/local/bin）
#    注意：官方 Linux 二进制名为 coscli-linux-amd64（Lighthouse 一般是 x86-64）
wget https://cosbrowser.cloud.tencent.com/software/coscli/coscli-linux-amd64 -O /usr/local/bin/coscli
chmod +x /usr/local/bin/coscli
coscli --version   # 看到 coscli version v1.0.8 即成功

# 3) 配置 coscli（按提示填 SecretId / SecretKey / 地域 / 默认桶）
coscli config

# 4) 在 COS 控制台给存储桶加「生命周期规则」：
#    作用前缀 sd-panorama/db/，过期删除 30 天（自动清理旧备份，省存储费）

# 5) 加入定时任务：每天凌晨 3 点自动备份
crontab -e
# 粘贴这一行（把桶名改成你自己的）：
0 3 * * * cd /path/to/sd-panorama && COS_BUCKET=你的桶名-1234567890 /path/to/sd-panorama/scripts/backup/backup.sh >> /var/log/sd-backup.log 2>&1
```

## 怎么确认备份真的成功了

- 看日志：`cat /var/log/sd-backup.log`
- 看 COS：控制台 → 对象存储 → 你的桶 → `sd-panorama/db/` 下应每天多一个 `.sql.gz` 文件
- 手动跑一次：`COS_BUCKET=你的桶名-1234567890 ./scripts/backup/backup.sh`，看是否报错

## 怎么恢复（仅应急，会覆盖当前库）

```bash
# 从 COS 恢复（对象 Key 在控制台能查到）
./scripts/backup/restore.sh cos://你的桶名-1234567890/sd-panorama/db/sd-panorama-20260723-030000.sql.gz

# 或从服务器本地文件恢复
./scripts/backup/restore.sh /tmp/sd-panorama-20260723-030000.sql.gz
```

恢复会清空并重建现有数据库，脚本会要求你输入 `YES` 才继续。**建议先对当前库跑一次 backup.sh 再恢复。**

## 额外保险（可选）

除了 COS 备份，建议在腾讯云控制台给 Lighthouse 开通**磁盘快照**（比如每天自动快照、保留 7 天），
形成「快照 + COS 异地」双保险。
