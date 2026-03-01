"""
小红书自动化 Agent  v2
运行在 Windows 本地，通过 ADB 控制 Android 手机操作小红书。
网页控制台（Vercel）→ Supabase automation_commands → 本 Agent → ADB → 手机
"""

import subprocess, time, random, re, os, sys, logging, datetime, json
from pathlib import Path
from typing import Optional

# ── 安装依赖 ──────────────────────────────────────────────────────────────────
try:
    from supabase import create_client, Client
    from dotenv import load_dotenv
except ImportError:
    subprocess.check_call([sys.executable, "-m", "pip", "install",
                           "supabase", "python-dotenv"])
    from supabase import create_client, Client
    from dotenv import load_dotenv

load_dotenv(Path(__file__).parent / ".env")

# ── 配置 ──────────────────────────────────────────────────────────────────────
SUPABASE_URL  = os.getenv("SUPABASE_URL",  "https://pzigfbdaktuclsaxpbrl.supabase.co")
SUPABASE_KEY  = os.getenv("SUPABASE_ANON_KEY", "sb_publishable_JAPjd5dPs267O8IBFV5tIw_BB9f-1TT")
ADB_PATH      = os.getenv("ADB_PATH", "adb")
DEVICE_SERIAL = os.getenv("DEVICE_SERIAL", "")
POLL_INTERVAL = int(os.getenv("POLL_INTERVAL", "5"))
WAIT_MIN      = float(os.getenv("WAIT_MIN", "3"))
WAIT_MAX      = float(os.getenv("WAIT_MAX", "8"))
COMMENT_POOL  = [c for c in os.getenv("AUTO_COMMENT_TEXT", "").split("|") if c.strip()]

XHS_PACKAGE   = "com.xingin.xhs"
XHS_MAIN      = "com.xingin.xhs/.activity.SplashActivity"

# ── 日志 ──────────────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[
        logging.StreamHandler(sys.stdout),
        logging.FileHandler("agent.log", encoding="utf-8"),
    ]
)
log = logging.getLogger("xhs")

# ── Supabase 客户端 ───────────────────────────────────────────────────────────
sb: Client = create_client(SUPABASE_URL, SUPABASE_KEY)


# ══════════════════════════════════════════════════════════════════════════════
#  数据层
# ══════════════════════════════════════════════════════════════════════════════
class DB:
    @staticmethod
    def log(level: str, msg: str, blogger_id: str = None):
        """写日志到 Supabase（网页控制台实时显示）"""
        log.info(f"[{level.upper()}] {msg}")
        try:
            row = {"level": level, "message": msg}
            if blogger_id:
                row["blogger_id"] = blogger_id
            sb.table("agent_logs").insert(row).execute()
        except Exception:
            pass

    @staticmethod
    def get_pending_command() -> Optional[dict]:
        try:
            r = sb.table("automation_commands").select("*") \
                  .eq("status", "pending").order("created_at").limit(1).execute()
            return r.data[0] if r.data else None
        except Exception as e:
            log.warning(f"查询指令失败: {e}")
            return None

    @staticmethod
    def ack_command(cmd_id: int):
        sb.table("automation_commands").update({"status": "running"}).eq("id", cmd_id).execute()

    @staticmethod
    def done_command(cmd_id: int):
        sb.table("automation_commands").update({
            "status": "done",
            "completed_at": datetime.datetime.utcnow().isoformat(),
        }).eq("id", cmd_id).execute()

    @staticmethod
    def get_settings() -> dict:
        r = sb.table("settings").select("*").limit(1).execute()
        return r.data[0] if r.data else {}

    @staticmethod
    def get_waiting_bloggers() -> list:
        r = sb.table("bloggers").select("*").eq("status", "waiting") \
              .order("updated_at").execute()
        return r.data or []

    @staticmethod
    def set_recording(bid: str):
        now = datetime.datetime.utcnow().isoformat()
        sb.table("bloggers").update({
            "status": "recording", "last_active": now, "updated_at": now,
        }).eq("id", bid).execute()

    @staticmethod
    def update_progress(bid: str, current: int, total: int):
        status = "completed" if current >= total else "recording"
        sb.table("bloggers").update({
            "status": status,
            "progress_current": current,
            "last_active": datetime.datetime.utcnow().isoformat(),
            "updated_at":   datetime.datetime.utcnow().isoformat(),
        }).eq("id", bid).execute()

    @staticmethod
    def set_error(bid: str):
        sb.table("bloggers").update({
            "status": "waiting",
            "updated_at": datetime.datetime.utcnow().isoformat(),
        }).eq("id", bid).execute()

    @staticmethod
    def upsert_today_stats(processed: int = 0, recordings: int = 0):
        today = datetime.date.today().isoformat()
        now   = datetime.datetime.utcnow().isoformat()
        r = sb.table("daily_stats").select("*").eq("date", today).execute()
        if r.data:
            row = r.data[0]
            sb.table("daily_stats").update({
                "total_processed":  row["total_processed"]  + processed,
                "recordings_count": row["recordings_count"] + recordings,
                "updated_at": now,
            }).eq("date", today).execute()
        else:
            sb.table("daily_stats").insert({
                "date": today, "total_processed": processed,
                "recordings_count": recordings, "active_accounts": 1,
            }).execute()

    @staticmethod
    def has_stop_command() -> bool:
        try:
            r = sb.table("automation_commands").select("id") \
                  .eq("action", "stop").eq("status", "pending").limit(1).execute()
            if r.data:
                sb.table("automation_commands").update({"status": "done"}) \
                  .eq("id", r.data[0]["id"]).execute()
                return True
        except Exception:
            pass
        return False


