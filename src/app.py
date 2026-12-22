import base64
import ctypes
from ctypes import wintypes
import hashlib
import mimetypes
import shutil
import subprocess
import zipfile
from datetime import datetime
import json
import logging
from logging.handlers import RotatingFileHandler
import math
import os
from pathlib import Path
import re
import sys
import threading
import time
import traceback
import webbrowser

import webview

if sys.platform != "win32":
    # Evita flicker/estática preta no WebKitGTK em GPUs Intel antigas (Ironlake/etc.)
    os.environ.setdefault("WEBKIT_DISABLE_DMABUF_RENDERER", "1")

APP_ID = "WarriorBoard.Desktop.App.1"
APP_TITLE = "WarriorBoard"


def _parse_popout_name():
    try:
        if "--popout" in sys.argv:
            i = sys.argv.index("--popout")
            if i + 1 < len(sys.argv) and sys.argv[i + 1]:
                return Path(sys.argv[i + 1]).name
    except Exception:
        pass
    return None


POPOUT_NAME = _parse_popout_name()
APP_VERSION = "1.8.1"


def get_app_root() -> Path:
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent.parent


def get_resource_path(rel_name: str) -> Path:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        p = Path(sys._MEIPASS) / rel_name
        if p.exists():
            return p
    root = get_app_root()
    candidates = [
        root / rel_name,
        root / "src" / rel_name,
        root / "assets" / "icons" / rel_name,
    ]
    for c in candidates:
        if c.exists():
            return c
    return root / rel_name


APP_ROOT = get_app_root()
# Modo Portátil: portable.txt ao lado do exe (ou rodando do código-fonte) => tudo na pasta do app.
# Modo Instalado: config/logs/cache em %APPDATA%\WarriorBoard e quadros em Documentos\WarriorBoard.
IS_FROZEN = bool(getattr(sys, "frozen", False))
IS_PORTABLE = (sys.platform == "win32" and not IS_FROZEN) or (APP_ROOT / "portable.txt").exists()
if IS_PORTABLE:
    DATA_ROOT = APP_ROOT
    DEFAULT_SAVE_DIR = APP_ROOT / "quadros"
else:
    if sys.platform == "win32":
        DATA_ROOT = Path(os.environ.get("APPDATA") or (Path.home() / "AppData" / "Roaming")) / "WarriorBoard"
    else:
        DATA_ROOT = Path(os.environ.get("XDG_CONFIG_HOME") or (Path.home() / ".config")) / "WarriorBoard"
    DEFAULT_SAVE_DIR = Path.home() / "Documents" / "WarriorBoard"
try:
    DATA_ROOT.mkdir(parents=True, exist_ok=True)
except Exception:
    DATA_ROOT = APP_ROOT
CONFIG_PATH = DATA_ROOT / "config.json"
LOG_PATH = DATA_ROOT / "app.log"
TEMPLATES_DIR = DATA_ROOT / "templates"
ICON_PATH = get_resource_path("icon.ico")
ICON_PNG_PATH = get_resource_path("icon.png")
TITLEBAR_BG_PATH = get_resource_path("titlebar_bg.png")
HTML_PATH = get_resource_path("warriorboard.html")
THUMBS_DIR = DATA_ROOT / ".cache" / "thumbs"


def _open_path(p) -> None:
    """Abre arquivo/pasta no app padrão do sistema (Explorer no Windows, xdg-open no Linux)."""
    if sys.platform == "win32":
        os.startfile(str(p))
    else:
        subprocess.Popen(["xdg-open", str(p)], close_fds=True)


def _setup_app_logger() -> logging.Logger:
    lg = logging.getLogger("WarriorBoard")
    if lg.handlers:
        return lg
    lg.setLevel(logging.INFO)
    try:
        handler = RotatingFileHandler(LOG_PATH, maxBytes=512_000, backupCount=1, encoding="utf-8")
        handler.setFormatter(logging.Formatter("%(asctime)s [%(levelname)s] %(message)s", "%Y-%m-%d %H:%M:%S"))
        lg.addHandler(handler)
    except Exception:
        lg.addHandler(logging.NullHandler())

    def _sys_excepthook(exc_type, exc_val, exc_tb):
        if issubclass(exc_type, KeyboardInterrupt):
            sys.__excepthook__(exc_type, exc_val, exc_tb)
            return
        lg.error("Unhandled exception:\n%s", "".join(traceback.format_exception(exc_type, exc_val, exc_tb)))

    def _thread_excepthook(args):
        lg.error(
            "Unhandled thread exception (%s):\n%s",
            getattr(args.thread, "name", "thread"),
            "".join(traceback.format_exception(args.exc_type, args.exc_value, args.exc_traceback)),
        )

    sys.excepthook = _sys_excepthook
    threading.excepthook = _thread_excepthook
    return lg


logger = _setup_app_logger()


def make_blank_board_data(board_name: str = "Quadro 1", bg_mode: str = "dots", bg_color: str = "#000000") -> dict:
    mode = bg_mode if bg_mode in ("none", "dots", "grid") else "dots"
    col = bg_color if isinstance(bg_color, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", bg_color) else "#000000"
    return {
        "version": 2,
        "activeBoardId": 1,
        "boards": [
            {
                "id": 1,
                "name": board_name,
                "objs": [],
                "cam": {"x": 0, "y": 0, "z": 1},
                "bgMode": mode,
                "bgColor": col,
            }
        ],
        "customColors": [],
        "defaultCurved": True,
        "darkMigrated": True,
    }


def sanitize_filename(name: str, ext: str = ".wboard") -> str:
    clean = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "", (name or "").strip())
    clean = clean.rstrip(". ")
    low = clean.lower()
    for e in (".wboard", ".json"):
        if low.endswith(e):
            clean = clean[: -len(e)].strip()
            break
    if not clean:
        clean = "WarriorBoard"
    return f"{clean}{ext}"


# ----------------------------------------------------------------------------
# Formato .wboard: zip com board.json (deflate) + assets/<sha256_24>.<ext> (stored)
# Imagens (data URLs) viram arquivos deduplicados por hash. .json legados continuam legíveis.
# ----------------------------------------------------------------------------
WBOARD_EXT = ".wboard"
WBOARD_FORMAT_VERSION = 1
ASSET_PREFIX = "wbasset:"
_MIME_TO_EXT = {
    "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp",
    "image/svg+xml": "svg", "image/bmp": "bmp", "image/avif": "avif",
    "audio/mpeg": "mp3", "audio/wav": "wav", "audio/ogg": "ogg", "application/pdf": "pdf",
}
_EXT_TO_MIME = {v: k for k, v in _MIME_TO_EXT.items()}
_DATAURL_RE = re.compile(r"^data:([\w.+-]+/[\w.+-]+);base64,", re.I)
_ASSET_CACHE: dict = {}
BACKUP_KEEP = 3
BACKUP_INTERVAL_SEC = 300


def _extract_assets(node, assets: dict):
    if isinstance(node, str):
        if len(node) > 2000 and node.startswith("data:"):
            m = _DATAURL_RE.match(node)
            ext = _MIME_TO_EXT.get(m.group(1).lower()) if m else None
            if m and ext:
                key = hash(node)
                hit = _ASSET_CACHE.get(key)
                if hit is None:
                    try:
                        raw = base64.b64decode(node[m.end():], validate=True)
                    except Exception:
                        return node
                    if base64.b64encode(raw).decode("ascii") != node[m.end():]:
                        return node  # não é round-trip exato: mantém inline
                    name = f"{hashlib.sha256(raw).hexdigest()[:24]}.{ext}"
                    if len(_ASSET_CACHE) > 48:
                        _ASSET_CACHE.clear()
                    hit = (name, raw)
                    _ASSET_CACHE[key] = hit
                assets[hit[0]] = hit[1]
                return ASSET_PREFIX + hit[0]
        return node
    if isinstance(node, list):
        return [_extract_assets(x, assets) for x in node]
    if isinstance(node, dict):
        return {k: _extract_assets(v, assets) for k, v in node.items()}
    return node


def _inject_assets(node, load_asset):
    if isinstance(node, str):
        if node.startswith(ASSET_PREFIX):
            got = load_asset(node[len(ASSET_PREFIX):])
            return got if got is not None else node
        return node
    if isinstance(node, list):
        return [_inject_assets(x, load_asset) for x in node]
    if isinstance(node, dict):
        return {k: _inject_assets(v, load_asset) for k, v in node.items()}
    return node


def write_board_file(target: Path, data) -> None:
    """Grava `data` (dict ou string JSON) em target como .wboard (zip), de forma atômica."""
    if isinstance(data, (str, bytes)):
        data = json.loads(data)
    assets: dict = {}
    slim = _extract_assets(data, assets)
    meta = {
        "format": "wboard", "version": WBOARD_FORMAT_VERSION, "app": APP_TITLE,
        "app_version": APP_VERSION, "saved": datetime.now().isoformat(timespec="seconds"),
        "assets": len(assets),
    }
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_name(target.name + ".tmp")
    with zipfile.ZipFile(tmp, "w") as z:
        z.writestr("meta.json", json.dumps(meta, ensure_ascii=False), compress_type=zipfile.ZIP_DEFLATED)
        z.writestr("board.json", json.dumps(slim, ensure_ascii=False, separators=(",", ":")),
                   compress_type=zipfile.ZIP_DEFLATED)
        for name, raw in assets.items():
            z.writestr("assets/" + name, raw, compress_type=zipfile.ZIP_STORED)
    os.replace(tmp, target)


def read_board_file(path: Path) -> dict:
    """Lê .wboard (zip) ou JSON legado e devolve o dict do quadro com imagens reidratadas."""
    path = Path(path)
    if zipfile.is_zipfile(path):
        with zipfile.ZipFile(path, "r") as z:
            board = json.loads(z.read("board.json").decode("utf-8"))
            names = set(z.namelist())
            cache: dict = {}

            def load_asset(name: str):
                if name in cache:
                    return cache[name]
                member = "assets/" + Path(name).name
                if member not in names:
                    return None
                ext = name.rsplit(".", 1)[-1].lower()
                mime = _EXT_TO_MIME.get(ext) or mimetypes.guess_type("x." + ext)[0] or "application/octet-stream"
                url = f"data:{mime};base64," + base64.b64encode(z.read(member)).decode("ascii")
                cache[name] = url
                return url

            return _inject_assets(board, load_asset)
    return json.loads(path.read_text(encoding="utf-8"))


def make_backup(folder: Path, target: Path, tag: str = "", force: bool = False) -> None:
    """Snapshot rotativo em <pasta>/.backups/<quadro>/ (mantém os BACKUP_KEEP mais recentes)."""
    try:
        if not target.is_file():
            return
        d = folder / ".backups" / target.stem
        d.mkdir(parents=True, exist_ok=True)
        snaps = sorted(d.glob("*.wboard"), key=lambda q: q.stat().st_mtime)
        if not force and snaps and (time.time() - snaps[-1].stat().st_mtime) < BACKUP_INTERVAL_SEC:
            return
        name = datetime.now().strftime("%Y%m%d-%H%M%S") + (f"-{tag}" if tag else "") + WBOARD_EXT
        dst = d / name
        shutil.copyfile(target, dst)
        snaps = sorted(d.glob("*.wboard"), key=lambda q: q.stat().st_mtime)
        for old in snaps[:-BACKUP_KEEP]:
            try:
                old.unlink()
            except Exception:
                pass
    except Exception as e:
        logger.warning("make_backup failed for %s: %s", target, e)


def looks_like_board(d) -> bool:
    return isinstance(d, dict) and (isinstance(d.get("boards"), list) or isinstance(d.get("objs"), list))


