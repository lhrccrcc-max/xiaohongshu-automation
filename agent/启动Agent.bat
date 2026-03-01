@echo off
chcp 65001 >nul
title 小红书自动化 Agent

echo ============================================
echo   小红书自动化 Agent 启动器
echo ============================================
echo.

:: 检查 Python
python --version >nul 2>&1
if errorlevel 1 (
    echo [错误] 未检测到 Python，请先安装 Python 3.9+
    echo 下载地址: https://www.python.org/downloads/
    pause
    exit /b 1
)

:: 检查 ADB
adb version >nul 2>&1
if errorlevel 1 (
    echo [警告] ADB 不在 PATH 中
    echo 请下载 platform-tools 并解压，然后在 .env 中设置 ADB_PATH
    echo 下载地址: https://developer.android.com/studio/releases/platform-tools
    echo.
    echo 如果已设置 ADB_PATH 在 .env 中，可忽略此警告
    echo.
)

:: 安装依赖
echo [1/3] 安装 Python 依赖...
pip install supabase requests python-dotenv pyperclip --quiet
if errorlevel 1 (
    echo [错误] 依赖安装失败
    pause
    exit /b 1
)
echo       依赖安装完成 ✓

:: 检查 .env
if not exist "%~dp0.env" (
    echo [2/3] 首次运行，复制配置文件...
    copy "%~dp0.env.example" "%~dp0.env" >nul
    echo       已创建 .env，请用记事本打开并检查配置
    echo.
    echo       按任意键继续（使用默认配置）...
    pause >nul
) else (
    echo [2/3] 配置文件已存在 ✓
)

:: 创建录屏保存目录
if not exist "%~dp0recordings" mkdir "%~dp0recordings"
echo [3/3] 录屏目录准备完毕 ✓

echo.
echo ============================================
echo   Agent 运行中... 按 Ctrl+C 停止
echo ============================================
echo.

:: 启动 Agent
python "%~dp0xiaohongshu_agent.py"

echo.
echo Agent 已停止
pause
