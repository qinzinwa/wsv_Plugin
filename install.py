# -*- coding: utf-8 -*-
# © 2026 广州翊柯信息技术有限公司
"""火山 WSV 扩展的安装 / 更新 / 卸载工具。

    python install.py            交互式菜单
    python install.py install    下载并安装
    python install.py update     检查并更新到最新版
    python install.py uninstall  卸载扩展
    python install.py clone      只克隆源码仓库
    python install.py kill       只强制结束编辑器进程

环境变量：WSV_VSIX_URL 覆盖下载地址，WSV_EDITOR 指定编辑器命令行入口，
          WSV_PROXY 指定代理（如 http://127.0.0.1:7890）。
"""

import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import unicodedata
import urllib.error
import urllib.request


# ---------------------------------------------------------------- 终端样式
class C:
    """ANSI 颜色；不支持时自动退化成纯文本"""

    RESET = "\x1b[0m"
    BOLD = "\x1b[1m"
    DIM = "\x1b[2m"
    FIRE = "\x1b[38;5;208m"
    GRAY = "\x1b[38;5;245m"
    GREEN = "\x1b[38;5;35m"
    RED = "\x1b[38;5;203m"
    CYAN = "\x1b[38;5;80m"
    BLUE = "\x1b[38;5;75m"


def _enable_vt():
    """Windows 10 之后的终端默认不解析 ANSI，需要手动打开虚拟终端模式"""
    if os.name != "nt":
        return True
    try:
        import ctypes

        kernel = ctypes.windll.kernel32
        handle = kernel.GetStdHandle(-11)
        mode = ctypes.c_ulong()
        if not kernel.GetConsoleMode(handle, ctypes.byref(mode)):
            return False
        return bool(kernel.SetConsoleMode(handle, mode.value | 0x0004))
    except Exception:
        return False


COLOR = os.environ.get("WSV_COLOR", "").lower() in ("1", "always") or (_enable_vt() and sys.stdout.isatty())


def paint(style, text):
    return style + text + C.RESET if COLOR else text


def dwidth(text):
    """显示宽度：中日韩全角字符占两列"""
    return sum(2 if unicodedata.east_asian_width(ch) in "WF" else 1 for ch in text)


def pad(text, width):
    return text + " " * max(0, width - dwidth(text))

EXT_ID = "qinzinwa.volcano-wsv"
REPO = "qinzinwa/wsv_Plugin"
PAGE = "https://github.com/" + REPO
MANIFEST_URL = "https://raw.githubusercontent.com/%s/main/release/latest.json" % REPO
VSIX_URL = "https://raw.githubusercontent.com/%s/main/release/volcano-wsv-%%s.vsix" % REPO
# GitHub raw 的 CDN 缓存有 5 分钟延迟，刚发布的版本还会被读到旧清单；
# jsDelivr 走另一条链路，缓存过期后立刻能拿到新版本
MANIFEST_MIRRORS = (
    "https://cdn.jsdelivr.net/gh/%s@main/release/" % REPO,
    "https://raw.githubusercontent.com/%s/main/release/" % REPO,
    "https://github.com/%s/raw/main/release/" % REPO,
)
VSIX_MIRRORS = (
    "https://raw.githubusercontent.com/%s/main/release/" % REPO,
    "https://cdn.jsdelivr.net/gh/%s@main/release/" % REPO,
    "https://github.com/%s/raw/main/release/" % REPO,
)
GIT_URL = PAGE + ".git"
COMPANY = "广州翊柯信息技术有限公司"
REPO_URL = "https://github.com/" + REPO

COMMANDS = ("cursor", "code")
EXTRA_PATHS = (
    "/Applications/Cursor.app/Contents/Resources/app/bin/cursor",
    "/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code",
    r"%LOCALAPPDATA%\Programs\cursor\cmd\cursor.cmd",
    r"%LOCALAPPDATA%\Programs\Microsoft VS Code\bin\code.cmd",
    r"%ProgramFiles%\cursor\cmd\cursor.cmd",
    r"%ProgramFiles%\Microsoft VS Code\bin\code.cmd",
    "/usr/bin/cursor",
    "/usr/bin/code",
    "/snap/bin/cursor",
    "/snap/bin/code",
    "/usr/local/bin/cursor",
    "/usr/local/bin/code",
    os.path.expanduser("~/.local/bin/cursor"),
    os.path.expanduser("~/.local/bin/code"),
)


