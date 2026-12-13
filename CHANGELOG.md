# Changelog

所有重要更新都会自动记录在本文件中（由 `release-please` 基于合并到 `main` 的提交自动维护，版本号遵循语义化版本规范）。

## [0.11.0](https://github.com/AspirinMrmi/sd-panorama/compare/v0.10.1...v0.11.0) (2026-12-13)


### ✨ 新功能

* **bookmarks:** support subcategory tree and grouped list view ([aee6c7c](https://github.com/AspirinMrmi/sd-panorama/commit/aee6c7c28f9df59925da0acb4832be4e1d6cd571))
* **bookmarks:** support subcategory tree and grouped list view ([6502a9c](https://github.com/AspirinMrmi/sd-panorama/commit/6502a9c7a78e4ea6507160dbb27dbd8140b3c8d1))

## [0.10.1](https://github.com/AspirinMrmi/sd-panorama/compare/v0.10.0...v0.10.1) (2026-12-13)


### 🐛 问题修复

* **ui:** remove redundant hint copy in avatar picker and template list ([ca36fb3](https://github.com/AspirinMrmi/sd-panorama/commit/ca36fb3caa3779752b276e304c76a2c964163ba2))
* **ui:** 精简头像弹窗与模板列表的冗余提示文案 ([6df9c33](https://github.com/AspirinMrmi/sd-panorama/commit/6df9c339b617590724b75342d77ecd9e69a0c81c))

## [0.10.0](https://github.com/AspirinMrmi/sd-panorama/compare/v0.9.0...v0.10.0) (2026-12-13)


### ✨ 新功能

* personal node templates, bookmarks polish, header alignment, and 24 Disney avatars ([6c431a4](https://github.com/AspirinMrmi/sd-panorama/commit/6c431a4a2467c0215c604cdc8b25ed237d4e8314))
* 个人节点模板、常用网站交互布局优化、顶栏对齐与 24 款迪士尼风头像 ([787d2b8](https://github.com/AspirinMrmi/sd-panorama/commit/787d2b80227c25bec9a94253c28d060bbe01ac53))

## [0.9.0](https://github.com/AspirinMrmi/sd-panorama/compare/v0.8.0...v0.9.0) (2026-12-10)


### ✨ 新功能

* **demo:** add zero-signup public demo mode with role switcher and auto-reset ([a51c214](https://github.com/AspirinMrmi/sd-panorama/commit/a51c2148a857fcd6fe9783a81c0e2027cbf98fb1))
* **demo:** 新增免注册公网演示版与角色切换体验模式 ([fcbf689](https://github.com/AspirinMrmi/sd-panorama/commit/fcbf689b1f10d66622061652486d087b664bd4e9))

## [0.8.0](https://github.com/AspirinMrmi/sd-panorama/compare/v0.7.1...v0.8.0) (2026-12-10)


### ✨ 新功能

* **ui:** keep workspace sidebar fixed during vertical scroll ([6117e00](https://github.com/AspirinMrmi/sd-panorama/commit/6117e009e770a783bb50f5ebe00c8058c48894d0))
* **ui:** 纵向滚动时固定左侧导航栏，仅右侧内容区滚动 ([f1e461e](https://github.com/AspirinMrmi/sd-panorama/commit/f1e461e802f8dcde3dbd682c0ef28c98239009c7))

## [0.7.1](https://github.com/AspirinMrmi/sd-panorama/compare/v0.7.0...v0.7.1) (2026-12-09)


### 🐛 问题修复

* **timeline:** align anchor date with actual weekday column ([724e90f](https://github.com/AspirinMrmi/sd-panorama/commit/724e90f76b9b3fe09dde2ee8b1f8e45da6dc5cbe))
* **timeline:** 修复起始日期未按真实星期对齐日历列的问题 ([4b51c73](https://github.com/AspirinMrmi/sd-panorama/commit/4b51c7383b56dfd7813e5d35782bf35c58a8635c))

## [0.7.0](https://github.com/AspirinMrmi/sd-panorama/compare/v0.6.0...v0.7.0) (2026-12-09)


### ✨ 新功能

* **ui:** add collapsible sidebar and resizable timeline project column ([1b8f69b](https://github.com/AspirinMrmi/sd-panorama/commit/1b8f69bbfadb861011dc474f7a7d8a2cec9bfac4))
* **ui:** 支持左侧导航栏展开收起与项目列宽拖拽调整 ([73a81b8](https://github.com/AspirinMrmi/sd-panorama/commit/73a81b80bcb05ebcd7810025444ddff68dfa1035))

## [0.6.0](https://github.com/AspirinMrmi/sd-panorama/compare/v0.5.0...v0.6.0) (2026-12-09)

### ✨ 新功能

* **todos**：支持待办标题富文本编辑与展示 ([#22](https://github.com/AspirinMrmi/sd-panorama/pull/22))
* **timeline**：新增项目 Timeline 日历表并与待办清单双向同步 ([#23](https://github.com/AspirinMrmi/sd-panorama/pull/23))
* **projects**：我的项目支持按编号实时搜索 ([#24](https://github.com/AspirinMrmi/sd-panorama/pull/24))
* **templates**：支持全员新建节点模板、部门共享复用与私有 Fork ([#25](https://github.com/AspirinMrmi/sd-panorama/pull/25))

### 🔧 工程与部署

* 优化自动部署流程：回归腾讯云 Lighthouse 本地构建（搭配国内镜像源）并增加构建前 Docker 磁盘清理 ([#21](https://github.com/AspirinMrmi/sd-panorama/pull/21) 及后续 CI 提交)

## [0.5.0](https://github.com/AspirinMrmi/sd-panorama/compare/v0.4.0...v0.5.0) (2026-12-06)

### ✨ 新功能

* **todos**：新增个人待办清单 ([#18](https://github.com/AspirinMrmi/sd-panorama/pull/18))
* **todos**：列表支持拖拽排序与编号，日历视图支持隐藏周末 ([#20](https://github.com/AspirinMrmi/sd-panorama/pull/20))

### 🐛 问题修复

* **team**：在组织架构树主管/管理员卡片补全密码重置等账号操作按钮 ([#19](https://github.com/AspirinMrmi/sd-panorama/pull/19))

## [0.4.0](https://github.com/AspirinMrmi/sd-panorama/compare/v0.3.0...v0.4.0) (2026-08-07)

### ✨ 新功能

* **projects**：进行中项目支持删除 ([#15](https://github.com/AspirinMrmi/sd-panorama/pull/15))

### 🐛 问题修复

* 补全所有 `errorMessages` 映射中的 `PROJECT_HAS_PROGRESS` 错误文案 ([#16](https://github.com/AspirinMrmi/sd-panorama/pull/16))
* 登录页布局调整并修复 `PROJECT_HAS_PROGRESS` 构建错误 ([#17](https://github.com/AspirinMrmi/sd-panorama/pull/17))

## [0.3.0](https://github.com/AspirinMrmi/sd-panorama/compare/v0.2.0...v0.3.0) (2026-07-31)

### ✨ 新功能

* **workspace**：左侧侧边栏、工具箱分区、常用网站收录、空状态插画与状态标签彩色化 ([#10](https://github.com/AspirinMrmi/sd-panorama/pull/10))
* **db**：新增常用网站数据模型迁移（`BookmarkCategory` + `Bookmark`）([#11](https://github.com/AspirinMrmi/sd-panorama/pull/11))
* **theme**：深色/浅色模式切换，完成侧边栏、状态图标与空状态暗色适配 ([#12](https://github.com/AspirinMrmi/sd-panorama/pull/12))
* **team**：团队成员列表支持拖拽排序 ([#13](https://github.com/AspirinMrmi/sd-panorama/pull/13))
* **team**：部门管理与成员部门派生模型 ([#14](https://github.com/AspirinMrmi/sd-panorama/pull/14))

## [0.2.0](https://github.com/AspirinMrmi/sd-panorama/compare/v0.1.0...v0.2.0) (2026-07-25)

### ✨ 新功能

* MVP 收尾：组织架构、成员软删除、设计系统与模板/Select 规范化 ([#6](https://github.com/AspirinMrmi/sd-panorama/pull/6))
* **reports**：团队周报生成（DeepSeek）、Markdown 渲染与 PDF 下载 ([#7](https://github.com/AspirinMrmi/sd-panorama/pull/7))
* **projects**：支持主管删除项目 ([#8](https://github.com/AspirinMrmi/sd-panorama/pull/8))

### 🐛 问题修复

* **team-projects**：同步软删除成员状态与主管视图到成员下拉列表 ([#9](https://github.com/AspirinMrmi/sd-panorama/pull/9))

## 0.1.0 (2026-07-23)

### ✨ 新功能

* SD 项目工作台 MVP：鉴权、项目时间轴、节点模板、团队管理与设计系统 ([#1](https://github.com/AspirinMrmi/sd-panorama/pull/1))
* **ui**：节点模板设为必选，Select 组件全量对齐 Ant Design ([#5](https://github.com/AspirinMrmi/sd-panorama/pull/5))

### 📝 文档

* 云端部署指南与自动备份脚本说明 ([#3](https://github.com/AspirinMrmi/sd-panorama/pull/3))

### 🔧 工程与部署

* 数据库自动备份脚本 ([#2](https://github.com/AspirinMrmi/sd-panorama/pull/2))
* 自托管 Runner 自动部署工作流 ([#4](https://github.com/AspirinMrmi/sd-panorama/pull/4))
