# WarriorBoard

[English](README.md) | **Português (BR)**

**WarriorBoard** é um aplicativo desktop de quadro branco infinito, rápido e 100% local para Windows e Linux, construído com Python (`pywebview` / WebView2 no Windows, GTK/WebKitGTK no Linux) e motor gráfico em HTML5 Canvas 2D.

## Download e Instalação

Baixe a versão mais recente na página de [Releases](https://github.com/Ledesma0/WarriorBoard/releases):

- **Windows:** execute `WarriorBoard-Setup-<versão>.exe` (instalador) ou `WarriorBoard.exe` (portátil).
- **Linux (Ubuntu / Debian):** baixe o arquivo `warriorboard_<versão>_all.deb` e instale com:
  ```bash
  sudo apt install ./warriorboard_<versão>_all.deb
  ```

## Recursos

- **Canvas Infinito (HTML5 Canvas 2D):** navegação fluida (pan/zoom), *viewport culling*, mipmaps de imagem e fundos personalizáveis (liso, pontos ou grade).
- **Elementos Completos:** caixas de texto com formatação rica (*rich text*), post-its, formas geométricas, linhas dobráveis e setas conectoras inteligentes, caneta/marca-texto livre, frames, tabelas, checklists, quadros Kanban integrados e imagens (Ctrl+V, arrastar ou upload).
- **Armazenamento Local `.wboard`:** salvamento automático em arquivos locais com backups rotativos automáticos (`.backups`), associação opcional de duplo clique no Windows e suporte a modo Portátil ou Instalado.
- **Abas Nativas e Janelas Popout:** barra de abas integrada à barra de título nativa do Windows, troca rápida entre quadros e abertura em nova janela.
- **Templates e Exportação:** modelos prontos e templates personalizados, além de exportação em **PNG** (1× / 2× / 4×), **PDF** e **JSON**.
- **Interface e Atalhos Personalizáveis:** barras de ferramentas reorganizáveis, atalhos de teclado e botões laterais do mouse (modo alternar ou segurar) e interface bilíngue (**PT-BR / EN**).

## Estrutura do Projeto

```text
WarriorBoard/
├── assets/icons/        # Ícone do aplicativo (.ico / .png)
├── installer/           # Script do Inno Setup (WarriorBoard.iss)
└── src/
    ├── app.py           # Host desktop (PyWebView, barra WinForms, API de arquivos)
    ├── bundle.py        # Empacotador de módulos, minificador e build PyInstaller
    ├── build_exe.bat    # Script auxiliar de build (Windows)
    └── modules/         # Código-fonte modular (HTML, CSS e JS)
```

> O arquivo `src/warriorboard.html` é gerado automaticamente por `src/bundle.py` a partir de `src/modules/` e não é versionado no Git.

## Executando a partir do Código-Fonte

### Requisitos
- **Linux:** Python 3.12+, `python3-webview`, `python3-gi`, `gir1.2-webkit2-4.1`, `xdg-utils`
- **Windows:** Windows 10/11 com Microsoft Edge WebView2 Runtime, Python 3.12+, `pywebview` (`pyinstaller` necessário apenas para gerar o `.exe`)

```powershell
# 1. Gerar src/warriorboard.html a partir de src/modules/
python src\bundle.py

# 2. Executar o aplicativo desktop
python src\app.py
```

## Compilando o Executável (.exe)

```powershell
# Empacota os módulos, compila o WarriorBoard.exe via PyInstaller e executa o smoke test
python src\bundle.py --exe
```

## Licença

Este projeto é código aberto sob a [Licença MIT](LICENSE).