class Fail(Exception):
    """可预期的失败，message 直接给用户看"""


def say(text="", indent=0):
    """输出一行，自动处理控制台编码"""
    prefix = "  " * indent
    try:
        print(prefix + text)
    except UnicodeEncodeError:
        print((prefix + text).encode("ascii", "replace").decode("ascii"))


def title(text):
    say(paint(C.BOLD + C.FIRE, text))


def rule(width=46):
    say(paint(C.DIM + C.GRAY, "─" * width))


def field(label, value, label_width=6):
    say(paint(C.GRAY, label.ljust(label_width)) + paint(C.CYAN, value))


def step(text):
    say(paint(C.BLUE, "›") + " " + text)


def ok(text):
    say(paint(C.GREEN, "✓") + " " + text)


def fail_line(text):
    say(paint(C.RED, "✗") + " " + text)


def find_editor():
    forced = os.environ.get("WSV_EDITOR")
    if forced:
        return forced
    for name in COMMANDS:
        found = shutil.which(name)
        if found:
            return found
    for raw in EXTRA_PATHS:
        path = os.path.expandvars(raw)
        if os.path.isfile(path):
            return path
    return None


def need_editor():
    editor = find_editor()
    if not editor:
        raise Fail(
            "没有找到 VS Code / Cursor 的命令行入口。\n"
            "  装好编辑器后确认 code 或 cursor 在 PATH 里；也可以用 WSV_EDITOR 指定完整路径。"
        )
    return editor


# 编辑器 CLI 的固定噪音：node 弃用警告、trace 提示等，直接丢掉
NOISE = (
    "DeprecationWarning",
    "trace-deprecation",
    "Warning: The --status",
    "Installing extensions",
    "Failed Installing Extensions",
)


def clean_cli(out):
    """只保留有信息量的行，其余噪音丢弃"""
    keep = []
    for line in out.splitlines():
        s = line.strip()
        if not s:
            continue
        if any(n in s for n in NOISE):
            continue
        keep.append(s)
    return keep


def run_cli(editor, args):
    """调用编辑器命令行，返回 (退出码, 关键输出行)"""
    cmd = [editor] + args
    if editor.lower().endswith((".cmd", ".bat")):
        cmd = [os.environ.get("COMSPEC", "cmd.exe"), "/c", editor] + args
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True,
                              encoding="utf-8", errors="replace")
    except OSError as err:
        raise Fail("无法启动 %s：%s" % (editor, err))
    out = (proc.stdout or "") + (proc.stderr or "")
    return proc.returncode, clean_cli(out)


# 常见本地代理端口：Clash / V2Ray / Shadowsocks 等
LOCAL_PROXY_PORTS = (7890, 7891, 7897, 10808, 10809, 1080, 1081, 8888, 8080, 20171)


def normalize_proxy(value):
    value = (value or "").strip()
    if not value:
        return None
    if "://" not in value:
        value = "http://" + value
    return value.rstrip("/")


def split_proxy_server(server):
    """Windows 的 ProxyServer 可能是 host:port 或 http=..;https=.."""
    out = []
    if "=" in server:
        parts = {}
        for piece in server.split(";"):
            if "=" in piece:
                key, val = piece.split("=", 1)
                parts[key.strip().lower()] = val.strip()
        for key in ("https", "http", "socks"):
            if parts.get(key):
                out.append(normalize_proxy(parts[key]))
    else:
        out.append(normalize_proxy(server))
    return out


def probe_local_proxies():
    """扫描本机常见代理端口，开了就算一个候选"""
    found = []
    for port in LOCAL_PROXY_PORTS:
        sock = socket.socket()
        sock.settimeout(0.2)
        try:
            sock.connect(("127.0.0.1", port))
            found.append("http://127.0.0.1:%d" % port)
        except OSError:
            pass
        finally:
            sock.close()
    return found


