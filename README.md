# WarriorBoard

**English** | [Português (BR)](README.pt-BR.md)

**WarriorBoard** is a fast, local-first infinite whiteboard desktop application for Windows and Linux, built with Python (`pywebview` / WebView2 on Windows, GTK/WebKitGTK on Linux) and an HTML5 Canvas 2D rendering engine.

## Download & Install

Grab the latest release from the [Releases](https://github.com/Ledesma0/WarriorBoard/releases) page:

- **Windows:** run `WarriorBoard-Setup-<version>.exe` (installer) or `WarriorBoard.exe` (portable).
- **Linux (Ubuntu / Debian):** download `warriorboard_<version>_all.deb` and install with:
  ```bash
  sudo apt install ./warriorboard_<version>_all.deb
  ```

## Features

- **Infinite Canvas (HTML5 Canvas 2D):** smooth pan/zoom, viewport culling, image mipmaps, and customizable backgrounds (solid, dots, grid).
- **Rich Elements:** rich-text boxes, sticky notes, shapes, bendable lines & smart connector arrows, freehand pen/highlighter, frames, tables, checklists, embedded Kanban boards, and images (paste, drag-and-drop, or upload).
- **Local-First `.wboard` Storage:** boards are saved automatically as local files with automatic rolling backups (`.backups`), optional Windows file association, and both Portable and Installed modes.
- **Multi-Board Tabs & Popout Windows:** native WinForms tab bar in the titlebar, quick board switching, and popout windows.
- **Templates & Export:** built-in and custom board templates, plus export to **PNG** (1× / 2× / 4×), **PDF**, and **JSON**.
- **Customizable UI & Shortcuts:** dockable/editable toolbars, custom keyboard & mouse side-button shortcuts (toggle or hold-to-use), and bilingual interface (**EN / PT-BR**).

## Project Structure

```text
WarriorBoard/
├── assets/icons/        # App icon (.ico / .png)
├── installer/           # Inno Setup script (WarriorBoard.iss)
└── src/
    ├── app.py           # Desktop host (PyWebView, WinForms titlebar, storage API)
    ├── bundle.py        # Module bundler, minifier, and PyInstaller build orchestrator
    ├── build_exe.bat    # Convenience build script (Windows)
    └── modules/         # Modular HTML, CSS, and JS source files
```

> `src/warriorboard.html` is generated automatically by `src/bundle.py` from `src/modules/` and is not tracked in Git.

## Running from Source

### Requirements
- **Linux:** Python 3.12+, `python3-webview`, `python3-gi`, `gir1.2-webkit2-4.1`, `xdg-utils`
- **Windows:** Windows 10/11 with Microsoft Edge WebView2 Runtime, Python 3.12+, `pywebview` (`pyinstaller` only needed to build `.exe`)

```powershell
# 1. Generate src/warriorboard.html from src/modules/
python src\bundle.py

# 2. Run the desktop app
python src\app.py
```

## Building the Windows Executable

```powershell
# Bundles modules, builds WarriorBoard.exe via PyInstaller, and runs the smoke test
python src\bundle.py --exe
```

## License

This project is open-source under the [MIT License](LICENSE).