class DesktopApi:
    def __init__(self):
        self._window = None
        self._lock = threading.Lock()
        self._config = self._load_config()
        self._is_dashboard = True
        self._titlebar_setter = None
        self._toggle_maximize_cb = None
        self._popout = POPOUT_NAME is not None
        if self._popout:
            # Janela secundária: não persiste config (evita sobrescrever a sessão da janela principal)
            self._config = dict(self._config)
            self._config["active_file"] = POPOUT_NAME
            self._config["open_tabs"] = [POPOUT_NAME]
            self._config["last_in_board"] = True
            self._is_dashboard = False
            return
        try:
            self._migrate_legacy_folder(self._get_save_dir())
        except Exception:
            logger.exception("legacy migration failed")
        try:
            self._open_startup_path()
        except Exception:
            logger.exception("startup open failed")
        if IS_FROZEN and not IS_PORTABLE:
            try:
                if not self._assoc_status().get("registered"):
                    self._assoc_register()
            except Exception:
                logger.exception("auto file association failed")

    def _attach_window(self, window):
        self._window = window

    def popout_notice(self) -> dict:
        """Informa se esta é a janela popout e se o aviso inicial deve ser ocultado."""
        return {"ok": True, "popout": bool(getattr(self, "_popout", False)),
                "hide": bool(self._config.get("hidePopoutNotice", False))}

    def popout_notice_hide(self) -> dict:
        """Persiste 'não mostrar novamente' direto no config.json (a popout não grava config normal)."""
        try:
            try:
                cur = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
                if not isinstance(cur, dict):
                    cur = {}
            except Exception:
                cur = {}
            cur["hidePopoutNotice"] = True
            tmp = CONFIG_PATH.with_suffix(".json.tmp")
            tmp.write_text(json.dumps(cur, indent=2, ensure_ascii=False), encoding="utf-8")
            os.replace(tmp, CONFIG_PATH)
            self._config["hidePopoutNotice"] = True
            return {"ok": True}
        except Exception as e:
            logger.exception("popout_notice_hide failed")
            return {"ok": False, "error": str(e)}

    def open_popout(self, name: str = "") -> dict:
        """Abre o quadro em uma nova janela (outro processo) para uso em 2 monitores."""
        try:
            if getattr(self, "_popout", False):
                return {"ok": False, "error": "popout"}
            name = (name or self._config.get("active_file") or "").strip()
            if not name or self._is_dashboard:
                return {"ok": False, "error": "no_board"}
            name = Path(name).name
            if not (self._get_save_dir() / name).exists():
                return {"ok": False, "error": "not_found"}
            if IS_FROZEN:
                cmd = [sys.executable, "--popout", name]
            else:
                cmd = [sys.executable, str(Path(__file__).resolve()), "--popout", name]
            flags = 0
            if sys.platform == "win32":
                flags = 0x00000008 | 0x00000200  # DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP
            subprocess.Popen(cmd, creationflags=flags, close_fds=True, cwd=str(APP_ROOT))
            return {"ok": True, "name": name}
        except Exception as e:
            logger.exception("open_popout failed")
            return {"ok": False, "error": str(e)}

    def log_client_error(self, message: str, source: str = "", lineno: int = 0, colno: int = 0, stack: str = "") -> dict:
        try:
            loc = f" ({source}:{lineno}:{colno})" if source or lineno else ""
            extra = f"\n{stack}" if stack else ""
            logger.error("JS Error%s: %s%s", loc, message, extra)
        except Exception:
            pass
        return {"ok": True}

    def toggle_fullscreen(self) -> dict:
        cb = self._toggle_maximize_cb
        if callable(cb):
            try:
                cb()
                return {"ok": True}
            except Exception as e:
                logger.warning("toggle_fullscreen failed: %s", e)
        if self._window:
            try:
                self._window.toggle_fullscreen()
                return {"ok": True}
            except Exception as e:
                logger.warning("webview toggle_fullscreen failed: %s", e)
        return {"ok": False}

    def _get_titlebar_state(self) -> dict:
        open_tabs = list(self._config.get("open_tabs") or [])
        return {
            "is_dashboard": self._is_dashboard,
            "active_file": self._config.get("active_file") or "",
            "open_tabs": [{"filename": fn, "name": Path(fn).stem} for fn in open_tabs],
        }

    def get_tabs_state(self) -> dict:
        return self._get_titlebar_state()

    def _notify_titlebar(self) -> None:
        setter = self._titlebar_setter
        if callable(setter):
            try:
                setter(self._get_titlebar_state())
            except Exception:
                pass

    def _prune_connected_groups(self, valid: set[str]) -> list[list[str]]:
        raw_groups = self._config.get("connected_groups") or []
        cleaned: list[list[str]] = []
        used: set[str] = set()
        for grp in raw_groups:
            if not isinstance(grp, list):
                continue
            sub: list[str] = []
            for item in grp:
                name = Path(str(item)).name
                if name in valid and name not in used:
                    used.add(name)
                    sub.append(name)
            if len(sub) >= 2:
                cleaned.append(sub)
        if cleaned != raw_groups:
            self._config["connected_groups"] = cleaned
        return cleaned

    def _connected_files_list(self) -> list[str]:
        out: list[str] = []
        for grp in self._config.get("connected_groups") or []:
            if isinstance(grp, list) and len(grp) >= 2:
                for fn in grp:
                    if fn not in out:
                        out.append(fn)
        return out

    def _find_group_for(self, filename: str) -> list[str] | None:
        for grp in self._config.get("connected_groups") or []:
            if isinstance(grp, list) and filename in grp and len(grp) >= 2:
                return grp
        return None

    def _prune_open_tabs(self, folder: Path, files: list[dict] | None = None) -> list[str]:
        file_list = files if files is not None else self._list_wb_files(folder)
        valid = {f["name"] for f in file_list}
        self._prune_connected_groups(valid)
        raw_tabs = self._config.get("open_tabs") or []
        pruned: list[str] = []
        seen: set[str] = set()
        for item in raw_tabs:
            name = Path(str(item)).name
            if name in valid and name not in seen:
                seen.add(name)
                pruned.append(name)
        if pruned != raw_tabs:
            self._config["open_tabs"] = pruned
        return pruned

    def _thumb_path(self, folder: Path, filename: str) -> Path:
        key = str((folder / filename).resolve()).lower().encode("utf-8")
        digest = hashlib.md5(key).hexdigest()
        return THUMBS_DIR / f"{digest}.jpg"

    def _read_thumb_data_url(self, folder: Path, filename: str) -> str:
        try:
            p = self._thumb_path(folder, filename)
            if p.exists() and p.is_file() and p.stat().st_size <= 250_000:
                b64 = base64.b64encode(p.read_bytes()).decode("ascii")
                return f"data:image/jpeg;base64,{b64}"
        except Exception:
            pass
        return ""

    def _write_thumb_data_url(self, folder: Path, filename: str, data_url: str) -> None:
        if not isinstance(data_url, str) or not data_url.startswith("data:image/") or "," not in data_url:
            return
        try:
            raw = base64.b64decode(data_url.split(",", 1)[1])
            if not raw or len(raw) > 250_000:
                return
            THUMBS_DIR.mkdir(parents=True, exist_ok=True)
            p = self._thumb_path(folder, filename)
            tmp = p.with_suffix(".jpg.tmp")
            tmp.write_bytes(raw)
            os.replace(tmp, p)
        except Exception:
            pass

    def _load_config(self) -> dict:
        DEFAULT_SAVE_DIR.mkdir(parents=True, exist_ok=True)
        cfg = {
            "save_dir": str(DEFAULT_SAVE_DIR),
            "active_file": "Principal.wboard",
            "open_tabs": [],
            "connected_groups": [],
            "last_in_board": False,
            "welcome_created": False,
            "color_prefs": {},
        }
        if CONFIG_PATH.exists():
            try:
                raw = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
                if isinstance(raw, dict):
                    if raw.get("save_dir"):
                        cfg["save_dir"] = str(raw["save_dir"])
                    if raw.get("active_file"):
                        cfg["active_file"] = str(raw["active_file"])
                    if isinstance(raw.get("open_tabs"), list):
                        tabs: list[str] = []
                        seen: set[str] = set()
                        for t in raw["open_tabs"]:
                            if not isinstance(t, str) or not t.strip():
                                continue
                            bn = Path(t.strip()).name
                            if bn and bn not in seen:
                                seen.add(bn)
                                tabs.append(bn)
                        cfg["open_tabs"] = tabs
                    if isinstance(raw.get("connected_groups"), list):
                        groups: list[list[str]] = []
                        used_g: set[str] = set()
                        for g in raw["connected_groups"]:
                            if not isinstance(g, list):
                                continue
                            sub: list[str] = []
                            for t in g:
                                if not isinstance(t, str) or not t.strip():
                                    continue
                                bn = Path(t.strip()).name
                                if bn and bn not in used_g:
                                    used_g.add(bn)
                                    sub.append(bn)
                            if len(sub) >= 2:
                                groups.append(sub)
                        cfg["connected_groups"] = groups
                    elif len(cfg["open_tabs"]) >= 2:
                        cfg["connected_groups"] = [list(cfg["open_tabs"])]
                    if "last_in_board" in raw:
                        cfg["last_in_board"] = bool(raw.get("last_in_board"))
                    if "welcome_created" in raw:
                        cfg["welcome_created"] = bool(raw.get("welcome_created"))
                    if "hidePopoutNotice" in raw:
                        cfg["hidePopoutNotice"] = bool(raw.get("hidePopoutNotice"))
                    if isinstance(raw.get("color_prefs"), dict):
                        cfg["color_prefs"] = raw["color_prefs"]
                    if isinstance(raw.get("external_map"), dict):
                        cfg["external_map"] = {str(k): str(v) for k, v in raw["external_map"].items()}
            except Exception as e:
                logger.error("Failed reading config.json: %s", e)
        save_dir = Path(cfg["save_dir"])
        if not save_dir.exists() and "\\Whiteboard\\" in str(save_dir):
            migrated = Path(str(save_dir).replace("\\Whiteboard\\", "\\WarriorBoard\\"))
            cfg["save_dir"] = str(migrated)
            save_dir = migrated
        try:
            save_dir.mkdir(parents=True, exist_ok=True)
        except Exception:
            cfg["save_dir"] = str(DEFAULT_SAVE_DIR)
            DEFAULT_SAVE_DIR.mkdir(parents=True, exist_ok=True)
        self._save_config(cfg)
        return cfg

    def _save_config(self, cfg: dict | None = None) -> None:
        if cfg is not None:
            self._config = cfg
        if getattr(self, "_popout", False):
            return
        try:
            tmp = CONFIG_PATH.with_suffix(".json.tmp")
            tmp.write_text(json.dumps(self._config, indent=2, ensure_ascii=False), encoding="utf-8")
            os.replace(tmp, CONFIG_PATH)
        except Exception:
            pass

    def _get_save_dir(self) -> Path:
        p = Path(self._config.get("save_dir") or str(DEFAULT_SAVE_DIR))
        try:
            p.mkdir(parents=True, exist_ok=True)
        except Exception:
            p = DEFAULT_SAVE_DIR
            p.mkdir(parents=True, exist_ok=True)
            self._config["save_dir"] = str(p)
            self._save_config()
        return p

    def _list_wb_files(self, folder: Path) -> list[dict]:
        items = []
        try:
            for f in folder.glob("*.wboard"):
                if f.resolve() == CONFIG_PATH.resolve():
                    continue
                if not f.is_file():
                    continue
                stat = f.stat()
                items.append(
                    {
                        "name": f.name,
                        "stem": f.stem,
                        "mtime": stat.st_mtime,
                        "size": stat.st_size,
                        "thumb": self._read_thumb_data_url(folder, f.name),
                    }
                )
        except Exception:
            pass
        items.sort(key=lambda x: (-x["mtime"], x["stem"].lower()))
        return items

    def _write_json_atomic(self, target: Path, content_str: str) -> None:
        target.parent.mkdir(parents=True, exist_ok=True)
        tmp = target.with_suffix(target.suffix + ".tmp")
        tmp.write_text(content_str, encoding="utf-8")
        os.replace(tmp, target)

    def _write_board(self, target: Path, data, backup: bool = True) -> None:
        """Salva quadro em .wboard, fazendo snapshot rotativo do estado anterior."""
        if backup:
            make_backup(target.parent, target)
        write_board_file(target, data)

    def _remap_config_names(self, mapping: dict) -> None:
        if not mapping:
            return
        c = self._config
        if c.get("active_file") in mapping:
            c["active_file"] = mapping[c["active_file"]]
        c["open_tabs"] = [mapping.get(t, t) for t in (c.get("open_tabs") or [])]
        new_groups = []
        for g in c.get("connected_groups") or []:
            if isinstance(g, list):
                ng = []
                for fn in g:
                    mfn = mapping.get(fn, fn)
                    if mfn not in ng:
                        ng.append(mfn)
                if len(ng) >= 2:
                    new_groups.append(ng)
        c["connected_groups"] = new_groups
        self._save_config()

    def _migrate_legacy_folder(self, folder: Path) -> dict:
        """Converte quadros .json antigos da pasta para .wboard (original vai para .backups/<quadro>/)."""
        mapping: dict = {}
        try:
            for f in list(folder.glob("*.json")):
                try:
                    if not f.is_file() or f.resolve() == CONFIG_PATH.resolve():
                        continue
                    data = json.loads(f.read_text(encoding="utf-8"))
                    if not looks_like_board(data):
                        continue
                    new = folder / (f.stem + WBOARD_EXT)
                    idx = 2
                    while new.exists():
                        new = folder / f"{f.stem} ({idx}){WBOARD_EXT}"
                        idx += 1
                    write_board_file(new, data)
                    check = read_board_file(new)
                    if not looks_like_board(check):
                        new.unlink()
                        continue
                    bdir = folder / ".backups" / new.stem
                    bdir.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(f, bdir / "original-legado.json")
                    old_thumb = self._thumb_path(folder, f.name)
                    if old_thumb.exists():
                        try:
                            os.replace(old_thumb, self._thumb_path(folder, new.name))
                        except Exception:
                            pass
                    f.unlink()
                    mapping[f.name] = new.name
                except Exception:
                    logger.exception("migrate failed for %s", f)
        except Exception:
            logger.exception("migrate scan failed")
        if mapping:
            self._remap_config_names(mapping)
            logger.info("Migrated %d legacy boards to .wboard", len(mapping))
        try:
            bk_root = folder / ".backups"
            if bk_root.is_dir():
                for sub in bk_root.iterdir():
                    if sub.is_dir():
                        snaps = sorted(sub.glob("*.wboard"), key=lambda q: q.stat().st_mtime)
                        for old in snaps[:-BACKUP_KEEP]:
                            try:
                                old.unlink()
                            except Exception:
                                pass
        except Exception:
            logger.warning("backup prune failed")
        return mapping

    def _open_startup_path(self) -> None:
        """Abre .wboard/.json passado em sys.argv (duplo clique no Explorer)."""
        cand = None
        for a in sys.argv[1:]:
            if a.startswith("--"):
                continue
            q = Path(a)
            if q.suffix.lower() in (".wboard", ".json"):
                try:
                    if q.is_file():
                        cand = q.resolve()
                        break
                except Exception:
                    pass
        if cand is None:
            return
        folder = self._get_save_dir()
        if cand.parent == folder.resolve() and cand.suffix.lower() == WBOARD_EXT:
            name = cand.name
        else:
            data = read_board_file(cand)
            if not looks_like_board(data):
                return
            emap = self._config.get("external_map") or {}
            key = str(cand).lower()
            name = emap.get(key)
            if not name or not (folder / name).exists():
                base = sanitize_filename(cand.stem)
                stem = Path(base).stem
                name = base
                idx = 2
                while (folder / name).exists():
                    name = f"{stem} ({idx}){WBOARD_EXT}"
                    idx += 1
                write_board_file(folder / name, data)
                emap[key] = name
                self._config["external_map"] = emap
        grp = self._find_group_for(name)
        self._config["active_file"] = name
        self._config["open_tabs"] = list(grp) if grp else [name]
        self._config["last_in_board"] = True
        self._is_dashboard = False
        self._save_config()

    # ---- associação de arquivo .wboard (HKCU, sem admin)
    def _assoc_command(self) -> str:
        return f'"{sys.executable}" "%1"'

    def _assoc_status(self) -> dict:
        info = {"supported": IS_FROZEN and sys.platform == "win32", "registered": False}
        if not info["supported"]:
            return info
        try:
            import winreg
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Classes\WarriorBoard.Board\shell\open\command") as k:
                val, _ = winreg.QueryValueEx(k, "")
            info["registered"] = (val == self._assoc_command())
        except Exception:
            pass
        return info

    def _assoc_register(self) -> None:
        import winreg
        base = r"Software\Classes"

        def setv(path, value, name=""):
            with winreg.CreateKey(winreg.HKEY_CURRENT_USER, path) as k:
                winreg.SetValueEx(k, name, 0, winreg.REG_SZ, value)

        setv(base + r"\.wboard", "WarriorBoard.Board")
        setv(base + r"\.wboard", "application/x-warriorboard", "Content Type")
        setv(base + r"\WarriorBoard.Board", "Quadro WarriorBoard")
        setv(base + r"\WarriorBoard.Board\DefaultIcon", f'"{sys.executable}",0')
        setv(base + r"\WarriorBoard.Board\shell\open\command", self._assoc_command())
        try:
            ctypes.windll.shell32.SHChangeNotify(0x08000000, 0, None, None)
        except Exception:
            pass

    def _assoc_unregister(self) -> None:
        import winreg
        base = r"Software\Classes"
        for sub in (r"\WarriorBoard.Board\shell\open\command", r"\WarriorBoard.Board\shell\open",
                    r"\WarriorBoard.Board\shell", r"\WarriorBoard.Board\DefaultIcon",
                    r"\WarriorBoard.Board", r"\.wboard"):
            try:
                winreg.DeleteKey(winreg.HKEY_CURRENT_USER, base + sub)
            except Exception:
                pass
        try:
            ctypes.windll.shell32.SHChangeNotify(0x08000000, 0, None, None)
        except Exception:
            pass

    def _update_window_title(self, filename: str = "") -> None:
        if not self._window:
            return
        if self._is_dashboard:
            title = f"{APP_TITLE} — Home"
        else:
            stem = Path(filename or self._config.get("active_file") or "").stem
            title = f"{APP_TITLE} — {stem}" if stem else APP_TITLE
        try:
            self._window.set_title(title)
        except Exception:
            pass

    def set_dashboard_mode(self, is_dashboard: bool) -> dict:
        with self._lock:
            self._is_dashboard = bool(is_dashboard)
            self._config["last_in_board"] = not self._is_dashboard
            self._save_config()
            self._update_window_title(self._config.get("active_file") or "")
            self._notify_titlebar()
            return {"ok": True, "is_dashboard": self._is_dashboard}

    def get_state(self) -> dict:
        with self._lock:
            folder = self._get_save_dir()
            files = self._list_wb_files(folder)
            names = [f["name"] for f in files]
            prev_tabs = list(self._config.get("open_tabs") or [])
            prev_groups = [list(g) for g in (self._config.get("connected_groups") or [])]
            open_tabs = self._prune_open_tabs(folder, files)
            changed = (open_tabs != prev_tabs) or (self._config.get("connected_groups") != prev_groups)

            cur_active = self._config.get("active_file") or ""
            if cur_active in names:
                active = cur_active
            elif open_tabs:
                active = open_tabs[0]
            elif files:
                active = files[0]["name"]
            else:
                active = ""

            if active != cur_active:
                self._config["active_file"] = active
                changed = True

            if active:
                grp = self._find_group_for(active)
                desired_tabs = list(grp) if grp else [active]
                if open_tabs != desired_tabs:
                    open_tabs = desired_tabs
                    self._config["open_tabs"] = open_tabs
                    changed = True

            if self._config.get("last_in_board") and not open_tabs:
                self._config["last_in_board"] = False
                changed = True

            if files and not self._config.get("welcome_created"):
                self._config["welcome_created"] = True
                changed = True

            needs_welcome = (len(files) == 0) and (not bool(self._config.get("welcome_created", False)))

            if changed:
                self._save_config()

            self._update_window_title(active)
            self._notify_titlebar()
            return {
                "ok": True,
                "is_desktop": True,
                "is_dashboard": self._is_dashboard,
                "save_dir": str(folder),
                "active_file": active,
                "open_tabs": open_tabs,
                "connected_files": self._connected_files_list(),
                "last_in_board": bool(self._config.get("last_in_board", False)),
                "needs_welcome_board": needs_welcome,
                "color_prefs": self._config.get("color_prefs") or {},
                "files": files,
            }

    def save_color_prefs(self, prefs: dict) -> dict:
        with self._lock:
            if isinstance(prefs, dict):
                self._config["color_prefs"] = prefs
                self._save_config()
            return {"ok": True}

    def save_file(self, filename: str, json_str: str, thumb_data_url: str = "") -> dict:
        with self._lock:
            folder = self._get_save_dir()
            safe_name = sanitize_filename(filename or self._config.get("active_file") or "Principal")
            try:
                self._write_board(folder / safe_name, json_str)
                if thumb_data_url:
                    self._write_thumb_data_url(folder, safe_name, thumb_data_url)
                self._config["active_file"] = safe_name
                self._save_config()
                self._update_window_title(safe_name)
                return {
                    "ok": True,
                    "active_file": safe_name,
                    "open_tabs": list(self._config.get("open_tabs") or []),
                    "connected_files": self._connected_files_list(),
                    "save_dir": str(folder),
                    "files": self._list_wb_files(folder),
                }
            except Exception as e:
                logger.exception("save_file failed for %s", safe_name)
                return {"ok": False, "error": str(e)}

    def save_thumbnail(self, filename: str, thumb_data_url: str) -> dict:
        with self._lock:
            folder = self._get_save_dir()
            target = (folder / Path(filename).name).resolve()
            if target.parent != folder.resolve() or not target.exists():
                return {"ok": False}
            self._write_thumb_data_url(folder, target.name, thumb_data_url)
            return {"ok": True}

    def load_file(self, filename: str) -> dict:
        with self._lock:
            folder = self._get_save_dir()
            target = (folder / Path(filename).name).resolve()
            if target.parent != folder.resolve() or not target.exists():
                return {"ok": False, "error": "Board file not found."}
            try:
                data = read_board_file(target)
                files = self._list_wb_files(folder)
                valid = {f["name"] for f in files}
                self._prune_connected_groups(valid)
                grp = self._find_group_for(target.name)
                open_tabs = list(grp) if grp else [target.name]
                self._config["open_tabs"] = open_tabs
                self._is_dashboard = False
                self._config["last_in_board"] = True
                self._config["active_file"] = target.name
                self._save_config()
                self._update_window_title(target.name)
                self._notify_titlebar()
                return {
                    "ok": True,
                    "active_file": target.name,
                    "open_tabs": list(open_tabs),
                    "connected_files": self._connected_files_list(),
                    "save_dir": str(folder),
                    "files": files,
                    "data": data,
                }
            except Exception as e:
                logger.exception("load_file failed for %s", target.name)
                return {"ok": False, "error": f"Error reading JSON: {e}"}

    def connect_tab(self, filename: str, activate: bool = True) -> dict:
        with self._lock:
            folder = self._get_save_dir()
            target = (folder / Path(filename).name).resolve()
            if target.parent != folder.resolve() or not target.exists():
                return {"ok": False, "error": "Board file not found."}
            try:
                data = read_board_file(target) if activate else None
            except Exception as e:
                logger.exception("connect_tab read failed for %s", target.name)
                return {"ok": False, "error": f"Error reading JSON: {e}"}

            files = self._list_wb_files(folder)
            valid = {f["name"] for f in files}
            groups = self._prune_connected_groups(valid)
            cur_active = self._config.get("active_file") or ""
            base_tabs = list(self._find_group_for(cur_active) or ([cur_active] if cur_active in valid else []))
            target_grp = list(self._find_group_for(target.name) or [target.name])

            merged: list[str] = []
            for fn in base_tabs + target_grp:
                if fn in valid and fn not in merged:
                    merged.append(fn)

            other_groups = [g for g in groups if not any(fn in merged for fn in g)]
            if len(merged) >= 2:
                other_groups.append(merged)
            self._config["connected_groups"] = other_groups
            self._config["open_tabs"] = merged if merged else [target.name]

            if activate:
                self._is_dashboard = False
                self._config["last_in_board"] = True
                self._config["active_file"] = target.name
                self._update_window_title(target.name)

            self._save_config()
            self._notify_titlebar()
            resp = {
                "ok": True,
                "active_file": self._config.get("active_file") or "",
                "open_tabs": list(self._config.get("open_tabs") or []),
                "connected_files": self._connected_files_list(),
                "save_dir": str(folder),
                "files": files,
            }
            if activate:
                resp["data"] = data
            return resp

    def disconnect_tab(self, filename: str) -> dict:
        with self._lock:
            folder = self._get_save_dir()
            files = self._list_wb_files(folder)
            valid = {f["name"] for f in files}
            groups = self._prune_connected_groups(valid)
            open_tabs = self._prune_open_tabs(folder, files)
            target_name = Path(filename).name

            in_group = any(target_name in g for g in groups)
            in_tabs = target_name in open_tabs
            if not in_group and not in_tabs:
                return {"ok": False, "error": "Tab is not connected."}
            if not in_group and len(open_tabs) <= 1:
                return {"ok": False, "reason": "last_tab", "open_tabs": list(open_tabs), "connected_files": self._connected_files_list()}

            # Remove permanentemente do grupo conectado no config.json
            updated_groups: list[list[str]] = []
            for g in groups:
                ng = [t for t in g if t != target_name]
                if len(ng) >= 2:
                    updated_groups.append(ng)
            self._config["connected_groups"] = updated_groups

            if not self._is_dashboard and in_tabs and len(open_tabs) > 1:
                idx = open_tabs.index(target_name)
                new_tabs = [t for t in open_tabs if t != target_name]
                self._config["open_tabs"] = new_tabs

                if self._config.get("active_file") == target_name:
                    next_file = new_tabs[min(idx, len(new_tabs) - 1)]
                    try:
                        data = read_board_file(folder / next_file)
                    except Exception as e:
                        logger.exception("disconnect_tab switch read failed for %s", next_file)
                        return {"ok": False, "error": f"Error reading JSON: {e}"}
                    self._config["active_file"] = next_file
                    self._is_dashboard = False
                    self._config["last_in_board"] = True
                    self._save_config()
                    self._update_window_title(next_file)
                    self._notify_titlebar()
                    return {
                        "ok": True,
                        "switched": True,
                        "active_file": next_file,
                        "open_tabs": list(new_tabs),
                        "connected_files": self._connected_files_list(),
                        "save_dir": str(folder),
                        "files": files,
                        "data": data,
                    }
            else:
                cur_act = self._config.get("active_file") or ""
                if cur_act and cur_act != target_name and cur_act in valid:
                    rem_grp = self._find_group_for(cur_act)
                    self._config["open_tabs"] = list(rem_grp) if rem_grp else [cur_act]
                elif target_name in valid and cur_act == target_name:
                    self._config["open_tabs"] = [target_name]
                else:
                    self._config["open_tabs"] = [t for t in open_tabs if t != target_name]

            self._save_config()
            self._notify_titlebar()
            return {
                "ok": True,
                "switched": False,
                "active_file": self._config.get("active_file") or "",
                "open_tabs": list(self._config.get("open_tabs") or []),
                "connected_files": self._connected_files_list(),
                "save_dir": str(folder),
                "files": files,
            }

    def seed_welcome_board(self, name: str, initial_json_str: str, thumb_data_url: str = "") -> dict:
        with self._lock:
            folder = self._get_save_dir()
            existing = self._list_wb_files(folder)
            self._config["welcome_created"] = True
            if existing:
                self._save_config()
                return {
                    "ok": True,
                    "active_file": self._config.get("active_file") or existing[0]["name"],
                    "files": existing,
                }
            candidate = sanitize_filename(name or "Bem-vindo ao WarriorBoard")
            try:
                parsed = json.loads(initial_json_str) if initial_json_str else make_blank_board_data("Quadro 1")
                self._write_board(folder / candidate, parsed, backup=False)
                if thumb_data_url:
                    self._write_thumb_data_url(folder, candidate, thumb_data_url)
                files = self._list_wb_files(folder)
                self._config["active_file"] = candidate
                self._config["open_tabs"] = [candidate]
                self._save_config()
                self._notify_titlebar()
                return {
                    "ok": True,
                    "active_file": candidate,
                    "open_tabs": [candidate],
                    "files": files,
                }
            except Exception as e:
                logger.exception("seed_welcome_board failed")
                self._save_config()
                return {"ok": False, "error": str(e)}

    def list_custom_templates(self) -> dict:
        with self._lock:
            items = []
            try:
                TEMPLATES_DIR.mkdir(parents=True, exist_ok=True)
                for f in TEMPLATES_DIR.glob("*.json"):
                    if not f.is_file():
                        continue
                    st = f.stat()
                    items.append(
                        {
                            "filename": f.name,
                            "stem": f.stem,
                            "mtime": st.st_mtime,
                            "thumb": self._read_thumb_data_url(TEMPLATES_DIR, f.name),
                        }
                    )
            except Exception as e:
                logger.warning("list_custom_templates failed: %s", e)
            items.sort(key=lambda x: (-x["mtime"], x["stem"].lower()))
            return {"ok": True, "templates": items}

    def get_custom_template(self, filename: str) -> dict:
        with self._lock:
            try:
                TEMPLATES_DIR.mkdir(parents=True, exist_ok=True)
                target = (TEMPLATES_DIR / Path(filename).name).resolve()
                if target.parent != TEMPLATES_DIR.resolve() or not target.exists():
                    return {"ok": False, "error": "Template not found."}
                data = read_board_file(target)
                return {"ok": True, "data": data}
            except Exception as e:
                logger.exception("get_custom_template failed for %s", filename)
                return {"ok": False, "error": str(e)}

    def save_custom_template(self, name: str, json_str: str, thumb_data_url: str = "") -> dict:
        with self._lock:
            try:
                TEMPLATES_DIR.mkdir(parents=True, exist_ok=True)
                base_file = sanitize_filename(name or "Template", ".json")
                stem = Path(base_file).stem
                candidate = base_file
                idx = 2
                while (TEMPLATES_DIR / candidate).exists():
                    candidate = f"{stem} ({idx}).json"
                    idx += 1
                parsed = json.loads(json_str)
                self._write_json_atomic(TEMPLATES_DIR / candidate, json.dumps(parsed, indent=2, ensure_ascii=False))
                if thumb_data_url:
                    self._write_thumb_data_url(TEMPLATES_DIR, candidate, thumb_data_url)
                return {"ok": True, "filename": candidate, "stem": Path(candidate).stem}
            except Exception as e:
                logger.exception("save_custom_template failed")
                return {"ok": False, "error": str(e)}

    def delete_custom_template(self, filename: str) -> dict:
        with self._lock:
            try:
                TEMPLATES_DIR.mkdir(parents=True, exist_ok=True)
                target = (TEMPLATES_DIR / Path(filename).name).resolve()
                if target.parent != TEMPLATES_DIR.resolve() or not target.exists():
                    return {"ok": False, "error": "Template not found."}
                target.unlink()
                tpath = self._thumb_path(TEMPLATES_DIR, target.name)
                if tpath.exists():
                    try:
                        tpath.unlink()
                    except Exception:
                        pass
                return {"ok": True}
            except Exception as e:
                logger.exception("delete_custom_template failed for %s", filename)
                return {"ok": False, "error": str(e)}

    def create_file(self, name: str, connect_to_active: bool = False, initial_json_str: str = "", thumb_data_url: str = "") -> dict:
        with self._lock:
            folder = self._get_save_dir()
            base_file = sanitize_filename(name)
            stem = Path(base_file).stem
            candidate = base_file
            idx = 2
            while (folder / candidate).exists():
                candidate = f"{stem} ({idx}){WBOARD_EXT}"
                idx += 1

            cprefs = self._config.get("color_prefs") or {}
            def_bg_mode = cprefs.get("defaultBoardBgMode", "dots") if isinstance(cprefs, dict) else "dots"
            def_bg_col = cprefs.get("defaultBoardBgColor", "#000000") if isinstance(cprefs, dict) else "#000000"
            data = None
            if initial_json_str and isinstance(initial_json_str, str):
                try:
                    parsed_init = json.loads(initial_json_str)
                    if isinstance(parsed_init, dict) and isinstance(parsed_init.get("boards"), list) and parsed_init["boards"]:
                        data = parsed_init
                except Exception:
                    data = None
            if data is None:
                data = make_blank_board_data("Quadro 1", def_bg_mode, def_bg_col)
            try:
                self._write_board(folder / candidate, data, backup=False)
                if thumb_data_url:
                    self._write_thumb_data_url(folder, candidate, thumb_data_url)
                self._config["welcome_created"] = True
                files = self._list_wb_files(folder)
                valid = {f["name"] for f in files}
                groups = self._prune_connected_groups(valid)
                cur_active = self._config.get("active_file") or ""
                if connect_to_active and cur_active and cur_active in valid and cur_active != candidate:
                    base_tabs = list(self._find_group_for(cur_active) or [cur_active])
                    if candidate not in base_tabs:
                        base_tabs.append(candidate)
                    other_groups = [g for g in groups if not any(fn in base_tabs for fn in g)]
                    if len(base_tabs) >= 2:
                        other_groups.append(base_tabs)
                    self._config["connected_groups"] = other_groups
                    open_tabs = base_tabs
                else:
                    open_tabs = [candidate]
                self._config["open_tabs"] = open_tabs
                self._is_dashboard = False
                self._config["last_in_board"] = True
                self._config["active_file"] = candidate
                self._save_config()
                self._update_window_title(candidate)
                self._notify_titlebar()
                return {
                    "ok": True,
                    "active_file": candidate,
                    "open_tabs": list(open_tabs),
                    "connected_files": self._connected_files_list(),
                    "save_dir": str(folder),
                    "files": files,
                    "data": data,
                }
            except Exception as e:
                logger.exception("create_file failed for %s", candidate)
                return {"ok": False, "error": str(e)}

    def duplicate_file(self, filename: str) -> dict:
        with self._lock:
            folder = self._get_save_dir()
            src = (folder / Path(filename).name).resolve()
            if src.parent != folder.resolve() or not src.exists():
                return {"ok": False, "error": "Board file not found."}
            stem = src.stem
            candidate = sanitize_filename(f"{stem} (Copy)")
            idx = 2
            while (folder / candidate).exists():
                candidate = sanitize_filename(f"{stem} (Copy {idx})")
                idx += 1
            try:
                shutil.copyfile(src, folder / candidate)
                old_thumb = self._thumb_path(folder, src.name)
                if old_thumb.exists() and old_thumb.is_file():
                    try:
                        THUMBS_DIR.mkdir(parents=True, exist_ok=True)
                        new_thumb = self._thumb_path(folder, candidate)
                        tmp = new_thumb.with_suffix(".jpg.tmp")
                        tmp.write_bytes(old_thumb.read_bytes())
                        os.replace(tmp, new_thumb)
                    except Exception:
                        pass
                files = self._list_wb_files(folder)
                return {
                    "ok": True,
                    "new_file": candidate,
                    "active_file": self._config.get("active_file") or "",
                    "open_tabs": list(self._config.get("open_tabs") or []),
                    "save_dir": str(folder),
                    "files": files,
                }
            except Exception as e:
                return {"ok": False, "error": str(e)}

    def rename_file(self, old_filename: str, new_name: str) -> dict:
        with self._lock:
            folder = self._get_save_dir()
            src = (folder / Path(old_filename).name).resolve()
            if src.parent != folder.resolve() or not src.exists():
                return {"ok": False, "error": "Original board not found."}
            new_filename = sanitize_filename(new_name)
            dst = (folder / new_filename).resolve()
            if dst != src and dst.exists():
                return {"ok": False, "error": f'A board named "{Path(new_filename).stem}" already exists.'}
            try:
                if dst != src:
                    old_thumb = self._thumb_path(folder, src.name)
                    new_thumb = self._thumb_path(folder, dst.name)
                    os.replace(src, dst)
                    self._move_backups(folder, src, dst)
                    if old_thumb.exists():
                        try:
                            THUMBS_DIR.mkdir(parents=True, exist_ok=True)
                            os.replace(old_thumb, new_thumb)
                        except Exception:
                            pass
                changed = False
                groups = self._config.get("connected_groups") or []
                new_groups: list[list[str]] = []
                for g in groups:
                    if not isinstance(g, list):
                        continue
                    ng: list[str] = []
                    for fn in g:
                        mapped = dst.name if fn == src.name else fn
                        if mapped not in ng:
                            ng.append(mapped)
                    if len(ng) >= 2:
                        new_groups.append(ng)
                if new_groups != groups:
                    self._config["connected_groups"] = new_groups
                    changed = True
                open_tabs = list(self._config.get("open_tabs") or [])
                if src.name in open_tabs:
                    open_tabs = [dst.name if t == src.name else t for t in open_tabs]
                    # Deduplicate while preserving order
                    dedup: list[str] = []
                    seen: set[str] = set()
                    for t in open_tabs:
                        if t not in seen:
                            seen.add(t)
                            dedup.append(t)
                    self._config["open_tabs"] = dedup
                    changed = True
                if self._config.get("active_file") == src.name:
                    self._config["active_file"] = dst.name
                    changed = True
                if changed:
                    self._save_config()
                self._update_window_title(self._config.get("active_file") or "")
                self._notify_titlebar()
                return {
                    "ok": True,
                    "active_file": self._config.get("active_file"),
                    "open_tabs": list(self._config.get("open_tabs") or []),
                    "connected_files": self._connected_files_list(),
                    "save_dir": str(folder),
                    "files": self._list_wb_files(folder),
                }
            except Exception as e:
                logger.exception("rename_file failed for %s", old_filename)
                return {"ok": False, "error": str(e)}

    def delete_file(self, filename: str) -> dict:
        with self._lock:
            folder = self._get_save_dir()
            target = (folder / Path(filename).name).resolve()
            if target.parent != folder.resolve() or not target.exists():
                return {"ok": False, "error": "Board file not found."}
            was_active = self._config.get("active_file") == target.name
            open_tabs = list(self._config.get("open_tabs") or [])
            deleted_idx = open_tabs.index(target.name) if target.name in open_tabs else 0
            try:
                make_backup(folder, target, "excluido", force=True)
                target.unlink()
                tpath = self._thumb_path(folder, target.name)
                if tpath.exists():
                    try:
                        tpath.unlink()
                    except Exception:
                        pass
            except Exception as e:
                return {"ok": False, "error": str(e)}

            files = self._list_wb_files(folder)
            open_tabs = [t for t in open_tabs if t != target.name]
            self._config["open_tabs"] = open_tabs
            open_tabs = self._prune_open_tabs(folder, files)
            self._config["open_tabs"] = open_tabs

            switched_data = None
            if not files:
                self._config["active_file"] = ""
                if not self._is_dashboard:
                    self._is_dashboard = True
                    self._config["last_in_board"] = False
            elif was_active:
                if open_tabs:
                    next_file = open_tabs[min(deleted_idx, len(open_tabs) - 1)]
                else:
                    next_file = files[0]["name"]
                    if not self._is_dashboard:
                        self._is_dashboard = True
                        self._config["last_in_board"] = False
                self._config["active_file"] = next_file
                if not self._is_dashboard:
                    try:
                        switched_data = read_board_file(folder / next_file)
                    except Exception:
                        switched_data = make_blank_board_data("Quadro 1")

            self._save_config()
            self._update_window_title(self._config.get("active_file") or "")
            self._notify_titlebar()
            return {
                "ok": True,
                "is_dashboard": self._is_dashboard,
                "active_file": self._config.get("active_file"),
                "open_tabs": list(self._config.get("open_tabs") or []),
                "connected_files": self._connected_files_list(),
                "save_dir": str(folder),
                "files": files,
                "data": switched_data,
            }

    def choose_folder(self, current_json_str: str = "") -> dict:
        if not self._window:
            return {"ok": False, "error": "Window unavailable."}
        folder_dlg = getattr(getattr(webview, "FileDialog", None), "FOLDER", getattr(webview, "FOLDER_DIALOG", 20))
        cur_dir = str(self._get_save_dir())
        res = self._window.create_file_dialog(folder_dlg, directory=cur_dir)
        if not res:
            return {"ok": False, "cancelled": True}
        picked = res[0] if isinstance(res, (list, tuple)) else str(res)
        if not picked:
            return {"ok": False, "cancelled": True}

        with self._lock:
            new_folder = Path(picked)
            try:
                new_folder.mkdir(parents=True, exist_ok=True)
            except Exception as e:
                return {"ok": False, "error": f"Could not access folder: {e}"}

            self._config["save_dir"] = str(new_folder)
            self._migrate_legacy_folder(new_folder)
            files = self._list_wb_files(new_folder)
            loaded_data = None

            if files:
                active = files[0]["name"]
                self._config["active_file"] = active
                self._config["open_tabs"] = [active] if not self._is_dashboard else []
                if not self._is_dashboard:
                    try:
                        loaded_data = read_board_file(new_folder / active)
                    except Exception:
                        loaded_data = None
            elif current_json_str:
                active = sanitize_filename(self._config.get("active_file") or "Principal.wboard")
                self._write_board(new_folder / active, current_json_str, backup=False)
                self._config["active_file"] = active
                self._config["open_tabs"] = [active] if not self._is_dashboard else []
                files = self._list_wb_files(new_folder)
                if not self._is_dashboard:
                    try:
                        loaded_data = json.loads(current_json_str)
                    except Exception:
                        loaded_data = None
            else:
                active = ""
                self._config["active_file"] = ""
                self._config["open_tabs"] = []

            self._config["connected_groups"] = []
            if self._is_dashboard:
                self._config["last_in_board"] = False

            self._save_config()
            self._update_window_title(active)
            self._notify_titlebar()
            return {
                "ok": True,
                "save_dir": str(new_folder),
                "active_file": active,
                "open_tabs": list(self._config.get("open_tabs") or []),
                "connected_files": self._connected_files_list(),
                "files": files,
                "data": loaded_data,
            }

    def import_json_dialog(self) -> dict:
        if not self._window:
            return {"ok": False, "error": "Window unavailable."}
        open_dlg = getattr(getattr(webview, "FileDialog", None), "OPEN", getattr(webview, "OPEN_DIALOG", 10))
        res = self._window.create_file_dialog(
            open_dlg,
            directory=str(self._get_save_dir()),
            file_types=("WarriorBoard (*.wboard;*.json)",),
        )
        if not res:
            return {"ok": False, "cancelled": True}
        in_path = Path(res[0] if isinstance(res, (list, tuple)) else str(res))
        try:
            parsed = read_board_file(in_path)
        except Exception as e:
            return {"ok": False, "error": f"Error reading board: {e}"}

        if not isinstance(parsed, dict) or not (
            isinstance(parsed.get("boards"), list) or isinstance(parsed.get("objs"), list)
        ):
            return {"ok": False, "error": "This JSON file is not a valid WarriorBoard board."}

        with self._lock:
            folder = self._get_save_dir()
            if in_path.resolve().parent == folder.resolve():
                return {
                    "ok": True,
                    "imported_file": in_path.name,
                    "already_in_folder": True,
                    "save_dir": str(folder),
                    "files": self._list_wb_files(folder),
                }
            base_file = sanitize_filename(in_path.stem)
            stem = Path(base_file).stem
            candidate = base_file
            idx = 2
            while (folder / candidate).exists():
                candidate = f"{stem} ({idx}){WBOARD_EXT}"
                idx += 1
            try:
                self._write_board(folder / candidate, parsed, backup=False)
                return {
                    "ok": True,
                    "imported_file": candidate,
                    "already_in_folder": False,
                    "save_dir": str(folder),
                    "files": self._list_wb_files(folder),
                }
            except Exception as e:
                return {"ok": False, "error": str(e)}

    def _move_backups(self, folder: Path, src: Path, dst: Path) -> None:
        try:
            a = folder / ".backups" / src.stem
            b = folder / ".backups" / dst.stem
            if a.is_dir() and not b.exists():
                os.replace(a, b)
        except Exception:
            pass

    def list_backups(self, filename: str) -> dict:
        with self._lock:
            folder = self._get_save_dir()
            stem = Path(Path(filename).name).stem
            d = folder / ".backups" / stem
            items = []
            try:
                if d.is_dir():
                    for q in list(d.glob("*.wboard")) + list(d.glob("*.json")):
                        st = q.stat()
                        tag = ""
                        if q.suffix.lower() == ".json":
                            tag = "legado"
                        else:
                            m = re.match(r"^\d{8}-\d{6}-(.+)\.wboard$", q.name)
                            if m:
                                tag = m.group(1)
                        items.append({"name": q.name, "mtime": st.st_mtime, "size": st.st_size, "tag": tag})
            except Exception as e:
                return {"ok": False, "error": str(e)}
            items.sort(key=lambda x: -x["mtime"])
            return {"ok": True, "filename": Path(filename).name, "backups": items}

    def restore_backup(self, filename: str, backup_name: str) -> dict:
        with self._lock:
            folder = self._get_save_dir()
            target = (folder / Path(filename).name).resolve()
            if target.parent != folder.resolve():
                return {"ok": False, "error": "Invalid board."}
            src = folder / ".backups" / target.stem / Path(backup_name).name
            if not src.is_file():
                return {"ok": False, "error": "Backup not found."}
            try:
                data = read_board_file(src)
                if not looks_like_board(data):
                    return {"ok": False, "error": "Backup invalid."}
                make_backup(folder, target, "antes-de-restaurar", force=True)
                write_board_file(target, data)
                return {"ok": True, "active_file": target.name}
            except Exception as e:
                logger.exception("restore_backup failed")
                return {"ok": False, "error": str(e)}

    def open_backups_folder(self) -> dict:
        try:
            d = self._get_save_dir() / ".backups"
            d.mkdir(parents=True, exist_ok=True)
            _open_path(d)
            return {"ok": True}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    def get_storage_info(self) -> dict:
        st = self._assoc_status()
        return {
            "ok": True,
            "portable": IS_PORTABLE,
            "data_root": str(DATA_ROOT),
            "save_dir": str(self._get_save_dir()),
            "assoc_supported": bool(st.get("supported")),
            "assoc_registered": bool(st.get("registered")),
        }

    def set_file_association(self, enable: bool) -> dict:
        try:
            if not (IS_FROZEN and sys.platform == "win32"):
                return {"ok": False, "error": "Disponível apenas no WarriorBoard.exe."}
            if enable:
                self._assoc_register()
            else:
                self._assoc_unregister()
            return self.get_storage_info()
        except Exception as e:
            return {"ok": False, "error": str(e)}

    def _get_workspace_root(self) -> Path:
        save_dir = self._get_save_dir()
        if save_dir.name.lower() in ("quadros", "boards"):
            return save_dir.parent
        return save_dir

    def _module_dir(self, folder_name: str) -> Path:
        # Pastas separadas na raiz do WarriorBoard: "Pixel Art", "Desenhos", "Edições"
        p = self._get_workspace_root() / folder_name
        p.mkdir(parents=True, exist_ok=True)
        return p

    def _pixel_dir(self) -> Path:
        new_dir = self._module_dir("Pixel Art")
        old_dir = self._get_save_dir() / "pixelart"
        if old_dir.exists() and old_dir.resolve() != new_dir.resolve():
            try:
                for f in old_dir.glob("*.pxart"):
                    dest = new_dir / f.name
                    if not dest.exists():
                        shutil.move(str(f), str(dest))
                if not any(old_dir.iterdir()):
                    old_dir.rmdir()
            except Exception:
                pass
        return new_dir

    def _sanitize_pixel_name(self, name: str) -> str:
        stem = Path(str(name or "PixelArt")).stem.strip()
        stem = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", stem).strip(" .")
        return (stem or "PixelArt")[:80] + ".pxart"

    def _list_pixel_files(self) -> list[dict]:
        out: list[dict] = []
        pdir = self._pixel_dir()
        for f in sorted(pdir.glob("*.pxart"), key=lambda x: x.stat().st_mtime, reverse=True):
            try:
                raw = json.loads(f.read_text(encoding="utf-8"))
                out.append({
                    "name": f.name,
                    "stem": f.stem,
                    "mtime": int(f.stat().st_mtime * 1000),
                    "w": int(raw.get("w", 16)),
                    "h": int(raw.get("h", 16)),
                    "thumb": str(raw.get("thumb", ""))[:120000],
                })
            except Exception:
                continue
        return out

    def pixel_list(self) -> dict:
        with self._lock:
            return {"ok": True, "files": self._list_pixel_files()}

    def pixel_load(self, filename: str) -> dict:
        with self._lock:
            pdir = self._pixel_dir()
            target = (pdir / Path(str(filename)).name).resolve()
            if target.parent != pdir.resolve() or not target.exists():
                return {"ok": False, "error": "Arquivo Pixel Art não encontrado."}
            try:
                data = json.loads(target.read_text(encoding="utf-8"))
                return {"ok": True, "filename": target.name, "data": data}
            except Exception as e:
                return {"ok": False, "error": str(e)}

    def pixel_save(self, filename: str, json_str: str) -> dict:
        with self._lock:
            pdir = self._pixel_dir()
            safe = self._sanitize_pixel_name(filename)
            target = pdir / safe
            try:
                data = json.loads(json_str)
                if not isinstance(data, dict):
                    return {"ok": False, "error": "Dados inválidos."}
                tmp = target.with_suffix(".pxart.tmp")
                tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
                os.replace(tmp, target)
                return {"ok": True, "filename": safe, "files": self._list_pixel_files()}
            except Exception as e:
                return {"ok": False, "error": str(e)}

    def pixel_rename(self, old_filename: str, new_name: str) -> dict:
        with self._lock:
            pdir = self._pixel_dir()
            old_p = (pdir / Path(str(old_filename)).name).resolve()
            if old_p.parent != pdir.resolve() or not old_p.exists():
                return {"ok": False, "error": "Arquivo não encontrado."}
            new_safe = self._sanitize_pixel_name(new_name)
            new_p = pdir / new_safe
            if new_p != old_p and new_p.exists():
                return {"ok": False, "error": "Já existe um projeto com esse nome."}
            try:
                if new_p != old_p:
                    old_p.rename(new_p)
                return {"ok": True, "filename": new_safe, "files": self._list_pixel_files()}
            except Exception as e:
                return {"ok": False, "error": str(e)}

    def pixel_duplicate(self, filename: str) -> dict:
        with self._lock:
            pdir = self._pixel_dir()
            src = (pdir / Path(str(filename)).name).resolve()
            if src.parent != pdir.resolve() or not src.exists():
                return {"ok": False, "error": "Arquivo não encontrado."}
            base = src.stem
            idx = 1
            while True:
                cand = pdir / f"{base} ({idx}).pxart"
                if not cand.exists():
                    break
                idx += 1
            try:
                shutil.copy2(src, cand)
                return {"ok": True, "filename": cand.name, "files": self._list_pixel_files()}
            except Exception as e:
                return {"ok": False, "error": str(e)}

    def pixel_delete(self, filename: str) -> dict:
        with self._lock:
            pdir = self._pixel_dir()
            target = (pdir / Path(str(filename)).name).resolve()
            if target.parent != pdir.resolve() or not target.exists():
                return {"ok": False, "error": "Arquivo não encontrado."}
            try:
                target.unlink()
                return {"ok": True, "files": self._list_pixel_files()}
            except Exception as e:
                return {"ok": False, "error": str(e)}

    def open_folder_in_explorer(self) -> dict:
        folder = self._get_save_dir()
        try:
            _open_path(folder)
            return {"ok": True}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    def open_app_log(self) -> dict:
        try:
            if not LOG_PATH.exists():
                LOG_PATH.write_text(f"WarriorBoard v{APP_VERSION} — Log iniciado\n", encoding="utf-8")
            _open_path(LOG_PATH)
            return {"ok": True}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    def open_logs_folder(self) -> dict:
        try:
            _open_path(LOG_PATH.parent)
            return {"ok": True}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    def _export_json_dialog(self, content: str, suggested_name: str, file_type_label: str) -> dict:
        if not self._window:
            return {"ok": False, "error": "Janela indisponível."}
        save_dlg = getattr(getattr(webview, "FileDialog", None), "SAVE", getattr(webview, "SAVE_DIALOG", 10))
        res = self._window.create_file_dialog(
            save_dlg,
            directory=str(self._get_save_dir()),
            save_filename=suggested_name,
            file_types=(file_type_label,),
        )
        if not res:
            return {"ok": False, "cancelled": True}
        out_path = Path(res[0] if isinstance(res, (list, tuple)) else str(res))
        if out_path.suffix.lower() != ".json":
            out_path = out_path.with_suffix(".json")
        try:
            self._write_json_atomic(out_path, content)
            return {"ok": True, "path": str(out_path)}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    def export_prefs_dialog(self, json_str: str) -> dict:
        return self._export_json_dialog(json_str, "warriorboard_preferencias.json", "WarriorBoard Preferences (*.json)")

    def import_prefs_dialog(self) -> dict:
        if not self._window:
            return {"ok": False, "error": "Janela indisponível."}
        open_dlg = getattr(getattr(webview, "FileDialog", None), "OPEN", getattr(webview, "OPEN_DIALOG", 10))
        res = self._window.create_file_dialog(
            open_dlg,
            directory=str(self._get_save_dir()),
            allow_multiple=False,
            file_types=("WarriorBoard Preferences (*.json)",),
        )
        if not res:
            return {"ok": False, "cancelled": True}
        src_path = Path(res[0] if isinstance(res, (list, tuple)) else str(res))
        try:
            data = json.loads(src_path.read_text(encoding="utf-8"))
            if not isinstance(data, dict):
                return {"ok": False, "error": "Arquivo de preferências inválido."}
            return {"ok": True, "prefs": data}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    def export_png_dialog(self, data_url: str, suggested_name: str = "warriorboard.png") -> dict:
        if not self._window:
            return {"ok": False, "error": "Janela indisponível."}
        save_dlg = getattr(getattr(webview, "FileDialog", None), "SAVE", getattr(webview, "SAVE_DIALOG", 10))
        res = self._window.create_file_dialog(
            save_dlg,
            directory=str(self._get_save_dir()),
            save_filename=suggested_name,
            file_types=("Imagem PNG (*.png)",),
        )
        if not res:
            return {"ok": False, "cancelled": True}
        out_path = Path(res[0] if isinstance(res, (list, tuple)) else str(res))
        if out_path.suffix.lower() != ".png":
            out_path = out_path.with_suffix(".png")
        try:
            b64 = data_url.split(",", 1)[1] if "," in data_url else data_url
            out_path.write_bytes(base64.b64decode(b64))
            return {"ok": True, "path": str(out_path)}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    def export_pdf_dialog(self, pdf_b64: str, suggested_name: str = "warriorboard.pdf") -> dict:
        if not self._window:
            return {"ok": False, "error": "Janela indisponível."}
        save_dlg = getattr(getattr(webview, "FileDialog", None), "SAVE", getattr(webview, "SAVE_DIALOG", 10))
        res = self._window.create_file_dialog(
            save_dlg,
            directory=str(self._get_save_dir()),
            save_filename=suggested_name,
            file_types=("Documento PDF (*.pdf)",),
        )
        if not res:
            return {"ok": False, "cancelled": True}
        out_path = Path(res[0] if isinstance(res, (list, tuple)) else str(res))
        if out_path.suffix.lower() != ".pdf":
            out_path = out_path.with_suffix(".pdf")
        try:
            b64 = pdf_b64.split(",", 1)[1] if "," in pdf_b64 else pdf_b64
            raw_pdf = base64.b64decode(b64)
            tmp = out_path.with_suffix(".pdf.tmp")
            tmp.write_bytes(raw_pdf)
            os.replace(tmp, out_path)
            return {"ok": True, "path": str(out_path)}
        except Exception as e:
            logger.exception("export_pdf_dialog failed")
            return {"ok": False, "error": str(e)}

    def export_json_copy(self, json_str: str, suggested_name: str = "warriorboard_copia.json") -> dict:
        return self._export_json_dialog(json_str, suggested_name, "WarriorBoard JSON (*.json)")

    def export_kanban_to_file(self, target_filename: str, kanban_json: str) -> dict:
        """Insere uma cópia independente de um Kanban dentro de outro arquivo .json salvo na pasta."""
        with self._lock:
            folder = self._get_save_dir()
            target = (folder / Path(target_filename).name).resolve()
            if target.parent != folder.resolve() or not target.exists():
                return {"ok": False, "error": "Arquivo de destino não encontrado."}
            try:
                data = read_board_file(target)
                kb_raw = json.loads(kanban_json)
                kb = kb_raw.get("kanban") if isinstance(kb_raw, dict) and isinstance(kb_raw.get("kanban"), dict) else kb_raw
                if not isinstance(kb, dict):
                    return {"ok": False, "error": "Dados do Kanban inválidos."}
                kb = json.loads(json.dumps(kb))
                kb["type"] = "kanban"
                kb["kbClosed"] = False
                kb["kbMinimized"] = False
                max_id = int(time.time() * 1000)
                if isinstance(data.get("boards"), list) and data["boards"]:
                    for b in data["boards"]:
                        for obj in b.get("objs") or []:
                            oid = obj.get("id")
                            if isinstance(oid, (int, float)) and oid >= max_id:
                                max_id = int(oid) + 1
                    kb["id"] = max_id + 1
                    active_id = data.get("activeBoardId")
                    target_board = next((b for b in data["boards"] if b.get("id") == active_id), data["boards"][0])
                    if not isinstance(target_board.get("objs"), list):
                        target_board["objs"] = []
                    existing = target_board["objs"]
                    while any(o.get("type") == "kanban" and abs((o.get("x") or 0) - (kb.get("x") or 0)) < 16 and abs((o.get("y") or 0) - (kb.get("y") or 0)) < 16 for o in existing):
                        kb["x"] = (kb.get("x") or 0) + 40
                        kb["y"] = (kb.get("y") or 0) + 40
                    existing.append(kb)
                    board_name = target_board.get("name", "Quadro 1")
                else:
                    if not isinstance(data.get("objs"), list):
                        data["objs"] = []
                    for obj in data["objs"]:
                        oid = obj.get("id")
                        if isinstance(oid, (int, float)) and oid >= max_id:
                            max_id = int(oid) + 1
                    kb["id"] = max_id + 1
                    data["objs"].append(kb)
                    board_name = "Quadro 1"
                self._write_board(target, data)
                return {"ok": True, "target": target.name, "board_name": board_name}
            except Exception as e:
                return {"ok": False, "error": str(e)}

    def export_kanban_dialog(self, kanban_json: str, suggested_name: str = "kanban.json") -> dict:
        return self._export_json_dialog(kanban_json, suggested_name, "WarriorBoard Kanban (*.json)")

    def import_kanban_dialog(self) -> dict:
        if not self._window:
            return {"ok": False, "error": "Janela indisponível."}
        open_dlg = getattr(getattr(webview, "FileDialog", None), "OPEN", getattr(webview, "OPEN_DIALOG", 10))
        res = self._window.create_file_dialog(
            open_dlg,
            directory=str(self._get_save_dir()),
            file_types=("WarriorBoard Kanban (*.json)",),
        )
        if not res:
            return {"ok": False, "cancelled": True}
        in_path = Path(res[0] if isinstance(res, (list, tuple)) else str(res))
        try:
            parsed = json.loads(in_path.read_text(encoding="utf-8"))
            return {"ok": True, "data": parsed, "name": in_path.name}
        except Exception as e:
            return {"ok": False, "error": f"Erro ao ler Kanban JSON: {e}"}

    def mark_internal_copy(self, token: str) -> dict:
        """Limpa prints antigos da área de transferência do Windows e grava marcador interno do WarriorBoard."""
        if sys.platform != "win32":
            return {"ok": False}
        try:
            user32 = ctypes.windll.user32
            kernel32 = ctypes.windll.kernel32
            GMEM_MOVEABLE = 0x0002
            CF_UNICODETEXT = 13

            kernel32.GlobalAlloc.argtypes = [wintypes.UINT, ctypes.c_size_t]
            kernel32.GlobalAlloc.restype = wintypes.HGLOBAL
            kernel32.GlobalLock.argtypes = [wintypes.HGLOBAL]
            kernel32.GlobalLock.restype = ctypes.c_void_p
            kernel32.GlobalUnlock.argtypes = [wintypes.HGLOBAL]
            user32.OpenClipboard.argtypes = [wintypes.HWND]
            user32.OpenClipboard.restype = wintypes.BOOL
            user32.SetClipboardData.argtypes = [wintypes.UINT, wintypes.HANDLE]
            user32.SetClipboardData.restype = wintypes.HANDLE

            text = str(token or "__WB_CLIP__")
            raw = (text + "\x00").encode("utf-16-le")
            for _ in range(5):
                if user32.OpenClipboard(None):
                    try:
                        user32.EmptyClipboard()
                        h_mem = kernel32.GlobalAlloc(GMEM_MOVEABLE, len(raw))
                        if h_mem:
                            ptr = kernel32.GlobalLock(h_mem)
                            if ptr:
                                ctypes.memmove(ptr, raw, len(raw))
                                kernel32.GlobalUnlock(h_mem)
                                user32.SetClipboardData(CF_UNICODETEXT, h_mem)
                    finally:
                        user32.CloseClipboard()
                    return {"ok": True}
                time.sleep(0.02)
            return {"ok": False}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    def open_external_url(self, url: str) -> dict:
        try:
            if url and re.match(r"^https?://", url, re.I):
                webbrowser.open(url)
                return {"ok": True}
            return {"ok": False, "error": "URL inválida"}
        except Exception as e:
            return {"ok": False, "error": str(e)}