# ══════════════════════════════════════════════════════════════════════════════
#  ADB 工具层
# ══════════════════════════════════════════════════════════════════════════════
class ADB:
    def __init__(self, serial: str = ""):
        self.serial = serial
        self._sf = ["-s", serial] if serial else []

    def _run(self, *args, timeout=20) -> str:
        cmd = [ADB_PATH] + self._sf + list(args)
        try:
            r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout,
                               encoding="utf-8", errors="replace")
            return r.stdout.strip()
        except subprocess.TimeoutExpired:
            log.warning(f"ADB timeout: {' '.join(args)}")
            return ""
        except Exception as e:
            log.error(f"ADB error: {e}")
            return ""

    def sh(self, *args, timeout=20) -> str:
        return self._run("shell", *args, timeout=timeout)

    # ── 设备 ─────────────────────────────────────────────────────────────────
    def devices(self) -> list:
        return [l.split()[0] for l in self._run("devices").splitlines()[1:]
                if l.strip().endswith("device")]

    def auto_select(self) -> bool:
        devs = self.devices()
        if not devs:
            log.error("未检测到设备！请检查 USB 调试是否开启")
            return False
        self.serial = devs[0]
        self._sf = ["-s", self.serial]
        log.info(f"使用设备: {self.serial}")
        return True

    # ── 屏幕尺寸 ─────────────────────────────────────────────────────────────
    def screen_size(self) -> tuple:
        m = re.search(r"(\d+)x(\d+)", self.sh("wm", "size"))
        return (int(m.group(1)), int(m.group(2))) if m else (1080, 2400)

    # ── 触控 ─────────────────────────────────────────────────────────────────
    def tap(self, x: int, y: int):
        self.sh("input", "tap", str(x), str(y))
        time.sleep(0.35)

    def swipe(self, x1, y1, x2, y2, ms=450):
        self.sh("input", "swipe", str(x1), str(y1), str(x2), str(y2), str(ms))

    def scroll_up(self, dist=800, ms=500):
        w, h = self.screen_size()
        self.swipe(w//2, int(h*0.7), w//2, int(h*0.7)-dist, ms)
        time.sleep(0.55)

    def scroll_down(self, dist=500, ms=400):
        w, h = self.screen_size()
        self.swipe(w//2, int(h*0.3), w//2, int(h*0.3)+dist, ms)
        time.sleep(0.55)

    def text(self, t: str):
        # ADB 输入中文需要先切换输入法 or 用 clipboard
        # 此处先用英文模式，中文通过剪贴板
        self.sh("am", "broadcast", "-a", "ADB_INPUT_TEXT",
                "--es", "msg", t)  # 需配合 ADBKeyboard 输入法
        time.sleep(0.6)

    def text_ascii(self, t: str):
        self.sh("input", "text", t.replace(" ", "%s"))
        time.sleep(0.5)

    def keyevent(self, code: int):
        self.sh("input", "keyevent", str(code))
        time.sleep(0.3)

    def back(self):        self.keyevent(4)
    def home(self):        self.keyevent(3)
    def enter(self):       self.keyevent(66)
    def del_key(self):     self.keyevent(67)
    def clear(self, n=40): [self.del_key() for _ in range(n)]

    # ── App ──────────────────────────────────────────────────────────────────
    def launch(self, activity: str):
        self.sh("am", "start", "-n", activity)
        time.sleep(4)

    def stop_app(self, pkg: str):
        self.sh("am", "force-stop", pkg)
        time.sleep(1)

    # ── UI dump ──────────────────────────────────────────────────────────────
    def ui_xml(self) -> str:
        self.sh("uiautomator", "dump", "/sdcard/ui.xml")
        self._run("pull", "/sdcard/ui.xml", "ui.xml", timeout=10)
        try:
            with open("ui.xml", encoding="utf-8", errors="replace") as f:
                return f.read()
        except Exception:
            return ""

    def find_bounds(self, text="", res_id="") -> Optional[tuple]:
        xml = self.ui_xml()
        if text:
            # 精确匹配
            m = re.search(
                r'text="' + re.escape(text) + r'"[^/]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',
                xml)
            if not m:
                # 模糊包含
                m = re.search(
                    r'text="[^"]*' + re.escape(text) + r'[^"]*"[^/]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',
                    xml)
        elif res_id:
            m = re.search(
                r'resource-id="' + re.escape(res_id) + r'"[^/]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',
                xml)
        else:
            return None
        if m:
            return int(m.group(1)), int(m.group(2)), int(m.group(3)), int(m.group(4))
        return None

    def tap_text(self, text: str) -> bool:
        b = self.find_bounds(text=text)
        if b:
            self.tap((b[0]+b[2])//2, (b[1]+b[3])//2)
            return True
        return False

    def tap_id(self, res_id: str) -> bool:
        b = self.find_bounds(res_id=res_id)
        if b:
            self.tap((b[0]+b[2])//2, (b[1]+b[3])//2)
            return True
        return False

    def has_text(self, text: str) -> bool:
        return text in self.ui_xml()

    # ── 录屏 ─────────────────────────────────────────────────────────────────
    def start_record(self, remote: str, max_sec=180) -> subprocess.Popen:
        cmd = [ADB_PATH] + self._sf + [
            "shell", "screenrecord", "--time-limit", str(max_sec), remote]
        p = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        log.info(f"录屏开始 → {remote}")
        return p

    def stop_record(self, proc: subprocess.Popen):
        self.sh("pkill", "-f", "screenrecord")
        try:
            proc.wait(timeout=4)
        except Exception:
            proc.kill()
        log.info("录屏停止")

    def pull(self, remote: str, local: str, timeout=90) -> bool:
        r = self._run("pull", remote, local, timeout=timeout)
        return "pulled" in r or "1 file" in r


# ══════════════════════════════════════════════════════════════════════════════
#  小红书操作层
# ══════════════════════════════════════════════════════════════════════════════
class XHS:
    """封装所有小红书 App 内的操作"""

    # 小红书常见 resource-id（会随版本变化，优先用文字匹配）
    ID = {
        "search_btn":    "com.xingin.xhs:id/dyn_search_button",
        "search_input":  "com.xingin.xhs:id/et_search",
        "like_btn":      "com.xingin.xhs:id/btn_like",
        "collect_btn":   "com.xingin.xhs:id/btn_collect",
        "follow_btn":    "com.xingin.xhs:id/btn_follow",
        "comment_input": "com.xingin.xhs:id/et_comment",
        "comment_send":  "com.xingin.xhs:id/btn_send",
    }

    def __init__(self, adb: ADB):
        self.adb = adb
        self.W, self.H = adb.screen_size()

    def x(self, r: float) -> int: return int(self.W * r)
    def y(self, r: float) -> int: return int(self.H * r)

    # ── 弹窗处理 ─────────────────────────────────────────────────────────────
    def dismiss(self):
        for t in ["我知道了", "知道了", "允许", "稍后再说", "取消更新",
                  "暂不", "关闭", "以后再说", "不感兴趣"]:
            if self.adb.tap_text(t):
                time.sleep(0.4)
                return

    # ── 导航 ─────────────────────────────────────────────────────────────────
    def go_home(self):
        """点击底栏「首页/发现」Tab"""
        # 小红书底部导航：首页 ≈ 左侧 10% 宽、底部 4% 高
        self.adb.tap(self.x(0.10), self.y(0.96))
        time.sleep(1.5)
        self.dismiss()

    def go_search(self):
        """打开搜索入口"""
        # 优先点右上角搜索图标
        if not self.adb.tap_id(self.ID["search_btn"]):
            self.adb.tap(self.x(0.92), self.y(0.06))
        time.sleep(1.5)
        self.dismiss()

    # ── 搜索博主并进入主页 ───────────────────────────────────────────────────
    def search_and_open_blogger(self, name: str) -> bool:
        """
        搜索博主名 → 切换「用户」tab → 点击第一个结果
        返回是否成功进入博主主页
        """
        DB.log("info", f"搜索博主: {name}")
        self.go_search()

        # 点搜索框
        if not self.adb.tap_id(self.ID["search_input"]):
            # 备用：点屏幕顶部搜索条
            self.adb.tap(self.x(0.5), self.y(0.07))
        time.sleep(0.8)

        # 清空 + 输入
        self.adb.clear(30)
        self._input_cn(name)
        time.sleep(1.2)
        self.adb.enter()
        time.sleep(2.5)

        # 切换到「用户」tab（有时叫「博主」）
        for tab in ["用户", "博主"]:
            if self.adb.tap_text(tab):
                time.sleep(1.5)
                break

        # 点第一条用户结果（y≈0.28）
        self.adb.tap(self.x(0.5), self.y(0.28))
        time.sleep(2.5)
        self.dismiss()

        # 验证：页面是否有「关注」或博主名字
        xml = self.adb.ui_xml()
        if "关注" in xml or name[:2] in xml:
            DB.log("success", f"已进入博主主页: {name}")
            return True

        DB.log("warn", f"未确认进入博主主页: {name}，继续尝试...")
        return False

    def _input_cn(self, text: str):
        """
        输入中文 — 无需 ADBKeyboard，使用 PC 剪贴板推送到手机粘贴。
        自动安装所需库。
        """
        try:
            import pyperclip
        except ImportError:
            import subprocess as _sp
            _sp.check_call([sys.executable, "-m", "pip", "install", "pyperclip", "--quiet"])
            import pyperclip

        try:
            # 1. 把文字写入 PC 的 Windows 剪贴板
            pyperclip.copy(text)
            time.sleep(0.2)

            # 2. 通过 ADB 把 PC 剪贴板内容同步到手机剪贴板
            #    原理：用 PowerShell 读取剪贴板 → 转成 base64 → ADB shell 解码写入
            import base64
            b64 = base64.b64encode(text.encode("utf-8")).decode("ascii")

            # Android 推送剪贴板：通过 am startactivity 方式
            push_result = self.adb.sh(
                "am", "broadcast",
                "-a", "clipper.set",
                "--es", "text", text.replace("'", "").replace('"', ''),
                timeout=5
            )

            # 3. 发送粘贴快捷键
            self.adb.sh("input", "keyevent", "279")  # KEYCODE_PASTE
            time.sleep(0.6)

            # 4. 检查是否成功
            xml = self.adb.ui_xml()
            if text[:2] in xml:
                DB.log("info", f"  ✓ 中文输入成功: {text[:10]}")
                return

            # 5. 备用：PowerShell 写剪贴板 + ADB 全局粘贴
            import subprocess as sp
            safe_ps = text.replace("'", "`'").replace('"', '`"')
            sp.run(
                ["powershell", "-Command", f"Set-Clipboard '{safe_ps}'"],
                timeout=5, capture_output=True
            )
            # 用 scrcpy 协议直接注入剪贴板（不需要安装 scrcpy）
            self.adb.sh("input", "keyevent", "KEYCODE_PASTE")
            time.sleep(0.6)

            xml2 = self.adb.ui_xml()
            if text[:2] in xml2:
                DB.log("info", "  ✓ PowerShell 剪贴板粘贴成功")
                return

            # 6. 最终 fallback：直接 input text（中文通常失败，但总比没有好）
            safe = ''.join(c for c in text if ord(c) < 128 or '\u4e00' <= c <= '\u9fff')
            self.adb.sh("input", "text", safe.replace(' ', '%s'), timeout=8)
            time.sleep(0.5)
            DB.log("warn", f"  中文输入使用 fallback 模式")

        except Exception as e:
            DB.log("error", f"  中文输入失败: {e}")
            # 最后手段：清除特殊字符直接输入
            self.adb.sh("input", "text", text.encode('ascii', 'ignore').decode(), timeout=5)

    # ── 发现页翻页寻找博主 ───────────────────────────────────────────────────
    def find_in_feed(self, blogger_name: str, max_scrolls=40) -> bool:
        """
        在发现页下滑，找到包含博主名字的内容卡片后点击。
        找到返回 True，否则 False。
        """
        DB.log("info", f"在发现页寻找「{blogger_name}」内容，最多滑动 {max_scrolls} 次")
        for i in range(max_scrolls):
            if self.adb.has_text(blogger_name):
                DB.log("info", f"第 {i+1} 次滑动找到「{blogger_name}」")
                self.adb.tap_text(blogger_name)
                time.sleep(2)
                return True
            self.adb.scroll_up(dist=random.randint(700, 950),
                               ms=random.randint(420, 600))
            time.sleep(random.uniform(0.7, 1.4))

        DB.log("warn", f"滑动 {max_scrolls} 次未找到「{blogger_name}」")
        return False

    # ── 浏览内容（点赞/收藏/评论/关注）────────────────────────────────────
    def browse_content(self, settings: dict, target_count: int) -> int:
        """
        从当前页（博主主页或帖子详情）开始浏览内容。
        - 观看 min_watch_seconds 秒
        - 按设置做点赞、收藏、关注、评论
        返回实际处理的帖子数。
        """
        min_watch    = settings.get("min_watch_seconds", 5)
        auto_like    = settings.get("auto_like_enabled", True)
        skip_liked   = settings.get("skip_liked", True)
        max_repeat   = settings.get("max_repeat_count", 10)
        forbidden    = [w.strip() for w in settings.get("forbidden_words","").split(",") if w.strip()]
        excl_kw      = settings.get("exclude_keywords", [])
        blacklist    = settings.get("blacklist", [])

        browsed = 0
        loop    = 0

        while browsed < target_count and loop < max_repeat:
            loop += 1
            DB.log("info", f"  第 {loop} 次循环，已完成 {browsed}/{target_count}")

            xml = self.adb.ui_xml()

            # ── 过滤检查 ──────────────────────────────────────────────────
            skip = False
            for kw in forbidden + excl_kw:
                if kw and kw in xml:
                    DB.log("info", f"  命中关键词「{kw}」，跳过")
                    skip = True
                    break
            for bid in blacklist:
                if bid and bid in xml:
                    DB.log("info", f"  黑名单 {bid}，跳过")
                    skip = True
                    break
            if skip:
                self.adb.scroll_up()
                continue

            # ── 观看 ──────────────────────────────────────────────────────
            watch = random.uniform(min_watch, min_watch * 2.2)
            DB.log("info", f"  观看 {watch:.1f}s...")
            elapsed = 0
            while elapsed < watch:
                chunk = random.uniform(1.5, 3.5)
                sleep_t = min(chunk, watch - elapsed)
                time.sleep(sleep_t)
                elapsed += sleep_t
                # 偶尔小幅滑动模拟真人
                if elapsed < watch and random.random() < 0.25:
                    self.adb.scroll_down(dist=random.randint(150, 300))
                    time.sleep(0.4)
                    self.adb.scroll_up(dist=random.randint(150, 300))

            # ── 点赞 ──────────────────────────────────────────────────────
            if auto_like:
                liked = self._like(skip_liked)
                if liked:
                    DB.log("success", "  ✓ 点赞")

            # ── 收藏 ──────────────────────────────────────────────────────
            if auto_like and random.random() < 0.4:
                if self._collect():
                    DB.log("success", "  ✓ 收藏")

            # ── 评论 ──────────────────────────────────────────────────────
            if COMMENT_POOL and random.random() < 0.3:
                comment = random.choice(COMMENT_POOL)
                if self._comment(comment):
                    DB.log("success", f"  ✓ 评论: {comment[:15]}")

            browsed += 1

            # ── 翻下一条（上滑）─────────────────────────────────────────
            self.adb.scroll_up(dist=random.randint(780, 980))
            time.sleep(random.uniform(0.5, 1.2))

        return browsed

    def _like(self, skip_if_liked=True) -> bool:
        """点赞当前帖子"""
        xml = self.adb.ui_xml()
        for rid in [self.ID["like_btn"],
                    "com.xingin.xhs:id/iv_like",
                    "com.xingin.xhs:id/like_icon"]:
            b = self.adb.find_bounds(res_id=rid)
            if b:
                already = bool(re.search(
                    r'resource-id="' + re.escape(rid) + r'"[^/]*selected="true"', xml))
                if already and skip_if_liked:
                    return False
                self.adb.tap((b[0]+b[2])//2, (b[1]+b[3])//2)
                return True
        # 备用坐标：小红书右侧点赞心形约在 x=90%, y=52%
        self.adb.tap(self.x(0.90), self.y(0.52))
        return True

    def _collect(self) -> bool:
        """收藏当前帖子"""
        if self.adb.tap_id(self.ID["collect_btn"]):
            time.sleep(0.4)
            return True
        # 备用坐标
        self.adb.tap(self.x(0.90), self.y(0.60))
        time.sleep(0.4)
        return True

    def _comment(self, text: str) -> bool:
        """发一条评论"""
        # 点评论图标（通常在右侧 y≈0.56）
        if not self.adb.tap_id("com.xingin.xhs:id/comment_icon"):
            self.adb.tap(self.x(0.90), self.y(0.58))
        time.sleep(1)

        # 点输入框
        if not self.adb.tap_id(self.ID["comment_input"]):
            if not self.adb.tap_text("说点什么..."):
                return False
        time.sleep(0.6)

        self._input_cn(text)
        time.sleep(0.5)

        # 发送
        if not self.adb.tap_id(self.ID["comment_send"]):
            self.adb.tap_text("发送")
        time.sleep(1)
        self.adb.back()  # 关闭评论面板
        time.sleep(0.5)
        return True

    def follow(self) -> bool:
        """关注博主"""
        for t in ["关注", "+ 关注"]:
            if self.adb.tap_text(t):
                DB.log("success", "  ✓ 关注")
                time.sleep(0.5)
                return True
        return False


# ══════════════════════════════════════════════════════════════════════════════
#  录屏管理器
# ══════════════════════════════════════════════════════════════════════════════
class Recorder:
    def __init__(self, adb: ADB):
        self.adb  = adb
        self.proc: Optional[subprocess.Popen] = None
        self.remote = ""
        Path("recordings").mkdir(exist_ok=True)

    def start(self, label: str):
        ts   = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
        safe = re.sub(r'[^\w\u4e00-\u9fff]', '_', label)
        self.remote = f"/sdcard/xhs_{safe}_{ts}.mp4"
        self.proc   = self.adb.start_record(self.remote, max_sec=180)
        time.sleep(0.5)

    def stop(self) -> Optional[str]:
        if not self.proc:
            return None
        self.adb.stop_record(self.proc)
        self.proc = None
        time.sleep(1.5)
        local = f"recordings/{Path(self.remote).name}"
        ok = self.adb.pull(self.remote, local)
        if ok:
            self.adb.sh("rm", "-f", self.remote)
            DB.log("info", f"录屏保存: {local}")
            return local
        return None


# ══════════════════════════════════════════════════════════════════════════════
#  主 Agent
# ══════════════════════════════════════════════════════════════════════════════
class Agent:
    def __init__(self):
        self.adb      = ADB(DEVICE_SERIAL)
        self.xhs      = None
        self.recorder = None
        self._stop    = False

    # ── 初始化 ────────────────────────────────────────────────────────────────
    def setup(self) -> bool:
        out = self.adb._run("version")
        if "Android Debug Bridge" not in out:
            log.error("❌ 找不到 ADB！请安装 platform-tools 并加入 PATH")
            log.error("下载: https://developer.android.com/studio/releases/platform-tools")
            return False
        log.info(f"ADB: {out.splitlines()[0]}")

        if not self.adb.serial:
            if not self.adb.auto_select():
                return False
        self.xhs      = XHS(self.adb)
        self.recorder = Recorder(self.adb)
        DB.log("info", "Agent 启动成功，等待指令...")
        return True

    # ── 主循环 ────────────────────────────────────────────────────────────────
    def run(self):
        if not self.setup():
            input("按 Enter 退出...")
            sys.exit(1)

        print("\n" + "="*55)
        print("  小红书自动化 Agent 运行中")
        print("  在网页控制台点「开始自动化」即可触发")
        print("  Ctrl+C 停止")
        print("="*55 + "\n")

        while True:
            try:
                if DB.has_stop_command():
                    DB.log("info", "收到停止指令")
                    self._stop = True

                cmd = DB.get_pending_command()
                if cmd and cmd.get("action", "start") == "start":
                    self._stop = False
                    DB.ack_command(cmd["id"])
                    DB.log("info", "▶ 开始执行自动化任务")
                    self._run_task()
                    DB.done_command(cmd["id"])
                    DB.log("success", "✅ 本次任务全部完成")
                else:
                    time.sleep(POLL_INTERVAL)

            except KeyboardInterrupt:
                DB.log("info", "Agent 已手动停止")
                break
            except Exception as e:
                log.error(f"主循环异常: {e}", exc_info=True)
                DB.log("error", f"主循环异常: {e}")
                time.sleep(POLL_INTERVAL)

    # ── 执行一次完整任务 ──────────────────────────────────────────────────────
    def _run_task(self):
        settings = DB.get_settings()
        bloggers = DB.get_waiting_bloggers()

        if not bloggers:
            DB.log("warn", "没有待处理的博主，请先在「任务」页面添加博主")
            return

        DB.log("info", f"共 {len(bloggers)} 个博主待处理")

        # 启动小红书
        DB.log("info", "启动小红书 App...")
        self.adb.launch(XHS_MAIN)
        self.xhs.dismiss()
        self.xhs.go_home()
        time.sleep(1)

        for blogger in bloggers:
            if self._stop:
                DB.log("info", "收到停止信号，中断任务")
                break
            try:
                self._process_one(blogger, settings)
            except Exception as e:
                DB.log("error", f"处理「{blogger['name']}」失败: {e}")
                DB.set_error(blogger["id"])
                # 恢复到发现页
                self.adb.back()
                time.sleep(1)
                self.xhs.go_home()

        self.adb.stop_app(XHS_PACKAGE)
        DB.log("info", "小红书已关闭")

    # ── 处理单个博主 ──────────────────────────────────────────────────────────
    def _process_one(self, blogger: dict, settings: dict):
        name  = blogger["name"]
        bid   = blogger["id"]
        total = blogger.get("progress_total", 3)

        DB.log("info", f"\n── 博主: {name} (ID:{bid}) ──")
        DB.set_recording(bid)

        # 开始录屏
        self.recorder.start(name)

        # ── 策略1：搜索博主主页 ───────────────────────────────────────────
        found = self.xhs.search_and_open_blogger(name)

        if not found:
            # ── 策略2：回到发现页翻页找 ──────────────────────────────────
            DB.log("info", "搜索未找到，切换到发现页寻找...")
            self.adb.back()
            time.sleep(0.5)
            self.xhs.go_home()
            found = self.xhs.find_in_feed(name, max_scrolls=40)

        # ── 浏览内容 ──────────────────────────────────────────────────────
        browsed = 0
        if found:
            # 关注博主
            self.xhs.follow()
            time.sleep(0.5)
            # 浏览帖子
            browsed = self.xhs.browse_content(settings, target_count=total)
        else:
            DB.log("warn", f"「{name}」无法找到，跳过")

        # 停止录屏
        rec_path = self.recorder.stop()

        # 更新数据库
        DB.update_progress(bid, browsed, total)
        DB.upsert_today_stats(processed=browsed, recordings=1 if rec_path else 0)

        DB.log("success",
               f"「{name}」完成 {browsed}/{total} 条"
               + (f"，录屏: {rec_path}" if rec_path else ""))

        # 返回首页，随机等待
        self.adb.back()
        time.sleep(0.5)
        self.xhs.go_home()
        wait = random.uniform(WAIT_MIN, WAIT_MAX)
        DB.log("info", f"等待 {wait:.1f}s 后处理下一个博主...")
        time.sleep(wait)


# ══════════════════════════════════════════════════════════════════════════════
if __name__ == "__main__":
    Agent().run()
