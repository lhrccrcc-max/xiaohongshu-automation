# 小红书任务自动化工作台

> 全栈 React + Express + Supabase 一体化应用

## 技术栈

| 层 | 技术 |
|---|---|
| 前端 | React 19 + TypeScript + Vite + TailwindCSS 4 + Framer Motion |
| 后端 | Node.js + Express (TypeScript) |
| 数据库 | Supabase (PostgreSQL) |
| 部署 | Vercel (前端 + Serverless API) |

## 功能模块

- **首页** — 实时统计、最近互动、一键启动自动化
- **任务** — 博主监控列表，支持搜索/新增/删除
- **数据** — 倒计时重置、进度看板、CSV 导出
- **账号** — 最多 3 个账号管理，一键切换
- **设置** — 关键词过滤、违禁词、黑名单、自动化参数

## 快速开始（本地开发）

### 1. 克隆项目

```bash
git clone https://github.com/lhrccrcc-max/xiaohongshu-automation.git
cd xiaohongshu-automation
```

### 2. 安装依赖

```bash
npm install
```

### 3. 配置环境变量

```bash
cp .env.example .env
# 编辑 .env 填入你的 Supabase 凭据
```

### 4. 初始化数据库

在 [Supabase Dashboard](https://app.supabase.com) → 你的项目 → SQL Editor 中，
粘贴并运行 `supabase-schema.sql` 的全部内容。

### 5. 启动开发服务

```bash
npm run dev
```

这会同时启动：
- **前端** → http://localhost:3000
- **API 服务** → http://localhost:3001

## 项目结构

```
xiaohongshu-automation/
├── api/
│   ├── server.ts        # Express 后端主文件（所有 API 路由）
│   └── index.ts         # Vercel Serverless 入口
├── src/
│   ├── App.tsx          # 前端主组件（5 个功能屏幕）
│   ├── types.ts         # TypeScript 类型定义
│   ├── main.tsx         # React 应用入口
│   ├── index.css        # 全局样式（Tailwind）
│   └── lib/
│       ├── api.ts       # 前端 API 客户端
│       └── supabaseClient.ts  # Supabase 客户端
├── supabase-schema.sql  # 数据库建表 + 种子数据 SQL
├── vercel.json          # Vercel 部署配置
├── vite.config.ts       # Vite 配置（含 API 代理）
└── .env.example         # 环境变量模板
```

## API 端点

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/bloggers` | 获取所有博主 |
| POST | `/api/bloggers` | 添加博主 |
| PATCH | `/api/bloggers/:id` | 更新博主 |
| DELETE | `/api/bloggers/:id` | 删除博主 |
| GET | `/api/accounts` | 获取所有账号 |
| POST | `/api/accounts` | 添加账号 |
| PATCH | `/api/accounts/:id/switch` | 切换当前账号 |
| DELETE | `/api/accounts/:id` | 删除账号 |
| GET | `/api/settings` | 获取设置 |
| PATCH | `/api/settings` | 更新设置 |
| GET | `/api/stats` | 今日统计 |
| GET | `/api/stats/history` | 历史统计（7天） |
| POST | `/api/automation/start` | 启动自动化 |
| POST | `/api/automation/stop` | 停止自动化 |
| GET | `/api/export/excel` | 导出 CSV |

## 部署 Vercel

详见 [DEPLOY.md](./DEPLOY.md)
