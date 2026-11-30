# ALink - 现代化响应式网页聚合与分类导航平台

基于 **Vue 3 + Vite + TypeScript + Tailwind CSS + Pinia** 构建的高性能、自适应、多用户网页聚合导航系统，后端依托 **Supabase (`apps-db`)** 进行云端数据持久化和行级安全（Row Level Security, RLS）隔离。

---

## ✨ 核心特性

- 📱 **全终端响应式适配**
  - **PC 宽屏端**：左侧分类折叠侧边栏 + 分类徽标与网址计数 + 悬浮快捷菜单 + 响应式网格流（1~5列平滑伸缩）。
  - **移动手机端**：吸顶横向单手滑动分类胶囊条 + 抽屉式侧边栏菜单 + 底部浮动添加按钮（FAB）。
- 📂 **分类与网址双重全生命周期管理**
  - **分类管理**：支持自定义名称、图标预设（内置常用图标集与 Emoji 任意选择）、排序序号。
  - **安全级联删除保护**：删除分类时二次确认，可选择“将网址安全转移至未分类”或“连同分类下网址彻底删除”。
  - **网址管理**：支持名称、URL、描述/备注、自定义图标、所属分类及排序序号。
- 🪄 **智能 Favicon 与标题提取**
  - 输入 URL 时自动提取标题与高清图标（Microlink → Allorigins 双通道，失败时退回域名建议标题）。
  - 图标按「自定义 → Icon Horse（子域/根域）→ 源站 favicon.ico → Google S2」多级兜底，解析结果本地缓存 30 天。
  - 全部候选失败时使用程序化生成的 5×5 象形矩阵图标，不会出现空白或破损占位。
- 🖐️ **直观流畅的拖拽排序（PC 与移动端全适配）**
  - **主页网格拖拽**：在分类列表与全部分类视图中，按住卡片拖拽把手即可在网格中自由拖拽置换次序。
  - **排序管理中心**：统一提供分类与网址列表的排序，支持鼠标拖拽、触摸拖拽，以及键盘聚焦条目后按 ↑ / ↓ 调整。
  - **失败可回滚**：云端写入失败时自动回滚本地顺序并提示，不会出现「界面变了但没保存」的假成功。
- 🔍 **全局即时搜索**
  - 顶部搜索框支持根据网站名称、网址域名、描述备注实时模糊过滤；可切换必应/百度/谷歌/GitHub 并获取实时联想词。
- 🌓 **亮色 / 暗黑双主题**
  - 支持 System 跟随与用户手动一键切换，持久化至 LocalStorage，防白屏闪烁（Zero-FOUC）。
- 🔐 **多用户安全鉴权**
  - 基于 Supabase Auth 邮箱注册/登录，配合 PostgreSQL RLS 策略物理隔离不同用户的数据；所有增删改都必须登录。
  - **缓存优先秒开**：本地按用户维度缓存导航数据，冷启动先渲染缓存，再静默与云端校验（stale-while-revalidate）。

---

## 🛠️ 技术栈

| 层次 | 技术选型 | 说明 |
| :--- | :--- | :--- |
| **前端框架** | Vue 3 (`<script setup lang="ts">`) | 响应式 Composition API |
| **构建工具** | Vite 8 + TypeScript | 秒级热重载与快速构建 |
| **样式库** | Tailwind CSS v3 + Autoprefixer | 现代化原子化样式与暗黑模式 |
| **状态管理** | Pinia | 模块化 Store (`auth`, `nav`, `theme`) |
| **图标集** | `@lucide/vue` | 极简矢量图标，按需 Tree-shaking 优化 |
| **后端/数据库** | Supabase (`apps-db`) | PostgreSQL (`web_nav` Schema) + Auth + Row Level Security |
| **测试** | Vitest | 纯逻辑与 store 回归测试（CI 强制执行） |

---

## 🚀 快速启动

### 1. 依赖安装

```bash
npm ci        # 使用锁文件安装（CI 同款）
# 或在 Windows PowerShell 下:
npm.cmd ci
```

> ⚠️ 仓库里**没有** `pnpm-lock.yaml` 的维护版本，请不要用 pnpm 安装：它会生成缺少 `sortablejs` 的 `node_modules`，导致构建失败。

### 2. 环境变量（可选）

项目内置了 Supabase 连接兜底值，**不创建 `.env` 也能直接跑**。如需指向自己的项目，复制 `.env.example` 为 `.env`：

```env
VITE_SUPABASE_URL=https://<your-project>.supabase.co
VITE_SUPABASE_ANON_KEY=<your-anon-key>
VITE_SUPABASE_SCHEMA=web_nav
```

后端需要注意两点（缺一不可）：

1. 表建在 `web_nav` schema 下（表名在代码里不带前缀，schema 由客户端 `db.schema` 指定）。
2. Supabase 控制台 **Project Settings → Integrations → Data API → Settings → Exposed schemas** 必须包含 `web_nav`，否则所有请求都会返回 `406 Invalid schema: web_nav`。

### 3. 启动开发服务器

```bash
npm run dev     # http://127.0.0.1:5173/
```

### 4. 测试

```bash
npm test          # 单次运行（CI 会在构建前执行）
npm run test:watch
```

覆盖纯逻辑与关键回归：URL 解析、图标候选链路、搜索匹配、拖拽重排，以及 nav store 的「写入失败回滚 + 错误翻译」。

### 5. 生产打包构建

```bash
npm run build   # vue-tsc -b && vite build
```

产物输出至 `dist/`。Vite `base` 在生产构建时为 `/alink/`（适配 GitHub Pages），dev/preview 时为 `/`。

### 6. 部署

推送到 `main` 后由 `.github/workflows/deploy.yml` 自动执行 `npm ci` → `npm test` → `npm run build` → 发布到 GitHub Pages。

---

## 🗄️ 数据库表结构说明 (Supabase)

### `web_nav.categories` (分类表)
| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | `uuid` | 主键 (默认 `gen_random_uuid()`) |
| `user_id` | `uuid` | 关联 `auth.users(id)`，启用级联删除 |
| `name` | `text` | 分类名称 |
| `icon` | `text` | 图标名称或 Emoji |
| `order_index` | `integer` | 排序序号（越小越靠前） |
| `created_at` / `updated_at` | `timestamptz` | 时间戳 |

### `web_nav.websites` (网址表)
| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | `uuid` | 主键 (默认 `gen_random_uuid()`) |
| `user_id` | `uuid` | 关联 `auth.users(id)`，启用级联删除 |
| `category_id` | `uuid` | 关联 `categories(id)`，允许为 NULL（未分类） |
| `title` | `text` | 网站标题 |
| `url` | `text` | 目标网址链接 |
| `description` | `text` | 描述或备注 |
| `icon_url` | `text` | 自定义图标或自动 Favicon 链接 |
| `order_index` | `integer` | 排序序号 |
| `created_at` / `updated_at` | `timestamptz` | 时间戳 |

两张表均开启了 PostgreSQL **Row Level Security (RLS)**，仅允许当前认证用户读取与修改属于自己的记录。