def detect_proxies():
    """按优先级找出候选代理：环境变量 > 系统设置 > 本机端口扫描"""
    candidates = []
    for var in ("WSV_PROXY", "HTTPS_PROXY", "https_proxy", "ALL_PROXY", "all_proxy",
                "HTTP_PROXY", "http_proxy"):
        value = os.environ.get(var)
        if value:
            candidates.append(normalize_proxy(value))

    if sys.platform == "win32":
        try:
            import winreg
            path = r"Software\Microsoft\Windows\CurrentVersion\Internet Settings"
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, path) as key:
                enable, _ = winreg.QueryValueEx(key, "ProxyEnable")
                if enable:
                    server, _ = winreg.QueryValueEx(key, "ProxyServer")
                    candidates.extend(split_proxy_server(server))
        except Exception:
            pass
    elif sys.platform == "darwin":
        try:
            out = subprocess.run(["scutil", "--proxy"], capture_output=True, text=True,
                                encoding="utf-8", errors="replace").stdout
            host = port = None
            for line in out.splitlines():
                line = line.strip()
                for key in ("HTTPSProxy", "HTTPProxy"):
                    if line.startswith(key + " :"):
                        host = line.split(":", 1)[1].strip()
                if line.startswith("HTTPSPort :") or line.startswith("HTTPPort :"):
                    port = line.split(":", 1)[1].strip()
            if host and port:
                candidates.append(normalize_proxy("%s:%s" % (host, port)))
        except Exception:
            pass
    else:
        try:
            host = subprocess.run(["gsettings", "get", "org.gnome.system.proxy.http", "host"],
                                capture_output=True, text=True, encoding="utf-8",
                                errors="replace").stdout.strip().strip("\'")
            port = subprocess.run(["gsettings", "get", "org.gnome.system.proxy.http", "port"],
                                capture_output=True, text=True, encoding="utf-8",
                                errors="replace").stdout.strip()
            if host and port and host != "" and port.isdigit():
                candidates.append(normalize_proxy("%s:%s" % (host, port)))
        except Exception:
            pass

    candidates.extend(probe_local_proxies())

    seen = set()
    unique = []
    for item in candidates:
        if item and item not in seen:
            seen.add(item)
            unique.append(item)
    return unique


_PROXY_CACHE = None


def proxy_candidates():
    """代理探测只做一次，端口扫描不重复跑"""
    global _PROXY_CACHE
    if _PROXY_CACHE is None:
        _PROXY_CACHE = detect_proxies()
    return _PROXY_CACHE


def fetch(url, quiet=False):
    """下载内容；先走候选代理，再回退直连"""
    errors = []
    proxies = proxy_candidates()
    for proxy in proxies + [None]:
        handlers = {"http": proxy, "https": proxy} if proxy else {}
        opener = urllib.request.build_opener(urllib.request.ProxyHandler(handlers))
        req = urllib.request.Request(url, headers={"User-Agent": "wsv-installer"})
        try:
            with opener.open(req, timeout=30) as resp:
                data = resp.read()
            if proxy and not quiet:
                ok("已通过代理 %s 下载" % proxy)
            return data
        except urllib.error.HTTPError as err:
            if err.code == 404:
                raise Fail("下载失败（404）：%s\n  仓库可能是私有的，或该版本还没有发布包。" % url)
            errors.append("%s → HTTP %s" % (proxy or "直连", err.code))
        except Exception as err:
            errors.append("%s → %s" % (proxy or "直连", err))
    raise Fail("下载失败：\n  " + "\n  ".join(errors) +
                "\n  可用 WSV_PROXY=http://host:port 指定代理，或先让编辑器能正常访问 GitHub。")


def version_key(text):
    """把版本号拆成可比较的数字列表"""
    parts = []
    for chunk in str(text).split("."):
        digits = "".join(ch for ch in chunk if ch.isdigit())
        parts.append(int(digits) if digits else 0)
    return parts


def fetch_manifest():
    """各镜像都问一遍，取版本号最高的那个

    GitHub raw 与 jsDelivr 的缓存过期时间不一样，发完版本总有一个还停在旧清单，
    所以不能只看第一个能访问到的源。
    """
    best = None
    for base in MANIFEST_MIRRORS:
        url = base + "latest.json"
        try:
            data = json.loads(fetch(url, quiet=True).decode("utf-8"))
        except Fail:
            continue
        if not isinstance(data, dict) or not data.get("version"):
            continue
        if best is None or version_key(data["version"]) > version_key(best["version"]):
            data["_source"] = url
            best = data
    return best