_SUBCLASS_REFS = {}
_SUBCLASS_ID = 4201


def install_custom_titlebar(window, api=None):
    """Aplica ícone, borda escura e Title Bar customizada com degradê no estilo do escudo."""
    if sys.platform != "win32" or window is None:
        return
    try:
        from webview.platforms.winforms import BrowserView
        import clr
        clr.AddReference("System.Windows.Forms")
        clr.AddReference("System.Drawing")
        clr.AddReference("System.Reflection")
        import System.Windows.Forms as WinForms
        import System.Drawing as Drawing
        import System.Drawing.Drawing2D as Drawing2D
        import System.Drawing.Text as DrawingText
        from System import Action, Func, Type
        from System.Reflection import BindingFlags

        form = None
        for _ in range(80):
            cand = BrowserView.instances.get(window.uid)
            if cand is not None and not cand.IsDisposed and cand.IsHandleCreated:
                form = cand
                break
            time.sleep(0.05)
        if form is None:
            return

        def _setup_on_ui_thread():
            if form.IsDisposed or getattr(form, "_wb_custom_titlebar", False):
                return
            form._wb_custom_titlebar = True

            user32 = ctypes.windll.user32
            dwmapi = ctypes.windll.dwmapi
            comctl32 = ctypes.windll.comctl32

            LRESULT = ctypes.c_ssize_t
            WPARAM = ctypes.c_size_t
            LPARAM = ctypes.c_ssize_t
            UINT_PTR = ctypes.c_size_t
            DWORD_PTR = ctypes.c_size_t

            class NCCALCSIZE_PARAMS(ctypes.Structure):
                _fields_ = [
                    ("rgrc", wintypes.RECT * 3),
                    ("lppos", ctypes.c_void_p),
                ]

            class MARGINS(ctypes.Structure):
                _fields_ = [
                    ("cxLeftWidth", ctypes.c_int),
                    ("cxRightWidth", ctypes.c_int),
                    ("cyTopHeight", ctypes.c_int),
                    ("cyBottomHeight", ctypes.c_int),
                ]

            class MONITORINFO(ctypes.Structure):
                _fields_ = [
                    ("cbSize", wintypes.DWORD),
                    ("rcMonitor", wintypes.RECT),
                    ("rcWork", wintypes.RECT),
                    ("dwFlags", wintypes.DWORD),
                ]

            SUBCLASSPROC = ctypes.WINFUNCTYPE(
                LRESULT, wintypes.HWND, wintypes.UINT, WPARAM, LPARAM, UINT_PTR, DWORD_PTR
            )

            comctl32.SetWindowSubclass.argtypes = [wintypes.HWND, SUBCLASSPROC, UINT_PTR, DWORD_PTR]
            comctl32.SetWindowSubclass.restype = wintypes.BOOL
            comctl32.RemoveWindowSubclass.argtypes = [wintypes.HWND, SUBCLASSPROC, UINT_PTR]
            comctl32.RemoveWindowSubclass.restype = wintypes.BOOL
            comctl32.DefSubclassProc.argtypes = [wintypes.HWND, wintypes.UINT, WPARAM, LPARAM]
            comctl32.DefSubclassProc.restype = LRESULT

            user32.IsZoomed.argtypes = [wintypes.HWND]
            user32.IsZoomed.restype = wintypes.BOOL
            user32.MonitorFromWindow.argtypes = [wintypes.HWND, wintypes.DWORD]
            user32.MonitorFromWindow.restype = wintypes.HMONITOR
            user32.GetMonitorInfoW.argtypes = [wintypes.HMONITOR, ctypes.POINTER(MONITORINFO)]
            user32.GetMonitorInfoW.restype = wintypes.BOOL
            user32.SetPropW.argtypes = [wintypes.HWND, wintypes.LPCWSTR, wintypes.HANDLE]
            user32.SetPropW.restype = wintypes.BOOL
            user32.ReleaseCapture.argtypes = []
            user32.ReleaseCapture.restype = wintypes.BOOL
            user32.SendMessageW.argtypes = [wintypes.HWND, wintypes.UINT, WPARAM, LPARAM]
            user32.SendMessageW.restype = LRESULT
            user32.PostMessageW.argtypes = [wintypes.HWND, wintypes.UINT, WPARAM, LPARAM]
            user32.PostMessageW.restype = wintypes.BOOL
            user32.SetWindowPos.argtypes = [
                wintypes.HWND, wintypes.HWND, ctypes.c_int, ctypes.c_int,
                ctypes.c_int, ctypes.c_int, wintypes.UINT
            ]
            user32.SetWindowPos.restype = wintypes.BOOL
            user32.GetSystemMenu.argtypes = [wintypes.HWND, wintypes.BOOL]
            user32.GetSystemMenu.restype = wintypes.HMENU
            user32.EnableMenuItem.argtypes = [wintypes.HMENU, wintypes.UINT, wintypes.UINT]
            user32.EnableMenuItem.restype = wintypes.BOOL
            user32.TrackPopupMenu.argtypes = [
                wintypes.HMENU, wintypes.UINT, ctypes.c_int, ctypes.c_int,
                ctypes.c_int, wintypes.HWND, ctypes.c_void_p
            ]
            user32.TrackPopupMenu.restype = wintypes.BOOL
            user32.GetCursorPos.argtypes = [ctypes.POINTER(wintypes.POINT)]
            user32.GetCursorPos.restype = wintypes.BOOL
            dwmapi.DwmExtendFrameIntoClientArea.argtypes = [wintypes.HWND, ctypes.POINTER(MARGINS)]
            dwmapi.DwmExtendFrameIntoClientArea.restype = ctypes.c_long
            dwmapi.DwmSetWindowAttribute.argtypes = [
                wintypes.HWND, wintypes.DWORD, ctypes.c_void_p, wintypes.DWORD
            ]
            dwmapi.DwmSetWindowAttribute.restype = ctypes.c_long

            hwnd = int(form.Handle.ToInt64())

            WM_NCDESTROY = 0x0082
            WM_NCCALCSIZE = 0x0083
            WM_NCLBUTTONDOWN = 0x00A1
            WM_SYSCOMMAND = 0x0112
            WM_SETICON = 0x0080
            ICON_SMALL = 0
            ICON_BIG = 1
            IMAGE_ICON = 1
            LR_LOADFROMFILE = 0x00000010

            HTCAPTION = 2
            HTTOP = 12
            HTTOPLEFT = 13
            HTTOPRIGHT = 14

            SWP_NOSIZE = 0x0001
            SWP_NOMOVE = 0x0002
            SWP_NOZORDER = 0x0004
            SWP_NOACTIVATE = 0x0010
            SWP_FRAMECHANGED = 0x0020

            SC_SIZE = 0xF000
            SC_MOVE = 0xF010
            SC_MINIMIZE = 0xF020
            SC_MAXIMIZE = 0xF030
            SC_RESTORE = 0xF120
            MF_BYCOMMAND = 0x0000
            MF_ENABLED = 0x0000
            MF_GRAYED = 0x0001
            TPM_LEFTALIGN = 0x0000
            TPM_RIGHTBUTTON = 0x0002
            TPM_RETURNCMD = 0x0100

            MONITOR_DEFAULTTONEAREST = 2

            # Impede o Windows Explorer de classificar a janela maximizada sem bordas como jogo fullscreen exclusivo,
            # permitindo que a Barra de Tarefas oculta (Auto-Hide) suba normalmente ao encostar o mouse na borda.
            try:
                user32.SetPropW(hwnd, "NonRudeHWND", ctypes.c_void_p(1))
            except Exception:
                pass

            def _subclass_cb(h_wnd, msg, w_param, l_param, _uid, _ref):
                if msg == WM_NCCALCSIZE and w_param:
                    nc = ctypes.cast(l_param, ctypes.POINTER(NCCALCSIZE_PARAMS)).contents
                    orig_top = nc.rgrc[0].top
                    orig_bottom = nc.rgrc[0].bottom
                    res = comctl32.DefSubclassProc(h_wnd, msg, w_param, l_param)
                    frame_y = max(0, orig_bottom - nc.rgrc[0].bottom)
                    if user32.IsZoomed(h_wnd):
                        nc.rgrc[0].top = orig_top + frame_y
                        mi = MONITORINFO()
                        mi.cbSize = ctypes.sizeof(MONITORINFO)
                        hmon = user32.MonitorFromWindow(h_wnd, MONITOR_DEFAULTTONEAREST)
                        if hmon and user32.GetMonitorInfoW(hmon, ctypes.byref(mi)):
                            if nc.rgrc[0].bottom >= mi.rcMonitor.bottom:
                                nc.rgrc[0].bottom = mi.rcMonitor.bottom - 1
                        else:
                            nc.rgrc[0].bottom -= 1
                    else:
                        nc.rgrc[0].top = orig_top
                    return res
                if msg == WM_NCDESTROY:
                    cb = _SUBCLASS_REFS.pop(int(h_wnd), None)
                    if cb is not None:
                        comctl32.RemoveWindowSubclass(h_wnd, cb, _SUBCLASS_ID)
                return comctl32.DefSubclassProc(h_wnd, msg, w_param, l_param)

            cb_proc = SUBCLASSPROC(_subclass_cb)
            _SUBCLASS_REFS[hwnd] = cb_proc
            comctl32.SetWindowSubclass(hwnd, cb_proc, _SUBCLASS_ID, 0)

            # Dark chrome + icones
            dark = ctypes.c_int(1)
            dwmapi.DwmSetWindowAttribute(hwnd, 20, ctypes.byref(dark), ctypes.sizeof(dark))
            dwmapi.DwmSetWindowAttribute(hwnd, 19, ctypes.byref(dark), ctypes.sizeof(dark))
            if ICON_PATH.exists():
                h_icon_big = user32.LoadImageW(None, str(ICON_PATH), IMAGE_ICON, 256, 256, LR_LOADFROMFILE)
                h_icon_small = user32.LoadImageW(None, str(ICON_PATH), IMAGE_ICON, 32, 32, LR_LOADFROMFILE)
                if h_icon_big:
                    user32.SendMessageW(hwnd, WM_SETICON, ICON_BIG, h_icon_big)
                if h_icon_small:
                    user32.SendMessageW(hwnd, WM_SETICON, ICON_SMALL, h_icon_small)

            margins = MARGINS(0, 0, 1, 0)
            dwmapi.DwmExtendFrameIntoClientArea(hwnd, ctypes.byref(margins))

            try:
                scale = float(getattr(form, "_scale", 1.0) or 1.0)
            except Exception:
                scale = 1.0
            scale = max(0.75, min(4.0, scale))

            bar_h = max(30, int(round(32 * scale)))
            btn_w = max(42, int(round(46 * scale)))

            bg_bmp = Drawing.Bitmap(str(TITLEBAR_BG_PATH)) if TITLEBAR_BG_PATH.exists() else None
            icon_bmp = None
            if ICON_PNG_PATH.exists():
                icon_bmp = Drawing.Bitmap(str(ICON_PNG_PATH))
            elif ICON_PATH.exists():
                icon_bmp = Drawing.Bitmap(str(ICON_PATH))

            title_font = Drawing.Font("Segoe UI", 9.0, Drawing.FontStyle.Regular, Drawing.GraphicsUnit.Point)
            dash_font = Drawing.Font("Segoe UI", 8.5, Drawing.FontStyle.Regular, Drawing.GraphicsUnit.Point)
            tab_active_font = Drawing.Font("Segoe UI", 8.5, Drawing.FontStyle.Bold, Drawing.GraphicsUnit.Point)
            str_fmt = Drawing.StringFormat()
            str_fmt.Alignment = Drawing.StringAlignment.Near
            str_fmt.LineAlignment = Drawing.StringAlignment.Center
            str_fmt.Trimming = Drawing.StringTrimming.EllipsisCharacter
            str_fmt.FormatFlags = Drawing.StringFormatFlags.NoWrap

            dash_fmt = Drawing.StringFormat()
            dash_fmt.Alignment = Drawing.StringAlignment.Near
            dash_fmt.LineAlignment = Drawing.StringAlignment.Center
            dash_fmt.FormatFlags = Drawing.StringFormatFlags.NoWrap

            init_tb = api._get_titlebar_state() if api is not None else {
                "is_dashboard": True,
                "active_file": "",
                "open_tabs": [],
            }
            state = {
                "hover": None,
                "pressed": None,
                "active": WinForms.Form.ActiveForm == form,
                "is_dashboard": bool(init_tb.get("is_dashboard", True)),
                "active_file": str(init_tb.get("active_file") or ""),
                "open_tabs": list(init_tb.get("open_tabs") or []),
                "rects": {"home": None, "connect": None, "tabs": []},
                "tooltip_text": "",
            }

            title_panel = WinForms.Panel()
            try:
                prop = title_panel.GetType().GetProperty(
                    "DoubleBuffered", BindingFlags.Instance | BindingFlags.NonPublic
                )
                if prop is not None:
                    prop.SetValue(title_panel, True, None)
            except Exception:
                pass
            title_panel.Dock = WinForms.DockStyle.Top
            title_panel.Height = bar_h
            title_panel.BackColor = Drawing.Color.FromArgb(18, 9, 44)
            title_panel.Name = "WarriorTitleBar"

            tooltip = WinForms.ToolTip()
            tooltip.InitialDelay = 350
            tooltip.ReshowDelay = 120
            tooltip.AutoPopDelay = 4000
            tooltip.ShowAlways = True

            def _update_tooltip(txt: str):
                clean = str(txt or "")
                if clean != state["tooltip_text"]:
                    state["tooltip_text"] = clean
                    try:
                        tooltip.SetToolTip(title_panel, clean if clean else None)
                    except Exception:
                        pass

            def _rounded_rect_path(rx, ry, rw, rh, rad):
                d = max(2, min(rad * 2, rw, rh))
                p = Drawing2D.GraphicsPath()
                p.AddArc(rx, ry, d, d, 180, 90)
                p.AddArc(rx + rw - d, ry, d, d, 270, 90)
                p.AddArc(rx + rw - d, ry + rh - d, d, d, 0, 90)
                p.AddArc(rx, ry + rh - d, d, d, 90, 90)
                p.CloseFigure()
                return p

            def _set_titlebar_state(tb_state):
                def _apply():
                    if isinstance(tb_state, dict):
                        state["is_dashboard"] = bool(tb_state.get("is_dashboard", True))
                        state["active_file"] = str(tb_state.get("active_file") or "")
                        state["open_tabs"] = list(tb_state.get("open_tabs") or [])
                    else:
                        state["is_dashboard"] = bool(tb_state)

                    if state["is_dashboard"]:
                        state["rects"] = {"home": None, "connect": None, "tabs": []}
                        if state["hover"] not in ("min", "max", "close", None):
                            state["hover"] = None
                        if state["pressed"] not in ("min", "max", "close", None):
                            state["pressed"] = None
                        _update_tooltip("")
                    else:
                        valid_fns = {t.get("filename") for t in state["open_tabs"] if isinstance(t, dict)}
                        for key in ("hover", "pressed"):
                            val = state[key]
                            if isinstance(val, tuple) and len(val) == 2 and val[1] not in valid_fns:
                                state[key] = None
                    if not title_panel.IsDisposed:
                        title_panel.Invalidate()

                try:
                    if form.IsDisposed:
                        return
                    if form.InvokeRequired:
                        form.BeginInvoke(Action(_apply))
                    else:
                        _apply()
                except Exception:
                    pass

            if api is not None:
                api._titlebar_setter = _set_titlebar_state
                _set_titlebar_state(api._get_titlebar_state())

            def _hit_button(x, y):
                w = title_panel.ClientSize.Width
                h = title_panel.ClientSize.Height
                if y < 0 or y >= h:
                    return None
                if x >= w - 3 * btn_w and x < w:
                    if x >= w - btn_w:
                        return "close"
                    if x >= w - 2 * btn_w:
                        return "max"
                    return "min"
                if not state["is_dashboard"]:
                    ix, iy = int(x), int(y)
                    rects = state["rects"]
                    if rects["home"] is not None and rects["home"].Contains(ix, iy):
                        return "home"
                    if rects["connect"] is not None and rects["connect"].Contains(ix, iy):
                        return "connect"
                    for fn, tab_rect, close_rect, _trunc in rects["tabs"]:
                        if close_rect is not None and close_rect.Contains(ix, iy):
                            return ("tab_close", fn)
                        if tab_rect.Contains(ix, iy):
                            return ("tab", fn)
                return None

            def _hit_top_resize(x, y):
                if form.WindowState == WinForms.FormWindowState.Maximized:
                    return 0
                edge_y = max(4, int(round(5 * scale)))
                if y >= edge_y:
                    return 0
                w = title_panel.ClientSize.Width
                corner = max(8, int(round(10 * scale)))
                if x < corner:
                    return HTTOPLEFT
                if x >= w - corner:
                    return HTTOPRIGHT
                return HTTOP

            def _toggle_maximize():
                def _do_max():
                    if form.IsDisposed:
                        return
                    if form.WindowState == WinForms.FormWindowState.Maximized:
                        form.WindowState = WinForms.FormWindowState.Normal
                    else:
                        form.WindowState = WinForms.FormWindowState.Maximized
                if form.InvokeRequired:
                    form.BeginInvoke(Action(_do_max))
                else:
                    _do_max()

            if api is not None:
                api._toggle_maximize_cb = _toggle_maximize

            def _visible_tabs_subset(tabs, widths, avail_w, gap, active_fn):
                if not tabs:
                    return []
                indices = list(range(len(tabs)))
                total = sum(widths) + gap * (len(tabs) - 1)
                if total <= avail_w:
                    return indices
                act_idx = next((i for i, t in enumerate(tabs) if t.get("filename") == active_fn), 0)
                kept = [act_idx]
                used = widths[act_idx]
                left = act_idx - 1
                right = act_idx + 1
                while left >= 0 or right < len(tabs):
                    added = False
                    if right < len(tabs):
                        need = gap + widths[right]
                        if used + need <= avail_w:
                            kept.append(right)
                            used += need
                            right += 1
                            added = True
                        else:
                            right = len(tabs)
                    if left >= 0:
                        need = gap + widths[left]
                        if used + need <= avail_w:
                            kept.insert(0, left)
                            used += need
                            left -= 1
                            added = True
                        else:
                            left = -1
                    if not added:
                        break
                return kept

            def _on_paint(_sender, args):
                try:
                    g = args.Graphics
                    w = title_panel.ClientSize.Width
                    h = title_panel.ClientSize.Height
                    if w <= 0 or h <= 0:
                        return

                    if bg_bmp is not None:
                        g.InterpolationMode = Drawing2D.InterpolationMode.HighQualityBicubic
                        g.DrawImage(bg_bmp, Drawing.Rectangle(0, 0, w, h))
                    else:
                        rect_all = Drawing.Rectangle(0, 0, w, h)
                        brush = Drawing2D.LinearGradientBrush(
                            rect_all,
                            Drawing.Color.FromArgb(43, 20, 92),
                            Drawing.Color.FromArgb(12, 7, 32),
                            Drawing2D.LinearGradientMode.Horizontal,
                        )
                        g.FillRectangle(brush, rect_all)
                        brush.Dispose()

                    if not state["active"]:
                        dim_b = Drawing.SolidBrush(Drawing.Color.FromArgb(48, 8, 4, 20))
                        g.FillRectangle(dim_b, 0, 0, w, h)
                        dim_b.Dispose()

                    rim_pen = Drawing.Pen(Drawing.Color.FromArgb(65, 168, 130, 255), 1.0)
                    g.DrawLine(rim_pen, 0, h - 1, w, h - 1)
                    rim_pen.Dispose()

                    pad_x = max(8, int(round(10 * scale)))
                    icon_sz = max(14, int(round(16 * scale)))
                    if icon_bmp is not None:
                        iy = (h - icon_sz) // 2
                        g.InterpolationMode = Drawing2D.InterpolationMode.HighQualityBicubic
                        g.DrawImage(icon_bmp, Drawing.Rectangle(pad_x, iy, icon_sz, icon_sz))

                    text_x = pad_x + icon_sz + max(7, int(round(8 * scale)))
                    max_right = w - 3 * btn_w - max(10, int(round(12 * scale)))
                    g.TextRenderingHint = DrawingText.TextRenderingHint.ClearTypeGridFit

                    sh_brush = Drawing.SolidBrush(Drawing.Color.FromArgb(145, 6, 3, 18))
                    fg_color = Drawing.Color.White if state["active"] else Drawing.Color.FromArgb(200, 226, 222, 240)
                    fg_brush = Drawing.SolidBrush(fg_color)

                    if state["is_dashboard"]:
                        state["rects"] = {"home": None, "connect": None, "tabs": []}
                        home_title = f"{APP_TITLE} — Home"
                        text_w = max(20, max_right - text_x)
                        g.DrawString(home_title, title_font, sh_brush, Drawing.RectangleF(text_x + 1, 1, text_w, h - 1), str_fmt)
                        g.DrawString(home_title, title_font, fg_brush, Drawing.RectangleF(text_x, 0, text_w, h - 1), str_fmt)
                    else:
                        new_rects = {"home": None, "connect": None, "tabs": []}
                        pill_h = max(20, int(round(21 * scale)))
                        pill_y = (h - 1 - pill_h) // 2
                        pill_r = max(5, int(round(6 * scale)))

                        brand_txt = APP_TITLE
                        brand_w = int(math.ceil(g.MeasureString(brand_txt, title_font).Width)) + 2
                        avail_brand = max(0, max_right - text_x)
                        draw_brand_w = min(brand_w, avail_brand)
                        if draw_brand_w > 16:
                            g.DrawString(brand_txt, title_font, sh_brush, Drawing.RectangleF(text_x + 1, 1, draw_brand_w, h - 1), str_fmt)
                            g.DrawString(brand_txt, title_font, fg_brush, Drawing.RectangleF(text_x, 0, draw_brand_w, h - 1), str_fmt)

                        cur_x = text_x + draw_brand_w + max(10, int(round(11 * scale)))

                        # [⊞ Home] button
                        home_label = "Home"
                        home_pad_x = max(8, int(round(9 * scale)))
                        grid_sz = max(8, int(round(9 * scale)))
                        icon_gap = max(5, int(round(5 * scale)))
                        lbl_w = int(math.ceil(g.MeasureString(home_label, dash_font).Width))
                        home_w = home_pad_x * 2 + grid_sz + icon_gap + lbl_w
                        if cur_x + home_w <= max_right:
                            h_rect = Drawing.Rectangle(cur_x, pill_y, home_w, pill_h)
                            new_rects["home"] = h_rect
                            h_path = _rounded_rect_path(cur_x, pill_y, home_w, pill_h, pill_r)
                            is_hp = state["pressed"] == "home"
                            is_hh = state["hover"] == "home"
                            if is_hp:
                                p_fill_c = Drawing.Color.FromArgb(95, 168, 130, 255)
                                p_bord_c = Drawing.Color.FromArgb(220, 224, 206, 255)
                            elif is_hh:
                                p_fill_c = Drawing.Color.FromArgb(58, 255, 255, 255)
                                p_bord_c = Drawing.Color.FromArgb(165, 212, 190, 255)
                            else:
                                p_fill_c = Drawing.Color.FromArgb(30, 255, 255, 255)
                                p_bord_c = Drawing.Color.FromArgb(88, 190, 164, 255)
                            g.SmoothingMode = Drawing2D.SmoothingMode.AntiAlias
                            p_brush = Drawing.SolidBrush(p_fill_c)
                            p_pen = Drawing.Pen(p_bord_c, 1.0)
                            g.FillPath(p_brush, h_path)
                            g.DrawPath(p_pen, h_path)
                            p_brush.Dispose()
                            p_pen.Dispose()
                            h_path.Dispose()

                            g.SmoothingMode = Drawing2D.SmoothingMode.Default
                            gx = cur_x + home_pad_x
                            gy = pill_y + (pill_h - grid_sz) // 2
                            cell = max(3, (grid_sz - 2) // 2)
                            step = cell + max(2, grid_sz - 2 * cell)
                            ic_brush = Drawing.SolidBrush(fg_color)
                            g.FillRectangle(ic_brush, gx, gy, cell, cell)
                            g.FillRectangle(ic_brush, gx + step, gy, cell, cell)
                            g.FillRectangle(ic_brush, gx, gy + step, cell, cell)
                            g.FillRectangle(ic_brush, gx + step, gy + step, cell, cell)
                            ic_brush.Dispose()

                            lbl_x = gx + grid_sz + icon_gap
                            g.DrawString(home_label, dash_font, fg_brush, Drawing.RectangleF(lbl_x, pill_y, lbl_w + 4, pill_h), dash_fmt)
                            cur_x += home_w

                        div_pad = max(8, int(round(9 * scale)))
                        div_h = max(12, int(round(14 * scale)))
                        div_y1 = (h - 1 - div_h) // 2
                        div_y2 = div_y1 + div_h
                        div_pen = Drawing.Pen(Drawing.Color.FromArgb(95, 190, 168, 255), 1.0)

                        # First divider | after [⊞ Home]
                        if cur_x + div_pad + 1 <= max_right:
                            div_x = cur_x + div_pad
                            g.SmoothingMode = Drawing2D.SmoothingMode.Default
                            g.DrawLine(div_pen, div_x, div_y1, div_x, div_y2)
                            cur_x = div_x + 1 + div_pad

                        plus_w = max(24, int(round(24 * scale)))
                        second_div_total = div_pad * 2 + 1
                        tabs_avail = max(0, max_right - cur_x - second_div_total - plus_w)

                        tabs = list(state["open_tabs"] or [])
                        active_fn = state["active_file"] or ""
                        if not tabs and active_fn:
                            tabs = [{"filename": active_fn, "name": Path(active_fn).stem}]

                        if tabs and tabs_avail >= int(round(56 * scale)):
                            show_close = len(tabs) > 1
                            tab_gap = max(4, int(round(5 * scale)))
                            tab_pad_l = max(8, int(round(9 * scale)))
                            tab_pad_r = max(6, int(round(7 * scale)))
                            close_sz = max(13, int(round(14 * scale)))
                            close_gap = max(4, int(round(4 * scale)))
                            max_tab_w = int(round(168 * scale))
                            min_tab_w = int(round(56 * scale))

                            nat_widths = []
                            raw_txt_widths = []
                            for t in tabs:
                                fn = t.get("filename") or ""
                                nm = t.get("name") or Path(fn).stem
                                tf = tab_active_font if fn == active_fn else dash_font
                                tw = g.MeasureString(nm, tf).Width
                                raw_txt_widths.append(tw)
                                extra = (close_gap + close_sz) if show_close else 0
                                nw = tab_pad_l + int(math.ceil(tw)) + 2 + extra + tab_pad_r
                                nat_widths.append(max(min_tab_w, min(max_tab_w, nw)))

                            total_nat = sum(nat_widths) + tab_gap * (len(tabs) - 1)
                            if total_nat <= tabs_avail:
                                calc_widths = nat_widths
                            else:
                                cap = max(min_tab_w, (tabs_avail - tab_gap * (len(tabs) - 1)) // len(tabs))
                                calc_widths = [min(nw, cap) for nw in nat_widths]

                            vis_indices = _visible_tabs_subset(tabs, calc_widths, tabs_avail, tab_gap, active_fn)
                            for idx_i, ti in enumerate(vis_indices):
                                t = tabs[ti]
                                fn = t.get("filename") or ""
                                nm = t.get("name") or Path(fn).stem
                                tw_px = calc_widths[ti]
                                if idx_i > 0:
                                    cur_x += tab_gap

                                is_act = (fn == active_fn)
                                is_th = state["hover"] == ("tab", fn)
                                is_tp = state["pressed"] == ("tab", fn)
                                is_ch = state["hover"] == ("tab_close", fn)
                                is_cp = state["pressed"] == ("tab_close", fn)

                                if is_act:
                                    t_fill = Drawing.Color.FromArgb(112 if (is_th or is_ch) else 94, 139, 92, 246)
                                    t_bord = Drawing.Color.FromArgb(222, 196, 181, 253)
                                    t_fg = Drawing.Color.White if state["active"] else Drawing.Color.FromArgb(225, 240, 238, 255)
                                    tf = tab_active_font
                                else:
                                    if is_tp:
                                        t_fill = Drawing.Color.FromArgb(74, 139, 92, 246)
                                        t_bord = Drawing.Color.FromArgb(180, 196, 181, 253)
                                    elif is_th or is_ch:
                                        t_fill = Drawing.Color.FromArgb(50, 255, 255, 255)
                                        t_bord = Drawing.Color.FromArgb(135, 200, 182, 255)
                                    else:
                                        t_fill = Drawing.Color.FromArgb(22, 255, 255, 255)
                                        t_bord = Drawing.Color.FromArgb(62, 185, 165, 255)
                                    t_fg = Drawing.Color.White if (is_th or is_ch) else Drawing.Color.FromArgb(215, 226, 224, 240)
                                    if not state["active"]:
                                        t_fg = Drawing.Color.FromArgb(175, 220, 218, 236)
                                    tf = dash_font

                                t_rect = Drawing.Rectangle(cur_x, pill_y, tw_px, pill_h)
                                t_path = _rounded_rect_path(cur_x, pill_y, tw_px, pill_h, pill_r)
                                g.SmoothingMode = Drawing2D.SmoothingMode.AntiAlias
                                tb_brush = Drawing.SolidBrush(t_fill)
                                tb_pen = Drawing.Pen(t_bord, 1.0)
                                g.FillPath(tb_brush, t_path)
                                g.DrawPath(tb_pen, t_path)
                                tb_brush.Dispose()
                                tb_pen.Dispose()
                                t_path.Dispose()

                                close_rect = None
                                if show_close:
                                    cx_btn = cur_x + tw_px - tab_pad_r - close_sz
                                    cy_btn = pill_y + (pill_h - close_sz) // 2
                                    close_rect = Drawing.Rectangle(cx_btn, cy_btn, close_sz, close_sz)
                                    lbl_max_w = max(12, cx_btn - close_gap - (cur_x + tab_pad_l))
                                else:
                                    lbl_max_w = max(12, tw_px - tab_pad_l - tab_pad_r)

                                txt_brush = Drawing.SolidBrush(t_fg)
                                g.DrawString(
                                    nm,
                                    tf,
                                    txt_brush,
                                    Drawing.RectangleF(cur_x + tab_pad_l, pill_y, lbl_max_w, pill_h),
                                    str_fmt,
                                )
                                txt_brush.Dispose()

                                if close_rect is not None:
                                    if is_ch or is_cp:
                                        c_fill = Drawing.Color.FromArgb(150 if is_cp else 115, 239, 68, 68)
                                        c_path = _rounded_rect_path(close_rect.X, close_rect.Y, close_rect.Width, close_rect.Height, max(3, int(round(3 * scale))))
                                        g.SmoothingMode = Drawing2D.SmoothingMode.AntiAlias
                                        cb = Drawing.SolidBrush(c_fill)
                                        g.FillPath(cb, c_path)
                                        cb.Dispose()
                                        c_path.Dispose()
                                        x_col = Drawing.Color.White
                                    else:
                                        x_col = Drawing.Color.FromArgb(200 if is_act else 155, 235, 233, 248)
                                    half_x = max(2, int(round(3 * scale)))
                                    ccx = close_rect.X + close_rect.Width // 2
                                    ccy = close_rect.Y + close_rect.Height // 2
                                    g.SmoothingMode = Drawing2D.SmoothingMode.AntiAlias
                                    xp = Drawing.Pen(x_col, max(1.1, 1.15 * scale))
                                    g.DrawLine(xp, ccx - half_x, ccy - half_x, ccx + half_x, ccy + half_x)
                                    g.DrawLine(xp, ccx + half_x, ccy - half_x, ccx - half_x, ccy + half_x)
                                    xp.Dispose()

                                is_trunc = raw_txt_widths[ti] > lbl_max_w
                                new_rects["tabs"].append((fn, t_rect, close_rect, is_trunc))
                                cur_x += tw_px

                        # Second divider | ALWAYS separating tabs from [+]
                        if cur_x + div_pad + 1 <= max_right:
                            div2_x = cur_x + div_pad
                            g.SmoothingMode = Drawing2D.SmoothingMode.Default
                            g.DrawLine(div_pen, div2_x, div_y1, div2_x, div_y2)
                            cur_x = div2_x + 1 + div_pad

                        div_pen.Dispose()

                        # Compact [+] Connect Board button
                        if cur_x + plus_w <= max_right + 2:
                            c_rect = Drawing.Rectangle(cur_x, pill_y, plus_w, pill_h)
                            new_rects["connect"] = c_rect
                            c_path = _rounded_rect_path(cur_x, pill_y, plus_w, pill_h, pill_r)
                            is_cp = state["pressed"] == "connect"
                            is_ch = state["hover"] == "connect"
                            if is_cp:
                                c_fill_c = Drawing.Color.FromArgb(95, 168, 130, 255)
                                c_bord_c = Drawing.Color.FromArgb(220, 224, 206, 255)
                            elif is_ch:
                                c_fill_c = Drawing.Color.FromArgb(58, 255, 255, 255)
                                c_bord_c = Drawing.Color.FromArgb(165, 212, 190, 255)
                            else:
                                c_fill_c = Drawing.Color.FromArgb(30, 255, 255, 255)
                                c_bord_c = Drawing.Color.FromArgb(88, 190, 164, 255)
                            g.SmoothingMode = Drawing2D.SmoothingMode.AntiAlias
                            cb_brush = Drawing.SolidBrush(c_fill_c)
                            cb_pen = Drawing.Pen(c_bord_c, 1.0)
                            g.FillPath(cb_brush, c_path)
                            g.DrawPath(cb_pen, c_path)
                            cb_brush.Dispose()
                            cb_pen.Dispose()
                            c_path.Dispose()

                            pcx = cur_x + plus_w // 2
                            pcy = pill_y + pill_h // 2
                            arm = max(4, int(round(4.5 * scale)))
                            g.SmoothingMode = Drawing2D.SmoothingMode.Default
                            pp = Drawing.Pen(fg_color, max(1.3, 1.4 * scale))
                            g.DrawLine(pp, pcx - arm, pcy, pcx + arm, pcy)
                            g.DrawLine(pp, pcx, pcy - arm, pcx, pcy + arm)
                            pp.Dispose()

                        state["rects"] = new_rects

                    sh_brush.Dispose()
                    fg_brush.Dispose()

                    # Botoes de janela (Minimizar, Maximizar/Restaurar, Fechar)
                    glyph_col = Drawing.Color.White if state["active"] else Drawing.Color.FromArgb(185, 230, 230, 240)
                    is_max = form.WindowState == WinForms.FormWindowState.Maximized
                    g_sz = max(9, int(round(10 * scale)))
                    stroke_w = max(1.0, round(scale))

                    for idx, bname in enumerate(("min", "max", "close")):
                        bx = w - (3 - idx) * btn_w
                        by = 0
                        bg_rect = Drawing.Rectangle(bx, by, btn_w, h - 1)
                        is_pressed = state["pressed"] == bname
                        is_hover = state["hover"] == bname

                        fill_c = None
                        if bname == "close":
                            if is_pressed:
                                fill_c = Drawing.Color.FromArgb(184, 13, 27)
                            elif is_hover:
                                fill_c = Drawing.Color.FromArgb(232, 17, 35)
                        else:
                            if is_pressed:
                                fill_c = Drawing.Color.FromArgb(72, 255, 255, 255)
                            elif is_hover:
                                fill_c = Drawing.Color.FromArgb(40, 255, 255, 255)
                        if fill_c is not None:
                            b_brush = Drawing.SolidBrush(fill_c)
                            g.FillRectangle(b_brush, bg_rect)
                            b_brush.Dispose()

                        cx = bx + btn_w // 2
                        cy = (h - 1) // 2
                        half = g_sz // 2
                        cur_col = Drawing.Color.White if (bname == "close" and (is_hover or is_pressed)) else glyph_col
                        pen = Drawing.Pen(cur_col, stroke_w)

                        if bname == "min":
                            g.SmoothingMode = Drawing2D.SmoothingMode.Default
                            g.DrawLine(pen, cx - half, cy, cx + half, cy)
                        elif bname == "max":
                            g.SmoothingMode = Drawing2D.SmoothingMode.Default
                            if not is_max:
                                g.DrawRectangle(pen, cx - half, cy - half, g_sz - 1, g_sz - 1)
                            else:
                                sq = max(7, int(round(8 * scale)))
                                off = max(2, int(round(2 * scale)))
                                fx = cx - sq // 2 - off // 2
                                fy = cy - sq // 2 + off // 2
                                bx_sq = fx + off
                                by_sq = fy - off
                                g.DrawLine(pen, bx_sq, by_sq, bx_sq + sq - 1, by_sq)
                                g.DrawLine(pen, bx_sq + sq - 1, by_sq, bx_sq + sq - 1, by_sq + sq - 1)
                                g.DrawLine(pen, bx_sq, by_sq, bx_sq, fy)
                                g.DrawLine(pen, fx + sq - 1, by_sq + sq - 1, bx_sq + sq - 1, by_sq + sq - 1)
                                g.DrawRectangle(pen, fx, fy, sq - 1, sq - 1)
                        else:
                            g.SmoothingMode = Drawing2D.SmoothingMode.AntiAlias
                            x_pen = Drawing.Pen(cur_col, max(1.15, 1.15 * scale))
                            g.DrawLine(x_pen, cx - half, cy - half, cx + half, cy + half)
                            g.DrawLine(x_pen, cx + half, cy - half, cx - half, cy + half)
                            x_pen.Dispose()

                        pen.Dispose()
                except Exception:
                    pass

            def _is_interactive_hit(hit):
                return hit in ("home", "connect") or (isinstance(hit, tuple) and hit[0] in ("tab", "tab_close"))

            def _on_mouse_move(_sender, e):
                ht = _hit_top_resize(e.X, e.Y)
                nb = None if ht else _hit_button(e.X, e.Y)
                if ht == HTTOPLEFT:
                    title_panel.Cursor = WinForms.Cursors.SizeNWSE
                elif ht == HTTOPRIGHT:
                    title_panel.Cursor = WinForms.Cursors.SizeNESW
                elif ht == HTTOP:
                    title_panel.Cursor = WinForms.Cursors.SizeNS
                elif _is_interactive_hit(nb):
                    title_panel.Cursor = WinForms.Cursors.Hand
                else:
                    title_panel.Cursor = WinForms.Cursors.Default

                tip = ""
                if nb == "connect":
                    tip = "Connect Board"
                elif nb == "home":
                    tip = "Back to Home"
                elif isinstance(nb, tuple) and nb[0] == "tab_close":
                    tip = f"Disconnect {Path(nb[1]).stem}"
                elif isinstance(nb, tuple) and nb[0] == "tab":
                    tip = Path(nb[1]).stem
                _update_tooltip(tip)

                if nb != state["hover"]:
                    state["hover"] = nb
                    title_panel.Invalidate()

            def _on_mouse_leave(_sender, _e):
                changed = state["hover"] is not None or state["pressed"] is not None
                state["hover"] = None
                state["pressed"] = None
                title_panel.Cursor = WinForms.Cursors.Default
                _update_tooltip("")
                if changed:
                    title_panel.Invalidate()

            def _on_mouse_down(_sender, e):
                if e.Button == WinForms.MouseButtons.Middle:
                    btn = _hit_button(e.X, e.Y)
                    if isinstance(btn, tuple) and btn[0] in ("tab", "tab_close") and len(state["open_tabs"]) > 1:
                        fn_arg = json.dumps(btn[1])
                        threading.Thread(
                            target=lambda f=fn_arg: window.evaluate_js(f"window.wbCloseTab && window.wbCloseTab({f})"),
                            daemon=True,
                        ).start()
                    return
                if e.Button != WinForms.MouseButtons.Left:
                    return
                ht = _hit_top_resize(e.X, e.Y)
                if ht:
                    user32.ReleaseCapture()
                    user32.SendMessageW(hwnd, WM_NCLBUTTONDOWN, ht, 0)
                    return
                btn = _hit_button(e.X, e.Y)
                if btn is not None:
                    state["pressed"] = btn
                    title_panel.Invalidate()
                    return
                if e.Clicks == 2:
                    _toggle_maximize()
                    return
                user32.ReleaseCapture()
                user32.SendMessageW(hwnd, WM_NCLBUTTONDOWN, HTCAPTION, 0)

            def _on_mouse_up(_sender, e):
                if e.Button == WinForms.MouseButtons.Right and _hit_button(e.X, e.Y) is None:
                    hmenu = user32.GetSystemMenu(hwnd, False)
                    if hmenu:
                        is_max = form.WindowState == WinForms.FormWindowState.Maximized
                        user32.EnableMenuItem(hmenu, SC_RESTORE, MF_BYCOMMAND | (MF_ENABLED if is_max else MF_GRAYED))
                        user32.EnableMenuItem(hmenu, SC_MOVE, MF_BYCOMMAND | (MF_GRAYED if is_max else MF_ENABLED))
                        user32.EnableMenuItem(hmenu, SC_SIZE, MF_BYCOMMAND | (MF_GRAYED if is_max else MF_ENABLED))
                        user32.EnableMenuItem(hmenu, SC_MINIMIZE, MF_BYCOMMAND | MF_ENABLED)
                        user32.EnableMenuItem(hmenu, SC_MAXIMIZE, MF_BYCOMMAND | (MF_GRAYED if is_max else MF_ENABLED))
                        pt = wintypes.POINT()
                        user32.GetCursorPos(ctypes.byref(pt))
                        cmd = user32.TrackPopupMenu(hmenu, TPM_LEFTALIGN | TPM_RIGHTBUTTON | TPM_RETURNCMD, pt.x, pt.y, 0, hwnd, None)
                        if cmd:
                            user32.PostMessageW(hwnd, WM_SYSCOMMAND, cmd, 0)
                    return

                if e.Button == WinForms.MouseButtons.Left and state["pressed"] is not None:
                    prev = state["pressed"]
                    state["pressed"] = None
                    title_panel.Invalidate()
                    if _hit_button(e.X, e.Y) == prev:
                        if prev == "min":
                            form.WindowState = WinForms.FormWindowState.Minimized
                        elif prev == "max":
                            _toggle_maximize()
                        elif prev == "close":
                            form.Close()
                        elif prev == "home":
                            threading.Thread(
                                target=lambda: window.evaluate_js("window.wbOpenDashboard && window.wbOpenDashboard()"),
                                daemon=True,
                            ).start()
                        elif prev == "connect":
                            threading.Thread(
                                target=lambda: window.evaluate_js("window.wbOpenConnectBoardModal && window.wbOpenConnectBoardModal()"),
                                daemon=True,
                            ).start()
                        elif isinstance(prev, tuple) and prev[0] == "tab":
                            fn_arg = json.dumps(prev[1])
                            threading.Thread(
                                target=lambda f=fn_arg: window.evaluate_js(f"window.wbSwitchTab && window.wbSwitchTab({f})"),
                                daemon=True,
                            ).start()
                        elif isinstance(prev, tuple) and prev[0] == "tab_close":
                            fn_arg = json.dumps(prev[1])
                            threading.Thread(
                                target=lambda f=fn_arg: window.evaluate_js(f"window.wbCloseTab && window.wbCloseTab({f})"),
                                daemon=True,
                            ).start()

            title_panel.Paint += _on_paint
            title_panel.MouseMove += _on_mouse_move
            title_panel.MouseLeave += _on_mouse_leave
            title_panel.MouseDown += _on_mouse_down
            title_panel.MouseUp += _on_mouse_up

            form.Controls.Add(title_panel)
            title_panel.SendToBack()
            if getattr(form, "browser", None) is not None and getattr(form.browser, "webview", None) is not None:
                form.browser.webview.BringToFront()
            form._wb_title_panel = title_panel

            def _on_text_changed(_s, _e):
                if not title_panel.IsDisposed:
                    title_panel.Invalidate()

            def _on_resize(_s, _e):
                if not title_panel.IsDisposed:
                    title_panel.Invalidate()

            def _on_activated(_s, _e):
                state["active"] = True
                if not title_panel.IsDisposed:
                    title_panel.Invalidate()

            def _on_deactivate(_s, _e):
                state["active"] = False
                if not title_panel.IsDisposed:
                    title_panel.Invalidate()

            def _on_closed(_s, _e):
                for res_obj in (bg_bmp, icon_bmp, title_font, dash_font, tab_active_font, str_fmt, dash_fmt, tooltip):
                    if res_obj is not None:
                        try:
                            res_obj.Dispose()
                        except Exception:
                            pass

            form.TextChanged += _on_text_changed
            form.Resize += _on_resize
            form.Activated += _on_activated
            form.Deactivate += _on_deactivate
            form.FormClosed += _on_closed

            user32.SetWindowPos(
                hwnd, None, 0, 0, 0, 0,
                SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE,
            )

        if form.InvokeRequired:
            form.Invoke(Func[Type](_setup_on_ui_thread))
        else:
            _setup_on_ui_thread()
    except Exception:
        logger.exception("install_custom_titlebar failed")


def main():
    if sys.platform == "win32":
        try:
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(APP_ID)
        except Exception:
            pass

    # Suporte a flag de auto-teste rápido (--smoke-test) sem travar sessão
    smoke_test = "--smoke-test" in sys.argv

    api = DesktopApi()
    window = webview.create_window(
        title=f"{APP_TITLE} — Home",
        url=HTML_PATH.as_uri(),
        js_api=api,
        width=1440,
        height=900,
        min_size=(860, 560),
        background_color="#000000",
        maximized=not (smoke_test or POPOUT_NAME),
        text_select=False,
    )
    api._attach_window(window)

    def on_startup():
        threading.Thread(target=install_custom_titlebar, args=(window, api), daemon=True).start()
        if sys.platform != "win32":
            # Sem titlebar WinForms: as abas são desenhadas em HTML (linuxtabs.js).
            def _push_tabs(st):
                window.evaluate_js(f"window.wbSetTabs && window.wbSetTabs({json.dumps(st)})")
            api._titlebar_setter = _push_tabs
        if smoke_test:
            smoke_failed = {"code": 0}
            def auto_close():
                time.sleep(2.4)
                try:
                    check = window.evaluate_js(
                        """(function(){
                          var okBase = typeof setTool === 'function' && typeof initDesktopApp === 'function' && typeof openSettingsModal === 'function' && typeof openShortcutsModal === 'function' && typeof openExportModal === 'function' && typeof getBuiltinTemplatesMeta === 'function' && getBuiltinTemplatesMeta().length === 6 && typeof buildWelcomeBoardData === 'function' && !!(document.getElementById('toolBar') && document.getElementById('toolBar').children.length > 0) && ((typeof wbColorPrefs !== 'undefined' && wbColorPrefs && wbColorPrefs.showToolbarShortcuts === false) || !!document.querySelector('#toolBar .tool-key-badge')) && !!document.getElementById('dashSettingsBtn');
                          if (okBase) {
                            openSettingsModal('shortcuts');
                            var hasModeBtns = !!document.querySelector('#cfgShortcutsGrid .cfg-key-mode-btn');
                            var tokOk = typeof normalizeShortcutToken === 'function'
                              && normalizeShortcutToken('mouse4') === 'mouse4'
                              && normalizeShortcutToken('shift+mouse5') === 'shift+mouse5'
                              && normalizeShortcutToken('shift') === 'shift'
                              && formatShortcutToken('mouse4', true) === 'M4'
                              && formatShortcutToken('shift', true) === '⇧';
                            closeSettingsModal();
                            openShortcutsModal();
                            closeShortcutsModal();
                            openExportModal('board');
                            closeExportModal();
                            openDashModal('create');
                            closeDashModal();
                            var wbSample = buildWelcomeBoardData();
                            okBase = okBase && hasModeBtns && tokOk && !!(wbSample && wbSample.boards && wbSample.boards[0] && wbSample.boards[0].objs.length >= 8);
                          }
                          return JSON.stringify({errs: window.__bootErrors || [], ok: okBase && (window.__bootErrors || []).length === 0});
                        })()"""
                    )
                    parsed = json.loads(check) if isinstance(check, str) else (check or {})
                    if parsed.get("errs") or not parsed.get("ok"):
                        logger.error("SMOKE TEST FAILED: %s", parsed)
                        sys.stderr.write(f"[SMOKE-FAIL] {parsed}\n")
                        smoke_failed["code"] = 1
                except Exception as ex:
                    logger.exception("SMOKE TEST EVAL ERROR")
                    sys.stderr.write(f"[SMOKE-FAIL] {ex}\n")
                    smoke_failed["code"] = 1
                try:
                    window.destroy()
                except Exception:
                    os._exit(smoke_failed["code"])
                if smoke_failed["code"]:
                    os._exit(smoke_failed["code"])
            threading.Thread(target=auto_close, daemon=True).start()

    cache_dir = DATA_ROOT / ".cache"
    cache_dir.mkdir(parents=True, exist_ok=True)
    start_kwargs = {
        "func": on_startup,
        "debug": False,
        "private_mode": False,
        "storage_path": str(cache_dir),
    }
    if sys.platform == "win32":
        start_kwargs["gui"] = "edgechromium"
    icon = ICON_PATH if sys.platform == "win32" else ICON_PNG_PATH
    if icon.exists():
        start_kwargs["icon"] = str(icon)

    try:
        webview.start(**start_kwargs)
    except TypeError:
        start_kwargs.pop("icon", None)
        webview.start(**start_kwargs)


if __name__ == "__main__":
    main()
