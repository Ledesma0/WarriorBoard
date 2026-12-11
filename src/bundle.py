import os
import shutil
import subprocess
import sys
from pathlib import Path

SRC_DIR = Path(__file__).resolve().parent
ROOT_DIR = SRC_DIR.parent
MODULES_DIR = SRC_DIR / "modules"
OUT_HTML = SRC_DIR / "warriorboard.html"

JS_ORDER = [
    "i18n.js",
    "ui.js",
    "state.js",
    "richtext.js",
    "canvas.js",
    "interactions.js",
    "table.js",
    "kanban.js",
    "templates.js",
    "settings.js",
    "shortcuts.js",
]


def lambda_safe(x):
    return x


def _minify(css, js):
    """Minifica CSS/JS com rcssmin/rjsmin (BSD/Apache). Fallback: sem minificar."""
    if "--no-minify" in sys.argv:
        return css, js
    try:
        import rcssmin, rjsmin
        return rcssmin.cssmin(css), rjsmin.jsmin(js)
    except Exception as e:
        print(f"[AVISO] minificacao indisponivel ({e}); usando fontes sem minificar.")
        return css, js


def bundle_html() -> Path:
    layout_path = MODULES_DIR / "layout.html"
    styles_path = MODULES_DIR / "styles.css"

    if not layout_path.is_file() or not styles_path.is_file():
        raise FileNotFoundError("layout.html ou styles.css nao encontrado em src/modules/")

    extra_js = sorted(
        p.name for p in MODULES_DIR.glob("*.js") if p.name not in JS_ORDER
    )
    if extra_js:
        raise RuntimeError(
            f"Arquivos .js em src/modules/ fora de JS_ORDER no bundle.py: {extra_js}"
        )

    styles = styles_path.read_text(encoding="utf-8").rstrip("\r\n")
    js_parts = []
    for name in JS_ORDER:
        p = MODULES_DIR / name
        if not p.is_file():
            raise FileNotFoundError(f"Modulo ausente: {p}")
        js_parts.append(p.read_text(encoding="utf-8").rstrip("\r\n"))

    layout = layout_path.read_text(encoding="utf-8")
    if "{{STYLES}}" not in layout or "{{SCRIPTS}}" not in layout:
        raise ValueError("Placeholders {{STYLES}} / {{SCRIPTS}} ausentes em layout.html")

    all_js = "\n".join(js_parts)
    raw_size = len(styles) + len(all_js)
    styles, all_js = _minify(styles, all_js)
    final_html = (
        layout.replace("{{STYLES}}", lambda_safe(styles), 1)
        .replace("{{SCRIPTS}}", lambda_safe(all_js), 1)
    )
    print(f"[MIN] CSS+JS: {raw_size//1024} KB -> {(len(styles)+len(all_js))//1024} KB")
    OUT_HTML.write_text(final_html, encoding="utf-8", newline="\n")
    line_count = len(final_html.splitlines())
    print(f"[OK] warriorboard.html gerado ({line_count} linhas) a partir de {len(JS_ORDER) + 2} modulos.")
    return OUT_HTML


def clean_temp_dirs(build_tmp: Path) -> None:
    for p in [
        build_tmp,
        SRC_DIR / "__pycache__",
        Path(os.environ.get("LOCALAPPDATA", "")) / "pyinstaller",
    ]:
        if p and p.exists():
            shutil.rmtree(p, ignore_errors=True)


def build_exe() -> None:
    bundle_html()

    subprocess.run(
        ["powershell", "-NoProfile", "-Command", "Stop-Process -Name 'WarriorBoard' -Force -ErrorAction SilentlyContinue"],
        check=False,
    )

    build_tmp = ROOT_DIR / "_build_tmp"
    env = os.environ.copy()
    env["PYINSTALLER_CONFIG_DIR"] = str(build_tmp / "pyi_cfg")

    icons_dir = ROOT_DIR / "assets" / "icons"
    cmd = [
        sys.executable, "-m", "PyInstaller",
        "--noconfirm", "--clean", "--noconsole", "--onefile",
        "--name", "WarriorBoard",
        "--icon", str(icons_dir / "icon.ico"),
        "--add-data", f"{OUT_HTML};.",
        "--add-data", f"{icons_dir / 'icon.ico'};.",
        "--add-data", f"{icons_dir / 'icon.png'};.",
        "--add-data", f"{icons_dir / 'titlebar_bg.png'};.",
        "--distpath", str(ROOT_DIR),
        "--workpath", str(build_tmp / "work"),
        "--specpath", str(build_tmp / "spec"),
        str(SRC_DIR / "app.py"),
    ]

    try:
        print("[BUILD] Compilando WarriorBoard.exe...")
        subprocess.run(cmd, env=env, check=True)
        exe_path = ROOT_DIR / "WarriorBoard.exe"
        print("[TEST] Executando --smoke-test...")
        subprocess.run([str(exe_path), "--smoke-test"], check=True)
        print(f"[OK] WarriorBoard.exe compilado e validado em {exe_path}")
    finally:
        clean_temp_dirs(build_tmp)


if __name__ == "__main__":
    if "--exe" in sys.argv:
        build_exe()
    else:
        bundle_html()
        clean_temp_dirs(ROOT_DIR / "_build_tmp")