def download_vsix(version, target):
    override = os.environ.get("WSV_VSIX_URL")
    urls = [override] if override else []
    urls += [base + "volcano-wsv-%s.vsix" % version for base in VSIX_MIRRORS]
    last = None
    for url in urls:
        step("下载 %s" % url)
        try:
            data = fetch(url)
        except Fail as err:
            last = err
            continue
        if len(data) < 1024 or data[:2] != b"PK":
            last = Fail("下载到的不是有效的 vsix 文件（%d 字节）。" % len(data))
            continue
        with open(target, "wb") as fh:
            fh.write(data)
        return target
    raise last or Fail("没有可用的下载地址。")


# 编辑器主程序名：只认这几个精确名字，别用子串匹配，
# 否则 "MiniMax Code.exe" 之类的无关进程会被误杀
EDITOR_EXE_NAMES = ("Cursor.exe", "Code.exe", "Code - Insiders.exe",
                    "VSCodium.exe", "Cursor Insiders.exe")


def editor_root(editor):
    """从命令行入口反推安装目录：.../<root>/resources/app/bin/cursor.cmd"""
    parts = os.path.abspath(editor).split(os.sep)
    for i, part in enumerate(parts):
        if part.lower() == "resources" and i >= 1:
            return os.sep.join(parts[:i])
    return os.path.dirname(os.path.abspath(editor))


def running_editor_processes(editor):
    """列出正在运行的编辑器主进程名，只在 tasklist/pgrep 输出里精确匹配"""
    if sys.platform == "win32":
        try:
            proc = subprocess.run(["tasklist", "/FO", "CSV", "/NH"],
                                  capture_output=True, text=True,
                                  encoding="utf-8", errors="replace")
        except OSError:
            return []
        names = set()
        for line in (proc.stdout or "").splitlines():
            if line.startswith('"'):
                names.add(line.split('","')[0].strip('"'))
        hits = [n for n in names if n in EDITOR_EXE_NAMES]
        root = editor_root(editor).lower()
        for name in list(names):
            if name.lower() not in EDITOR_EXE_NAMES and root in name.lower():
                hits.append(name)
        return sorted(set(hits))
    try:
        proc = subprocess.run(["pgrep", "-x"] + list(EDITOR_EXE_NAMES),
                              capture_output=True, text=True,
                              encoding="utf-8", errors="replace")
    except OSError:
        return []
    return sorted(set((proc.stdout or "").split())) or []


def kill_editors(editor):
    """强制结束编辑器进程，返回 (已结束的进程名, 在运行但没杀掉的进程名)"""
    targets = running_editor_processes(editor)
    killed, failed = [], []
    for name in targets:
        if sys.platform == "win32":
            cmd = ["taskkill", "/F", "/IM", name, "/T"]
        else:
            cmd = ["pkill", "-f", name]
        try:
            proc = subprocess.run(cmd, capture_output=True, text=True,
                                  encoding="utf-8", errors="replace")
        except OSError:
            failed.append(name)
            continue
        if proc.returncode == 0:
            killed.append(name)
        else:
            failed.append(name)
    return killed, failed


def reinstall(editor, vsix):
    """重装前先卸载旧版本：编辑器对同版本覆盖安装会直接要求重启，卸载后即可装上"""
    step("先卸载编辑器里的旧版本")
    code, lines = run_cli(editor, ["--uninstall-extension", EXT_ID])
    if code != 0 and not any("not installed" in l.lower() for l in lines):
        raise Fail("卸载旧版本失败：\n  " + "\n  ".join(lines))
    ok("旧版本已卸载")


