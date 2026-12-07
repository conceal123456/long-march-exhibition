"""
「铁血长征 · 随堂测验与实时排行榜」课堂局域网极速兜底服务（零第三方依赖）
用途：若教室手机移动网络访问 GitHub Pages 较慢，只需电脑与手机连接同一 WiFi 或手机热点，
双击「启动课堂极速扫码服务.bat」，即可在局域网内以 0 延迟提供独立答题页与实时排行榜！
"""

import json
import os
import socket
import sqlite3
import threading
import time
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

PORT = 8088
ADMIN_PASSCODE = "1934"
BASE_DIR = Path(__file__).resolve().parent.parent
DIST_DIR = BASE_DIR / "dist"
DB_PATH = BASE_DIR / "classroom_quiz_records.db"
DB_LOCK = threading.Lock()


def get_lan_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("223.5.5.5", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def init_db():
    with DB_LOCK:
        conn = sqlite3.connect(DB_PATH)
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS events (
                id TEXT PRIMARY KEY,
                event_type TEXT NOT NULL,
                ts INTEGER NOT NULL,
                payload TEXT NOT NULL
            )
            """
        )
        conn.commit()
        conn.close()


def insert_event(ev: dict):
    ev_id = str(ev.get("id") or f"ev_{int(time.time() * 1000)}")
    ev_type = str(ev.get("type") or "submit")
    ts = int(ev.get("submittedAt") or ev.get("ts") or int(time.time() * 1000))
    payload = json.dumps(ev, ensure_ascii=False)
    with DB_LOCK:
        conn = sqlite3.connect(DB_PATH)
        conn.execute(
            "INSERT OR REPLACE INTO events (id, event_type, ts, payload) VALUES (?, ?, ?, ?)",
            (ev_id, ev_type, ts, payload),
        )
        conn.commit()
        conn.close()


def load_events() -> list:
    with DB_LOCK:
        conn = sqlite3.connect(DB_PATH)
        rows = conn.execute("SELECT payload FROM events ORDER BY ts ASC").fetchall()
        conn.close()
    out = []
    for (p,) in rows:
        try:
            out.append(json.loads(p))
        except Exception:
            pass
    return out


class ClassroomQuizHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST_DIR), **kwargs)

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def _send_json(self, code: int, obj: dict):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/leaderboard":
            self._send_json(200, {"ok": True, "events": load_events()})
            return
        if parsed.path == "/api/health":
            self._send_json(200, {"ok": True, "mode": "local-classroom"})
            return
        super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(min(length, 65536))
        try:
            data = json.loads(raw.decode("utf-8") or "{}")
        except Exception:
            self._send_json(400, {"ok": False, "error": "invalid json"})
            return

        if parsed.path == "/api/submit":
            if not data.get("name"):
                self._send_json(400, {"ok": False, "error": "name required"})
                return
            data["type"] = "submit"
            data.setdefault("submittedAt", int(time.time() * 1000))
            insert_event(data)
            self._send_json(200, {"ok": True})
            return

        if parsed.path == "/api/admin/reset":
            if str(data.get("passcode") or "").strip() != ADMIN_PASSCODE:
                self._send_json(403, {"ok": False, "error": "invalid passcode"})
                return
            ev = {
                "type": "reset",
                "id": f"rst_{int(time.time() * 1000)}",
                "ts": int(data.get("ts") or int(time.time() * 1000)),
            }
            insert_event(ev)
            self._send_json(200, {"ok": True})
            return

        self._send_json(404, {"ok": False, "error": "not found"})

    def log_message(self, fmt, *args):
        # 仅保留简洁日志
        pass


def main():
    if not DIST_DIR.exists() or not (DIST_DIR / "quiz.html").exists():
        print("错误：未找到 dist/quiz.html，请先运行 npm run build")
        raise SystemExit(1)

    init_db()
    lan_ip = get_lan_ip()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), ClassroomQuizHandler)

    exhibition_url = f"http://{lan_ip}:{PORT}/"
    quiz_url = f"http://{lan_ip}:{PORT}/quiz.html"
    admin_url = f"http://{lan_ip}:{PORT}/admin.html?key={ADMIN_PASSCODE}"

    print("=" * 64)
    print("  铁血长征 · 课堂局域网极速扫码与实时排名服务已启动")
    print("=" * 64)
    print(f"  [展馆主展示端]   {exhibition_url}")
    print(f"  [学生扫码答题页] {quiz_url}  (仅答题页，无其它路由)")
    print(f"  [管理员排名后台] {admin_url}  (口令 {ADMIN_PASSCODE})")
    print("-" * 64)
    print("  提示：手机与电脑连接同一 WiFi 或电脑热点，扫码即可毫秒级加载！")
    print("  按 Ctrl+C 可关闭服务。")
    print("=" * 64)

    if os.environ.get("NO_OPEN_BROWSER") != "1":
        threading.Timer(0.8, lambda: webbrowser.open(exhibition_url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n服务已关闭。")
        server.server_close()


if __name__ == "__main__":
    main()
