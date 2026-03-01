# Vercel 部署指南

> 将「小红书任务自动化工作台」部署到 Vercel，实现全栈上线

---

## 目录

1. [前置准备](#1-前置准备)
2. [Supabase 数据库初始化](#2-supabase-数据库初始化)
3. [GitHub 仓库准备](#3-github-仓库准备)
4. [Vercel 项目创建与配置](#4-vercel-项目创建与配置)
5. [环境变量配置](#5-环境变量配置)
6. [构建设置确认](#6-构建设置确认)
7. [触发部署](#7-触发部署)
8. [验证部署结果](#8-验证部署结果)
9. [后续更新](#9-后续更新)
10. [常见问题排查](#10-常见问题排查)

---

## 1. 前置准备

确保以下账号和工具已就绪：

| 需要 | 说明 |
|------|------|
| ✅ GitHub 账号 | 已有仓库 `lhrccrcc-max/xiaohongshu-automation` |
| ✅ Supabase 账号 | 项目 URL：`pzigfbdaktuclsaxpbrl.supabase.co` |
| ✅ Vercel 账号 | 免费注册 → [vercel.com](https://vercel.com) |
| ✅ Node.js 18+ | 本地构建测试用 |

---

## 2. Supabase 数据库初始化

> ⚠️ **必须先完成此步骤，否则 API 会报错**

### 步骤

1. 打开 [Supabase Dashboard](https://supabase.com/dashboard)
2. 选择你的项目（`pzigfbdaktuclsaxpbrl`）
3. 左侧导航 → **SQL Editor** → 点击 **+ New query**
4. 将项目根目录 `supabase-schema.sql` 的全部内容粘贴进编辑器
5. 点击右上角 **Run** 按钮执行

执行完成后，点击左侧 **Table Editor** 应能看到以下 4 张表：

```
✓ bloggers
✓ accounts
✓ settings
✓ daily_stats
```

---

## 3. GitHub 仓库准备

确保代码已推送到 GitHub：

```bash
# 在项目根目录执行
git add .
git commit -m "feat: full-stack app with Supabase"
git push origin main
```

> 确认 `.gitignore` 中包含 `.env`，**不要把真实密钥推送到 GitHub**。

---

## 4. Vercel 项目创建与配置

### 4.1 登录 Vercel

前往 [vercel.com](https://vercel.com) → 使用 GitHub 账号登录。

### 4.2 导入项目

1. 点击右上角 **Add New...** → **Project**
2. 在 **Import Git Repository** 中找到 `xiaohongshu-automation`
3. 点击 **Import**

### 4.3 Framework Preset

Vercel 可能自动检测为 Vite，若未检测到：

- **Framework Preset** → 选择 `Vite`  
- 或选择 `Other`（因为我们有自定义 `vercel.json`）

---

## 5. 环境变量配置

> **关键步骤** — 这些变量让 API 能连接 Supabase

在 Vercel 项目配置页 → **Environment Variables** 标签，
逐一添加以下变量（对所有环境勾选：Production / Preview / Development）：

| 变量名 | 值 |
|--------|-----|
| `SUPABASE_URL` | `https://pzigfbdaktuclsaxpbrl.supabase.co` |
| `SUPABASE_ANON_KEY` | `sb_publishable_JAPjd5dPs267O8IBFV5tIw_BB9f-1TT` |
| `VITE_SUPABASE_URL` | `https://pzigfbdaktuclsaxpbrl.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | `sb_publishable_JAPjd5dPs267O8IBFV5tIw_BB9f-1TT` |

操作方式：

```
Name:  SUPABASE_URL
Value: https://pzigfbdaktuclsaxpbrl.supabase.co
→ 点击 Add

Name:  SUPABASE_ANON_KEY
Value: sb_publishable_JAPjd5dPs267O8IBFV5tIw_BB9f-1TT
→ 点击 Add

（重复以上步骤添加 VITE_ 前缀的两个变量）
```

---

## 6. 构建设置确认

Vercel 会自动读取根目录的 `vercel.json`，以下配置已预设好：

```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "rewrites": [
    { "source": "/api/(.*)", "destination": "/api/index" },
    { "source": "/((?!api/.*).*)", "destination": "/index.html" }
  ],
  "functions": {
    "api/index.ts": { "runtime": "nodejs20.x" }
  }
}
```

**架构说明：**

```
用户请求
  ├── /api/*  → Vercel Serverless Function (api/index.ts → Express)
  └── /*      → 静态前端文件 (dist/index.html)
```

若需手动确认，在 Vercel 界面 **Build & Development Settings** 检查：

| 项目 | 值 |
|------|-----|
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Install Command | `npm install` |

---

## 7. 触发部署

点击 **Deploy** 按钮。

Vercel 会执行：

```
① npm install        # 安装所有依赖
② npm run build      # Vite 构建前端 → dist/
③ 部署 dist/ 为静态资源
④ 部署 api/index.ts 为 Serverless Function
```

构建时间约 **1~3 分钟**，可在 **Deployments** 页面查看实时日志。

---

## 8. 验证部署结果

部署完成后，Vercel 会分配一个域名，格式如：
`https://xiaohongshu-automation-xxxx.vercel.app`

### 验证检查清单

```bash
# 1. 前端页面
curl https://your-app.vercel.app
# 应返回 HTML 内容

# 2. API 健康检查
curl https://your-app.vercel.app/api/bloggers
# 应返回 JSON 数组

# 3. 设置接口
curl https://your-app.vercel.app/api/settings
# 应返回设置 JSON 对象

# 4. 统计接口
curl https://your-app.vercel.app/api/stats
# 应返回今日统计数据
```

浏览器打开后应能：
- ✅ 看到首页数据（博主列表、账号数、今日处理数）
- ✅ 任务页可搜索/新增/删除博主
- ✅ 数据页有倒计时和进度条
- ✅ 账号页可切换账号
- ✅ 设置页可修改并自动保存

---

## 9. 后续更新

每次代码更新只需推送到 GitHub：

```bash
git add .
git commit -m "fix: update some feature"
git push origin main
```

Vercel 会自动检测 Push 事件并触发重新部署（**约 1 分钟**）。

### 自定义域名（可选）

1. Vercel 项目 → **Settings** → **Domains**
2. 点击 **Add** 输入你的域名
3. 按照 Vercel 提示在 DNS 中添加 CNAME 记录

---

## 10. 常见问题排查

### ❌ API 返回 500 错误

**可能原因：** 环境变量未配置  
**解决方法：**
1. Vercel Dashboard → 项目 → Settings → Environment Variables
2. 确认 `SUPABASE_URL` 和 `SUPABASE_ANON_KEY` 均已添加
3. 重新部署：Deployments → 最新部署 → 右侧三点菜单 → **Redeploy**

---

### ❌ 前端白屏 / 页面加载失败

**可能原因：** 构建失败  
**解决方法：**
1. Vercel Dashboard → Deployments → 点击失败的部署
2. 查看 **Build Logs** 中的具体错误信息
3. 常见修复：`npm run build` 在本地先确认能成功执行

---

### ❌ 数据显示空 / 加载转圈

**可能原因：** Supabase 表未创建 或 RLS 策略未设置  
**解决方法：**
1. 打开 Supabase Dashboard → SQL Editor
2. 重新执行 `supabase-schema.sql`
3. 确认 Table Editor 中能看到 4 张表和数据

---

### ❌ 导出 CSV 时浏览器无反应

**可能原因：** CORS 或 Serverless 函数超时  
**解决方法：**
1. Vercel 免费版 Serverless 函数超时为 10 秒
2. 如数据量大，考虑升级 Vercel Pro（60 秒超时）

---

### ❌ `VITE_SUPABASE_*` 变量未生效

**原因：** Vite 前端变量必须以 `VITE_` 开头  
**解决方法：** 确认 Vercel 环境变量中同时添加了 `VITE_SUPABASE_URL` 和 `VITE_SUPABASE_ANON_KEY`（不能只有不带前缀的版本）

---

## 附录：部署架构图

```
┌─────────────────────────────────────────────┐
│                   Vercel                    │
│                                             │
│  ┌──────────────┐    ┌───────────────────┐  │
│  │  Static CDN  │    │ Serverless Fn     │  │
│  │  (dist/)     │    │ (api/index.ts)    │  │
│  │              │    │                   │  │
│  │  React SPA   │    │  Express Router   │  │
│  │  Tailwind    │    │  /api/bloggers    │  │
│  │  Framer      │    │  /api/accounts    │  │
│  └──────┬───────┘    │  /api/settings   │  │
│         │            │  /api/stats      │  │
│  GET /* │            │  /api/automation │  │
│         │            └────────┬──────────┘  │
└─────────┼─────────────────────┼─────────────┘
          │                     │ /api/*
          │               ┌─────▼──────┐
          │               │  Supabase  │
          │               │ PostgreSQL │
          │               │            │
          │               │ bloggers   │
          │               │ accounts   │
          │               │ settings   │
          │               │ daily_stats│
          │               └────────────┘
    Browser
```

---

> 如有问题，请查看 [Vercel 官方文档](https://vercel.com/docs) 或提交 GitHub Issue。