def install(editor, vsix, allow_kill=True):
    code, lines = run_cli(editor, ["--install-extension", vsix, "--force"])
    if code == 0:
        ok("安装完成：%s" % os.path.basename(vsix))
        return True

    low = " ".join(lines).lower()
    # 编辑器拒绝覆盖已安装的同版本扩展：先卸载再装
    if "reinstall" in low or "already installed" in low:
        say()
        step("编辑器拒绝覆盖已安装的同版本扩展")
        reinstall(editor, vsix)
        code, lines = run_cli(editor, ["--install-extension", vsix, "--force"])
        if code == 0:
            ok("安装完成：%s" % os.path.basename(vsix))
            return True
        low = " ".join(lines).lower()

    if allow_kill and running_editor_processes(editor):
        say()
        step("编辑器进程还在运行")
        if ask("要强制结束编辑器进程后重试吗？（未保存的文件会丢）", default="y"):
            killed, failed = kill_editors(editor)
            if killed:
                ok("已结束进程：%s" % "、".join(killed))
                time.sleep(1.5)
                code, lines = run_cli(editor, ["--install-extension", vsix, "--force"])
                if code == 0:
                    ok("安装完成：%s" % os.path.basename(vsix))
                    return True
            else:
                fail_line("没能结束这些进程：%s" % "、".join(failed))

    if "reinstall" in low or ("restart" in low and "before" in low):
        raise Fail(
            "编辑器还是拒绝了这次重装。\n"
            "  做法：在编辑器里执行 Reload Window，或者完全退出 Cursor / VS Code 后再试；\n"
            "        也可以在菜单里选「强制结束编辑器」再装。\n"
            "  安装包已留在：%s" % vsix
        )
    if "not found" in low and "extension" in low:
        raise Fail("编辑器命令行没有接受这个安装包，请手动安装：%s" % vsix)
    detail = "\n  ".join(lines) or "（编辑器没有给出更多信息）"
    raise Fail("安装失败（退出码 %d）：\n  %s\n  安装包：%s" % (code, detail, vsix))


def uninstall(editor):
    code, lines = run_cli(editor, ["--uninstall-extension", EXT_ID])
    if code != 0 and not any("not installed" in l.lower() for l in lines):
        raise Fail("卸载失败：\n  " + "\n  ".join(lines))
    ok("已卸载 %s" % EXT_ID)
    return True


def git(*args):
    exe = shutil.which("git")
    if not exe:
        raise Fail("没有找到 git，无法操作源码仓库。")
    env = dict(os.environ, GIT_TERMINAL_PROMPT="0")
    proxy = os.environ.get("WSV_PROXY") or (proxy_candidates()[0] if proxy_candidates() else None)
    if proxy:
        env["http_proxy"] = proxy
        env["https_proxy"] = proxy
        env["HTTP_PROXY"] = proxy
        env["HTTPS_PROXY"] = proxy
    try:
        proc = subprocess.run([exe] + list(args), capture_output=True, text=True,
                              encoding="utf-8", errors="replace", env=env)
    except OSError as err:
        raise Fail("git 执行失败：%s" % err)
    return proc.returncode, (proc.stdout or "") + (proc.stderr or "")


def clone_repo(target):
    if os.path.isdir(os.path.join(target, ".git")):
        step("更新已有仓库 %s" % target)
        code, out = git("-C", target, "pull", "--ff-only")
    else:
        step("克隆仓库到 %s" % target)
        parent = os.path.dirname(target)
        if parent:
            os.makedirs(parent, exist_ok=True)
        code, out = git("clone", "--depth", "1", GIT_URL, target)
    if code != 0:
        raise Fail("仓库操作失败：\n%s" % out.strip())
    ok("仓库就绪：%s" % target)
    return target


def default_repo_dir():
    home = os.environ.get("WSV_HOME") or os.path.join(os.path.expanduser("~"), ".wsv")
    return os.path.join(home, "wsv_Plugin")


def ask(question, default="y"):
    hint = "[Y/n]" if default == "y" else "[y/N]"
    try:
        answer = input("%s %s " % (question, hint)).strip().lstrip("\ufeff").lower()
    except EOFError:
        return default
    if not answer:
        return default
    return answer.startswith("y")


