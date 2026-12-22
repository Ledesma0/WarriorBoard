// ---------- PIXEL ART (v1.8+ Layers, Shapes, Brushes, Selection, Palettes) ----------
(function () {
  const PX_BLEND_MODES = ['source-over', 'multiply', 'screen', 'overlay'];
  const PX_MAX_DIM = 4096;
  const pxState = {
    open: false,
    filename: '',
    name: 'PixelArt',
    w: 16,
    h: 16,
    layers: [],
    activeLayerId: '',
    layerSeq: 1,
    tool: 'pencil',
    color: '#38bdf8',
    secondaryColor: '#1e293b',
    hue: 198,
    sat: 0.77,
    val: 0.97,
    brushSize: 1,
    brushTip: 'square',
    pixelPerfect: false,
    tileMode: false,
    previewScale: 2,
    shadeMode: 'lighten',
    shapeFilled: false,
    strokeTouched: null,
    strokeHistory: [],
    recent: [],
    projectPalette: [],
    selMask: null,
    selFloat: null,
    selDragging: false,
    selStart: null,
    selCurr: null,
    selMoveOffset: null,
    clipboard: null,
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
    shapeStart: null,
    shapeCurr: null,
    panStart: null,
    selectedPreset: '16',
    resizeAnchor: 'center',
    tolerance: 0,
    exportBgSolid: false,
    lassoPts: [],
    gradStart: null,
    gradCurr: null,
    refImg: null,
    refOpacity: 0.4,
    hslBackup: null,
    outMode: 'outside',
    outDir: 4,
    outThick: 1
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

  function pxNewLayerId() {
    return 'l_' + Date.now().toString(36) + '_' + (pxState.layerSeq++);
  }

  function pxHexToU32(hex) {
    const c = pxNormalizeHex(hex);
    if (!c) return 0;
    const r = parseInt(c.slice(1, 3), 16);
    const g = parseInt(c.slice(3, 5), 16);
    const b = parseInt(c.slice(5, 7), 16);
    return ((0xff000000) | (b << 16) | (g << 8) | r) >>> 0;
  }

  function pxU32ToHex(u) {
    const v = u >>> 0;
    if ((v >>> 24) === 0) return '';
    const r = (v & 0xff).toString(16).padStart(2, '0');
    const g = ((v >>> 8) & 0xff).toString(16).padStart(2, '0');
    const b = ((v >>> 16) & 0xff).toString(16).padStart(2, '0');
    return '#' + r + g + b;
  }

  let pxRenderRaf = 0;
  let pxPreviewTimer = 0;
  let pxCheckerCanvas = null;
  let pxSelMaskCanvas = null;
  let pxSelMaskDirty = true;

  function pxInvalidateSelMask() {
    pxSelMaskDirty = true;
  }

  function pxEnsureSelMaskCanvas(mask) {
    if (!mask) return null;
    const w = pxState.w, h = pxState.h;
    if (!pxSelMaskCanvas || pxSelMaskCanvas.width !== w || pxSelMaskCanvas.height !== h) {
      pxSelMaskCanvas = document.createElement('canvas');
      pxSelMaskCanvas.width = w;
      pxSelMaskCanvas.height = h;
      pxSelMaskDirty = true;
    }
    if (pxSelMaskDirty) {
      const ctx = pxSelMaskCanvas.getContext('2d');
      const img = ctx.createImageData(w, h);
      const u32 = new Uint32Array(img.data.buffer);
      // Little-endian ABGR: rgba(56, 189, 248, 48) for fill, rgba(125, 211, 252, 220) for edge
      const fillCol = (0x30 << 24) | (0xf8 << 16) | (0xbd << 8) | 0x38;
      const edgeCol = (0xdc << 24) | (0xfc << 16) | (0xd3 << 8) | 0x7d;
      for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const i = row + x;
          if (!mask[i]) continue;
          const isEdge = y === 0 || y === h - 1 || x === 0 || x === w - 1 ||
            !mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w];
          u32[i] = (isEdge ? edgeCol : fillCol) >>> 0;
        }
      }
      ctx.putImageData(img, 0, 0);
      pxSelMaskDirty = false;
    }
    return pxSelMaskCanvas;
  }

  function pxScheduleRender() {
    if (pxRenderRaf) return;
    pxRenderRaf = requestAnimationFrame(() => {
      pxRenderRaf = 0;
      pxRender();
    });
  }

  function pxSchedulePreview() {
    if (pxPreviewTimer) return;
    const delay = (pxState.w * pxState.h > 262144) ? 180 : 32;
    pxPreviewTimer = setTimeout(() => {
      pxPreviewTimer = 0;
      pxRenderPreview();
    }, delay);
  }

  function pxMarkLayerFullDirty(layer) {
    if (!layer) return;
    layer.dirtyCanvas = true;
    layer.dirtyRect = null;
    layer.cachedPng = null;
  }

  function pxMarkLayerDirty(layer, x, y, w, h) {
    if (!layer) return;
    layer.cachedPng = null;
    if (layer.dirtyCanvas && !layer.dirtyRect) return;
    const x0 = Math.max(0, x);
    const y0 = Math.max(0, y);
    const x1 = Math.min(pxState.w - 1, x + (w || 1) - 1);
    const y1 = Math.min(pxState.h - 1, y + (h || 1) - 1);
    if (x0 > x1 || y0 > y1) return;
    if (!layer.dirtyRect) {
      layer.dirtyRect = { x0, y0, x1, y1 };
    } else {
      const r = layer.dirtyRect;
      if (x0 < r.x0) r.x0 = x0;
      if (y0 < r.y0) r.y0 = y0;
      if (x1 > r.x1) r.x1 = x1;
      if (y1 > r.y1) r.y1 = y1;
    }
    layer.dirtyCanvas = true;
  }

  function pxEnsureLayerCanvas(layer) {
    if (!layer.canvas || layer.canvas.width !== pxState.w || layer.canvas.height !== pxState.h) {
      const c = document.createElement('canvas');
      c.width = pxState.w;
      c.height = pxState.h;
      layer.canvas = c;
      layer.ctx = c.getContext('2d');
      layer.dirtyCanvas = true;
      layer.dirtyRect = null;
    }
    if (layer.dirtyCanvas) {
      const img = new ImageData(
        new Uint8ClampedArray(layer.pixels.buffer, layer.pixels.byteOffset, layer.pixels.byteLength),
        pxState.w,
        pxState.h
      );
      if (layer.dirtyRect) {
        const r = layer.dirtyRect;
        layer.ctx.putImageData(img, 0, 0, r.x0, r.y0, r.x1 - r.x0 + 1, r.y1 - r.y0 + 1);
      } else {
        layer.ctx.putImageData(img, 0, 0);
      }
      layer.dirtyCanvas = false;
      layer.dirtyRect = null;
    }
    return layer.canvas;
  }

  function pxClonePixels(src, expected) {
    if (src instanceof Uint32Array && src.length === expected) return src.slice();
    const out = new Uint32Array(expected);
    if (Array.isArray(src) && src.length === expected) {
      for (let i = 0; i < expected; i++) {
        out[i] = typeof src[i] === 'string' ? pxHexToU32(src[i]) : (src[i] >>> 0);
      }
    }
    return out;
  }

  function pxLoadImageToU32(dataUrl, w, h) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, 0, 0, w, h);
          const data = ctx.getImageData(0, 0, w, h).data;
          const u32 = new Uint32Array(data.buffer.slice(0));
          for (let i = 0; i < u32.length; i++) {
            const a = u32[i] >>> 24;
            if (a < 16) u32[i] = 0;
            else if (a < 255) u32[i] = (u32[i] | 0xff000000) >>> 0;
          }
          resolve(u32);
        } catch (_) {
          resolve(new Uint32Array(w * h));
        }
      };
      img.onerror = () => resolve(new Uint32Array(w * h));
      img.src = dataUrl;
    });
  }

  function pxMakeLayer(name, pixels) {
    const expected = pxState.w * pxState.h;
    return {
      id: pxNewLayerId(),
      name: name || t('px.layer_default', { n: pxState.layers.length + 1 }),
      visible: true,
      opacity: 1,
      alphaLock: false,
      locked: false,
      blendMode: 'source-over',
      pixels: pxClonePixels(pixels, expected),
      canvas: null,
      ctx: null,
      dirtyCanvas: true,
      dirtyRect: null,
      cachedPng: null
    };
  }

  function pxActiveLayer() {
    let l = pxState.layers.find(item => item.id === pxState.activeLayerId);
    if (!l && pxState.layers.length > 0) {
      l = pxState.layers[pxState.layers.length - 1];
      pxState.activeLayerId = l.id;
    }
    return l || null;
  }

  function pxActiveLayerIdx() {
    return pxState.layers.findIndex(item => item.id === pxState.activeLayerId);
  }

  function pxSnapshot() {
    return {
      w: pxState.w,
      h: pxState.h,
      activeLayerId: pxState.activeLayerId,
      layers: pxState.layers.map(l => ({
        id: l.id,
        name: l.name,
        visible: l.visible,
        opacity: l.opacity,
        alphaLock: Boolean(l.alphaLock),
        locked: Boolean(l.locked),
        blendMode: PX_BLEND_MODES.includes(l.blendMode) ? l.blendMode : 'source-over',
        pixels: l.pixels.slice()
      }))
    };
  }

  function pxRestoreSnapshot(snap) {
    if (!snap) return;
    pxState.w = snap.w;
    pxState.h = snap.h;
    pxState.layers = snap.layers.map(l => ({
      id: l.id,
      name: l.name,
      visible: l.visible !== false,
      opacity: typeof l.opacity === 'number' ? Math.max(0, Math.min(1, l.opacity)) : 1,
      alphaLock: Boolean(l.alphaLock),
      locked: Boolean(l.locked),
      blendMode: PX_BLEND_MODES.includes(l.blendMode) ? l.blendMode : 'source-over',
      pixels: l.pixels.slice(),
      canvas: null,
      ctx: null,
      dirtyCanvas: true,
      dirtyRect: null,
      cachedPng: null
    }));
    pxState.activeLayerId = snap.activeLayerId;
    pxState.selMask = null;
    pxInvalidateSelMask();
    pxState.selFloat = null;
    pxUpdateDimsBadge();
    pxRenderLayers();
    pxUpdateUndoBtns();
  }

  function pxPushUndo() {
    const pxCount = pxState.w * pxState.h;
    const maxUndo = pxCount > 4194304 ? 3 : (pxCount > 1048576 ? 6 : (pxCount > 262144 ? 15 : 40));
    pxState.undoStack.push(pxSnapshot());
    while (pxState.undoStack.length > maxUndo) pxState.undoStack.shift();
    pxState.redoStack = [];
    pxUpdateUndoBtns();
  }

  function pxUpdateUndoBtns() {
    const u = pxEl('pxUndoBtn');
    const r = pxEl('pxRedoBtn');
    if (u) u.disabled = pxState.undoStack.length === 0;
    if (r) r.disabled = pxState.redoStack.length === 0;
  }

  function pxUpdateDimsBadge() {
    const dimsEl = pxEl('pxDimsBadge');
    if (dimsEl) dimsEl.textContent = `${pxState.w}×${pxState.h}`;
    const sbDims = pxEl('pxStatusDims');
    if (sbDims) sbDims.textContent = `${pxState.w}×${pxState.h}`;
  }

  function pxCheckUnlocked(layer) {
    if (!layer) return false;
    if (layer.locked) {
      showKbToast(t('px.layer_locked_msg'));
      return false;
    }
    return true;
  }

  function pxColorMatches(u1, u2, tol) {
    if (u1 === u2) return true;
    if (tol <= 0) return false;
    const a1 = u1 >>> 24, a2 = u2 >>> 24;
    if ((a1 === 0) !== (a2 === 0)) return false;
    const dr = (u1 & 0xff) - (u2 & 0xff);
    const dg = ((u1 >>> 8) & 0xff) - ((u2 >>> 8) & 0xff);
    const db = ((u1 >>> 16) & 0xff) - ((u2 >>> 16) & 0xff);
    const maxDiff = Math.max(Math.abs(dr), Math.abs(dg), Math.abs(db));
    return maxDiff <= Math.round(tol * 2.55);
  }

  function pxUpdateStatusBar(cell) {
    if (cell && pxInBounds(cell.x, cell.y)) {
      const posEl = pxEl('pxCursorPos');
      if (posEl) posEl.textContent = `${cell.x + 1}, ${cell.y + 1}`;
      const col = pxSampleVisibleColor(cell.x, cell.y);
      const sw = pxEl('pxStatusSwatch');
      const colEl = pxEl('pxStatusColor');
      if (sw) sw.style.background = col || 'transparent';
      if (colEl) colEl.textContent = col ? col.toUpperCase() : '—';
    }
    const selEl = pxEl('pxStatusSel');
    if (selEl) {
      if (pxState.selFloat) {
        selEl.textContent = `Sel: ${pxState.selFloat.w}×${pxState.selFloat.h}`;
      } else if (pxState.selDragging === 'rect' && pxState.selStart && pxState.selCurr) {
        const w = Math.abs(pxState.selCurr.x - pxState.selStart.x) + 1;
        const h = Math.abs(pxState.selCurr.y - pxState.selStart.y) + 1;
        selEl.textContent = `Sel: ${w}×${h}`;
      } else if (pxState.selMask) {
        const b = pxSelBounds(pxState.selMask);
        selEl.textContent = b ? `Sel: ${b.x1 - b.x0 + 1}×${b.y1 - b.y0 + 1}` : '';
      } else {
        selEl.textContent = '';
      }
    }
  }

  function pxHexToRgb(hex) {
    const c = pxNormalizeHex(hex) || '#000000';
    return {
      r: parseInt(c.slice(1, 3), 16),
      g: parseInt(c.slice(3, 5), 16),
      b: parseInt(c.slice(5, 7), 16)
    };
  }

  function pxRgbToHex(r, g, b) {
    const clamp = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return '#' + clamp(r) + clamp(g) + clamp(b);
  }

  function pxRgbToHsv(r, g, b) {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
    const d = max - min;
    let h = 0;
    if (d !== 0) {
      if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
      else if (max === gn) h = ((bn - rn) / d + 2) * 60;
      else h = ((rn - gn) / d + 4) * 60;
    }
    const s = max === 0 ? 0 : d / max;
    return { h, s, v: max };
  }

  function pxHsvToRgb(h, s, v) {
    const hh = ((h % 360) + 360) % 360;
    const c = v * s;
    const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
    const m = v - c;
    let r = 0, g = 0, b = 0;
    if (hh < 60) { r = c; g = x; }
    else if (hh < 120) { r = x; g = c; }
    else if (hh < 180) { g = c; b = x; }
    else if (hh < 240) { g = x; b = c; }
    else if (hh < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return {
      r: Math.round((r + m) * 255),
      g: Math.round((g + m) * 255),
      b: Math.round((b + m) * 255)
    };
  }

  function pxDrawSvCanvas() {
    const sv = pxEl('pxSvCanvas');
    if (!sv) return;
    const ctx = sv.getContext('2d');
    const w = sv.width, h = sv.height;
    ctx.fillStyle = `hsl(${pxState.hue}, 100%, 50%)`;
    ctx.fillRect(0, 0, w, h);

    const whiteGrad = ctx.createLinearGradient(0, 0, w, 0);
    whiteGrad.addColorStop(0, 'rgba(255,255,255,1)');
    whiteGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = whiteGrad;
    ctx.fillRect(0, 0, w, h);

    const blackGrad = ctx.createLinearGradient(0, 0, 0, h);
    blackGrad.addColorStop(0, 'rgba(0,0,0,0)');
    blackGrad.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = blackGrad;
    ctx.fillRect(0, 0, w, h);
  }

  function pxSyncColorControls(rgb) {
    const sw = pxEl('pxActiveSwatch');
    const hi = pxEl('pxHexInput');
    const hueEl = pxEl('pxHueSlider');
    const cur = pxEl('pxSvCursor');
    const rEl = pxEl('pxRgbR');
    const gEl = pxEl('pxRgbG');
    const bEl = pxEl('pxRgbB');
    if (sw) sw.style.background = pxState.color;
    if (hi && document.activeElement !== hi) hi.value = pxState.color;
    if (hueEl) hueEl.value = String(Math.round(pxState.hue));
    if (cur) {
      cur.style.left = `${(pxState.sat * 100).toFixed(2)}%`;
      cur.style.top = `${((1 - pxState.val) * 100).toFixed(2)}%`;
    }
    if (rEl && document.activeElement !== rEl) rEl.value = String(rgb.r);
    if (gEl && document.activeElement !== gEl) gEl.value = String(rgb.g);
    if (bEl && document.activeElement !== bEl) bEl.value = String(rgb.b);
    pxDrawSvCanvas();
  }

  function pxSetColor(hex, addRecent) {
    const c = pxNormalizeHex(hex);
    if (!c) return;
    pxState.color = c;
    const rgb = pxHexToRgb(c);
    const hsv = pxRgbToHsv(rgb.r, rgb.g, rgb.b);
    if (hsv.s > 0.001) pxState.hue = hsv.h;
    pxState.sat = hsv.s;
    pxState.val = hsv.v;
    pxSyncColorControls(rgb);
    if (addRecent) {
      pxState.recent = [c, ...pxState.recent.filter(x => x !== c)].slice(0, 8);
      pxRenderPalette();
    } else {
      document.querySelectorAll('.px-swatch').forEach(b => {
        b.classList.toggle('on', b.dataset.color === c);
      });
    }
  }

  function pxSetHsv(h, s, v, addRecent) {
    pxState.hue = Math.max(0, Math.min(360, h));
    pxState.sat = Math.max(0, Math.min(1, s));
    pxState.val = Math.max(0, Math.min(1, v));
    const rgb = pxHsvToRgb(pxState.hue, pxState.sat, pxState.val);
    pxState.color = pxRgbToHex(rgb.r, rgb.g, rgb.b);
    pxSyncColorControls(rgb);
    if (addRecent) {
      pxState.recent = [pxState.color, ...pxState.recent.filter(x => x !== pxState.color)].slice(0, 8);
      pxRenderPalette();
    } else {
      document.querySelectorAll('.px-swatch').forEach(b => {
        b.classList.toggle('on', b.dataset.color === pxState.color);
      });
    }
  }

  function pxSwapColors() {
    const tmp = pxState.color;
    pxState.color = pxState.secondaryColor;
    pxState.secondaryColor = tmp;
    const sec = pxEl('pxSecondarySwatch');
    if (sec) sec.style.background = pxState.secondaryColor;
    pxSetColor(pxState.color, false);
  }

  function pxRenderProjectPalette() {
    const grid = pxEl('pxProjectPalGrid');
    if (!grid) return;
    grid.innerHTML = '';
    pxState.projectPalette.forEach(c => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'px-swatch' + (pxState.color === c ? ' on' : '');
      b.style.background = c;
      b.dataset.color = c;
      b.title = c;
      b.onclick = () => pxSetColor(c, false);
      grid.appendChild(b);
    });
  }

  function pxExtractProjectPalette() {
    const found = [];
    const seen = new Set();
    for (const layer of pxState.layers) {
      if (!layer.visible || layer.opacity <= 0) continue;
      const p = layer.pixels;
      for (let i = 0; i < p.length; i++) {
        const u = p[i];
        if (u === 0 || seen.has(u)) continue;
        seen.add(u);
        const c = pxU32ToHex(u);
        if (c) found.push(c);
        if (found.length >= 64) break;
      }
      if (found.length >= 64) break;
    }
    pxState.projectPalette = found.slice(0, 64);
    pxRenderProjectPalette();
    showKbToast(t('px.pal_extracted', { n: pxState.projectPalette.length }));
  }

  function pxImportPaletteText(text) {
    const colors = [];
    const seen = new Set();
    const lines = String(text || '').split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith('#') && !/^#[0-9a-f]{6}$/i.test(line)) continue;
      const hexMatch = line.match(/^#?([0-9a-f]{6})$/i);
      if (hexMatch) {
        const c = '#' + hexMatch[1].toLowerCase();
        if (!seen.has(c)) { seen.add(c); colors.push(c); }
        continue;
      }
      const gplMatch = line.match(/^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})(?:\s|$)/);
      if (gplMatch) {
        const r = Math.min(255, parseInt(gplMatch[1], 10));
        const g = Math.min(255, parseInt(gplMatch[2], 10));
        const b = Math.min(255, parseInt(gplMatch[3], 10));
        const c = pxRgbToHex(r, g, b);
        if (!seen.has(c)) { seen.add(c); colors.push(c); }
      }
    }
    if (colors.length === 0) {
      showKbToast(t('px.pal_invalid'));
      return;
    }
    pxState.projectPalette = colors.slice(0, 64);
    pxRenderProjectPalette();
    showKbToast(t('px.pal_imported', { n: pxState.projectPalette.length }));
  }

  function pxRenderPalette() {
    const sec = pxEl('pxSecondarySwatch');
    if (sec) sec.style.background = pxState.secondaryColor;
    const rGrid = pxEl('pxRecentGrid');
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
    pxRenderProjectPalette();
  }

  function pxRenderLayers() {
    const list = pxEl('pxLayersList');
    const opRange = pxEl('pxLayerOpacity');
    const opVal = pxEl('pxLayerOpacityVal');
    const blendSel = pxEl('pxLayerBlend');
    const mergeBtn = pxEl('pxLayerMergeBtn');
    const active = pxActiveLayer();

    if (opRange && opVal && active) {
      const pct = Math.round((active.opacity ?? 1) * 100);
      opRange.value = String(pct);
      opVal.textContent = `${pct}%`;
    }
    if (blendSel && active) {
      blendSel.value = PX_BLEND_MODES.includes(active.blendMode) ? active.blendMode : 'source-over';
    }
    if (mergeBtn) {
      mergeBtn.disabled = pxActiveLayerIdx() <= 0;
    }
    if (!list) return;
    list.innerHTML = '';

    // Display top layer first
    for (let i = pxState.layers.length - 1; i >= 0; i--) {
      const layer = pxState.layers[i];
      const row = document.createElement('div');
      row.className = 'px-layer-row' +
        (layer.id === pxState.activeLayerId ? ' on' : '') +
        (layer.visible ? '' : ' hidden-layer');
      row.onclick = () => {
        pxState.activeLayerId = layer.id;
        pxRenderLayers();
      };

      const eyeBtn = document.createElement('button');
      eyeBtn.type = 'button';
      eyeBtn.className = 'px-layer-btn';
      eyeBtn.textContent = layer.visible ? '👁' : '🚫';
      eyeBtn.title = layer.visible ? 'Ocultar' : 'Mostrar';
      eyeBtn.onclick = ev => {
        ev.stopPropagation();
        pxPushUndo();
        layer.visible = !layer.visible;
        pxRenderLayers();
        pxMarkDirty();
        pxRender();
      };

      const nameEl = document.createElement('span');
      nameEl.className = 'px-layer-name';
      nameEl.textContent = layer.name;
      nameEl.title = layer.name;
      nameEl.ondblclick = async ev => {
        ev.stopPropagation();
        const nn = await wbPrompt(t('px.layer_rename'), layer.name);
        if (!nn || !nn.trim()) return;
        pxPushUndo();
        layer.name = nn.trim();
        pxRenderLayers();
        pxMarkDirty();
      };

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'px-layer-btn';
      upBtn.textContent = '↑';
      upBtn.disabled = i === pxState.layers.length - 1;
      upBtn.onclick = ev => {
        ev.stopPropagation();
        if (i >= pxState.layers.length - 1) return;
        pxPushUndo();
        const tmp = pxState.layers[i + 1];
        pxState.layers[i + 1] = layer;
        pxState.layers[i] = tmp;
        pxRenderLayers();
        pxMarkDirty();
        pxRender();
      };

      const dnBtn = document.createElement('button');
      dnBtn.type = 'button';
      dnBtn.className = 'px-layer-btn';
      dnBtn.textContent = '↓';
      dnBtn.disabled = i === 0;
      dnBtn.onclick = ev => {
        ev.stopPropagation();
        if (i <= 0) return;
        pxPushUndo();
        const tmp = pxState.layers[i - 1];
        pxState.layers[i - 1] = layer;
        pxState.layers[i] = tmp;
        pxRenderLayers();
        pxMarkDirty();
        pxRender();
      };

      const alphaBtn = document.createElement('button');
      alphaBtn.type = 'button';
      alphaBtn.className = 'px-layer-btn' + (layer.alphaLock ? ' lock-on' : '');
      alphaBtn.textContent = 'A';
      alphaBtn.title = t('px.alpha_lock');
      alphaBtn.onclick = ev => {
        ev.stopPropagation();
        pxPushUndo();
        layer.alphaLock = !layer.alphaLock;
        pxRenderLayers();
        pxMarkDirty();
      };

      const lockBtn = document.createElement('button');
      lockBtn.type = 'button';
      lockBtn.className = 'px-layer-btn' + (layer.locked ? ' hard-lock-on' : '');
      lockBtn.textContent = layer.locked ? '🔒' : '🔓';
      lockBtn.title = t('px.layer_lock');
      lockBtn.onclick = ev => {
        ev.stopPropagation();
        pxPushUndo();
        layer.locked = !layer.locked;
        pxRenderLayers();
        pxMarkDirty();
      };

      const dupBtn = document.createElement('button');
      dupBtn.type = 'button';
      dupBtn.className = 'px-layer-btn';
      dupBtn.textContent = '⧉';
      dupBtn.onclick = ev => {
        ev.stopPropagation();
        pxPushUndo();
        const copy = pxMakeLayer(layer.name + ' (cópia)', layer.pixels.slice());
        copy.visible = layer.visible;
        copy.opacity = layer.opacity;
        copy.alphaLock = Boolean(layer.alphaLock);
        copy.locked = false;
        copy.blendMode = layer.blendMode || 'source-over';
        pxState.layers.splice(i + 1, 0, copy);
        pxState.activeLayerId = copy.id;
        pxRenderLayers();
        pxMarkDirty();
        pxRender();
      };

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'px-layer-btn danger';
      delBtn.textContent = '×';
      delBtn.disabled = pxState.layers.length <= 1 || layer.locked;
      delBtn.onclick = ev => {
        ev.stopPropagation();
        if (pxState.layers.length <= 1 || !pxCheckUnlocked(layer)) return;
        pxPushUndo();
        pxState.layers.splice(i, 1);
        if (pxState.activeLayerId === layer.id) {
          pxState.activeLayerId = pxState.layers[Math.min(i, pxState.layers.length - 1)].id;
        }
        pxRenderLayers();
        pxMarkDirty();
        pxRender();
      };

      row.append(eyeBtn, nameEl, alphaBtn, lockBtn, upBtn, dnBtn, dupBtn, delBtn);
      list.appendChild(row);
    }
  }

  // =========================================================================
  // Tool definitions, groups, flyout & customizable toolbar (like whiteboard)
  // =========================================================================
  const PX_SHAPE_TOOLS = [
    'line', 'rect', 'square', 'circle', 'ellipse', 'oval',
    'triangle', 'tri_right', 'tri_left', 'pentagon', 'hexagon', 'heptagon',
    'trapezoid', 'parallelogram', 'prism', 'star', 'asterisk', 'cross_x',
    'brace_left', 'brace_right', 'arrow_right', 'arrow_left', 'arrow_up',
    'arrow_down', 'arrow_both'
  ];
  const PX_SHAPE_SET = new Set(PX_SHAPE_TOOLS);
  function pxIsShapeTool(tool) { return PX_SHAPE_SET.has(tool); }

  const PX_TOOL_DEFS = {
    select:        { key: 'px.tool.select',        svg: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 2.5" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="1"/></svg>' },
    lasso:         { key: 'px.tool.lasso',         svg: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18c-3-1-4.5-4.2-3.5-7.5C4.8 6 9 4 13.5 4.8c4.2.7 7 3.8 6.5 7.5-.5 3.6-4.2 6.2-8.5 5.9"/><circle cx="7.5" cy="18.5" r="2"/></svg>' },
    wand:          { key: 'px.tool.wand',          svg: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 4-1 1 5 5 1-1a2.12 2.12 0 0 0 0-3l-2-2a2.12 2.12 0 0 0-3 0Z"/><path d="M14 5 3 16a2.12 2.12 0 0 0 3 3L17 8"/><path d="M5 3v4M3 5h4M19 15v4M17 17h4"/></svg>' },
    pencil:        { key: 'px.tool.pencil',        svg: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>' },
    eraser:        { key: 'px.tool.eraser',        svg: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/></svg>' },
    replace:       { key: 'px.tool.replace',       svg: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>' },
    dither:        { key: 'px.tool.dither',        svg: '<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" stroke="none"><rect x="4" y="4" width="5" height="5" rx="0.6"/><rect x="15" y="4" width="5" height="5" rx="0.6"/><rect x="9.5" y="9.5" width="5" height="5" rx="0.6"/><rect x="4" y="15" width="5" height="5" rx="0.6"/><rect x="15" y="15" width="5" height="5" rx="0.6"/></svg>' },
    gradient:      { key: 'px.tool.gradient',      svg: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><rect x="5" y="6" width="3" height="3" fill="currentColor" stroke="none"/><rect x="5" y="10.5" width="3" height="3" fill="currentColor" stroke="none"/><rect x="5" y="15" width="3" height="3" fill="currentColor" stroke="none"/><rect x="9.5" y="8" width="2.5" height="2.5" fill="currentColor" stroke="none"/><rect x="9.5" y="13" width="2.5" height="2.5" fill="currentColor" stroke="none"/><rect x="14" y="10.5" width="2" height="2" fill="currentColor" stroke="none"/></svg>' },
    spray:         { key: 'px.tool.spray',         svg: '<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="12" cy="12" r="1.7"/><circle cx="7" cy="9" r="1.3"/><circle cx="16.5" cy="7.5" r="1.2"/><circle cx="8" cy="15.5" r="1.4"/><circle cx="16.5" cy="15.5" r="1.6"/><circle cx="12" cy="5.5" r="1.1"/><circle cx="12.5" cy="18.5" r="1.2"/><circle cx="4.5" cy="12.5" r="1"/><circle cx="19.5" cy="11.5" r="1.1"/></svg>' },
    shade:         { key: 'px.tool.shade',         svg: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><path d="M12 4v16" stroke-width="1.5"/><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" opacity="0.75"/></svg>' },
    bucket:        { key: 'px.tool.bucket',        svg: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m19 11-8-8-8.6 8.6a2 2 0 0 0 0 2.8l5.2 5.2c.8.8 2 .8 2.8 0L19 11Z"/><path d="m5 2 5 5"/><path d="M2 13h15"/><path d="M22 20a2 2 0 1 1-4 0c0-1.6 1.7-2.4 2-4 .3 1.6 2 2.4 2 4Z"/></svg>' },
    eyedropper:    { key: 'px.tool.eyedropper',    svg: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/></svg>' },
    line:          { key: 'px.tool.line',          svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="14" x2="15" y2="4"/></svg>' },
    rect:          { key: 'px.tool.rect',          svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="4.5" width="14" height="9" rx="1.6"/></svg>' },
    square:        { key: 'px.tool.square',        svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.5" y="3.5" width="11" height="11" rx="1.6"/></svg>' },
    circle:        { key: 'px.tool.circle',        svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="9" r="6.3"/></svg>' },
    ellipse:       { key: 'px.tool.ellipse',       svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8"><ellipse cx="9" cy="9" rx="7" ry="4.8"/></svg>' },
    oval:          { key: 'px.tool.oval',          svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="1.8" y="5" width="14.4" height="8" rx="4"/></svg>' },
    triangle:      { key: 'px.tool.triangle',      svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="9,2.8 15.5,14.8 2.5,14.8"/></svg>' },
    tri_right:     { key: 'px.tool.tri_right',     svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="3.5,2.5 15,9 3.5,15.5"/></svg>' },
    tri_left:      { key: 'px.tool.tri_left',      svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="14.5,2.5 14.5,15.5 3,9"/></svg>' },
    pentagon:      { key: 'px.tool.pentagon',      svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="9,2.3 15.4,6.9 13,14.4 5,14.4 2.6,6.9"/></svg>' },
    hexagon:       { key: 'px.tool.hexagon',       svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="5.5,3 12.5,3 16,9 12.5,15 5.5,15 2,9"/></svg>' },
    heptagon:      { key: 'px.tool.heptagon',      svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="9,2 14.2,4.5 15.6,10.2 11.9,14.9 6.1,14.9 2.4,10.2 3.8,4.5"/></svg>' },
    trapezoid:     { key: 'px.tool.trapezoid',     svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="4.8,4 13.2,4 16,14 2,14"/></svg>' },
    parallelogram: { key: 'px.tool.parallelogram', svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="5.2,4.2 15.8,4.2 12.8,13.8 2.2,13.8"/></svg>' },
    prism:         { key: 'px.tool.prism',         svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6"><polygon points="7,4.5 11.5,2 16,12.5 11.5,15.5 2.5,15.5"/><line x1="7" y1="4.5" x2="11.5" y2="15.5"/></svg>' },
    star:          { key: 'px.tool.star',          svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6"><polygon points="9,2.2 11,6.5 15.7,7.1 12.2,10.3 13.1,15 9,12.7 4.9,15 5.8,10.3 2.3,7.1 7,6.5"/></svg>' },
    asterisk:      { key: 'px.tool.asterisk',      svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.3"><polygon points="8.22,2.2 9.78,2.2 9.78,7.65 14.5,4.92 15.28,6.28 10.56,9 15.28,11.72 14.5,13.08 9.78,10.35 9.78,15.8 8.22,15.8 8.22,10.35 3.5,13.08 2.72,11.72 7.44,9 2.72,6.28 3.5,4.92 8.22,7.65"/></svg>' },
    cross_x:       { key: 'px.tool.cross_x',       svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.4"><polygon points="4.5,2.7 9,7.2 13.5,2.7 15.3,4.5 10.8,9 15.3,13.5 13.5,15.3 9,10.8 4.5,15.3 2.7,13.5 7.2,9 2.7,4.5"/></svg>' },
    brace_left:    { key: 'px.tool.brace_left',    svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M13 2.5C10.2 2.5 9.5 4 9.5 6.8C9.5 8 8 9 5.5 9C8 9 9.5 10 9.5 11.2C9.5 14 10.2 15.5 13 15.5"/></svg>' },
    brace_right:   { key: 'px.tool.brace_right',   svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M5 2.5C7.8 2.5 8.5 4 8.5 6.8C8.5 8 10 9 12.5 9C10 9 8.5 10 8.5 11.2C8.5 14 7.8 15.5 5 15.5"/></svg>' },
    arrow_right:   { key: 'px.tool.arrow_right',   svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6"><polygon points="2,6.5 10.5,6.5 10.5,3.2 16,9 10.5,14.8 10.5,11.5 2,11.5"/></svg>' },
    arrow_left:    { key: 'px.tool.arrow_left',    svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6"><polygon points="16,6.5 7.5,6.5 7.5,3.2 2,9 7.5,14.8 7.5,11.5 16,11.5"/></svg>' },
    arrow_up:      { key: 'px.tool.arrow_up',      svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6"><polygon points="6.5,16 6.5,7.5 3.2,7.5 9,2 14.8,7.5 11.5,7.5 11.5,16"/></svg>' },
    arrow_down:    { key: 'px.tool.arrow_down',    svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6"><polygon points="6.5,2 6.5,10.5 3.2,10.5 9,16 14.8,10.5 11.5,10.5 11.5,2"/></svg>' },
    arrow_both:    { key: 'px.tool.arrow_both',    svg: '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5"><polygon points="1.5,9 5.5,4.2 5.5,6.8 12.5,6.8 12.5,4.2 16.5,9 12.5,13.8 12.5,11.2 5.5,11.2 5.5,13.8"/></svg>' }
  };

  const PX_TB_STORAGE = 'wb_px_toolbar_layout_v1';
  const PX_SB_STORAGE = 'wb_px_sidebar_layout_v1';

  function pxDefaultToolbarLayout() {
    return [
      { kind: 'group', id: 'grp_select', nameKey: 'px.grp.select', active: 'select', items: ['select', 'lasso', 'wand'] },
      { kind: 'tool', id: 'pencil' },
      { kind: 'tool', id: 'eraser' },
      { kind: 'group', id: 'grp_brushes', nameKey: 'px.grp.brushes', active: 'dither', items: ['dither', 'gradient', 'spray', 'shade', 'replace'] },
      { kind: 'tool', id: 'bucket' },
      { kind: 'tool', id: 'eyedropper' },
      { kind: 'tool', id: 'line' },
      { kind: 'group', id: 'grp_shapes', nameKey: 'px.grp.shapes', active: 'rect', items: PX_SHAPE_TOOLS.filter(x => x !== 'line') }
    ];
  }

  let pxToolbarLayout = pxDefaultToolbarLayout();
  let pxOrganizeMode = false;
  let pxOpenFlyoutId = null;

  function pxLoadToolbarLayout() {
    try {
      const raw = JSON.parse(localStorage.getItem(PX_TB_STORAGE) || 'null');
      if (!Array.isArray(raw) || !raw.length) return;
      const seen = new Set();
      const valid = [];
      for (const entry of raw) {
        if (entry && entry.kind === 'tool' && PX_TOOL_DEFS[entry.id] && !seen.has(entry.id)) {
          seen.add(entry.id);
          valid.push({ kind: 'tool', id: entry.id });
        } else if (entry && entry.kind === 'group' && Array.isArray(entry.items)) {
          const items = entry.items.filter(id => PX_TOOL_DEFS[id] && !seen.has(id) && (seen.add(id), true));
          if (items.length === 1) valid.push({ kind: 'tool', id: items[0] });
          else if (items.length > 1) valid.push({
            kind: 'group',
            id: entry.id || ('grp_' + Math.random().toString(36).slice(2, 7)),
            nameKey: entry.nameKey || 'px.grp.shapes',
            active: items.includes(entry.active) ? entry.active : items[0],
            items
          });
        }
      }
      const missing = Object.keys(PX_TOOL_DEFS).filter(id => !seen.has(id));
      if (missing.length) {
        const shapeGrp = valid.find(e => e.kind === 'group' && e.id === 'grp_shapes');
        for (const id of missing) {
          if (pxIsShapeTool(id) && shapeGrp) shapeGrp.items.push(id);
          else valid.push({ kind: 'tool', id });
        }
      }
      if (valid.length) pxToolbarLayout = valid;
    } catch (_) {}
  }

  function pxSaveToolbarLayout() {
    try { localStorage.setItem(PX_TB_STORAGE, JSON.stringify(pxToolbarLayout)); } catch (_) {}
  }

  function pxCloseFlyout() {
    pxOpenFlyoutId = null;
    const fly = pxEl('pxToolFlyout');
    if (fly) { fly.classList.remove('open'); fly.setAttribute('aria-hidden', 'true'); }
  }

  function pxOpenFlyout(group, anchorBtn) {
    const fly = pxEl('pxToolFlyout');
    if (!fly || !group || !anchorBtn) return;
    if (pxOpenFlyoutId === group.id && fly.classList.contains('open')) {
      pxCloseFlyout();
      return;
    }
    pxOpenFlyoutId = group.id;
    fly.innerHTML = '';
    const hdr = document.createElement('div');
    hdr.className = 'px-flyout-hdr';
    const title = document.createElement('span');
    title.textContent = t(group.nameKey || 'px.grp.shapes');
    hdr.appendChild(title);
    fly.appendChild(hdr);

    const wrap = document.createElement('div');
    wrap.className = group.items.length > 5 ? 'px-flyout-grid' : 'px-flyout-list';
    const isGrid = group.items.length > 5;
    for (const tid of group.items) {
      const def = PX_TOOL_DEFS[tid];
      if (!def) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'px-flyout-item' + (pxState.tool === tid ? ' on' : '');
      b.title = t(def.key);
      b.innerHTML = def.svg + (isGrid ? '' : `<span class="px-flyout-lbl">${t(def.key)}</span>`);
      b.onclick = ev => {
        ev.stopPropagation();
        if (pxOrganizeMode) {
          group.items = group.items.filter(x => x !== tid);
          if (group.active === tid) group.active = group.items[0];
          const gi = pxToolbarLayout.indexOf(group);
          if (group.items.length === 1) {
            pxToolbarLayout.splice(gi, 1, { kind: 'tool', id: group.items[0] }, { kind: 'tool', id: tid });
          } else {
            pxToolbarLayout.splice(gi + 1, 0, { kind: 'tool', id: tid });
          }
          pxSaveToolbarLayout();
          pxCloseFlyout();
          pxRenderToolbar();
          return;
        }
        group.active = tid;
        pxSaveToolbarLayout();
        pxSetTool(tid);
        pxCloseFlyout();
      };
      wrap.appendChild(b);
    }
    fly.appendChild(wrap);
    if (pxOrganizeMode) {
      const hint = document.createElement('div');
      hint.className = 'px-tools-org-hint';
      hint.textContent = 'Clique para tirar do grupo';
      fly.appendChild(hint);
    }

    const r = anchorBtn.getBoundingClientRect();
    fly.style.left = `${Math.round(r.right + 8)}px`;
    fly.style.top = `${Math.max(52, Math.min(window.innerHeight - 260, Math.round(r.top)))}px`;
    fly.classList.add('open');
    fly.setAttribute('aria-hidden', 'false');
  }

  function pxRenderToolbar() {
    const bar = pxEl('pxToolsBar');
    if (!bar) return;
    bar.innerHTML = '';

    pxToolbarLayout.forEach((entry, idx) => {
      const isGrp = entry.kind === 'group';
      const activeId = isGrp ? (entry.items.includes(entry.active) ? entry.active : entry.items[0]) : entry.id;
      const def = PX_TOOL_DEFS[activeId];
      if (!def) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'px-tool-btn' + (isGrp ? ' is-group' : '');
      const isOn = isGrp ? entry.items.includes(pxState.tool) : (pxState.tool === activeId);
      if (isOn) btn.classList.add('on');
      btn.dataset.pxEntryIdx = String(idx);
      btn.dataset.pxTool = activeId;
      btn.title = isGrp ? `${t(entry.nameKey || 'px.grp.shapes')}: ${t(def.key)}` : t(def.key);
      btn.innerHTML = def.svg;
      btn.draggable = pxOrganizeMode;

      btn.onclick = ev => {
        ev.stopPropagation();
        if (isGrp) {
          if (!pxOrganizeMode && pxState.tool !== activeId && entry.items.includes(activeId)) {
            pxSetTool(activeId);
          }
          pxOpenFlyout(entry, btn);
        } else {
          pxCloseFlyout();
          if (!pxOrganizeMode) pxSetTool(activeId);
        }
      };

      if (pxOrganizeMode) {
        btn.addEventListener('dragstart', ev => {
          ev.dataTransfer.effectAllowed = 'move';
          ev.dataTransfer.setData('text/plain', String(idx));
          btn.classList.add('dragging');
        });
        btn.addEventListener('dragend', () => {
          btn.classList.remove('dragging');
          bar.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
        });
        btn.addEventListener('dragover', ev => {
          ev.preventDefault();
          ev.dataTransfer.dropEffect = 'move';
          btn.classList.add('drag-over');
        });
        btn.addEventListener('dragleave', () => btn.classList.remove('drag-over'));
        btn.addEventListener('drop', ev => {
          ev.preventDefault();
          btn.classList.remove('drag-over');
          const fromIdx = parseInt(ev.dataTransfer.getData('text/plain'), 10);
          if (isNaN(fromIdx) || fromIdx === idx || !pxToolbarLayout[fromIdx]) return;
          const rect = btn.getBoundingClientRect();
          const relY = (ev.clientY - rect.top) / Math.max(1, rect.height);
          const moved = pxToolbarLayout[fromIdx];
          if (relY > 0.25 && relY < 0.75) {
            const target = pxToolbarLayout[idx];
            const itemsA = moved.kind === 'group' ? moved.items : [moved.id];
            const itemsB = target.kind === 'group' ? target.items : [target.id];
            const merged = [...itemsB, ...itemsA.filter(x => !itemsB.includes(x))];
            pxToolbarLayout[idx] = {
              kind: 'group',
              id: target.kind === 'group' ? target.id : ('grp_' + Date.now().toString(36)),
              nameKey: (target.kind === 'group' && target.nameKey) || 'px.grp.brushes',
              active: itemsA[0],
              items: merged
            };
            pxToolbarLayout.splice(fromIdx, 1);
          } else {
            pxToolbarLayout.splice(fromIdx, 1);
            const insertAt = fromIdx < idx ? (relY >= 0.75 ? idx : idx - 1) : (relY >= 0.75 ? idx + 1 : idx);
            pxToolbarLayout.splice(Math.max(0, Math.min(pxToolbarLayout.length, insertAt)), 0, moved);
          }
          pxSaveToolbarLayout();
          pxRenderToolbar();
        });
      }

      bar.appendChild(btn);
    });

    const spacer = document.createElement('div');
    spacer.className = 'px-tools-spacer';
    bar.appendChild(spacer);

    const sep = document.createElement('div');
    sep.className = 'px-tool-sep';
    bar.appendChild(sep);

    const orgBtn = document.createElement('button');
    orgBtn.type = 'button';
    orgBtn.className = 'px-tool-btn' + (pxOrganizeMode ? ' org-on' : '');
    orgBtn.title = t('px.org_tools');
    orgBtn.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>';
    orgBtn.onclick = ev => {
      ev.stopPropagation();
      pxOrganizeMode = !pxOrganizeMode;
      pxCloseFlyout();
      pxRenderToolbar();
      if (typeof showKbToast === 'function') {
        showKbToast(pxOrganizeMode ? t('px.org_on_toast') : t('px.org_off_toast'));
      }
    };
    bar.appendChild(orgBtn);

    if (pxOrganizeMode) {
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'px-tool-btn';
      resetBtn.title = t('px.org_reset');
      resetBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';
      resetBtn.onclick = ev => {
        ev.stopPropagation();
        pxToolbarLayout = pxDefaultToolbarLayout();
        pxSaveToolbarLayout();
        pxRenderToolbar();
      };
      bar.appendChild(resetBtn);
    }
  }

  function pxInitSidebarCards() {
    const sb = pxEl('pxSidebar');
    if (!sb) return;
    let saved = { order: [], collapsed: {} };
    try {
      const raw = JSON.parse(localStorage.getItem(PX_SB_STORAGE) || 'null');
      if (raw && typeof raw === 'object') {
        if (Array.isArray(raw.order)) saved.order = raw.order;
        if (raw.collapsed && typeof raw.collapsed === 'object') saved.collapsed = raw.collapsed;
      }
    } catch (_) {}

    const persist = () => {
      const order = Array.from(sb.querySelectorAll('.px-card')).map(c => c.dataset.pxCard);
      const collapsed = {};
      sb.querySelectorAll('.px-card').forEach(c => {
        if (c.classList.contains('collapsed')) collapsed[c.dataset.pxCard] = true;
      });
      try { localStorage.setItem(PX_SB_STORAGE, JSON.stringify({ order, collapsed })); } catch (_) {}
    };

    if (saved.order.length) {
      saved.order.forEach(id => {
        const card = sb.querySelector(`.px-card[data-px-card="${id}"]`);
        if (card) sb.appendChild(card);
      });
    }

    let dragCard = null;
    sb.querySelectorAll('.px-card').forEach(card => {
      const id = card.dataset.pxCard;
      if (saved.collapsed[id]) card.classList.add('collapsed');
      const hdr = card.querySelector('.px-card-hdr');
      if (!hdr) return;

      hdr.addEventListener('click', ev => {
        if (ev.target.closest('button:not(.px-card-toggle), input, select')) return;
        card.classList.toggle('collapsed');
        persist();
      });

      hdr.addEventListener('dragstart', ev => {
        dragCard = card;
        card.classList.add('dragging');
        ev.dataTransfer.effectAllowed = 'move';
        ev.dataTransfer.setData('text/plain', id);
      });
      hdr.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        sb.querySelectorAll('.px-card.drag-over').forEach(c => c.classList.remove('drag-over'));
        dragCard = null;
      });
      card.addEventListener('dragover', ev => {
        if (!dragCard || dragCard === card) return;
        ev.preventDefault();
        card.classList.add('drag-over');
      });
      card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
      card.addEventListener('drop', ev => {
        if (!dragCard || dragCard === card) return;
        ev.preventDefault();
        card.classList.remove('drag-over');
        const rect = card.getBoundingClientRect();
        const after = (ev.clientY - rect.top) > rect.height / 2;
        sb.insertBefore(dragCard, after ? card.nextSibling : card);
        persist();
      });
    });
  }

  function pxSetTool(tool) {
    if (tool !== 'select' && tool !== 'wand' && tool !== 'lasso' && pxState.selFloat) {
      pxCommitSelectionFloat();
    }
    pxState.tool = tool;
    pxRenderToolbar();
    const fillBtn = pxEl('pxShapeFillBtn');
    if (fillBtn) {
      fillBtn.style.display = (pxIsShapeTool(tool) && tool !== 'line') ? '' : 'none';
      fillBtn.classList.toggle('on', pxState.shapeFilled);
    }
    const shadeBtn = pxEl('pxShadeModeBtn');
    if (shadeBtn) {
      shadeBtn.style.display = (tool === 'shade') ? '' : 'none';
      shadeBtn.textContent = pxState.shadeMode === 'darken' ? t('px.shade_darken') : t('px.shade_lighten');
      shadeBtn.classList.toggle('on', pxState.shadeMode === 'darken');
    }
    const tolWrap = pxEl('pxTolWrap');
    if (tolWrap) {
      tolWrap.style.display = (tool === 'bucket' || tool === 'wand' || tool === 'replace') ? '' : 'none';
    }
  }

  function pxSetBrushSize(sz) {
    pxState.brushSize = Math.max(1, Math.min(16, parseInt(sz, 10) || 1));
    const el = pxEl('pxSizeVal');
    if (el) el.textContent = `${pxState.brushSize}px`;
    const sl = pxEl('pxSizeSlider');
    if (sl) sl.value = String(pxState.brushSize);
  }

  function pxUpdateTipBtn() {
    const btn = pxEl('pxTipBtn');
    if (!btn) return;
    const isRound = pxState.brushTip === 'round';
    btn.textContent = isRound ? '●' : '■';
    btn.title = isRound ? t('px.tip_round') : t('px.tip_square');
    btn.classList.toggle('on', isRound);
  }

  function pxUpdateToggles() {
    const g = pxEl('pxGridToggleBtn');
    const sx = pxEl('pxSymXBtn');
    const sy = pxEl('pxSymYBtn');
    const fb = pxEl('pxShapeFillBtn');
    const pp = pxEl('pxPixelPerfectBtn');
    const tm = pxEl('pxTileModeBtn');
    if (g) g.classList.toggle('on', pxState.showGrid);
    if (sx) sx.classList.toggle('on', pxState.symX);
    if (sy) sy.classList.toggle('on', pxState.symY);
    if (fb) fb.classList.toggle('on', pxState.shapeFilled);
    if (pp) pp.classList.toggle('on', pxState.pixelPerfect);
    if (tm) tm.classList.toggle('on', pxState.tileMode);
    document.querySelectorAll('[data-px-prev-scale]').forEach(b => {
      b.classList.toggle('on', parseInt(b.dataset.pxPrevScale, 10) === pxState.previewScale);
    });
    pxUpdateTipBtn();
  }

  function pxFitCanvas() {
    const stage = pxEl('pxStage');
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const availW = Math.max(120, rect.width - 64);
    const availH = Math.max(120, rect.height - 64);
    const fit = Math.min(availW / pxState.w, availH / pxState.h);
    pxState.zoom = fit >= 2 ? Math.min(40, Math.floor(fit)) : Math.max(0.05, fit);
    pxState.panX = 0;
    pxState.panY = 0;
    pxRender();
  }

  function pxZoom100() {
    pxState.zoom = 1;
    pxState.panX = 0;
    pxState.panY = 0;
    pxRender();
  }

  // Build list of cells for a shape preview or commit
  function pxExpandSymmetry(x, y, out) {
    out.push([x, y]);
    if (pxState.symX) out.push([pxState.w - 1 - x, y]);
    if (pxState.symY) out.push([x, pxState.h - 1 - y]);
    if (pxState.symX && pxState.symY) out.push([pxState.w - 1 - x, pxState.h - 1 - y]);
  }

  function pxStampBrush(cx, cy, size, setFn) {
    const s = Math.max(1, size);
    const half = Math.floor((s - 1) / 2);
    const isRound = pxState.brushTip === 'round' && s >= 3;
    const center = (s - 1) / 2;
    const rSq = (s / 2) * (s / 2) - 0.15;
    for (let dy = 0; dy < s; dy++) {
      for (let dx = 0; dx < s; dx++) {
        if (isRound) {
          const ox = dx - center;
          const oy = dy - center;
          if (ox * ox + oy * oy > rSq) continue;
        }
        setFn(cx - half + dx, cy - half + dy);
      }
    }
  }

  function pxShiftU32(u, delta) {
    const v = u >>> 0;
    if ((v >>> 24) === 0) return 0;
    const clamp = n => Math.max(0, Math.min(255, n));
    const r = clamp((v & 0xff) + delta);
    const g = clamp(((v >>> 8) & 0xff) + delta);
    const b = clamp(((v >>> 16) & 0xff) + delta);
    return ((0xff000000) | (b << 16) | (g << 8) | r) >>> 0;
  }

  function pxLinePoints(x0, y0, x1, y1, size, out) {
    let dx = Math.abs(x1 - x0);
    let dy = Math.abs(y1 - y0);
    let sx = x0 < x1 ? 1 : -1;
    let sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    while (true) {
      pxStampBrush(x0, y0, size, (bx, by) => pxExpandSymmetry(bx, by, out));
      if (x0 === x1 && y0 === y1) break;
      const e2 = err * 2;
      if (e2 > -dy) { err -= dy; x0 += sx; }
      if (e2 < dx) { err += dx; y0 += sy; }
    }
  }

  function pxPolygonPoints(normPts, x0, y0, x1, y1, filled, size, out, closed = true) {
    const w = Math.max(1, x1 - x0);
    const h = Math.max(1, y1 - y0);
    const pts = normPts.map(([nx, ny]) => [Math.round(x0 + nx * w), Math.round(y0 + ny * h)]);
    if (filled && closed && pts.length >= 3) {
      for (let y = y0; y <= y1; y++) {
        const py = y + 0.001;
        for (let x = x0; x <= x1; x++) {
          let inside = false;
          for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            const xi = pts[i][0], yi = pts[i][1];
            const xj = pts[j][0], yj = pts[j][1];
            const intersect = ((yi > py) !== (yj > py)) && (x < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi);
            if (intersect) inside = !inside;
          }
          if (inside) pxExpandSymmetry(x, y, out);
        }
      }
    } else {
      const count = closed ? pts.length : pts.length - 1;
      for (let i = 0; i < count; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        pxLinePoints(a[0], a[1], b[0], b[1], size, out);
      }
    }
  }

  function pxRegularPolyNorm(sides, rotDeg = -90) {
    const arr = [];
    const base = (rotDeg * Math.PI) / 180;
    for (let i = 0; i < sides; i++) {
      const a = base + (i * 2 * Math.PI) / sides;
      arr.push([0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)]);
    }
    return arr;
  }

  const PX_NORM_POLYS = {
    triangle:      [[0.5, 0], [1, 1], [0, 1]],
    tri_right:     [[0, 0], [1, 0.5], [0, 1]],
    tri_left:      [[1, 0], [1, 1], [0, 0.5]],
    pentagon:      pxRegularPolyNorm(5, -90),
    hexagon:       pxRegularPolyNorm(6, 0),
    heptagon:      pxRegularPolyNorm(7, -90),
    trapezoid:     [[0.2, 0], [0.8, 0], [1, 1], [0, 1]],
    parallelogram: [[0.25, 0], [1, 0], [0.75, 1], [0, 1]],
    prism:         [[0.33, 0.22], [0.67, 0], [1, 0.78], [0.67, 1], [0, 1]],
    star:          [[0.5,0],[0.61,0.35],[0.98,0.35],[0.68,0.57],[0.79,0.91],[0.5,0.7],[0.21,0.91],[0.32,0.57],[0.02,0.35],[0.39,0.35]],
    asterisk:      [[0.44,0],[0.56,0],[0.56,0.38],[0.88,0.19],[0.94,0.29],[0.62,0.5],[0.94,0.71],[0.88,0.81],[0.56,0.62],[0.56,1],[0.44,1],[0.44,0.62],[0.12,0.81],[0.06,0.71],[0.38,0.5],[0.06,0.29],[0.12,0.19],[0.44,0.38]],
    cross_x:       [[0.2,0],[0.5,0.3],[0.8,0],[1,0.2],[0.7,0.5],[1,0.8],[0.8,1],[0.5,0.7],[0.2,1],[0,0.8],[0.3,0.5],[0,0.2]],
    arrow_right:   [[0,0.32],[0.6,0.32],[0.6,0.08],[1,0.5],[0.6,0.92],[0.6,0.68],[0,0.68]],
    arrow_left:    [[1,0.32],[0.4,0.32],[0.4,0.08],[0,0.5],[0.4,0.92],[0.4,0.68],[1,0.68]],
    arrow_up:      [[0.32,1],[0.32,0.4],[0.08,0.4],[0.5,0],[0.92,0.4],[0.68,0.4],[0.68,1]],
    arrow_down:    [[0.32,0],[0.32,0.6],[0.08,0.6],[0.5,1],[0.92,0.6],[0.68,0.6],[0.68,0]],
    arrow_both:    [[0,0.5],[0.28,0.12],[0.28,0.34],[0.72,0.34],[0.72,0.12],[1,0.5],[0.72,0.88],[0.72,0.66],[0.28,0.66],[0.28,0.88]]
  };

  function pxShapePoints(tool, start, end, filled, size) {
    const out = [];
    let x0 = Math.min(start.x, end.x);
    let y0 = Math.min(start.y, end.y);
    let x1 = Math.max(start.x, end.x);
    let y1 = Math.max(start.y, end.y);

    if (tool === 'line') {
      pxLinePoints(start.x, start.y, end.x, end.y, size, out);
      return out;
    }

    if (tool === 'square' || tool === 'circle') {
      const s = Math.min(x1 - x0, y1 - y0);
      x1 = x0 + s;
      y1 = y0 + s;
      if (tool === 'square') tool = 'rect';
      else tool = 'ellipse';
    }

    if (tool === 'rect') {
      if (filled) {
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) pxExpandSymmetry(x, y, out);
        }
      } else {
        pxLinePoints(x0, y0, x1, y0, size, out);
        pxLinePoints(x1, y0, x1, y1, size, out);
        pxLinePoints(x1, y1, x0, y1, size, out);
        pxLinePoints(x0, y1, x0, y0, size, out);
      }
      return out;
    }

    if (tool === 'ellipse') {
      const rx = (x1 - x0) / 2;
      const ry = (y1 - y0) / 2;
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      if (rx < 0.5 || ry < 0.5) {
        pxLinePoints(start.x, start.y, end.x, end.y, size, out);
        return out;
      }
      if (filled) {
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const nx = (x - cx) / rx;
            const ny = (y - cy) / ry;
            if (nx * nx + ny * ny <= 1.05) pxExpandSymmetry(x, y, out);
          }
        }
      } else {
        const steps = Math.max(16, Math.ceil(2 * Math.PI * Math.max(rx, ry) * 2));
        let prev = null;
        for (let i = 0; i <= steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const px = Math.round(cx + Math.cos(a) * rx);
          const py = Math.round(cy + Math.sin(a) * ry);
          if (prev) pxLinePoints(prev[0], prev[1], px, py, size, out);
          else pxStampBrush(px, py, size, (bx, by) => pxExpandSymmetry(bx, by, out));
          prev = [px, py];
        }
      }
      return out;
    }

    if (tool === 'oval') {
      const w = x1 - x0, h = y1 - y0;
      const r = Math.max(1, Math.min(w, h) / 2);
      const pts = [];
      const addArc = (cx, cy, a0, a1) => {
        const steps = Math.max(6, Math.ceil(r));
        for (let i = 0; i <= steps; i++) {
          const a = a0 + (i / steps) * (a1 - a0);
          pts.push([Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r)]);
        }
      };
      if (w >= h) {
        addArc(x1 - r, y0 + r, -Math.PI / 2, Math.PI / 2);
        addArc(x0 + r, y0 + r, Math.PI / 2, Math.PI * 1.5);
      } else {
        addArc(x0 + r, y0 + r, Math.PI, Math.PI * 2);
        addArc(x0 + r, y1 - r, 0, Math.PI);
      }
      if (filled) {
        const norm = pts.map(([px, py]) => [(px - x0) / Math.max(1, w), (py - y0) / Math.max(1, h)]);
        pxPolygonPoints(norm, x0, y0, x1, y1, true, size, out, true);
      } else {
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i], b = pts[(i + 1) % pts.length];
          pxLinePoints(a[0], a[1], b[0], b[1], size, out);
        }
      }
      return out;
    }

    if (tool === 'brace_left') {
      pxPolygonPoints([[0.85,0],[0.55,0.08],[0.5,0.38],[0.15,0.5],[0.5,0.62],[0.55,0.92],[0.85,1]], x0, y0, x1, y1, false, size, out, false);
      return out;
    }
    if (tool === 'brace_right') {
      pxPolygonPoints([[0.15,0],[0.45,0.08],[0.5,0.38],[0.85,0.5],[0.5,0.62],[0.45,0.92],[0.15,1]], x0, y0, x1, y1, false, size, out, false);
      return out;
    }

    if (PX_NORM_POLYS[tool]) {
      pxPolygonPoints(PX_NORM_POLYS[tool], x0, y0, x1, y1, filled, size, out, true);
      if (tool === 'prism') {
        const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
        pxLinePoints(Math.round(x0 + 0.33 * w), Math.round(y0 + 0.22 * h), Math.round(x0 + 0.67 * w), y1, size, out);
      }
      return out;
    }
    return out;
  }

  function pxConstrainShapeEnd(start, end, shiftKey) {
    if (!shiftKey || (pxState.tool !== 'rect' && pxState.tool !== 'ellipse')) return end;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    return {
      x: start.x + (dx < 0 ? -side : side),
      y: start.y + (dy < 0 ? -side : side)
    };
  }

  function pxEnsureFloatCanvas(f) {
    if (!f.canvas || f.canvas.width !== f.w || f.canvas.height !== f.h) {
      const c = document.createElement('canvas');
      c.width = f.w;
      c.height = f.h;
      f.canvas = c;
      const ctx = c.getContext('2d');
      const img = new ImageData(
        new Uint8ClampedArray(f.pixels.buffer, f.pixels.byteOffset, f.pixels.byteLength),
        f.w,
        f.h
      );
      ctx.putImageData(img, 0, 0);
    }
    return f.canvas;
  }

  function pxRenderPreview() {
    const pv = pxEl('pxPreviewCanvas');
    if (!pv) return;
    const s = Math.max(1, Math.min(4, pxState.previewScale || 2));
    const maxPv = 160;
    const rawW = pxState.w * s;
    const rawH = pxState.h * s;
    const fitScale = Math.min(1, maxPv / Math.max(rawW, rawH));
    const pw = Math.max(1, Math.round(rawW * fitScale));
    const ph = Math.max(1, Math.round(rawH * fitScale));
    if (pv.width !== pw || pv.height !== ph) {
      pv.width = pw;
      pv.height = ph;
    }
    const pctx = pv.getContext('2d');
    pctx.clearRect(0, 0, pw, ph);
    pctx.imageSmoothingEnabled = false;
    for (const layer of pxState.layers) {
      if (!layer.visible || layer.opacity <= 0) continue;
      pctx.save();
      pctx.globalAlpha = layer.opacity;
      pctx.globalCompositeOperation = PX_BLEND_MODES.includes(layer.blendMode) ? layer.blendMode : 'source-over';
      pctx.drawImage(pxEnsureLayerCanvas(layer), 0, 0, pw, ph);
      pctx.restore();
    }
    if (pxState.selFloat) {
      const f = pxState.selFloat;
      const sx = pw / pxState.w;
      const sy = ph / pxState.h;
      pctx.drawImage(pxEnsureFloatCanvas(f), f.x * sx, f.y * sy, f.w * sx, f.h * sy);
    }
  }

  function pxDrawLayersAt(ctx, baseX, baseY, z, viewW, viewH) {
    const artW = pxState.w * z;
    const artH = pxState.h * z;
    ctx.imageSmoothingEnabled = false;
    // Clip to visible viewport region so zoomed 4096x4096 draws only visible pixels
    let sx = 0, sy = 0, sw = pxState.w, sh = pxState.h;
    let dx = baseX, dy = baseY, dw = artW, dh = artH;
    if (viewW > 0 && viewH > 0) {
      const vx0 = Math.max(0, baseX);
      const vy0 = Math.max(0, baseY);
      const vx1 = Math.min(viewW, baseX + artW);
      const vy1 = Math.min(viewH, baseY + artH);
      if (vx0 >= vx1 || vy0 >= vy1) return;
      sx = Math.max(0, Math.floor((vx0 - baseX) / z));
      sy = Math.max(0, Math.floor((vy0 - baseY) / z));
      const sx1 = Math.min(pxState.w, Math.ceil((vx1 - baseX) / z));
      const sy1 = Math.min(pxState.h, Math.ceil((vy1 - baseY) / z));
      sw = sx1 - sx;
      sh = sy1 - sy;
      if (sw <= 0 || sh <= 0) return;
      dx = baseX + sx * z;
      dy = baseY + sy * z;
      dw = sw * z;
      dh = sh * z;
    }
    for (const layer of pxState.layers) {
      if (!layer.visible || layer.opacity <= 0) continue;
      ctx.save();
      ctx.globalAlpha *= layer.opacity;
      ctx.globalCompositeOperation = PX_BLEND_MODES.includes(layer.blendMode) ? layer.blendMode : 'source-over';
      ctx.drawImage(pxEnsureLayerCanvas(layer), sx, sy, sw, sh, dx, dy, dw, dh);
      ctx.restore();
    }
    if (pxState.selFloat) {
      const f = pxState.selFloat;
      ctx.drawImage(pxEnsureFloatCanvas(f), baseX + f.x * z, baseY + f.y * z, f.w * z, f.h * z);
    }
  }

  function pxGetCheckerPattern(ctx, chk) {
    if (!pxCheckerCanvas || pxCheckerCanvas._chk !== chk) {
      pxCheckerCanvas = document.createElement('canvas');
      pxCheckerCanvas.width = chk * 2;
      pxCheckerCanvas.height = chk * 2;
      pxCheckerCanvas._chk = chk;
      const pctx = pxCheckerCanvas.getContext('2d');
      pctx.fillStyle = '#1f1f27';
      pctx.fillRect(0, 0, chk * 2, chk * 2);
      pctx.fillStyle = '#2a2a35';
      pctx.fillRect(0, 0, chk, chk);
      pctx.fillRect(chk, chk, chk, chk);
    }
    return ctx.createPattern(pxCheckerCanvas, 'repeat');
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

    // Checkerboard background clipped to visible viewport using CanvasPattern (1 draw call)
    const chk = Math.max(6, Math.min(12, Math.floor(z / 2) || 8));
    const visX0 = Math.max(0, ox);
    const visY0 = Math.max(0, oy);
    const visX1 = Math.min(cw, ox + artW);
    const visY1 = Math.min(ch, oy + artH);
    if (visX1 > visX0 && visY1 > visY0) {
      const pat = pxGetCheckerPattern(ctx, chk);
      if (pat) {
        ctx.save();
        ctx.translate(ox, oy);
        ctx.fillStyle = pat;
        ctx.fillRect(visX0 - ox, visY0 - oy, visX1 - visX0, visY1 - visY0);
        ctx.restore();
      } else {
        ctx.fillStyle = '#1f1f27';
        ctx.fillRect(visX0, visY0, visX1 - visX0, visY1 - visY0);
      }
    }

    // Reference image (tracing guide, never saved or exported)
    if (pxState.refImg && pxState.refOpacity > 0) {
      ctx.save();
      ctx.globalAlpha = pxState.refOpacity;
      ctx.drawImage(pxState.refImg, ox, oy, artW, artH);
      ctx.restore();
    }

    // Tile / Seamless 3x3 surrounding preview
    if (pxState.tileMode) {
      ctx.save();
      ctx.globalAlpha = 0.52;
      for (let ty = -1; ty <= 1; ty++) {
        for (let tx = -1; tx <= 1; tx++) {
          if (tx === 0 && ty === 0) continue;
          pxDrawLayersAt(ctx, ox + tx * artW, oy + ty * artH, z, cw, ch);
        }
      }
      ctx.restore();
    }

    // Layers from bottom to top (viewport-clipped)
    pxDrawLayersAt(ctx, ox, oy, z, cw, ch);

    // Live preview for shape tools
    if (pxState.drawing && pxState.shapeStart && pxState.shapeCurr &&
        pxIsShapeTool(pxState.tool)) {
      const pts = pxShapePoints(pxState.tool, pxState.shapeStart, pxState.shapeCurr, pxState.shapeFilled, pxState.brushSize);
      ctx.save();
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = pxState.color;
      for (const [px, py] of pts) {
        if (!pxInBounds(px, py)) continue;
        ctx.fillRect(ox + px * z, oy + py * z, z, z);
      }
      ctx.restore();
    }

    // Live preview for dither gradient line
    if (pxState.drawing && pxState.tool === 'gradient' && pxState.gradStart && pxState.gradCurr) {
      ctx.save();
      ctx.strokeStyle = '#f8fafc';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ox + (pxState.gradStart.x + 0.5) * z, oy + (pxState.gradStart.y + 0.5) * z);
      ctx.lineTo(ox + (pxState.gradCurr.x + 0.5) * z, oy + (pxState.gradCurr.y + 0.5) * z);
      ctx.stroke();
      ctx.restore();
    }

    // Live preview for lasso selection
    if (pxState.selDragging === 'lasso' && pxState.lassoPts.length > 1) {
      ctx.save();
      ctx.fillStyle = 'rgba(56,189,248,0.14)';
      ctx.strokeStyle = '#38bdf8';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ox + (pxState.lassoPts[0].x + 0.5) * z, oy + (pxState.lassoPts[0].y + 0.5) * z);
      for (let i = 1; i < pxState.lassoPts.length; i++) {
        ctx.lineTo(ox + (pxState.lassoPts[i].x + 0.5) * z, oy + (pxState.lassoPts[i].y + 0.5) * z);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Selection overlay (rect preview or active mask/float)
    if (pxState.selDragging === 'rect' && pxState.selStart && pxState.selCurr) {
      const x0 = Math.max(0, Math.min(pxState.selStart.x, pxState.selCurr.x));
      const y0 = Math.max(0, Math.min(pxState.selStart.y, pxState.selCurr.y));
      const x1 = Math.min(pxState.w - 1, Math.max(pxState.selStart.x, pxState.selCurr.x));
      const y1 = Math.min(pxState.h - 1, Math.max(pxState.selStart.y, pxState.selCurr.y));
      ctx.save();
      ctx.fillStyle = 'rgba(56,189,248,0.16)';
      ctx.fillRect(ox + x0 * z, oy + y0 * z, (x1 - x0 + 1) * z, (y1 - y0 + 1) * z);
      ctx.strokeStyle = '#38bdf8';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ox + x0 * z + 0.5, oy + y0 * z + 0.5, (x1 - x0 + 1) * z - 1, (y1 - y0 + 1) * z - 1);
      ctx.restore();
    } else if (pxState.selFloat) {
      const f = pxState.selFloat;
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ox + f.x * z + 0.5, oy + f.y * z + 0.5, f.w * z - 1, f.h * z - 1);
      ctx.restore();
    } else if (pxState.selMask) {
      const maskCanvas = pxEnsureSelMaskCanvas(pxState.selMask);
      if (maskCanvas) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(maskCanvas, ox, oy, artW, artH);
        ctx.restore();
      }
    }

    // Grid + Sub-grid (8x8 / 16x16), clipped to visible pixels
    if (pxState.showGrid && z >= 5) {
      const gx0 = Math.max(0, Math.floor((visX0 - ox) / z));
      const gx1 = Math.min(pxState.w, Math.ceil((visX1 - ox) / z));
      const gy0 = Math.max(0, Math.floor((visY0 - oy) / z));
      const gy1 = Math.min(pxState.h, Math.ceil((visY1 - oy) / z));
      const lineY0 = Math.max(oy, visY0);
      const lineY1 = Math.min(oy + artH, visY1);
      const lineX0 = Math.max(ox, visX0);
      const lineX1 = Math.min(ox + artW, visX1);

      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = gx0; x <= gx1; x++) {
        const lx = ox + x * z + 0.5;
        ctx.moveTo(lx, lineY0);
        ctx.lineTo(lx, lineY1);
      }
      for (let y = gy0; y <= gy1; y++) {
        const ly = oy + y * z + 0.5;
        ctx.moveTo(lineX0, ly);
        ctx.lineTo(lineX1, ly);
      }
      ctx.stroke();

      if (pxState.w >= 16 || pxState.h >= 16) {
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        const startX8 = Math.max(8, Math.ceil(gx0 / 8) * 8);
        for (let x = startX8; x < gx1; x += 8) {
          const lx = ox + x * z + 0.5;
          ctx.moveTo(lx, lineY0);
          ctx.lineTo(lx, lineY1);
        }
        const startY8 = Math.max(8, Math.ceil(gy0 / 8) * 8);
        for (let y = startY8; y < gy1; y += 8) {
          const ly = oy + y * z + 0.5;
          ctx.moveTo(lineX0, ly);
          ctx.lineTo(lineX1, ly);
        }
        ctx.stroke();
      }
      if (pxState.w >= 32 || pxState.h >= 32) {
        ctx.strokeStyle = 'rgba(56,189,248,0.30)';
        ctx.beginPath();
        const startX16 = Math.max(16, Math.ceil(gx0 / 16) * 16);
        for (let x = startX16; x < gx1; x += 16) {
          const lx = ox + x * z + 0.5;
          ctx.moveTo(lx, lineY0);
          ctx.lineTo(lx, lineY1);
        }
        const startY16 = Math.max(16, Math.ceil(gy0 / 16) * 16);
        for (let y = startY16; y < gy1; y += 16) {
          const ly = oy + y * z + 0.5;
          ctx.moveTo(lineX0, ly);
          ctx.lineTo(lineX1, ly);
        }
        ctx.stroke();
      }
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

    const zoomTxt = `${Math.round(z * 100)}%`;
    const zLbl = pxEl('pxZoomLbl');
    if (zLbl) zLbl.textContent = zoomTxt;
    const sbZoom = pxEl('pxStatusZoom');
    if (sbZoom) sbZoom.textContent = zoomTxt;
    pxUpdateStatusBar(null);
    if (!pxState.panning) pxSchedulePreview();
  }

  function pxClientToCell(clientX, clientY) {
    const stage = pxEl('pxStage');
    if (!stage) return null;
    const rect = stage.getBoundingClientRect();
    const z = pxState.zoom;
    const ox = Math.floor((rect.width - pxState.w * z) / 2 + pxState.panX);
    const oy = Math.floor((rect.height - pxState.h * z) / 2 + pxState.panY);
    return {
      x: Math.floor((clientX - rect.left - ox) / z),
      y: Math.floor((clientY - rect.top - oy) / z)
    };
  }

  function pxApplyPoint(x, y, val, useBrush, opts) {
    const layer = pxActiveLayer();
    if (!layer || layer.locked) return false;
    const o = opts || {};
    const tool = o.tool || pxState.tool;
    const pts = [];

    if (tool === 'spray' && val !== '') {
      const r = Math.max(1, pxState.brushSize);
      const count = Math.max(1, Math.round(r * r * 0.45));
      for (let k = 0; k < count; k++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = Math.sqrt(Math.random()) * r;
        const sx = Math.round(x + Math.cos(ang) * dist);
        const sy = Math.round(y + Math.sin(ang) * dist);
        pxExpandSymmetry(sx, sy, pts);
      }
    } else if (useBrush && pxState.brushSize > 1) {
      pxStampBrush(x, y, pxState.brushSize, (bx, by) => pxExpandSymmetry(bx, by, pts));
    } else {
      pxExpandSymmetry(x, y, pts);
    }

    let changed = false;
    const ditherPhase = o.shiftKey ? 1 : 0;
    const darken = (pxState.shadeMode === 'darken') !== Boolean(o.shiftKey);
    const shadeDelta = darken ? -20 : 20;
    const uVal = val === '' ? 0 : pxHexToU32(val);
    const uSec = pxHexToU32(pxState.secondaryColor);
    const tol = pxState.tolerance || 0;

    let dMinX = pxState.w, dMinY = pxState.h, dMaxX = -1, dMaxY = -1;
    const markTouch = (tx, ty) => {
      if (tx < dMinX) dMinX = tx;
      if (ty < dMinY) dMinY = ty;
      if (tx > dMaxX) dMaxX = tx;
      if (ty > dMaxY) dMaxY = ty;
    };

    for (let [px, py] of pts) {
      if (pxState.tileMode) {
        px = ((px % pxState.w) + pxState.w) % pxState.w;
        py = ((py % pxState.h) + pxState.h) % pxState.h;
      } else if (!pxInBounds(px, py)) {
        continue;
      }
      if (tool === 'dither' && uVal !== 0 && ((px + py) & 1) !== ditherPhase) continue;
      const i = pxIdx(px, py);
      if (pxState.selMask && !pxState.selMask[i]) continue;
      if (layer.alphaLock && uVal !== 0 && layer.pixels[i] === 0) continue;
      if (tool === 'replace' && uVal !== 0) {
        if (!pxColorMatches(layer.pixels[i], uSec, tol)) continue;
      }
      if (tool === 'shade' && uVal !== 0) {
        if (pxState.strokeTouched && pxState.strokeTouched.has(i)) continue;
        const cur = layer.pixels[i];
        if (cur === 0) continue;
        const next = pxShiftU32(cur, shadeDelta);
        if (next && next !== cur) {
          layer.pixels[i] = next;
          if (pxState.strokeTouched) pxState.strokeTouched.add(i);
          markTouch(px, py);
          changed = true;
        }
        continue;
      }
      if (layer.pixels[i] !== uVal) {
        if (pxState.pixelPerfect && tool === 'pencil' && pxState.brushSize === 1 && uVal !== 0 && !pxState.symX && !pxState.symY) {
          const hist = pxState.strokeHistory;
          const prevCell = hist.length > 0 ? hist[hist.length - 1] : null;
          if (!prevCell || prevCell.x !== px || prevCell.y !== py) {
            hist.push({ x: px, y: py, prev: layer.pixels[i] });
            if (hist.length >= 3) {
              const a = hist[hist.length - 3];
              const b = hist[hist.length - 2];
              const c = hist[hist.length - 1];
              const isL = Math.abs(a.x - c.x) === 1 && Math.abs(a.y - c.y) === 1 &&
                ((b.x === a.x && b.y === c.y) || (b.x === c.x && b.y === a.y));
              if (isL) {
                layer.pixels[pxIdx(b.x, b.y)] = b.prev;
                markTouch(b.x, b.y);
                hist.splice(hist.length - 2, 1);
              }
            }
          }
        }
        layer.pixels[i] = uVal;
        markTouch(px, py);
        changed = true;
      }
    }
    if (changed && dMaxX >= dMinX) {
      pxMarkLayerDirty(layer, dMinX, dMinY, dMaxX - dMinX + 1, dMaxY - dMinY + 1);
    }
    return changed;
  }

  function pxDrawLine(x0, y0, x1, y1, val, opts) {
    let dx = Math.abs(x1 - x0);
    let dy = Math.abs(y1 - y0);
    let sx = x0 < x1 ? 1 : -1;
    let sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    let changed = false;
    while (true) {
      if (pxApplyPoint(x0, y0, val, true, opts)) changed = true;
      if (x0 === x1 && y0 === y1) break;
      const e2 = err * 2;
      if (e2 > -dy) { err -= dy; x0 += sx; }
      if (e2 < dx) { err += dx; y0 += sy; }
    }
    return changed;
  }

  function pxFloodFill(startX, startY, targetVal, globalReplace) {
    const layer = pxActiveLayer();
    if (!pxCheckUnlocked(layer) || !pxInBounds(startX, startY)) return false;
    const uVal = targetVal === '' ? 0 : pxHexToU32(targetVal);
    const w = pxState.w, h = pxState.h;
    const p = layer.pixels;
    const orig = p[startY * w + startX];
    const tol = pxState.tolerance || 0;
    if (orig === uVal) return false;
    if (layer.alphaLock && uVal !== 0 && orig === 0) return false;
    const sel = pxState.selMask;
    let changed = false;
    if (globalReplace) {
      for (let i = 0; i < p.length; i++) {
        if (sel && !sel[i]) continue;
        if (!pxColorMatches(p[i], orig, tol)) continue;
        if (layer.alphaLock && uVal !== 0 && p[i] === 0) continue;
        p[i] = uVal;
        changed = true;
      }
      if (changed) pxMarkLayerFullDirty(layer);
      return changed;
    }
    const stack = new Int32Array(w * h);
    const seen = new Uint8Array(w * h);
    let sp = 0;
    const startIdx = startY * w + startX;
    stack[sp++] = startIdx;
    seen[startIdx] = 1;
    while (sp > 0) {
      const i = stack[--sp];
      if (sel && !sel[i]) continue;
      if (!pxColorMatches(p[i], orig, tol)) continue;
      p[i] = uVal;
      changed = true;
      const x = i % w;
      const y = (i - x) / w;
      if (x + 1 < w && !seen[i + 1] && pxColorMatches(p[i + 1], orig, tol)) { seen[i + 1] = 1; stack[sp++] = i + 1; }
      if (x > 0 && !seen[i - 1] && pxColorMatches(p[i - 1], orig, tol)) { seen[i - 1] = 1; stack[sp++] = i - 1; }
      if (y + 1 < h && !seen[i + w] && pxColorMatches(p[i + w], orig, tol)) { seen[i + w] = 1; stack[sp++] = i + w; }
      if (y > 0 && !seen[i - w] && pxColorMatches(p[i - w], orig, tol)) { seen[i - w] = 1; stack[sp++] = i - w; }
    }
    if (changed) pxMarkLayerFullDirty(layer);
    return changed;
  }

  function pxOutlineLayer(colorHex, mode, dir, thick) {
    const layer = pxActiveLayer();
    if (!pxCheckUnlocked(layer)) return;
    const w = pxState.w, h = pxState.h;
    const uCol = pxHexToU32(colorHex || pxState.color);
    const isInside = mode === 'inside';
    const use8 = Number(dir) === 8;
    const steps = Math.max(1, Math.min(4, parseInt(thick, 10) || 1));
    const sel = pxState.selMask;
    let total = 0;
    pxPushUndo();
    for (let s = 0; s < steps; s++) {
      const p = layer.pixels;
      const toFill = [];
      for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const idx = row + x;
          if (sel && !sel[idx]) continue;
          const isOpaque = p[idx] !== 0;
          if (isInside ? !isOpaque : isOpaque) continue;
          let adj =
            (x > 0 && ((p[idx - 1] !== 0) !== isOpaque)) ||
            (x < w - 1 && ((p[idx + 1] !== 0) !== isOpaque)) ||
            (y > 0 && ((p[idx - w] !== 0) !== isOpaque)) ||
            (y < h - 1 && ((p[idx + w] !== 0) !== isOpaque));
          if (!adj && use8) {
            adj =
              (x > 0 && y > 0 && ((p[idx - w - 1] !== 0) !== isOpaque)) ||
              (x < w - 1 && y > 0 && ((p[idx - w + 1] !== 0) !== isOpaque)) ||
              (x > 0 && y < h - 1 && ((p[idx + w - 1] !== 0) !== isOpaque)) ||
              (x < w - 1 && y < h - 1 && ((p[idx + w + 1] !== 0) !== isOpaque));
          }
          if (isInside && (x === 0 || y === 0 || x === w - 1 || y === h - 1)) adj = true;
          if (adj) toFill.push(idx);
        }
      }
      if (toFill.length === 0) break;
      for (let k = 0; k < toFill.length; k++) p[toFill[k]] = uCol;
      total += toFill.length;
    }
    if (total === 0) { pxState.undoStack.pop(); pxUpdateUndoBtns(); return; }
    pxMarkLayerFullDirty(layer);
    pxSetColor(colorHex || pxState.color, true);
    pxMarkDirty();
    pxRender();
    showKbToast(t('px.outline_done'));
  }

  function pxApplyDitherGradient(start, end) {
    const layer = pxActiveLayer();
    if (!pxCheckUnlocked(layer)) return;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1) return;
    const bayer4 = [
      [0, 8, 2, 10],
      [12, 4, 14, 6],
      [3, 11, 1, 9],
      [15, 7, 13, 5]
    ];
    const u1 = pxHexToU32(pxState.color);
    const u2 = pxHexToU32(pxState.secondaryColor);
    const sel = pxState.selMask;
    const b = sel ? pxSelBounds(sel) : { x0: 0, y0: 0, x1: pxState.w - 1, y1: pxState.h - 1 };
    if (!b) return;
    pxPushUndo();
    let changed = false;
    for (let y = b.y0; y <= b.y1; y++) {
      const brow = bayer4[y & 3];
      for (let x = b.x0; x <= b.x1; x++) {
        const i = pxIdx(x, y);
        if (sel && !sel[i]) continue;
        if (layer.alphaLock && layer.pixels[i] === 0) continue;
        const proj = Math.max(0, Math.min(1, ((x - start.x) * dx + (y - start.y) * dy) / lenSq));
        const threshold = (brow[x & 3] + 0.5) / 16;
        const next = proj < threshold ? u1 : u2;
        if (layer.pixels[i] !== next) {
          layer.pixels[i] = next;
          changed = true;
        }
      }
    }
    if (changed) {
      pxMarkLayerFullDirty(layer);
      pxMarkDirty();
      pxRender();
    } else {
      pxState.undoStack.pop();
      pxUpdateUndoBtns();
    }
  }

  function pxSelectAll() {
    if (pxState.selFloat) pxCommitSelectionFloat();
    const mask = new Uint8Array(pxState.w * pxState.h);
    mask.fill(1);
    pxState.selMask = mask;
    pxInvalidateSelMask();
    pxRender();
  }

  function pxInvertSelection() {
    if (pxState.selFloat) pxCommitSelectionFloat();
    const mask = new Uint8Array(pxState.w * pxState.h);
    let hasAny = false;
    if (pxState.selMask) {
      for (let i = 0; i < mask.length; i++) {
        if (!pxState.selMask[i]) {
          mask[i] = 1;
          hasAny = true;
        }
      }
    } else {
      mask.fill(1);
      hasAny = mask.length > 0;
    }
    pxState.selMask = hasAny ? mask : null;
    pxInvalidateSelMask();
    pxRender();
    pxUpdateStatusBar(null);
  }

  function pxRasterizeLasso(pts) {
    if (!pts || pts.length < 3) return;
    let minX = pxState.w, minY = pxState.h, maxX = 0, maxY = 0;
    for (const pt of pts) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
    minX = Math.max(0, minX); minY = Math.max(0, minY);
    maxX = Math.min(pxState.w - 1, maxX); maxY = Math.min(pxState.h - 1, maxY);
    const mask = new Uint8Array(pxState.w * pxState.h);
    const n = pts.length;
    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5;
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        let inside = false;
        for (let i = 0, j = n - 1; i < n; j = i++) {
          const xi = pts[i].x + 0.5, yi = pts[i].y + 0.5;
          const xj = pts[j].x + 0.5, yj = pts[j].y + 0.5;
          const hit = ((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi);
          if (hit) inside = !inside;
        }
        if (inside) mask[pxIdx(x, y)] = 1;
      }
    }
    pxState.selMask = mask;
    pxInvalidateSelMask();
    pxRender();
  }

  function pxRgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [h, s, l];
  }

  function pxHslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }

  function pxApplyHslToLayer(layer, srcPixels, dh, ds, dl) {
    if (!layer || !srcPixels) return;
    const sel = pxState.selMask;
    const p = layer.pixels;
    for (let i = 0; i < srcPixels.length; i++) {
      const u = srcPixels[i];
      if (u === 0 || (sel && !sel[i])) { p[i] = u; continue; }
      const r = u & 0xff, g = (u >>> 8) & 0xff, b = (u >>> 16) & 0xff;
      let [h, s, l] = pxRgbToHsl(r, g, b);
      h += dh;
      s = Math.max(0, Math.min(1, s + ds / 100));
      l = Math.max(0, Math.min(1, l + dl / 100));
      const [nr, ng, nb] = pxHslToRgb(h, s, l);
      p[i] = ((0xff000000) | (nb << 16) | (ng << 8) | nr) >>> 0;
    }
    pxMarkLayerFullDirty(layer);
    pxRender();
  }

  function pxInvertLayerColors() {
    const layer = pxActiveLayer();
    if (!pxCheckUnlocked(layer)) return;
    pxPushUndo();
    const sel = pxState.selMask;
    const p = layer.pixels;
    let changed = false;
    for (let i = 0; i < p.length; i++) {
      const u = p[i];
      if (u === 0 || (sel && !sel[i])) continue;
      const r = 255 - (u & 0xff);
      const g = 255 - ((u >>> 8) & 0xff);
      const b = 255 - ((u >>> 16) & 0xff);
      p[i] = ((0xff000000) | (b << 16) | (g << 8) | r) >>> 0;
      changed = true;
    }
    if (changed) { pxMarkLayerFullDirty(layer); pxMarkDirty(); pxRender(); }
    else { pxState.undoStack.pop(); pxUpdateUndoBtns(); }
  }

  function pxGrayscaleLayer() {
    const layer = pxActiveLayer();
    if (!pxCheckUnlocked(layer)) return;
    pxPushUndo();
    const sel = pxState.selMask;
    const p = layer.pixels;
    let changed = false;
    for (let i = 0; i < p.length; i++) {
      const u = p[i];
      if (u === 0 || (sel && !sel[i])) continue;
      const r = u & 0xff, g = (u >>> 8) & 0xff, b = (u >>> 16) & 0xff;
      const y = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      p[i] = ((0xff000000) | (y << 16) | (y << 8) | y) >>> 0;
      changed = true;
    }
    if (changed) { pxMarkLayerFullDirty(layer); pxMarkDirty(); pxRender(); }
    else { pxState.undoStack.pop(); pxUpdateUndoBtns(); }
  }

  function pxCropToContent() {
    let x0 = pxState.w, y0 = pxState.h, x1 = -1, y1 = -1;
    const w = pxState.w, h = pxState.h;
    for (const layer of pxState.layers) {
      const p = layer.pixels;
      for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          if (p[row + x] === 0) continue;
          if (x < x0) x0 = x;
          if (y < y0) y0 = y;
          if (x > x1) x1 = x;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) { showKbToast(t('px.crop_empty')); return; }
    const nw = Math.max(4, x1 - x0 + 1);
    const nh = Math.max(4, y1 - y0 + 1);
    if (nw === w && nh === h) { showKbToast(t('px.crop_empty')); return; }
    pxPushUndo();
    for (const layer of pxState.layers) {
      const next = new Uint32Array(nw * nh);
      for (let y = 0; y < nh; y++) {
        const sy = y0 + y;
        if (sy >= h) break;
        for (let x = 0; x < nw; x++) {
          const sx = x0 + x;
          if (sx >= w) break;
          next[y * nw + x] = layer.pixels[sy * w + sx];
        }
      }
      layer.pixels = next;
      layer.canvas = null;
      pxMarkLayerFullDirty(layer);
    }
    pxState.w = nw;
    pxState.h = nh;
    pxState.selMask = null;
    pxInvalidateSelMask();
    pxState.selFloat = null;
    pxUpdateDimsBadge();
    pxMarkDirty();
    pxFitCanvas();
    showKbToast(t('px.crop_done'));
  }

  function pxExportPalette(fmt) {
    if (pxState.projectPalette.length === 0) pxExtractProjectPalette();
    const cols = pxState.projectPalette;
    if (!cols.length) return;
    let text = '';
    const base = (pxState.name || 'palette').replace(/[^\w\-]+/g, '_');
    let filename = `${base}.hex`;
    if (fmt === 'gpl') {
      filename = `${base}.gpl`;
      const lines = ['GIMP Palette', `Name: ${pxState.name || 'WarriorBoard'}`, 'Columns: 8', '#'];
      for (const hex of cols) {
        const { r, g, b } = pxHexToRgb(hex);
        lines.push(`${String(r).padStart(3)} ${String(g).padStart(3)} ${String(b).padStart(3)}\t${hex}`);
      }
      text = lines.join('\n') + '\n';
    } else {
      text = cols.map(c => c.replace(/^#/, '')).join('\n') + '\n';
    }
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showKbToast(t('px.pal_exported', { n: cols.length }));
  }

  function pxSelBounds(mask) {
    if (!mask) return null;
    let x0 = pxState.w, y0 = pxState.h, x1 = -1, y1 = -1;
    for (let y = 0; y < pxState.h; y++) {
      for (let x = 0; x < pxState.w; x++) {
        if (!mask[pxIdx(x, y)]) continue;
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
      }
    }
    return x1 < 0 ? null : { x0, y0, x1, y1 };
  }

  function pxCommitSelectionFloat() {
    if (!pxState.selFloat) return;
    const layer = pxActiveLayer();
    const f = pxState.selFloat;
    if (layer) {
      pxPushUndo();
      for (let y = 0; y < f.h; y++) {
        for (let x = 0; x < f.w; x++) {
          const c = f.pixels[y * f.w + x];
          if (c === 0) continue;
          const dx = f.x + x, dy = f.y + y;
          if (!pxInBounds(dx, dy)) continue;
          layer.pixels[pxIdx(dx, dy)] = c;
        }
      }
      pxMarkLayerFullDirty(layer);
      pxMarkDirty();
    }
    pxState.selFloat = null;
    pxRender();
  }

  function pxClearSelection() {
    if (pxState.selFloat) pxCommitSelectionFloat();
    pxState.selMask = null;
    pxInvalidateSelMask();
    pxRender();
  }

  function pxLiftSelectionToFloat() {
    const layer = pxActiveLayer();
    const b = pxSelBounds(pxState.selMask);
    if (!layer || !b) return false;
    pxPushUndo();
    const fw = b.x1 - b.x0 + 1;
    const fh = b.y1 - b.y0 + 1;
    const pixels = new Uint32Array(fw * fh);
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const idx = pxIdx(b.x0 + x, b.y0 + y);
        if (!pxState.selMask[idx]) continue;
        pixels[y * fw + x] = layer.pixels[idx];
        layer.pixels[idx] = 0;
      }
    }
    pxMarkLayerFullDirty(layer);
    pxState.selFloat = { w: fw, h: fh, x: b.x0, y: b.y0, pixels, canvas: null };
    pxState.selMask = null;
    pxInvalidateSelMask();
    pxMarkDirty();
    return true;
  }

  function pxMagicWandSelect(startX, startY) {
    const layer = pxActiveLayer();
    if (!layer || !pxInBounds(startX, startY)) return;
    if (pxState.selFloat) pxCommitSelectionFloat();
    const w = pxState.w, h = pxState.h;
    const p = layer.pixels;
    const startIdx = startY * w + startX;
    const orig = p[startIdx];
    const tol = pxState.tolerance || 0;
    const mask = new Uint8Array(w * h);
    const stack = new Int32Array(w * h);
    let sp = 0;
    stack[sp++] = startIdx;
    mask[startIdx] = 1;
    while (sp > 0) {
      const i = stack[--sp];
      const x = i % w;
      const y = (i - x) / w;
      if (x + 1 < w && !mask[i + 1] && pxColorMatches(p[i + 1], orig, tol)) { mask[i + 1] = 1; stack[sp++] = i + 1; }
      if (x > 0 && !mask[i - 1] && pxColorMatches(p[i - 1], orig, tol)) { mask[i - 1] = 1; stack[sp++] = i - 1; }
      if (y + 1 < h && !mask[i + w] && pxColorMatches(p[i + w], orig, tol)) { mask[i + w] = 1; stack[sp++] = i + w; }
      if (y > 0 && !mask[i - w] && pxColorMatches(p[i - w], orig, tol)) { mask[i - w] = 1; stack[sp++] = i - w; }
    }
    pxState.selMask = mask;
    pxInvalidateSelMask();
    pxRender();
  }

  function pxCopySelection() {
    if (pxState.selFloat) {
      const f = pxState.selFloat;
      pxState.clipboard = { w: f.w, h: f.h, pixels: f.pixels.slice() };
      showKbToast(t('px.sel_copied'));
      return true;
    }
    const layer = pxActiveLayer();
    const b = pxSelBounds(pxState.selMask);
    if (!layer || !b) { showKbToast(t('px.sel_empty')); return false; }
    const fw = b.x1 - b.x0 + 1, fh = b.y1 - b.y0 + 1;
    const pixels = new Uint32Array(fw * fh);
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const idx = pxIdx(b.x0 + x, b.y0 + y);
        if (pxState.selMask[idx]) pixels[y * fw + x] = layer.pixels[idx];
      }
    }
    pxState.clipboard = { w: fw, h: fh, pixels };
    showKbToast(t('px.sel_copied'));
    return true;
  }

  function pxDeleteSelection() {
    if (pxState.selFloat) {
      pxState.selFloat = null;
      pxRender();
      return true;
    }
    const layer = pxActiveLayer();
    if (!layer || !pxState.selMask) return false;
    pxPushUndo();
    for (let i = 0; i < layer.pixels.length; i++) {
      if (pxState.selMask[i]) layer.pixels[i] = 0;
    }
    pxMarkLayerFullDirty(layer);
    pxState.selMask = null;
    pxInvalidateSelMask();
    pxMarkDirty();
    pxRender();
    return true;
  }

  function pxCutSelection() {
    if (!pxCopySelection()) return;
    pxDeleteSelection();
  }

  function pxPasteSelection() {
    if (!pxState.clipboard) return;
    if (pxState.selFloat) pxCommitSelectionFloat();
    const c = pxState.clipboard;
    pxState.selMask = null;
    pxState.selFloat = {
      w: c.w,
      h: c.h,
      x: Math.max(0, Math.floor((pxState.w - c.w) / 2)),
      y: Math.max(0, Math.floor((pxState.h - c.h) / 2)),
      pixels: c.pixels.slice(),
      canvas: null
    };
    pxSetTool('select');
    pxRender();
  }

  function pxSampleVisibleColor(x, y) {
    if (!pxInBounds(x, y)) return '';
    const i = pxIdx(x, y);
    for (let li = pxState.layers.length - 1; li >= 0; li--) {
      const layer = pxState.layers[li];
      if (!layer.visible || layer.opacity <= 0) continue;
      if (layer.pixels[i] !== 0) return pxU32ToHex(layer.pixels[i]);
    }
    return '';
  }

  function pxFlipActiveLayer(axis) {
    const layer = pxActiveLayer();
    if (!layer) return;
    pxPushUndo();
    const next = new Uint32Array(pxState.w * pxState.h);
    for (let y = 0; y < pxState.h; y++) {
      for (let x = 0; x < pxState.w; x++) {
        const nx = axis === 'h' ? pxState.w - 1 - x : x;
        const ny = axis === 'v' ? pxState.h - 1 - y : y;
        next[ny * pxState.w + nx] = layer.pixels[y * pxState.w + x];
      }
    }
    layer.pixels = next;
    pxMarkLayerFullDirty(layer);
    pxMarkDirty();
    pxRender();
  }

  function pxRotate90CW() {
    pxPushUndo();
    const oldW = pxState.w;
    const oldH = pxState.h;
    if (oldW === oldH) {
      const layer = pxActiveLayer();
      if (!layer) return;
      const next = new Uint32Array(oldW * oldH);
      for (let y = 0; y < oldH; y++) {
        for (let x = 0; x < oldW; x++) {
          const nx = oldH - 1 - y;
          const ny = x;
          next[ny * oldH + nx] = layer.pixels[y * oldW + x];
        }
      }
      layer.pixels = next;
      pxMarkLayerFullDirty(layer);
    } else {
      const newW = oldH;
      const newH = oldW;
      pxState.layers.forEach(layer => {
        const next = new Uint32Array(newW * newH);
        for (let y = 0; y < oldH; y++) {
          for (let x = 0; x < oldW; x++) {
            const nx = oldH - 1 - y;
            const ny = x;
            next[ny * newW + nx] = layer.pixels[y * oldW + x];
          }
        }
        layer.pixels = next;
        layer.canvas = null;
        pxMarkLayerFullDirty(layer);
      });
      pxState.w = newW;
      pxState.h = newH;
      pxUpdateDimsBadge();
      pxFitCanvas();
    }
    pxMarkDirty();
    pxRender();
  }

  function pxResizeCanvas(newW, newH, anchor) {
    const w = Math.max(4, Math.min(PX_MAX_DIM, parseInt(newW, 10) || pxState.w));
    const h = Math.max(4, Math.min(PX_MAX_DIM, parseInt(newH, 10) || pxState.h));
    if (w === pxState.w && h === pxState.h) return;
    pxPushUndo();
    const oldW = pxState.w;
    const oldH = pxState.h;
    const offX = anchor === 'center' ? Math.floor((w - oldW) / 2) : 0;
    const offY = anchor === 'center' ? Math.floor((h - oldH) / 2) : 0;
    pxState.layers.forEach(layer => {
      const next = new Uint32Array(w * h);
      for (let y = 0; y < oldH; y++) {
        for (let x = 0; x < oldW; x++) {
          const nx = x + offX;
          const ny = y + offY;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h) {
            next[ny * w + nx] = layer.pixels[y * oldW + x];
          }
        }
      }
      layer.pixels = next;
      layer.canvas = null;
      pxMarkLayerFullDirty(layer);
    });
    pxState.w = w;
    pxState.h = h;
    pxUpdateDimsBadge();
    pxMarkDirty();
    pxFitCanvas();
  }

  function pxMergeLayerDown() {
    const idx = pxActiveLayerIdx();
    if (idx <= 0) return;
    pxPushUndo();
    const upper = pxState.layers[idx];
    const lower = pxState.layers[idx - 1];
    if (upper.visible && upper.opacity > 0) {
      const c = document.createElement('canvas');
      c.width = pxState.w;
      c.height = pxState.h;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      const drawLayer = l => {
        if (!l.visible || l.opacity <= 0) return;
        ctx.save();
        ctx.globalAlpha = l.opacity;
        ctx.globalCompositeOperation = PX_BLEND_MODES.includes(l.blendMode) ? l.blendMode : 'source-over';
        ctx.drawImage(pxEnsureLayerCanvas(l), 0, 0);
        ctx.restore();
      };
      drawLayer(lower);
      drawLayer(upper);
      const data = ctx.getImageData(0, 0, pxState.w, pxState.h).data;
      const merged = new Uint32Array(data.buffer.slice(0));
      for (let i = 0; i < merged.length; i++) {
        const a = merged[i] >>> 24;
        if (a < 16) merged[i] = 0;
        else if (a < 255) merged[i] = (merged[i] | 0xff000000) >>> 0;
      }
      lower.pixels = merged;
      lower.opacity = 1;
      lower.visible = true;
      pxMarkLayerFullDirty(lower);
    }
    pxState.layers.splice(idx, 1);
    pxState.activeLayerId = lower.id;
    pxRenderLayers();
    pxMarkDirty();
    pxRender();
  }

  function pxRenderExportDataUrl(scale) {
    const s = Math.max(1, Math.min(32, parseInt(scale, 10) || 1));
    const maxOut = 8192;
    const effScale = Math.max(0.01, Math.min(s, maxOut / Math.max(pxState.w, pxState.h)));
    const outW = Math.max(1, Math.round(pxState.w * effScale));
    const outH = Math.max(1, Math.round(pxState.h * effScale));
    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    if (pxState.exportBgSolid) {
      ctx.fillStyle = pxState.secondaryColor || '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
    }
    for (const layer of pxState.layers) {
      if (!layer.visible || layer.opacity <= 0) continue;
      ctx.save();
      ctx.globalAlpha = layer.opacity;
      ctx.globalCompositeOperation = PX_BLEND_MODES.includes(layer.blendMode) ? layer.blendMode : 'source-over';
      ctx.drawImage(pxEnsureLayerCanvas(layer), 0, 0, outW, outH);
      ctx.restore();
    }
    return c.toDataURL('image/png');
  }

  function pxBuildThumb() {
    const w = pxState.w, h = pxState.h;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (const layer of pxState.layers) {
      if (!layer.visible || layer.opacity <= 0) continue;
      const p = layer.pixels;
      for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          if (p[row + x] === 0) continue;
          if (x < x0) x0 = x;
          if (y < y0) y0 = y;
          if (x > x1) x1 = x;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) return '';
    const srcW = x1 - x0 + 1;
    const srcH = y1 - y0 + 1;
    const maxDim = 256;
    const s = Math.min(16, maxDim / Math.max(srcW, srcH));
    const outW = Math.max(1, Math.round(srcW * s));
    const outH = Math.max(1, Math.round(srcH * s));
    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    if (pxState.exportBgSolid) {
      ctx.fillStyle = pxState.secondaryColor || '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
    }
    for (const layer of pxState.layers) {
      if (!layer.visible || layer.opacity <= 0) continue;
      ctx.save();
      ctx.globalAlpha = layer.opacity;
      ctx.globalCompositeOperation = PX_BLEND_MODES.includes(layer.blendMode) ? layer.blendMode : 'source-over';
      ctx.drawImage(pxEnsureLayerCanvas(layer), x0, y0, srcW, srcH, 0, 0, outW, outH);
      ctx.restore();
    }
    return c.toDataURL('image/png');
  }

  function pxMarkDirty() {
    pxState.dirty = true;
    const s = pxEl('pxSaveState');
    if (s) s.textContent = '•';
    clearTimeout(pxState.saveTimer);
    const delay = (pxState.w * pxState.h > 1048576) ? 3000 : 600;
    pxState.saveTimer = setTimeout(() => {
      if (pxState.drawing) {
        pxMarkDirty();
        return;
      }
      pxSaveNow();
    }, delay);
  }

  async function pxSaveNow() {
    clearTimeout(pxState.saveTimer);
    if (!window.pywebview?.api?.pixel_save) return;
    const payload = {
      version: 3,
      name: pxState.name,
      w: pxState.w,
      h: pxState.h,
      activeLayerId: pxState.activeLayerId,
      layers: pxState.layers.map(l => {
        if (!l.cachedPng) l.cachedPng = pxEnsureLayerCanvas(l).toDataURL('image/png');
        return {
          id: l.id,
          name: l.name,
          visible: l.visible,
          opacity: l.opacity,
          alphaLock: Boolean(l.alphaLock),
          locked: Boolean(l.locked),
          blendMode: PX_BLEND_MODES.includes(l.blendMode) ? l.blendMode : 'source-over',
          image: l.cachedPng
        };
      }),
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

  async function pxOpenEditor(data, filename) {
    pxState.filename = filename || '';
    pxState.name = data.name || (filename ? filename.replace(/\.pxart$/i, '') : 'PixelArt');
    pxState.w = Math.max(4, Math.min(PX_MAX_DIM, parseInt(data.w, 10) || 16));
    pxState.h = Math.max(4, Math.min(PX_MAX_DIM, parseInt(data.h, 10) || 16));
    const expected = pxState.w * pxState.h;

    if (Array.isArray(data.layers) && data.layers.length > 0) {
      const loaded = [];
      for (let idx = 0; idx < data.layers.length; idx++) {
        const l = data.layers[idx];
        const pixels = (typeof l.image === 'string' && l.image.startsWith('data:image/'))
          ? await pxLoadImageToU32(l.image, pxState.w, pxState.h)
          : pxClonePixels(l.pixels, expected);
        loaded.push({
          id: typeof l.id === 'string' && l.id ? l.id : pxNewLayerId(),
          name: typeof l.name === 'string' && l.name ? l.name : t('px.layer_default', { n: idx + 1 }),
          visible: l.visible !== false,
          opacity: typeof l.opacity === 'number' ? Math.max(0, Math.min(1, l.opacity)) : 1,
          alphaLock: Boolean(l.alphaLock),
          locked: Boolean(l.locked),
          blendMode: PX_BLEND_MODES.includes(l.blendMode) ? l.blendMode : 'source-over',
          pixels,
          canvas: null,
          ctx: null,
          dirtyCanvas: true,
          dirtyRect: null,
          cachedPng: (typeof l.image === 'string' && l.image.startsWith('data:image/')) ? l.image : null
        });
      }
      pxState.layers = loaded;
      pxState.activeLayerId = data.activeLayerId || pxState.layers[pxState.layers.length - 1].id;
    } else {
      const legacy = pxClonePixels(data.pixels, expected);
      pxState.layers = [pxMakeLayer(t('px.layer_default', { n: 1 }), legacy)];
      pxState.activeLayerId = pxState.layers[0].id;
    }

    pxState.undoStack = [];
    pxState.redoStack = [];
    pxState.selMask = null;
    pxState.selFloat = null;
    pxState.dirty = false;
    pxState.open = true;

    const titleEl = pxEl('pxProjectTitle');
    const saveEl = pxEl('pxSaveState');
    if (titleEl) titleEl.textContent = pxState.name;
    if (saveEl) saveEl.textContent = '';
    pxUpdateDimsBadge();

    pxRenderPalette();
    pxRenderLayers();
    pxSetColor(pxState.color, false);
    pxSetBrushSize(pxState.brushSize);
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
    if (pxState.selFloat) pxCommitSelectionFloat();
    if (pxState.dirty || !pxState.filename) await pxSaveNow();
    pxState.open = false;
    const ov = pxEl('pixelArtOverlay');
    if (ov) {
      ov.classList.remove('open');
      ov.setAttribute('aria-hidden', 'true');
    }
    if (typeof renderDashboard === 'function') renderDashboard();
  }

  const PX_PREFS_KEY = 'wb_px_prefs_v1';
  const PX_BUILTIN_PRESETS = ['16x16', '32x32', '64x64'];

  function pxParseSizeKey(key) {
    const m = String(key || '').match(/^(\d+)x(\d+)$/i);
    if (!m) return null;
    const w = Math.max(4, Math.min(PX_MAX_DIM, parseInt(m[1], 10) || 16));
    const h = Math.max(4, Math.min(PX_MAX_DIM, parseInt(m[2], 10) || 16));
    return { w, h, key: `${w}x${h}`, label: `${w}×${h}` };
  }

  function pxLoadPrefs() {
    try {
      const raw = JSON.parse(localStorage.getItem(PX_PREFS_KEY) || '{}');
      const customPresets = Array.isArray(raw.customPresets)
        ? raw.customPresets.map(pxParseSizeKey).filter(Boolean).map(p => p.key)
        : [];
      const uniq = [...new Set(customPresets.filter(k => !PX_BUILTIN_PRESETS.includes(k)))];
      const all = [...PX_BUILTIN_PRESETS, ...uniq];
      const def = all.includes(raw.defaultSize) ? raw.defaultSize : '16x16';
      return { defaultSize: def, customPresets: uniq };
    } catch (_) {
      return { defaultSize: '16x16', customPresets: [] };
    }
  }

  function pxSavePrefs(prefs) {
    try { localStorage.setItem(PX_PREFS_KEY, JSON.stringify(prefs)); } catch (_) {}
  }

  function pxAllPresets(prefs) {
    const p = prefs || pxLoadPrefs();
    return [...PX_BUILTIN_PRESETS, ...p.customPresets];
  }

  function pxRenderNewModalPresets() {
    const wrap = pxEl('pxSizePresets');
    if (!wrap) return;
    const prefs = pxLoadPrefs();
    const all = pxAllPresets(prefs);
    wrap.innerHTML = '';
    all.forEach(k => {
      const info = pxParseSizeKey(k);
      if (!info) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.pxSize = info.key;
      btn.style.flex = '1';
      btn.textContent = info.label;
      if (info.key === prefs.defaultSize) btn.classList.add('on');
      wrap.appendChild(btn);
    });
    const customBtn = document.createElement('button');
    customBtn.type = 'button';
    customBtn.dataset.pxSize = 'custom';
    customBtn.style.flex = '1';
    customBtn.textContent = t('px.new_custom');
    wrap.appendChild(customBtn);

    pxState.selectedPreset = prefs.defaultSize;
    const crow = pxEl('pxCustomSizeRow');
    if (crow) crow.style.display = 'none';

    wrap.querySelectorAll('button').forEach(btn => {
      btn.onclick = () => {
        pxState.selectedPreset = btn.dataset.pxSize;
        wrap.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === btn));
        if (crow) crow.style.display = btn.dataset.pxSize === 'custom' ? 'flex' : 'none';
      };
    });
  }

  function pxRenderSettingsModal() {
    const prefs = pxLoadPrefs();
    const sel = pxEl('pxPrefDefaultSize');
    if (sel) {
      sel.innerHTML = '';
      pxAllPresets(prefs).forEach(k => {
        const info = pxParseSizeKey(k);
        if (!info) return;
        const opt = document.createElement('option');
        opt.value = info.key;
        opt.textContent = info.label;
        if (info.key === prefs.defaultSize) opt.selected = true;
        sel.appendChild(opt);
      });
    }
    const list = pxEl('pxPrefPresetsList');
    if (list) {
      list.innerHTML = '';
      if (prefs.customPresets.length === 0) {
        const empty = document.createElement('span');
        empty.style.cssText = 'font-size:11.5px;color:#71717a';
        empty.textContent = t('px.preset_empty');
        list.appendChild(empty);
      } else {
        prefs.customPresets.forEach(k => {
          const info = pxParseSizeKey(k);
          if (!info) return;
          const chip = document.createElement('span');
          chip.className = 'px-preset-chip';
          chip.textContent = info.label;
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'px-preset-del';
          del.textContent = '×';
          del.title = t('dash.del_tip');
          del.onclick = () => {
            const cur = pxLoadPrefs();
            cur.customPresets = cur.customPresets.filter(x => x !== info.key);
            if (cur.defaultSize === info.key) cur.defaultSize = '16x16';
            pxSavePrefs(cur);
            pxRenderSettingsModal();
            pxRenderNewModalPresets();
          };
          chip.appendChild(del);
          list.appendChild(chip);
        });
      }
    }
  }

  window.pxRenderSettingsModal = pxRenderSettingsModal;

  window.openPixelNewModal = function () {
    const bd = pxEl('pxNewModalBackdrop');
    if (!bd) return;
    pxRenderNewModalPresets();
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
      await pxOpenEditor(res.data, res.filename || filename);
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
      pxRenderNewModalPresets();
      pxEl('pxNewCancelBtn').onclick = () => bd.classList.remove('open');
      bd.addEventListener('click', e => { if (e.target === bd) bd.classList.remove('open'); });
      pxEl('pxNewConfirmBtn').onclick = async () => {
        const name = (pxEl('pxNewNameInput').value || '').trim() || 'Pixel Art';
        let w = 16, h = 16;
        if (pxState.selectedPreset === 'custom') {
          w = Math.max(4, Math.min(PX_MAX_DIM, parseInt(pxEl('pxCustomW').value, 10) || 16));
          h = Math.max(4, Math.min(PX_MAX_DIM, parseInt(pxEl('pxCustomH').value, 10) || 16));
        } else {
          const parsed = pxParseSizeKey(pxState.selectedPreset);
          if (parsed) { w = parsed.w; h = parsed.h; }
          else { w = h = parseInt(pxState.selectedPreset, 10) || 16; }
        }
        bd.classList.remove('open');
        const data = { version: 3, name, w, h, layers: [], thumb: '' };
        await pxOpenEditor(data, '');
        await pxSaveNow();
      };
    }

    if (pxEl('pxPrefDefaultSize')) {
      pxEl('pxPrefDefaultSize').addEventListener('change', e => {
        const cur = pxLoadPrefs();
        cur.defaultSize = e.target.value || '16x16';
        pxSavePrefs(cur);
        pxRenderNewModalPresets();
      });
    }
    if (pxEl('pxPrefAddBtn')) {
      pxEl('pxPrefAddBtn').onclick = () => {
        const w = Math.max(4, Math.min(PX_MAX_DIM, parseInt(pxEl('pxPrefAddW').value, 10) || 16));
        const h = Math.max(4, Math.min(PX_MAX_DIM, parseInt(pxEl('pxPrefAddH').value, 10) || 16));
        const key = `${w}x${h}`;
        const cur = pxLoadPrefs();
        if (pxAllPresets(cur).includes(key)) {
          showKbToast(t('px.preset_exists'));
          return;
        }
        cur.customPresets.push(key);
        pxSavePrefs(cur);
        pxRenderSettingsModal();
        pxRenderNewModalPresets();
        showKbToast(t('px.preset_added'));
      };
    }

    const rbd = pxEl('pxResizeModalBackdrop');
    if (rbd) {
      document.querySelectorAll('#pxResizeAnchorSeg button').forEach(btn => {
        btn.onclick = () => {
          pxState.resizeAnchor = btn.dataset.pxAnchor || 'center';
          document.querySelectorAll('#pxResizeAnchorSeg button').forEach(b => b.classList.toggle('on', b === btn));
        };
      });
      pxEl('pxResizeCancelBtn').onclick = () => rbd.classList.remove('open');
      rbd.addEventListener('click', e => { if (e.target === rbd) rbd.classList.remove('open'); });
      pxEl('pxResizeConfirmBtn').onclick = () => {
        rbd.classList.remove('open');
        pxResizeCanvas(pxEl('pxResizeW').value, pxEl('pxResizeH').value, pxState.resizeAnchor);
      };
    }

    const ov = pxEl('pixelArtOverlay');
    if (!ov) return;

    pxEl('pxBackHomeBtn').onclick = () => pxCloseEditor();
    pxEl('pxSaveBtn').onclick = () => pxSaveNow();
    if (pxEl('pxSettingsBtn')) {
      pxEl('pxSettingsBtn').onclick = () => {
        if (typeof openSettingsModal === 'function') openSettingsModal('pixelart');
      };
    }
    pxEl('pxFitBtn').onclick = () => pxFitCanvas();
    pxEl('pxGridToggleBtn').onclick = () => { pxState.showGrid = !pxState.showGrid; pxUpdateToggles(); pxRender(); };
    if (pxEl('pxPixelPerfectBtn')) pxEl('pxPixelPerfectBtn').onclick = () => { pxState.pixelPerfect = !pxState.pixelPerfect; pxUpdateToggles(); };
    if (pxEl('pxTileModeBtn')) pxEl('pxTileModeBtn').onclick = () => { pxState.tileMode = !pxState.tileMode; pxUpdateToggles(); pxRender(); };
    document.querySelectorAll('[data-px-prev-scale]').forEach(btn => {
      btn.onclick = () => {
        pxState.previewScale = parseInt(btn.dataset.pxPrevScale, 10) || 2;
        pxUpdateToggles();
        pxRenderPreview();
      };
    });
    if (pxEl('pxSwapColorsBtn')) pxEl('pxSwapColorsBtn').onclick = () => pxSwapColors();
    if (pxEl('pxExtractPalBtn')) pxEl('pxExtractPalBtn').onclick = () => pxExtractProjectPalette();
    if (pxEl('pxExportHexBtn')) pxEl('pxExportHexBtn').onclick = () => pxExportPalette('hex');
    if (pxEl('pxExportGplBtn')) pxEl('pxExportGplBtn').onclick = () => pxExportPalette('gpl');
    if (pxEl('pxTolSlider')) {
      pxEl('pxTolSlider').addEventListener('input', e => {
        pxState.tolerance = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
        const tv = pxEl('pxTolVal');
        if (tv) tv.textContent = String(pxState.tolerance);
      });
    }
    if (pxEl('pxExportBgBtn')) {
      pxEl('pxExportBgBtn').onclick = () => {
        pxState.exportBgSolid = !pxState.exportBgSolid;
        pxEl('pxExportBgBtn').classList.toggle('on', pxState.exportBgSolid);
        pxEl('pxExportBgBtn').textContent = pxState.exportBgSolid ? '■' : '🏁';
        showKbToast(t(pxState.exportBgSolid ? 'px.export_bg_solid' : 'px.export_bg_trans'));
      };
    }
    if (pxEl('pxCropBtn')) pxEl('pxCropBtn').onclick = () => pxCropToContent();
    if (pxEl('pxSelAllBtn')) pxEl('pxSelAllBtn').onclick = () => pxSelectAll();
    if (pxEl('pxSelInvertBtn')) pxEl('pxSelInvertBtn').onclick = () => pxInvertSelection();
    if (pxEl('pxInvertColBtn')) pxEl('pxInvertColBtn').onclick = () => pxInvertLayerColors();
    if (pxEl('pxGrayscaleBtn')) pxEl('pxGrayscaleBtn').onclick = () => pxGrayscaleLayer();

    // HSL live-preview modal
    const hslBd = pxEl('pxHslModalBackdrop');
    if (hslBd && pxEl('pxHslBtn')) {
      const hEl = pxEl('pxHslH'), sEl = pxEl('pxHslS'), lEl = pxEl('pxHslL');
      const syncHsl = () => {
        const dh = parseInt(hEl.value, 10) || 0;
        const ds = parseInt(sEl.value, 10) || 0;
        const dl = parseInt(lEl.value, 10) || 0;
        if (pxEl('pxHslHVal')) pxEl('pxHslHVal').textContent = `${dh}°`;
        if (pxEl('pxHslSVal')) pxEl('pxHslSVal').textContent = `${ds}%`;
        if (pxEl('pxHslLVal')) pxEl('pxHslLVal').textContent = `${dl}%`;
        if (pxState.hslBackup) pxApplyHslToLayer(pxActiveLayer(), pxState.hslBackup, dh, ds, dl);
      };
      const closeHsl = commit => {
        const layer = pxActiveLayer();
        if (commit && layer && pxState.hslBackup) {
          pxPushUndo();
          pxState.undoStack[pxState.undoStack.length - 1].layers.forEach(sl => {
            if (sl.id === layer.id) sl.pixels = pxState.hslBackup.slice();
          });
          pxMarkDirty();
        } else if (layer && pxState.hslBackup) {
          layer.pixels = pxState.hslBackup.slice();
          pxMarkLayerFullDirty(layer);
          pxRender();
        }
        pxState.hslBackup = null;
        hslBd.classList.remove('open');
      };
      pxEl('pxHslBtn').onclick = () => {
        const layer = pxActiveLayer();
        if (!pxCheckUnlocked(layer)) return;
        pxState.hslBackup = layer.pixels.slice();
        hEl.value = '0'; sEl.value = '0'; lEl.value = '0';
        syncHsl();
        hslBd.classList.add('open');
      };
      [hEl, sEl, lEl].forEach(inp => inp.addEventListener('input', syncHsl));
      pxEl('pxHslCancelBtn').onclick = () => closeHsl(false);
      pxEl('pxHslConfirmBtn').onclick = () => closeHsl(true);
      hslBd.addEventListener('click', e => { if (e.target === hslBd) closeHsl(false); });
    }

    // Configurable Outline modal
    const outBd = pxEl('pxOutlineModalBackdrop');
    if (outBd && pxEl('pxOutlineBtn')) {
      const outCol = pxEl('pxOutColor'), outHex = pxEl('pxOutColorHex'), outThick = pxEl('pxOutThick');
      outCol.addEventListener('input', () => { outHex.textContent = outCol.value; });
      outThick.addEventListener('input', () => {
        pxState.outThick = parseInt(outThick.value, 10) || 1;
        if (pxEl('pxOutThickVal')) pxEl('pxOutThickVal').textContent = `${pxState.outThick}px`;
      });
      document.querySelectorAll('#pxOutModeSeg button').forEach(btn => {
        btn.onclick = () => {
          pxState.outMode = btn.dataset.pxOutMode || 'outside';
          document.querySelectorAll('#pxOutModeSeg button').forEach(b => b.classList.toggle('on', b === btn));
        };
      });
      document.querySelectorAll('#pxOutDirSeg button').forEach(btn => {
        btn.onclick = () => {
          pxState.outDir = parseInt(btn.dataset.pxOutDir, 10) || 4;
          document.querySelectorAll('#pxOutDirSeg button').forEach(b => b.classList.toggle('on', b === btn));
        };
      });
      pxEl('pxOutlineBtn').onclick = () => {
        if (!pxCheckUnlocked(pxActiveLayer())) return;
        outCol.value = pxState.color;
        outHex.textContent = pxState.color;
        outBd.classList.add('open');
      };
      pxEl('pxOutCancelBtn').onclick = () => outBd.classList.remove('open');
      outBd.addEventListener('click', e => { if (e.target === outBd) outBd.classList.remove('open'); });
      pxEl('pxOutConfirmBtn').onclick = () => {
        outBd.classList.remove('open');
        pxOutlineLayer(outCol.value, pxState.outMode, pxState.outDir, pxState.outThick);
      };
    }

    // Reference image (tracing guide)
    const refFile = pxEl('pxRefFileInput');
    if (pxEl('pxRefLoadBtn') && refFile) {
      pxEl('pxRefLoadBtn').onclick = () => refFile.click();
      refFile.addEventListener('change', e => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          pxState.refImg = img;
          const row = pxEl('pxRefOpacityRow');
          if (row) row.style.display = 'flex';
          pxRender();
        };
        img.src = url;
        e.target.value = '';
      });
    }
    if (pxEl('pxRefClearBtn')) {
      pxEl('pxRefClearBtn').onclick = () => {
        pxState.refImg = null;
        const row = pxEl('pxRefOpacityRow');
        if (row) row.style.display = 'none';
        pxRender();
      };
    }
    if (pxEl('pxRefOpacity')) {
      pxEl('pxRefOpacity').addEventListener('input', e => {
        const pct = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
        pxState.refOpacity = pct / 100;
        const ov = pxEl('pxRefOpacityVal');
        if (ov) ov.textContent = `${pct}%`;
        pxRender();
      });
    }
    const palFile = pxEl('pxPalFileInput');
    if (pxEl('pxImportPalBtn') && palFile) {
      pxEl('pxImportPalBtn').onclick = () => palFile.click();
      palFile.addEventListener('change', e => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => pxImportPaletteText(String(reader.result || ''));
        reader.readAsText(file);
        e.target.value = '';
      });
    }
    const blendSel = pxEl('pxLayerBlend');
    if (blendSel) {
      blendSel.addEventListener('change', e => {
        const active = pxActiveLayer();
        if (!active) return;
        pxPushUndo();
        active.blendMode = PX_BLEND_MODES.includes(e.target.value) ? e.target.value : 'source-over';
        pxMarkDirty();
        pxRender();
      });
    }
    pxEl('pxSymXBtn').onclick = () => { pxState.symX = !pxState.symX; pxUpdateToggles(); pxRender(); };
    pxEl('pxSymYBtn').onclick = () => { pxState.symY = !pxState.symY; pxUpdateToggles(); pxRender(); };
    pxEl('pxSizeDecBtn').onclick = () => pxSetBrushSize(pxState.brushSize - 1);
    pxEl('pxSizeIncBtn').onclick = () => pxSetBrushSize(pxState.brushSize + 1);
    const szSlider = pxEl('pxSizeSlider');
    if (szSlider) {
      szSlider.oninput = e => pxSetBrushSize(parseInt(e.target.value, 10) || 1);
    }
    pxEl('pxTipBtn').onclick = () => {
      pxState.brushTip = pxState.brushTip === 'round' ? 'square' : 'round';
      pxUpdateTipBtn();
    };
    pxEl('pxShadeModeBtn').onclick = () => {
      pxState.shadeMode = pxState.shadeMode === 'darken' ? 'lighten' : 'darken';
      pxSetTool(pxState.tool);
    };
    pxEl('pxShapeFillBtn').onclick = () => { pxState.shapeFilled = !pxState.shapeFilled; pxUpdateToggles(); };

    pxEl('pxLayerAddBtn').onclick = () => {
      pxPushUndo();
      const layer = pxMakeLayer(t('px.layer_default', { n: pxState.layers.length + 1 }));
      const idx = pxActiveLayerIdx();
      pxState.layers.splice(idx >= 0 ? idx + 1 : pxState.layers.length, 0, layer);
      pxState.activeLayerId = layer.id;
      pxRenderLayers();
      pxMarkDirty();
      pxRender();
    };
    pxEl('pxLayerMergeBtn').onclick = () => pxMergeLayerDown();

    const opRange = pxEl('pxLayerOpacity');
    if (opRange) {
      opRange.addEventListener('pointerdown', () => pxPushUndo());
      opRange.addEventListener('input', e => {
        const active = pxActiveLayer();
        if (!active) return;
        const pct = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
        active.opacity = pct / 100;
        const opVal = pxEl('pxLayerOpacityVal');
        if (opVal) opVal.textContent = `${pct}%`;
        pxMarkDirty();
        pxRender();
      });
    }

    pxEl('pxFlipHBtn').onclick = () => pxFlipActiveLayer('h');
    pxEl('pxFlipVBtn').onclick = () => pxFlipActiveLayer('v');
    pxEl('pxRotateBtn').onclick = () => pxRotate90CW();
    pxEl('pxResizeBtn').onclick = () => {
      const m = pxEl('pxResizeModalBackdrop');
      if (!m) return;
      pxEl('pxResizeW').value = String(pxState.w);
      pxEl('pxResizeH').value = String(pxState.h);
      m.classList.add('open');
    };

    pxEl('pxUndoBtn').onclick = () => {
      if (pxState.undoStack.length === 0) return;
      pxState.redoStack.push(pxSnapshot());
      pxRestoreSnapshot(pxState.undoStack.pop());
      pxMarkDirty();
      pxRender();
    };
    pxEl('pxRedoBtn').onclick = () => {
      if (pxState.redoStack.length === 0) return;
      pxState.undoStack.push(pxSnapshot());
      pxRestoreSnapshot(pxState.redoStack.pop());
      pxMarkDirty();
      pxRender();
    };

    pxEl('pxClearBtn').onclick = async () => {
      const layer = pxActiveLayer();
      if (!layer) return;
      const ok = await wbConfirm(t('px.clear_confirm'));
      if (!ok) return;
      pxPushUndo();
      layer.pixels.fill(0);
      pxMarkLayerFullDirty(layer);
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

    pxLoadToolbarLayout();
    pxRenderToolbar();
    pxInitSidebarCards();
    document.addEventListener('click', ev => {
      if (!ev.target.closest('#pxToolFlyout') && !ev.target.closest('#pxToolsBar')) {
        pxCloseFlyout();
      }
    });

    pxEl('pxHexInput').addEventListener('change', e => pxSetColor(e.target.value, true));
    const dropBtn = pxEl('pxPickDropBtn');
    if (dropBtn) dropBtn.onclick = () => pxSetTool('eyedropper');

    const svWrap = pxEl('pxSvWrap');
    if (svWrap) {
      let pickingSv = false;
      const pickSvAt = (ev, addRecent) => {
        const rect = svWrap.getBoundingClientRect();
        const s = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
        const v = Math.max(0, Math.min(1, 1 - (ev.clientY - rect.top) / rect.height));
        pxSetHsv(pxState.hue, s, v, addRecent);
      };
      svWrap.addEventListener('pointerdown', ev => {
        pickingSv = true;
        svWrap.setPointerCapture(ev.pointerId);
        pickSvAt(ev, false);
      });
      svWrap.addEventListener('pointermove', ev => {
        if (!pickingSv) return;
        pickSvAt(ev, false);
      });
      const endSv = ev => {
        if (!pickingSv) return;
        pickingSv = false;
        pickSvAt(ev, true);
        try { svWrap.releasePointerCapture(ev.pointerId); } catch (_) {}
      };
      svWrap.addEventListener('pointerup', endSv);
      svWrap.addEventListener('pointercancel', endSv);
    }

    const hueSlider = pxEl('pxHueSlider');
    if (hueSlider) {
      hueSlider.addEventListener('input', e => pxSetHsv(parseFloat(e.target.value) || 0, pxState.sat, pxState.val, false));
      hueSlider.addEventListener('change', e => pxSetHsv(parseFloat(e.target.value) || 0, pxState.sat, pxState.val, true));
    }

    const rEl = pxEl('pxRgbR'), gEl = pxEl('pxRgbG'), bEl = pxEl('pxRgbB');
    if (rEl && gEl && bEl) {
      const applyRgb = addRecent => {
        const r = parseInt(rEl.value, 10) || 0;
        const g = parseInt(gEl.value, 10) || 0;
        const b = parseInt(bEl.value, 10) || 0;
        pxSetColor(pxRgbToHex(r, g, b), addRecent);
      };
      [rEl, gEl, bEl].forEach(inp => {
        inp.addEventListener('input', () => applyRgb(false));
        inp.addEventListener('change', () => applyRgb(true));
      });
    }
    pxSetColor(pxState.color, false);

    const canvas = pxEl('pxCanvas');
    canvas.addEventListener('pointerdown', e => {
      e.stopPropagation();
      if (e.button === 1 || pxState.spaceDown) {
        pxState.panning = true;
        pxState.panStart = { x: e.clientX, y: e.clientY, px: pxState.panX, py: pxState.panY };
        const st = pxEl('pxStage'); if (st) st.classList.add('grabbing');
        canvas.setPointerCapture(e.pointerId);
        return;
      }
      const cell = pxClientToCell(e.clientX, e.clientY);
      if (!cell || !pxInBounds(cell.x, cell.y)) return;

      if (e.altKey || pxState.tool === 'eyedropper') {
        const picked = pxSampleVisibleColor(cell.x, cell.y);
        if (picked) {
          pxSetColor(picked, true);
          pxSetTool('pencil');
        }
        return;
      }

      if (pxState.tool === 'select' || pxState.tool === 'wand' || pxState.tool === 'lasso') {
        if (pxState.selFloat) {
          const f = pxState.selFloat;
          if (cell.x >= f.x && cell.x < f.x + f.w && cell.y >= f.y && cell.y < f.y + f.h) {
            pxState.selDragging = 'move';
            pxState.selMoveOffset = { dx: cell.x - f.x, dy: cell.y - f.y };
            canvas.setPointerCapture(e.pointerId);
            return;
          }
          pxCommitSelectionFloat();
        }
        if (pxState.selMask && pxState.selMask[pxIdx(cell.x, cell.y)]) {
          if (pxLiftSelectionToFloat()) {
            const f = pxState.selFloat;
            pxState.selDragging = 'move';
            pxState.selMoveOffset = { dx: cell.x - f.x, dy: cell.y - f.y };
            canvas.setPointerCapture(e.pointerId);
            pxRender();
            return;
          }
        }
        if (pxState.tool === 'wand') {
          pxMagicWandSelect(cell.x, cell.y);
          return;
        }
        if (pxState.tool === 'lasso') {
          pxState.selMask = null;
          pxInvalidateSelMask();
          pxState.selDragging = 'lasso';
          pxState.lassoPts = [cell];
          canvas.setPointerCapture(e.pointerId);
          pxRender();
          return;
        }
        pxState.selMask = null;
        pxInvalidateSelMask();
        pxState.selDragging = 'rect';
        pxState.selStart = cell;
        pxState.selCurr = cell;
        canvas.setPointerCapture(e.pointerId);
        pxRender();
        return;
      }

      if (!pxCheckUnlocked(pxActiveLayer())) return;

      if (pxState.tool === 'bucket') {
        pxPushUndo();
        if (pxFloodFill(cell.x, cell.y, pxState.color, e.shiftKey)) {
          pxSetColor(pxState.color, true);
          pxMarkDirty();
          pxRender();
        }
        return;
      }

      if (pxState.tool === 'replace' && e.shiftKey) {
        pxPushUndo();
        if (pxFloodFill(cell.x, cell.y, pxState.color, true)) {
          pxSetColor(pxState.color, true);
          pxMarkDirty();
          pxRender();
        }
        return;
      }

      if (pxState.tool === 'gradient') {
        pxState.drawing = true;
        pxState.gradStart = cell;
        pxState.gradCurr = cell;
        canvas.setPointerCapture(e.pointerId);
        pxRender();
        return;
      }

      if (pxIsShapeTool(pxState.tool)) {
        pxState.drawing = true;
        pxState.shapeStart = cell;
        pxState.shapeCurr = cell;
        canvas.setPointerCapture(e.pointerId);
        pxRender();
        return;
      }

      pxPushUndo();
      pxState.drawing = true;
      pxState.lastCell = cell;
      pxState.strokeTouched = new Set();
      pxState.strokeHistory = [];
      canvas.setPointerCapture(e.pointerId);
      const isRight = e.button === 2;
      const val = (pxState.tool === 'eraser' || isRight) ? '' : pxState.color;
      if (val && pxState.tool !== 'shade') pxSetColor(val, true);
      if (pxApplyPoint(cell.x, cell.y, val, true, { shiftKey: e.shiftKey, tool: isRight ? 'eraser' : pxState.tool })) {
        pxMarkDirty();
        pxRender();
      }
    });

    canvas.addEventListener('pointermove', e => {
      e.stopPropagation();
      if (pxState.panning && pxState.panStart) {
        pxState.panX = pxState.panStart.px + (e.clientX - pxState.panStart.x);
        pxState.panY = pxState.panStart.py + (e.clientY - pxState.panStart.y);
        pxScheduleRender();
        return;
      }
      const cell = pxClientToCell(e.clientX, e.clientY);
      pxUpdateStatusBar(cell);
      if (pxState.selDragging === 'move' && pxState.selFloat && pxState.selMoveOffset && cell) {
        pxState.selFloat.x = cell.x - pxState.selMoveOffset.dx;
        pxState.selFloat.y = cell.y - pxState.selMoveOffset.dy;
        pxScheduleRender();
        return;
      }
      if (pxState.selDragging === 'lasso' && cell) {
        const last = pxState.lassoPts[pxState.lassoPts.length - 1];
        if (!last || last.x !== cell.x || last.y !== cell.y) {
          pxState.lassoPts.push(cell);
          pxScheduleRender();
        }
        return;
      }
      if (pxState.selDragging === 'rect' && pxState.selStart && cell) {
        pxState.selCurr = cell;
        pxScheduleRender();
        return;
      }
      if (!pxState.drawing || !cell) return;

      if (pxState.tool === 'gradient' && pxState.gradStart) {
        pxState.gradCurr = cell;
        pxScheduleRender();
        return;
      }

      if (pxState.shapeStart && pxIsShapeTool(pxState.tool)) {
        pxState.shapeCurr = pxConstrainShapeEnd(pxState.shapeStart, cell, e.shiftKey);
        pxScheduleRender();
        return;
      }

      const isRight = Boolean(e.buttons & 2);
      const val = (pxState.tool === 'eraser' || isRight) ? '' : pxState.color;
      const prev = pxState.lastCell || cell;
      if (pxDrawLine(prev.x, prev.y, cell.x, cell.y, val, { shiftKey: e.shiftKey, tool: isRight ? 'eraser' : pxState.tool })) {
        pxMarkDirty();
        pxScheduleRender();
      }
      pxState.lastCell = cell;
    });

    function endPointer(e) {
      if (pxState.panning) {
        pxState.panning = false; pxState.panStart = null;
        const st = pxEl('pxStage'); if (st) st.classList.remove('grabbing');
      }
      if (pxState.selDragging === 'lasso') {
        const pts = pxState.lassoPts;
        pxState.selDragging = false;
        pxState.lassoPts = [];
        if (pts.length >= 3) pxRasterizeLasso(pts);
        else pxRender();
      } else if (pxState.selDragging === 'rect' && pxState.selStart && pxState.selCurr) {
        const x0 = Math.max(0, Math.min(pxState.selStart.x, pxState.selCurr.x));
        const y0 = Math.max(0, Math.min(pxState.selStart.y, pxState.selCurr.y));
        const x1 = Math.min(pxState.w - 1, Math.max(pxState.selStart.x, pxState.selCurr.x));
        const y1 = Math.min(pxState.h - 1, Math.max(pxState.selStart.y, pxState.selCurr.y));
        const mask = new Uint8Array(pxState.w * pxState.h);
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) mask[pxIdx(x, y)] = 1;
        }
        pxState.selMask = mask;
        pxInvalidateSelMask();
        pxState.selDragging = false;
        pxState.selStart = null;
        pxState.selCurr = null;
        pxRender();
      } else if (pxState.selDragging === 'move') {
        pxState.selDragging = false;
        pxState.selMoveOffset = null;
      }
      if (pxState.drawing && pxState.tool === 'gradient' && pxState.gradStart && pxState.gradCurr) {
        pxApplyDitherGradient(pxState.gradStart, pxState.gradCurr);
        pxState.gradStart = null;
        pxState.gradCurr = null;
        pxState.drawing = false;
      } else if (pxState.drawing && pxState.shapeStart && pxState.shapeCurr &&
          pxIsShapeTool(pxState.tool)) {
        const layer = pxActiveLayer();
        if (layer) {
          const pts = pxShapePoints(pxState.tool, pxState.shapeStart, pxState.shapeCurr, pxState.shapeFilled, pxState.brushSize);
          pxPushUndo();
          const uCol = pxHexToU32(pxState.color);
          let changed = false;
          for (const [px, py] of pts) {
            if (!pxInBounds(px, py)) continue;
            const i = pxIdx(px, py);
            if (layer.pixels[i] !== uCol) {
              layer.pixels[i] = uCol;
              changed = true;
            }
          }
          if (changed) {
            pxMarkLayerFullDirty(layer);
            pxSetColor(pxState.color, true);
            pxMarkDirty();
          }
        }
        pxState.shapeStart = null;
        pxState.shapeCurr = null;
        pxState.drawing = false;
        pxRender();
      } else if (pxState.drawing) {
        pxState.drawing = false;
        pxState.lastCell = null;
        pxState.strokeTouched = null;
      }
      try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
    }
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);
    canvas.addEventListener('contextmenu', e => e.preventDefault());

    pxEl('pxStage').addEventListener('wheel', e => {
      e.preventDefault();
      e.stopPropagation();
      const stage = pxEl('pxStage');
      const rect = stage.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const oldZ = pxState.zoom;
      const delta = e.deltaY < 0 ? 1 : -1;
      const step = oldZ >= 12 ? 2 : (oldZ >= 2 ? 1 : (oldZ >= 0.5 ? 0.1 : 0.05));
      const newZ = Math.max(0.05, Math.min(48, oldZ + delta * step));
      if (newZ !== oldZ) {
        const ratio = 1 - newZ / oldZ;
        pxState.panX += (mx - rect.width / 2 - pxState.panX) * ratio;
        pxState.panY += (my - rect.height / 2 - pxState.panY) * ratio;
        pxState.zoom = newZ;
      }
      pxScheduleRender();
    }, { passive: false });

    window.addEventListener('resize', () => {
      if (pxState.open) pxRender();
    });

    window.addEventListener('keydown', e => {
      if (!pxState.open) return;
      if (typeof isSettingsModalOpen === 'function' && isSettingsModalOpen()) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.code === 'Space') {
        pxState.spaceDown = true;
        const st = pxEl('pxStage'); if (st) st.classList.add('grab');
        e.preventDefault(); e.stopPropagation(); return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault(); e.stopPropagation(); pxFitCanvas(); return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '1') {
        e.preventDefault(); e.stopPropagation(); pxZoom100(); return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault(); e.stopPropagation(); pxSelectAll(); return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'i') {
        e.preventDefault(); e.stopPropagation(); pxInvertSelection(); return;
      }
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
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault(); e.stopPropagation();
        pxMergeLayerDown();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        e.preventDefault(); e.stopPropagation();
        pxCopySelection();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x') {
        e.preventDefault(); e.stopPropagation();
        pxCutSelection();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        e.preventDefault(); e.stopPropagation();
        pxPasteSelection();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (pxState.selMask || pxState.selFloat) {
          e.preventDefault(); e.stopPropagation();
          pxDeleteSelection();
          return;
        }
      }
      const k = e.key.toLowerCase();
      if (k === 'm') { pxSetTool('select'); e.stopPropagation(); }
      else if (k === 'q') { pxSetTool('lasso'); e.stopPropagation(); }
      else if (k === 'w') { pxSetTool('wand'); e.stopPropagation(); }
      else if (k === 'c') { pxSetTool('replace'); e.stopPropagation(); }
      else if (k === 'k') { pxSetTool('gradient'); e.stopPropagation(); }
      else if (k === 'x') { pxSwapColors(); e.stopPropagation(); }
      else if (k === 'b') { pxSetTool('pencil'); e.stopPropagation(); }
      else if (k === 'e') { pxSetTool('eraser'); e.stopPropagation(); }
      else if (k === 'd') { pxSetTool('dither'); e.stopPropagation(); }
      else if (k === 's') { pxSetTool('spray'); e.stopPropagation(); }
      else if (k === 'u') { pxSetTool('shade'); e.stopPropagation(); }
      else if (k === 'g') { pxSetTool('bucket'); e.stopPropagation(); }
      else if (k === 'i') { pxSetTool('eyedropper'); e.stopPropagation(); }
      else if (k === 'l') { pxSetTool('line'); e.stopPropagation(); }
      else if (k === 'r') { pxSetTool('rect'); e.stopPropagation(); }
      else if (k === 'o') { pxSetTool('ellipse'); e.stopPropagation(); }
      else if (k === '[') { pxSetBrushSize(pxState.brushSize - 1); e.stopPropagation(); }
      else if (k === ']') { pxSetBrushSize(pxState.brushSize + 1); e.stopPropagation(); }
      else if (k === 'escape') {
        for (const id of ['pxResizeModalBackdrop', 'pxHslModalBackdrop', 'pxOutlineModalBackdrop']) {
          const el = pxEl(id);
          if (el && el.classList.contains('open')) {
            if (id === 'pxHslModalBackdrop' && pxState.hslBackup) {
              const cancel = pxEl('pxHslCancelBtn'); if (cancel) cancel.click();
            } else {
              el.classList.remove('open');
            }
            e.stopPropagation(); return;
          }
        }
        if (pxState.selMask || pxState.selFloat) { pxClearSelection(); e.stopPropagation(); return; }
        e.stopPropagation(); pxCloseEditor();
      }
    }, true);

    window.addEventListener('keyup', e => {
      if (e.code === 'Space') {
        pxState.spaceDown = false;
        const st = pxEl('pxStage'); if (st) st.classList.remove('grab');
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', pxBindEvents);
  } else {
    pxBindEvents();
  }
})();
