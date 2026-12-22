// ---------- PIXEL ART (MVP v1.8.0) ----------
(function () {
  const PX_DEFAULT_PALETTE = [
    '#000000', '#1f2937', '#4b5563', '#9ca3af',
    '#f3f4f6', '#ffffff', '#ef4444', '#f97316',
    '#facc15', '#84cc16', '#22c55e', '#14b8a6',
    '#38bdf8', '#3b82f6', '#8b5cf6', '#ec4899'
  ];

  const pxState = {
    open: false,
    filename: '',
    name: 'PixelArt',
    w: 16,
    h: 16,
    pixels: [],
    tool: 'pencil',
    color: '#38bdf8',
    recent: [],
    symX: false,
    symY: false,
    showGrid: true,
    zoom: 20,
    panX: 0,
    panY: 0,
    undoStack: [],
    redoStack: [],
    dirty: false,
    saveTimer: null,
    drawing: false,
    panning: false,
    spaceDown: false,
    lastCell: null,
    panStart: null,
    selectedPreset: '16'
  };

  function pxEl(id) { return document.getElementById(id); }

  function pxIdx(x, y) { return y * pxState.w + x; }

  function pxInBounds(x, y) {
    return x >= 0 && y >= 0 && x < pxState.w && y < pxState.h;
  }

  function pxNormalizeHex(v) {
    const s = String(v || '').trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(s)) return s;
    return '';
  }

  function pxPushUndo() {
    pxState.undoStack.push(pxState.pixels.slice());
    if (pxState.undoStack.length > 60) pxState.undoStack.shift();
    pxState.redoStack = [];
    pxUpdateUndoBtns();
  }

  function pxUpdateUndoBtns() {
    const u = pxEl('pxUndoBtn');
    const r = pxEl('pxRedoBtn');
    if (u) u.disabled = pxState.undoStack.length === 0;
    if (r) r.disabled = pxState.redoStack.length === 0;
  }

  function pxSetColor(hex, addRecent) {
    const c = pxNormalizeHex(hex);
    if (!c) return;
    pxState.color = c;
    const sw = pxEl('pxActiveSwatch');
    const hi = pxEl('pxHexInput');
    const cp = pxEl('pxColorPicker');
    if (sw) sw.style.background = c;
    if (hi) hi.value = c;
    if (cp) cp.value = c;
    if (addRecent) {
      pxState.recent = [c, ...pxState.recent.filter(x => x !== c)].slice(0, 8);
      pxRenderPalette();
    } else {
      document.querySelectorAll('.px-swatch').forEach(b => {
        b.classList.toggle('on', b.dataset.color === c);
      });
    }
  }

  function pxRenderPalette() {
    const pGrid = pxEl('pxPaletteGrid');
    const rGrid = pxEl('pxRecentGrid');
    if (pGrid) {
      pGrid.innerHTML = '';
      PX_DEFAULT_PALETTE.forEach(c => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'px-swatch' + (pxState.color === c ? ' on' : '');
        b.style.background = c;
        b.dataset.color = c;
        b.title = c;
        b.onclick = () => pxSetColor(c, false);
        pGrid.appendChild(b);
      });
    }
    if (rGrid) {
      rGrid.innerHTML = '';
      pxState.recent.forEach(c => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'px-swatch' + (pxState.color === c ? ' on' : '');
        b.style.background = c;
        b.dataset.color = c;
        b.title = c;
        b.onclick = () => pxSetColor(c, false);
        rGrid.appendChild(b);
      });
    }
  }

  function pxSetTool(tool) {
    pxState.tool = tool;
    document.querySelectorAll('[data-px-tool]').forEach(btn => {
      btn.classList.toggle('on', btn.dataset.pxTool === tool);
    });
  }

  function pxUpdateToggles() {
    const g = pxEl('pxGridToggleBtn');
    const sx = pxEl('pxSymXBtn');
    const sy = pxEl('pxSymYBtn');
    if (g) g.classList.toggle('on', pxState.showGrid);
    if (sx) sx.classList.toggle('on', pxState.symX);
    if (sy) sy.classList.toggle('on', pxState.symY);
  }

  function pxFitCanvas() {
    const stage = pxEl('pxStage');
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const availW = Math.max(120, rect.width - 64);
    const availH = Math.max(120, rect.height - 64);
    pxState.zoom = Math.max(2, Math.min(40, Math.floor(Math.min(availW / pxState.w, availH / pxState.h))));
    pxState.panX = 0;
    pxState.panY = 0;
    pxRender();
  }

  function pxRender() {
    const canvas = pxEl('pxCanvas');
    const stage = pxEl('pxStage');
    if (!canvas || !stage) return;
    const rect = stage.getBoundingClientRect();
    const cw = Math.max(1, Math.floor(rect.width));
    const ch = Math.max(1, Math.floor(rect.height));
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
      canvas.width = Math.floor(cw * dpr);
      canvas.height = Math.floor(ch * dpr);
      canvas.style.width = cw + 'px';
      canvas.style.height = ch + 'px';
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    const z = pxState.zoom;
    const artW = pxState.w * z;
    const artH = pxState.h * z;
    const ox = Math.floor((cw - artW) / 2 + pxState.panX);
    const oy = Math.floor((ch - artH) / 2 + pxState.panY);

    // Checkerboard background for transparency
    const chk = Math.max(4, Math.min(12, Math.floor(z / 2) || 6));
    ctx.fillStyle = '#1f1f27';
    ctx.fillRect(ox, oy, artW, artH);
    ctx.fillStyle = '#2a2a35';
    for (let y = 0; y < artH; y += chk) {
      for (let x = 0; x < artW; x += chk) {
        if (((x / chk) + (y / chk)) % 2 < 1) {
          ctx.fillRect(ox + x, oy + y, Math.min(chk, artW - x), Math.min(chk, artH - y));
        }
      }
    }

    // Pixels
    for (let y = 0; y < pxState.h; y++) {
      for (let x = 0; x < pxState.w; x++) {
        const c = pxState.pixels[pxIdx(x, y)];
        if (!c) continue;
        ctx.fillStyle = c;
        ctx.fillRect(ox + x * z, oy + y * z, z, z);
      }
    }

    // Grid
    if (pxState.showGrid && z >= 5) {
      ctx.strokeStyle = 'rgba(255,255,255,0.10)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= pxState.w; x++) {
        const lx = ox + x * z + 0.5;
        ctx.moveTo(lx, oy);
        ctx.lineTo(lx, oy + artH);
      }
      for (let y = 0; y <= pxState.h; y++) {
        const ly = oy + y * z + 0.5;
        ctx.moveTo(ox, ly);
        ctx.lineTo(ox + artW, ly);
      }
      ctx.stroke();
    }

    // Symmetry guides
    if (pxState.symX) {
      ctx.strokeStyle = 'rgba(56,189,248,0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ox + artW / 2, oy);
      ctx.lineTo(ox + artW / 2, oy + artH);
      ctx.stroke();
    }
    if (pxState.symY) {
      ctx.strokeStyle = 'rgba(236,72,153,0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ox, oy + artH / 2);
      ctx.lineTo(ox + artW, oy + artH / 2);
      ctx.stroke();
    }

    // Outer frame
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(ox - 0.5, oy - 0.5, artW + 1, artH + 1);

    const zLbl = pxEl('pxZoomLbl');
    if (zLbl) zLbl.textContent = `${z * 10}%`;
  }

  function pxClientToCell(clientX, clientY) {
    const canvas = pxEl('pxCanvas');
    const stage = pxEl('pxStage');
    if (!canvas || !stage) return null;
    const rect = stage.getBoundingClientRect();
    const z = pxState.zoom;
    const ox = Math.floor((rect.width - pxState.w * z) / 2 + pxState.panX);
    const oy = Math.floor((rect.height - pxState.h * z) / 2 + pxState.panY);
    const x = Math.floor((clientX - rect.left - ox) / z);
    const y = Math.floor((clientY - rect.top - oy) / z);
    return { x, y };
  }

  function pxApplyPoint(x, y, val) {
    const pts = [[x, y]];
    if (pxState.symX) pts.push([pxState.w - 1 - x, y]);
    if (pxState.symY) pts.push([x, pxState.h - 1 - y]);
    if (pxState.symX && pxState.symY) pts.push([pxState.w - 1 - x, pxState.h - 1 - y]);
    let changed = false;
    for (const [px, py] of pts) {
      if (!pxInBounds(px, py)) continue;
      const i = pxIdx(px, py);
      if (pxState.pixels[i] !== val) {
        pxState.pixels[i] = val;
        changed = true;
      }
    }
    return changed;
  }

  function pxDrawLine(x0, y0, x1, y1, val) {
    let dx = Math.abs(x1 - x0);
    let dy = Math.abs(y1 - y0);
    let sx = x0 < x1 ? 1 : -1;
    let sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    let changed = false;
    while (true) {
      if (pxApplyPoint(x0, y0, val)) changed = true;
      if (x0 === x1 && y0 === y1) break;
      const e2 = err * 2;
      if (e2 > -dy) { err -= dy; x0 += sx; }
      if (e2 < dx) { err += dx; y0 += sy; }
    }
    return changed;
  }

  function pxFloodFill(startX, startY, targetVal) {
    if (!pxInBounds(startX, startY)) return false;
    const orig = pxState.pixels[pxIdx(startX, startY)];
    if (orig === targetVal) return false;
    const stack = [[startX, startY]];
    const seen = new Uint8Array(pxState.w * pxState.h);
    let changed = false;
    while (stack.length > 0) {
      const [x, y] = stack.pop();
      if (!pxInBounds(x, y)) continue;
      const i = pxIdx(x, y);
      if (seen[i] || pxState.pixels[i] !== orig) continue;
      seen[i] = 1;
      if (pxApplyPoint(x, y, targetVal)) changed = true;
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    return changed;
  }

  function pxRenderExportDataUrl(scale) {
    const s = Math.max(1, Math.min(32, parseInt(scale, 10) || 1));
    const c = document.createElement('canvas');
    c.width = pxState.w * s;
    c.height = pxState.h * s;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < pxState.h; y++) {
      for (let x = 0; x < pxState.w; x++) {
        const col = pxState.pixels[pxIdx(x, y)];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(x * s, y * s, s, s);
      }
    }
    return c.toDataURL('image/png');
  }

  function pxBuildThumb() {
    const maxDim = 256;
    const s = Math.max(1, Math.min(16, Math.floor(maxDim / Math.max(pxState.w, pxState.h))));
    return pxRenderExportDataUrl(s);
  }

  function pxMarkDirty() {
    pxState.dirty = true;
    const s = pxEl('pxSaveState');
    if (s) s.textContent = '•';
    clearTimeout(pxState.saveTimer);
    pxState.saveTimer = setTimeout(() => pxSaveNow(), 600);
  }

  async function pxSaveNow() {
    clearTimeout(pxState.saveTimer);
    if (!window.pywebview?.api?.pixel_save) return;
    const payload = {
      version: 1,
      name: pxState.name,
      w: pxState.w,
      h: pxState.h,
      pixels: pxState.pixels,
      thumb: pxBuildThumb()
    };
    const res = await window.pywebview.api.pixel_save(pxState.filename || pxState.name, JSON.stringify(payload));
    if (res && res.ok) {
      pxState.filename = res.filename;
      pxState.dirty = false;
      const s = pxEl('pxSaveState');
      if (s) s.textContent = t('px.saved');
      if (typeof desktopPixelFiles !== 'undefined') desktopPixelFiles = res.files || desktopPixelFiles;
    }
  }

  function pxOpenEditor(data, filename) {
    pxState.filename = filename || '';
    pxState.name = data.name || (filename ? filename.replace(/\.pxart$/i, '') : 'PixelArt');
    pxState.w = Math.max(4, Math.min(128, parseInt(data.w, 10) || 16));
    pxState.h = Math.max(4, Math.min(128, parseInt(data.h, 10) || 16));
    const expected = pxState.w * pxState.h;
    pxState.pixels = Array.isArray(data.pixels) && data.pixels.length === expected
      ? data.pixels.map(v => (typeof v === 'string' ? v : ''))
      : new Array(expected).fill('');
    pxState.undoStack = [];
    pxState.redoStack = [];
    pxState.dirty = false;
    pxState.open = true;

    const titleEl = pxEl('pxProjectTitle');
    const dimsEl = pxEl('pxDimsBadge');
    const saveEl = pxEl('pxSaveState');
    if (titleEl) titleEl.textContent = pxState.name;
    if (dimsEl) dimsEl.textContent = `${pxState.w}×${pxState.h}`;
    if (saveEl) saveEl.textContent = '';

    pxRenderPalette();
    pxSetColor(pxState.color, false);
    pxUpdateToggles();
    pxUpdateUndoBtns();
    pxSetTool('pencil');

    const ov = pxEl('pixelArtOverlay');
    if (ov) {
      ov.classList.add('open');
      ov.setAttribute('aria-hidden', 'false');
    }
    requestAnimationFrame(() => pxFitCanvas());
  }

  async function pxCloseEditor() {
    if (pxState.dirty || !pxState.filename) await pxSaveNow();
    pxState.open = false;
    const ov = pxEl('pixelArtOverlay');
    if (ov) {
      ov.classList.remove('open');
      ov.setAttribute('aria-hidden', 'true');
    }
    if (typeof renderDashboard === 'function') renderDashboard();
  }

  window.openPixelNewModal = function () {
    const bd = pxEl('pxNewModalBackdrop');
    if (!bd) return;
    const nameInp = pxEl('pxNewNameInput');
    const n = (typeof desktopPixelFiles !== 'undefined' ? desktopPixelFiles.length : 0) + 1;
    if (nameInp) nameInp.value = `Pixel Art ${n}`;
    bd.classList.add('open');
    setTimeout(() => { if (nameInp) { nameInp.focus(); nameInp.select(); } }, 30);
  };

  window.openPixelProject = async function (filename) {
    if (!window.pywebview?.api?.pixel_load) return;
    const res = await window.pywebview.api.pixel_load(filename);
    if (res && res.ok && res.data) {
      pxOpenEditor(res.data, res.filename || filename);
    } else if (res && res.error) {
      showKbToast(res.error);
    }
  };

  window.pxRefreshList = async function () {
    if (!window.pywebview?.api?.pixel_list) return [];
    const res = await window.pywebview.api.pixel_list();
    if (res && res.ok) return res.files || [];
    return [];
  };

  window.buildDashPixelCard = function (f) {
    const card = document.createElement('div');
    card.className = 'dash-card';
    card.title = `${f.stem || f.name} (${f.w || 16}×${f.h || 16})`;

    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'dash-thumb px-dash-thumb';
    if (f.thumb) {
      const img = document.createElement('img');
      img.src = f.thumb;
      img.alt = f.stem || f.name;
      img.className = 'px-thumb-img';
      thumbWrap.appendChild(img);
    } else {
      const empty = document.createElement('div');
      empty.className = 'dash-thumb-empty';
      empty.innerHTML = `<span style="font-size:20px;opacity:.45">👾</span><span>${f.w || 16}×${f.h || 16}</span>`;
      thumbWrap.appendChild(empty);
    }

    const actions = document.createElement('div');
    actions.className = 'dash-card-actions';

    const renBtn = document.createElement('button');
    renBtn.className = 'dash-icon-btn';
    renBtn.textContent = '✏️';
    renBtn.title = t('dash.rename_tip');
    renBtn.onclick = async ev => {
      ev.stopPropagation();
      const nn = await wbPrompt(t('px.rename_prompt'), f.stem || f.name);
      if (!nn || !nn.trim()) return;
      const res = await window.pywebview.api.pixel_rename(f.name, nn.trim());
      if (res && res.ok) {
        desktopPixelFiles = res.files || [];
        renderDashboard();
      } else if (res && res.error) showKbToast(res.error);
    };
    actions.appendChild(renBtn);

    const dupBtn = document.createElement('button');
    dupBtn.className = 'dash-icon-btn';
    dupBtn.textContent = '⧉';
    dupBtn.title = t('dash.dup_tip');
    dupBtn.onclick = async ev => {
      ev.stopPropagation();
      const res = await window.pywebview.api.pixel_duplicate(f.name);
      if (res && res.ok) {
        desktopPixelFiles = res.files || [];
        renderDashboard();
      } else if (res && res.error) showKbToast(res.error);
    };
    actions.appendChild(dupBtn);

    const delBtn = document.createElement('button');
    delBtn.className = 'dash-icon-btn danger';
    delBtn.textContent = '🗑';
    delBtn.title = t('dash.del_tip');
    delBtn.onclick = async ev => {
      ev.stopPropagation();
      const ok = await wbConfirm(t('px.delete_confirm', { name: f.stem || f.name }));
      if (!ok) return;
      const res = await window.pywebview.api.pixel_delete(f.name);
      if (res && res.ok) {
        desktopPixelFiles = res.files || [];
        renderDashboard();
      } else if (res && res.error) showKbToast(res.error);
    };
    actions.appendChild(delBtn);

    thumbWrap.appendChild(actions);
    card.appendChild(thumbWrap);

    const meta = document.createElement('div');
    meta.className = 'dash-card-meta';
    const titleEl = document.createElement('div');
    titleEl.className = 'dash-card-title';
    titleEl.textContent = f.stem || f.name;
    const dateEl = document.createElement('div');
    dateEl.className = 'dash-card-date';
    dateEl.textContent = `${f.w || 16}×${f.h || 16} · ${formatDashDate(f.mtime) || ''}`;
    meta.append(titleEl, dateEl);
    card.appendChild(meta);

    card.onclick = () => window.openPixelProject(f.name);
    return card;
  };

  function pxBindEvents() {
    const bd = pxEl('pxNewModalBackdrop');
    if (bd) {
      document.querySelectorAll('#pxSizePresets button').forEach(btn => {
        btn.onclick = () => {
          pxState.selectedPreset = btn.dataset.pxSize;
          document.querySelectorAll('#pxSizePresets button').forEach(b => b.classList.toggle('on', b === btn));
          const crow = pxEl('pxCustomSizeRow');
          if (crow) crow.style.display = btn.dataset.pxSize === 'custom' ? 'flex' : 'none';
        };
      });
      pxEl('pxNewCancelBtn').onclick = () => bd.classList.remove('open');
      bd.addEventListener('click', e => { if (e.target === bd) bd.classList.remove('open'); });
      pxEl('pxNewConfirmBtn').onclick = async () => {
        const name = (pxEl('pxNewNameInput').value || '').trim() || 'Pixel Art';
        let w = 16, h = 16;
        if (pxState.selectedPreset === 'custom') {
          w = Math.max(4, Math.min(128, parseInt(pxEl('pxCustomW').value, 10) || 16));
          h = Math.max(4, Math.min(128, parseInt(pxEl('pxCustomH').value, 10) || 16));
        } else {
          w = h = parseInt(pxState.selectedPreset, 10) || 16;
        }
        bd.classList.remove('open');
        const data = { version: 1, name, w, h, pixels: new Array(w * h).fill(''), thumb: '' };
        pxOpenEditor(data, '');
        await pxSaveNow();
      };
    }

    const ov = pxEl('pixelArtOverlay');
    if (!ov) return;

    pxEl('pxBackHomeBtn').onclick = () => pxCloseEditor();
    pxEl('pxSaveBtn').onclick = () => pxSaveNow();
    pxEl('pxFitBtn').onclick = () => pxFitCanvas();
    pxEl('pxGridToggleBtn').onclick = () => { pxState.showGrid = !pxState.showGrid; pxUpdateToggles(); pxRender(); };
    pxEl('pxSymXBtn').onclick = () => { pxState.symX = !pxState.symX; pxUpdateToggles(); pxRender(); };
    pxEl('pxSymYBtn').onclick = () => { pxState.symY = !pxState.symY; pxUpdateToggles(); pxRender(); };

    pxEl('pxUndoBtn').onclick = () => {
      if (pxState.undoStack.length === 0) return;
      pxState.redoStack.push(pxState.pixels.slice());
      pxState.pixels = pxState.undoStack.pop();
      pxUpdateUndoBtns();
      pxMarkDirty();
      pxRender();
    };
    pxEl('pxRedoBtn').onclick = () => {
      if (pxState.redoStack.length === 0) return;
      pxState.undoStack.push(pxState.pixels.slice());
      pxState.pixels = pxState.redoStack.pop();
      pxUpdateUndoBtns();
      pxMarkDirty();
      pxRender();
    };

    pxEl('pxClearBtn').onclick = async () => {
      const ok = await wbConfirm(t('px.clear_confirm'));
      if (!ok) return;
      pxPushUndo();
      pxState.pixels.fill('');
      pxMarkDirty();
      pxRender();
    };

    pxEl('pxExportPngBtn').onclick = async () => {
      const scale = pxEl('pxExportScaleSel').value || '8';
      const url = pxRenderExportDataUrl(scale);
      const suggested = `${pxState.name.replace(/[^\w\-]+/g, '_') || 'pixelart'}_${pxState.w}x${pxState.h}_${scale}x.png`;
      if (window.pywebview?.api?.export_png_dialog) {
        const res = await window.pywebview.api.export_png_dialog(url, suggested);
        if (res && res.ok) showKbToast(t('px.exported'));
        else if (res && res.error) showKbToast(res.error);
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = suggested;
        a.click();
      }
    };

    document.querySelectorAll('[data-px-tool]').forEach(btn => {
      btn.onclick = () => pxSetTool(btn.dataset.pxTool);
    });

    pxEl('pxColorPicker').addEventListener('input', e => pxSetColor(e.target.value, false));
    pxEl('pxColorPicker').addEventListener('change', e => pxSetColor(e.target.value, true));
    pxEl('pxHexInput').addEventListener('change', e => pxSetColor(e.target.value, true));

    const canvas = pxEl('pxCanvas');
    canvas.addEventListener('pointerdown', e => {
      e.stopPropagation();
      if (e.button === 1 || pxState.spaceDown) {
        pxState.panning = true;
        pxState.panStart = { x: e.clientX, y: e.clientY, px: pxState.panX, py: pxState.panY };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
      const cell = pxClientToCell(e.clientX, e.clientY);
      if (!cell || !pxInBounds(cell.x, cell.y)) return;

      if (e.altKey || pxState.tool === 'eyedropper') {
        const picked = pxState.pixels[pxIdx(cell.x, cell.y)];
        if (picked) {
          pxSetColor(picked, true);
          pxSetTool('pencil');
        }
        return;
      }

      if (pxState.tool === 'bucket') {
        pxPushUndo();
        if (pxFloodFill(cell.x, cell.y, pxState.color)) {
          pxSetColor(pxState.color, true);
          pxMarkDirty();
          pxRender();
        }
        return;
      }

      pxPushUndo();
      pxState.drawing = true;
      pxState.lastCell = cell;
      canvas.setPointerCapture(e.pointerId);
      const val = (pxState.tool === 'eraser' || e.button === 2) ? '' : pxState.color;
      if (val) pxSetColor(val, true);
      if (pxApplyPoint(cell.x, cell.y, val)) {
        pxMarkDirty();
        pxRender();
      }
    });

    canvas.addEventListener('pointermove', e => {
      e.stopPropagation();
      if (pxState.panning && pxState.panStart) {
        pxState.panX = pxState.panStart.px + (e.clientX - pxState.panStart.x);
        pxState.panY = pxState.panStart.py + (e.clientY - pxState.panStart.y);
        pxRender();
        return;
      }
      const cell = pxClientToCell(e.clientX, e.clientY);
      const posEl = pxEl('pxCursorPos');
      if (posEl && cell && pxInBounds(cell.x, cell.y)) {
        posEl.textContent = `${cell.x + 1}, ${cell.y + 1}`;
      }
      if (!pxState.drawing || !cell) return;
      const val = (pxState.tool === 'eraser' || (e.buttons & 2)) ? '' : pxState.color;
      const prev = pxState.lastCell || cell;
      if (pxDrawLine(prev.x, prev.y, cell.x, cell.y, val)) {
        pxMarkDirty();
        pxRender();
      }
      pxState.lastCell = cell;
    });

    function endPointer(e) {
      if (pxState.panning) { pxState.panning = false; pxState.panStart = null; }
      if (pxState.drawing) { pxState.drawing = false; pxState.lastCell = null; }
      try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
    }
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);
    canvas.addEventListener('contextmenu', e => e.preventDefault());

    pxEl('pxStage').addEventListener('wheel', e => {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY < 0 ? 1 : -1;
      const step = pxState.zoom >= 12 ? 2 : 1;
      pxState.zoom = Math.max(2, Math.min(48, pxState.zoom + delta * step));
      pxRender();
    }, { passive: false });

    window.addEventListener('resize', () => {
      if (pxState.open) pxRender();
    });

    window.addEventListener('keydown', e => {
      if (!pxState.open) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.code === 'Space') { pxState.spaceDown = true; e.preventDefault(); e.stopPropagation(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault(); e.stopPropagation();
        if (e.shiftKey) pxEl('pxRedoBtn').click(); else pxEl('pxUndoBtn').click();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault(); e.stopPropagation();
        pxEl('pxRedoBtn').click();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault(); e.stopPropagation();
        pxSaveNow();
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'b') { pxSetTool('pencil'); e.stopPropagation(); }
      else if (k === 'e') { pxSetTool('eraser'); e.stopPropagation(); }
      else if (k === 'g') { pxSetTool('bucket'); e.stopPropagation(); }
      else if (k === 'i') { pxSetTool('eyedropper'); e.stopPropagation(); }
      else if (k === 'escape') { e.stopPropagation(); pxCloseEditor(); }
    }, true);

    window.addEventListener('keyup', e => {
      if (e.code === 'Space') pxState.spaceDown = false;
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', pxBindEvents);
  } else {
    pxBindEvents();
  }
})();