def install_flow(editor, version=None):
    repo_dir = None
    if ask("是否同时把源码仓库克隆到本地（方便二次开发）？", default="n"):
        repo_dir = clone_repo(default_repo_dir())
        local = os.path.join(repo_dir, "release")
        if os.path.isdir(local):
            names = sorted(n for n in os.listdir(local) if n.endswith(".vsix"))
            if names:
                vsix = os.path.join(local, names[-1])
                step("使用仓库内的包 %s" % vsix)
                install(editor, vsix)
                return

    manifest = fetch_manifest()
    if manifest and version is None:
        version = manifest.get("version")
    if not version:
        raise Fail("拿不到版本信息，请手动下载 .vsix 后用 install.py <文件路径> 安装。")

    fd, tmp = tempfile.mkstemp(suffix=".vsix", prefix="volcano-wsv-")
    os.close(fd)
    try:
        download_vsix(version, tmp)
        install(editor, tmp)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)

    if repo_dir:
        if ask("安装完成，是否删除刚才克隆的仓库目录 %s ？" % repo_dir, default="y"):
            shutil.rmtree(repo_dir, ignore_errors=True)
            ok("已删除 %s" % repo_dir)
        else:
            say("仓库保留在 %s" % repo_dir)


def update_flow(editor):
    manifest = fetch_manifest()
    if not manifest:
        raise Fail("拿不到版本清单，无法检查更新。")
    latest = manifest["version"]
    field("最新版", latest)
    field("来源", manifest.get("_source", ""))
    if manifest.get("changelog"):
        say()
        title("更新日志")
        rule()
        for line in manifest["changelog"].splitlines():
            say(line, indent=1)
        rule()
        say()
    if not ask("是否安装这个版本？", default="y"):
        say("已取消")
        return
    install_flow(editor, version=latest)


def menu():
    editor = need_editor()
    proxies = proxy_candidates()
    say()
    title("火山 WSV 语言支持 · 安装工具")
    rule()
    field("公司", COMPANY)
    field("仓库", REPO_URL)
    field("编辑器", editor)
    field("代理", "、".join(proxies) if proxies else "未检测到（直连）")
    rule()
    say()
    items = [
        ("1", "安装扩展", "下载最新的 .vsix 并装进编辑器"),
        ("2", "更新到最新版", "比对仓库版本，有新版就装"),
        ("3", "卸载扩展", "从编辑器里移除"),
        ("4", "克隆源码仓库", "方便二次开发"),
        ("5", "强制结束编辑器", "编辑器占着扩展时用"),
        ("0", "退出", ""),
    ]
    for key, name, desc in items:
        line = paint(C.FIRE, key) + "  " + paint(C.BOLD, name)
        if desc:
            line += "  " + paint(C.GRAY, desc)
        say(line)
    say()
    choice = input(paint(C.GRAY, "请选择") + paint(C.DIM, " [1] ") + paint(C.FIRE, "▸ ")).strip().lstrip("\ufeff") or "1"
    if choice == "1":
        install_flow(editor)
    elif choice == "2":
        update_flow(editor)
    elif choice == "3":
        uninstall(editor)
    elif choice == "4":
        clone_repo(default_repo_dir())
    elif choice == "5":
        killed, failed = kill_editors(editor)
        if killed:
            ok("已结束进程：%s" % "、".join(killed))
        else:
            say("没有找到运行中的编辑器进程")
    elif choice == "0":
        return
    else:
        raise Fail("不认识的选择：%s" % choice)


def main():
    args = sys.argv[1:]
    if args and args[0] in ("-h", "--help"):
        say(__doc__)
        return
    try:
        if not args:
            menu()
            return
        action = args[0]
        editor = need_editor()
        if action == "install":
            if len(args) > 1 and args[1].endswith(".vsix"):
                install(editor, os.path.abspath(args[1]))
            else:
                install_flow(editor)
        elif action == "update":
            update_flow(editor)
        elif action == "uninstall":
            uninstall(editor)
        elif action == "clone":
            clone_repo(default_repo_dir())
        elif action == "kill":
            killed, failed = kill_editors(editor)
            if killed:
                ok("已结束进程：%s" % "、".join(killed))
            else:
                say("没有找到运行中的编辑器进程")
        elif action.endswith(".vsix"):
            install(editor, os.path.abspath(action))
        else:
            raise Fail("不认识的动作：%s（用 --help 看用法）" % action)
    except Fail as err:
        say()
        fail_line(str(err))
        sys.exit(1)


if __name__ == "__main__":
    main()