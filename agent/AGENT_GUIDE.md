# Agent 本地部署指南

> 这是让「开始自动化」按钮真正控制手机操作小红书的关键步骤

---

## 系统架构

```
网页控制台（Vercel）
  │  点击「开始自动化」
  ↓
Supabase automation_commands 表
  │  写入 pending 指令
  ↓
本地 Windows 电脑运行的 Agent（每 5 秒轮询）
  │  检测到 pending 指令
  ↓
ADB（Android Debug Bridge）
  │  通过 USB 连接手机
  ↓
Android 手机 — 真正操作小红书 App
```

---

## 第一步：准备工作

### 1.1 安装 Python

前往 https://www.python.org/downloads/ 下载 Python 3.9+

安装时 **勾选「Add Python to PATH」**

验证：打开 CMD，输入 `python --version`

### 1.2 安装 ADB（Android Debug Bridge）

1. 下载 platform-tools：https://developer.android.com/studio/releases/platform-tools
2. 解压到 `C:\platform-tools\`
3. 将 `C:\platform-tools` 加入系统 PATH：
   - 搜索「环境变量」→ 系统变量 → Path → 新建 → 输入 `C:\platform-tools`
4. 验证：打开新 CMD，输入 `adb version`

### 1.3 手机开启 USB 调试

1. 手机「设置」→「关于手机」→ 连续点「版本号」7次，开启开发者模式
2. 「设置」→「开发者选项」→ 开启「USB 调试」
3. 手机通过 USB 连接电脑
4. 手机上弹出「允许 USB 调试」→ 选「始终允许」→ 确定
5. 验证连接：CMD 输入 `adb devices`，应显示设备序列号

---

## 第二步：安装中文输入法（重要！）

Agent 搜索博主时需要输入中文，默认 ADB 不支持直接输入中文。

**推荐方案：安装 ADBKeyboard**

1. 下载 ADBKeyboard.apk：https://github.com/senzhk/ADBKeyBoard/releases
2. 安装到手机：`adb install ADBKeyboard.apk`
3. 手机「设置」→「语言与输入法」→ 设置 ADBKeyboard 为默认输入法

> 注意：ADBKeyboard 只能在 ADB 控制时输入，不影响手动使用手机

---

## 第三步：配置 Agent

1. 将 `agent/` 目录复制到 Windows 电脑任意位置，例如 `C:\xhs-agent\`

2. 在该目录内复制 `.env.example` 为 `.env`：
   ```
   复制 .env.example
   重命名为 .env
   ```

3. 用记事本打开 `.env`，按需修改：
   ```ini
   # 保持不变（已填好）
   SUPABASE_URL=https://pzigfbdaktuclsaxpbrl.supabase.co
   SUPABASE_ANON_KEY=sb_publishable_JAPjd5dPs267O8IBFV5tIw_BB9f-1TT

   # ADB 路径：如果 adb 已在 PATH 中，保持 adb 即可
   ADB_PATH=adb
   # 如果没加 PATH：ADB_PATH=C:\platform-tools\adb.exe

   # 设备序列号：只连一台手机时留空
   DEVICE_SERIAL=

   # 评论内容（留空不评论，多条用 | 分隔）
   AUTO_COMMENT_TEXT=太好看了！|学到了|涨知识了

   # 博主间等待时间（秒）
   WAIT_MIN=5
   WAIT_MAX=12
   ```

---

## 第四步：初始化 Supabase 新表

在 Supabase 控制台 → SQL Editor，运行项目根目录的 `supabase-schema-v2.sql`。

新增了两张表：
- `automation_commands`：指令通道
- `agent_logs`：实时日志

---

## 第五步：启动 Agent

双击运行 `启动Agent.bat`

正常启动后会看到：
```
============================================
  小红书自动化 Agent 运行中
  在网页控制台点「开始自动化」即可触发
  Ctrl+C 停止
============================================

2025-02-27 10:00:01 [INFO] ADB: Android Debug Bridge version 1.0.41
2025-02-27 10:00:01 [INFO] 使用设备: R5CT102ABCD
2025-02-27 10:00:01 [INFO] Agent 启动成功，等待指令...
```

---

## 第六步：使用流程

1. 打开网页控制台（Vercel 部署的地址）
2. 前往「任务」页面，添加要处理的博主（填写博主昵称和 ID）
3. 前往「设置」页面，配置过滤规则和自动化参数
4. 回到「首页」，点击「开始自动化」按钮
5. 按钮变为「停止自动化」（红色），表示指令已发出
6. Agent 收到指令后（约 5 秒内），开始操作手机
7. 首页日志面板实时显示操作进度
8. 录制的视频保存在 Agent 目录的 `recordings/` 文件夹

---

## 注意事项

### 手机操作期间
- 不要手动操作手机（Agent 正在自动点击）
- 保持手机亮屏（或设置永不息屏）
- 保持小红书已登录状态

### 小红书版本
- Agent 基于小红书界面坐标和文字识别
- 如果小红书 App 大版本更新导致界面变化，可能需要调整坐标
- 建议固定一个稳定版本的小红书不升级

### 风险提示
- 自动化操作可能触发平台风控
- 建议设置合理的等待时间（WAIT_MIN/MAX ≥ 5 秒）
- 每日操作数量不要过大

---

## 常见问题

**Q: `adb devices` 显示 `unauthorized`**
A: 手机上点「允许 USB 调试」，如果没弹出，在手机开发者选项中撤销 USB 调试授权后重新连接

**Q: Agent 找不到博主**
A: 确认手机已安装 ADBKeyboard 并设为默认输入法；确认博主昵称填写正确（与小红书上完全一致）

**Q: 点赞/收藏没有生效**
A: 小红书不同版本的按钮 resource-id 可能不同，Agent 有备用坐标点击；可以查看 `agent.log` 了解详情

**Q: 录屏文件在哪里**
A: Agent 目录下的 `recordings/` 文件夹，MP4 格式，文件名包含博主名和时间戳

**Q: 日志面板不更新**
A: 确认 Agent 正在运行；检查 Supabase 是否已执行 `supabase-schema-v2.sql`
