const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
const $ = id => document.getElementById(id);

let wbDialogState = null;
function closeWbDialog(accepted) {
  if (!wbDialogState) return;
  const { mode, resolve } = wbDialogState;
  wbDialogState = null;
  const bd = $('wbDialogBackdrop');
  if (bd) bd.classList.remove('open');
  if (mode === 'confirm') resolve(!!accepted);
  else if (mode === 'prompt') resolve(accepted ? ($('wbDialogInput')?.value ?? '') : null);
  else resolve();
}
function openWbDialog({ mode, message, defaultValue = '', confirmText = 'Confirmar', cancelText = 'Cancelar', danger = false }) {
  if (wbDialogState) closeWbDialog(false);
  const bd = $('wbDialogBackdrop'), msgEl = $('wbDialogMsg'), inp = $('wbDialogInput');
  const cancelBtn = $('wbDialogCancelBtn'), okBtn = $('wbDialogOkBtn');
  if (!bd || !msgEl || !inp || !cancelBtn || !okBtn) {
    return Promise.resolve(mode === 'confirm' ? false : (mode === 'prompt' ? null : undefined));
  }
  msgEl.textContent = String(message ?? '');
  inp.style.display = mode === 'prompt' ? 'block' : 'none';
  inp.value = defaultValue ?? '';
  cancelBtn.style.display = mode === 'alert' ? 'none' : 'inline-flex';
  cancelBtn.textContent = cancelText || 'Cancelar';
  okBtn.textContent = confirmText || 'Confirmar';
  okBtn.className = 'wb-dialog-btn ' + (danger ? 'danger' : 'primary');
  bd.classList.add('open');
  requestAnimationFrame(() => {
    if (mode === 'prompt') { inp.focus(); inp.select(); }
    else okBtn.focus();
  });
  return new Promise(resolve => { wbDialogState = { mode, resolve }; });
}
function wbConfirm(message, opts = {}) {
  return openWbDialog({
    mode: 'confirm',
    message,
    confirmText: opts.confirmText || 'Confirmar',
    cancelText: opts.cancelText || 'Cancelar',
    danger: !!opts.danger
  });
}
function wbPrompt(message, defaultValue = '', opts = {}) {
  return openWbDialog({
    mode: 'prompt',
    message,
    defaultValue,
    confirmText: opts.confirmText || 'Salvar',
    cancelText: opts.cancelText || 'Cancelar'
  });
}
function wbAlert(message, opts = {}) {
  return openWbDialog({
    mode: 'alert',
    message,
    confirmText: opts.confirmText || 'OK'
  });
}
if ($('wbDialogCancelBtn')) $('wbDialogCancelBtn').onclick = () => closeWbDialog(false);
if ($('wbDialogOkBtn')) $('wbDialogOkBtn').onclick = () => closeWbDialog(true);
if ($('wbDialogBackdrop')) {
  $('wbDialogBackdrop').addEventListener('pointerdown', e => e.stopPropagation());
  $('wbDialogBackdrop').addEventListener('click', e => {
    if (e.target === $('wbDialogBackdrop')) closeWbDialog(false);
  });
}
if ($('wbDialogInput')) {
  $('wbDialogInput').addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); closeWbDialog(true); }
    else if (e.key === 'Escape') { e.preventDefault(); closeWbDialog(false); }
  });
}

const PRESET_COLORS = ['#ffffff','#fef08a','#fdba74','#f87171','#4ade80','#38bdf8','#c084fc','#f472b6'];
const DEFAULT_FAV_PALETTE = [
  '#09090b', '#18181b', '#27272a', '#52525b', '#a1a1aa',
  '#e2e8f0', '#f8fafc', '#ffffff', '#fef08a', '#facc15',
  '#fb923c', '#f97316', '#ef4444', '#f87171', '#f472b6',
  '#c084fc', '#a855f7', '#6366f1', '#3b82f6', '#38bdf8',
  '#2dd4bf', '#4ade80', '#22c55e', '#14532d', '#0f2942'
];
const DEFAULT_QUICK_THEMES = [
  { id: 'builtin_dark',  name: 'Escuro', builtin: true, bgColor: '#18181b', barColor: '#24242c', borderColor: '#d4d4d8' },
  { id: 'builtin_light', name: 'Claro',  builtin: true, bgColor: '#f1f5f9', barColor: '#cbd5e1', borderColor: '#475569' }
];
let wbColorPrefs = {
  favs: [...DEFAULT_FAV_PALETTE],
  recents: [],
  quickThemes: []
};
const SIDES = ['top','right','bottom','left'];
const CORNERS = ['nw','ne','se','sw'];
const SIDE_HANDLES = ['n','e','s','w'];

let boards = [];
let activeBoardId = 1;
let objs = [], cam = { x: 0, y: 0, z: 1 }, bgMode = 'dots', bgColor = '#000000';
let customColors = [], defaultCurved = true, defaultHeadSize = 14;
let sel = new Set(), tool = 'select';
let color = '#ffffff', strokeW = 3, fontSize = 20, fontFamily = 'sans';

// Fontes 100% nativas do Windows 10/11 (referenciadas via CSS local, sem embutir arquivos proprietários)
const FONT_FAMILIES = [
  { id: 'sans',      label: 'Moderna (Segoe UI)',       css: '"Segoe UI", system-ui, sans-serif' },
  { id: 'comic',     label: 'Comic Sans MS',            css: '"Comic Sans MS", cursive, sans-serif' },
  { id: 'serif',     label: 'Clássica (Georgia)',       css: 'Georgia, "Times New Roman", serif' },
  { id: 'western',   label: 'Editorial (Constantia)',   css: 'Constantia, "Palatino Linotype", Georgia, serif' },
  { id: 'hand',      label: 'Manuscrita (Print)',       css: '"Segoe Print", "Comic Sans MS", cursive' },
  { id: 'script',    label: 'Caligrafia (Script)',      css: '"Segoe Script", "Segoe Print", cursive' },
  { id: 'mono',      label: 'Máquina (Consolas)',       css: 'Consolas, "Courier New", monospace' },
  { id: 'impact',    label: 'Impacto (Título)',         css: 'Impact, "Arial Black", sans-serif' },
  { id: 'trebuchet', label: 'Elegante (Trebuchet)',     css: '"Trebuchet MS", Verdana, sans-serif' },
  { id: 'times',     label: 'Jornal (Times)',           css: '"Times New Roman", Times, serif' }
];

let _wbClientErrCount = 0;
function _reportClientErrorToHost(msg, src, line, col, stack) {
  if (_wbClientErrCount >= 40) return;
  _wbClientErrCount++;
  try {
    if (window.pywebview && window.pywebview.api && typeof window.pywebview.api.log_client_error === 'function') {
      window.pywebview.api.log_client_error(String(msg || ''), String(src || ''), Number(line) || 0, Number(col) || 0, String(stack || ''));
    }
  } catch (_) {}
}
window.addEventListener('error', ev => {
  _reportClientErrorToHost(ev.message, ev.filename, ev.lineno, ev.colno, ev.error && ev.error.stack ? ev.error.stack : '');
});
window.addEventListener('unhandledrejection', ev => {
  const r = ev.reason;
  _reportClientErrorToHost('UnhandledRejection: ' + (r && r.message ? r.message : String(r)), '', 0, 0, r && r.stack ? r.stack : '');
});
function getFontCss(ff) {
  const f = FONT_FAMILIES.find(x => x.id === ff);
  return f ? f.css : FONT_FAMILIES[0].css;
}

let drag = null, spaceDown = false, editing = null;
let hoverObj = null, hoverHandle = null, hoverCorner = null, hoverCrop = null, hoverRot = null, hoverColDiv = null, hoverChecklist = null;
let cropModeId = 0;
let styleColorTarget = 'fill';
let checklistColorTarget = 'bg'; // 'bg' | 'header' | 'task' | 'border'
let checklistTaskSubTarget = 'bg'; // 'bg' | 'tc'
let checklistTaskSelection = '0'; // 'all' | '0' | '1' ...
let activeChecklistItem = { id: 0, idx: 0 };
let tableColorScope = 'table'; // 'table' | 'row' | 'col' | 'cell'
let activeTableCell = { id: 0, r: 0, c: 0 };
let editBarMode = false, editTopBarMode = false;
let smartGuides = [];
let clipObjs = [], clipToken = '', lastMouseWorld = { x: 0, y: 0 };
let lastClientMouse = { x: -1, y: -1, inside: false };
let activeRichTarget = null;
let standaloneFontAnchor = null;
let lastFormatUiInteractAt = 0;

window.addEventListener('pointermove', e => {
  lastClientMouse.x = e.clientX;
  lastClientMouse.y = e.clientY;
  lastClientMouse.inside = true;
}, { passive: true });
window.addEventListener('pointerdown', e => {
  lastClientMouse.x = e.clientX;
  lastClientMouse.y = e.clientY;
  lastClientMouse.inside = true;
}, { capture: true, passive: true });
document.addEventListener('mouseleave', () => { lastClientMouse.inside = false; });

function getPasteWorldPos() {
  if (lastClientMouse.inside && lastClientMouse.x >= 0 && lastClientMouse.y >= 0
      && lastClientMouse.x <= innerWidth && lastClientMouse.y <= innerHeight) {
    return s2w(lastClientMouse.x, lastClientMouse.y);
  }
  return midWorld();
}
let undoS = [], redoS = [], imgCache = {}, uid = Date.now();
let defaultShapeFill = 'soft';
let calcState = { open: false, locked: false, x: null, y: null, w: 282, h: 392, bgCol: '#181820', btnCol: '#272734', numCol: '#f4f4f5', expr: '', justEval: false, focused: false };
let tcalcState = { tableId: 0, op: 'sum', srcType: 'col', pickMode: null, pickedCells: [] };

const SHAPE_TYPES = [
  'rect','square','circle','ellipse','oval',
  'triangle','tri_right','tri_left','pentagon','hexagon','heptagon',
  'trapezoid','parallelogram','prism','star','asterisk','cross_x',
  'brace_left','brace_right',
  'arrow_right','arrow_left','arrow_up','arrow_down','arrow_both'
];
const SHAPE_TOOLS = [...SHAPE_TYPES];
const LINE_TOOLS = ['arrow', 'fixed_link', 'line', 'line_curve'];
const isShape = o => !!(o && SHAPE_TYPES.includes(o.type));
const isLineObj = o => !!(o && o.type === 'arrow' && o.heads === 'none' && !o.fixed);
const isSquareLikeTool = t => ['square','circle'].includes(t);
const SHAPE_DEFAULTS = {
  rect: [160, 100], square: [120, 120],
  circle: [110, 110],
  ellipse: [160, 100], oval: [170, 86],
  triangle: [130, 114], tri_right: [120, 120], tri_left: [120, 120],
  pentagon: [125, 120], hexagon: [140, 120], heptagon: [125, 122],
  trapezoid: [160, 100], parallelogram: [160, 100], prism: [140, 125],
  star: [130, 125], asterisk: [120, 120], cross_x: [120, 120],
  brace_left: [44, 160], brace_right: [44, 160],
  arrow_right: [160, 88], arrow_left: [160, 88],
  arrow_up: [88, 160], arrow_down: [88, 160], arrow_both: [175, 84]
};
const SHAPE_NAMES = {
  rect: 'Retângulo', square: 'Quadrado', circle: 'Círculo', ellipse: 'Elipse', oval: 'Oval',
  triangle: 'Triângulo', tri_right: 'Triângulo Dir.', tri_left: 'Triângulo Esq.',
  pentagon: 'Pentágono', hexagon: 'Hexágono', heptagon: 'Heptágono',
  trapezoid: 'Trapézio', parallelogram: 'Paralelogramo', prism: 'Prisma',
  star: 'Estrela', asterisk: 'Asterisco', cross_x: 'Forma X',
  brace_left: 'Chave {', brace_right: 'Chave }',
  arrow_right: 'Seta (Direita)', arrow_left: 'Seta (Esquerda)',
  arrow_up: 'Seta (Cima)', arrow_down: 'Seta (Baixo)', arrow_both: 'Seta (Dupla)'
};

function normalizePoly(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  pts.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
  const w = x1 - x0 || 1, h = y1 - y0 || 1;
  return pts.map(([x, y]) => [(x - x0) / w, (y - y0) / h]);
}
function regularPolyPts(n, startAngle = -Math.PI / 2) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = startAngle + (i * 2 * Math.PI) / n;
    pts.push([Math.cos(a), Math.sin(a)]);
  }
  return normalizePoly(pts);
}
function starPts() {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 1 : 0.40;
    pts.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  return normalizePoly(pts);
}
function asteriskPts() {
  const pts = [], hw = 0.11, rIn = hw / Math.sin(Math.PI / 6);
  for (let k = 0; k < 6; k++) {
    const ang = -Math.PI / 2 + (k * Math.PI) / 3;
    const dx = Math.cos(ang), dy = Math.sin(ang);
    const px = -dy, py = dx;
    pts.push([dx - px * hw, dy - py * hw]);
    pts.push([dx + px * hw, dy + py * hw]);
    const va = ang + Math.PI / 6;
    pts.push([rIn * Math.cos(va), rIn * Math.sin(va)]);
  }
  return normalizePoly(pts);
}
function crossXPts() {
  const pts = [], hw = 0.16, rIn = hw * Math.SQRT2;
  for (let k = 0; k < 4; k++) {
    const ang = -3 * Math.PI / 4 + k * (Math.PI / 2);
    const dx = Math.cos(ang), dy = Math.sin(ang);
    const px = -dy, py = dx;
    pts.push([dx - px * hw, dy - py * hw]);
    pts.push([dx + px * hw, dy + py * hw]);
    const va = ang + Math.PI / 4;
    pts.push([rIn * Math.cos(va), rIn * Math.sin(va)]);
  }
  return normalizePoly(pts);
}
const SHAPE_POLYS = {
  triangle: [[0.5, 0], [1, 1], [0, 1]],
  tri_right: [[0, 0], [1, 0.5], [0, 1]],
  tri_left: [[1, 0], [1, 1], [0, 0.5]],
  pentagon: regularPolyPts(5),
  hexagon: [[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]],
  heptagon: regularPolyPts(7),
  trapezoid: [[0.2, 0], [0.8, 0], [1, 1], [0, 1]],
  parallelogram: [[0.2, 0], [1, 0], [0.8, 1], [0, 1]],
  prism: [[0.34, 0.22], [0.66, 0.02], [0.98, 0.78], [0.66, 0.98], [0.02, 0.98]],
  star: starPts(),
  asterisk: asteriskPts(),
  cross_x: crossXPts(),
  arrow_right: [[0, 0.28], [0.62, 0.28], [0.62, 0], [1, 0.5], [0.62, 1], [0.62, 0.72], [0, 0.72]],
  arrow_left: [[1, 0.28], [0.38, 0.28], [0.38, 0], [0, 0.5], [0.38, 1], [0.38, 0.72], [1, 0.72]],
  arrow_up: [[0.28, 1], [0.28, 0.38], [0, 0.38], [0.5, 0], [1, 0.38], [0.72, 0.38], [0.72, 1]],
  arrow_down: [[0.28, 0], [0.28, 0.62], [0, 0.62], [0.5, 1], [1, 0.62], [0.72, 0.62], [0.72, 0]],
  arrow_both: [[0, 0.5], [0.28, 0], [0.28, 0.28], [0.72, 0.28], [0.72, 0], [1, 0.5], [0.72, 1], [0.72, 0.72], [0.28, 0.72], [0.28, 1]]
};
function traceBracePath(c, isRight, rawX, rawY, rawW, rawH) {
  const x = rawW < 0 ? rawX + rawW : rawX;
  const y = rawH < 0 ? rawY + rawH : rawY;
  const W = Math.max(2, Math.abs(rawW));
  const H = Math.max(4, Math.abs(rawH));
  const dir = isRight ? 1 : -1;
  const xStart = isRight ? x : x + W;
  const xTip = isRight ? x + W : x;
  const midY = y + H / 2;
  const th = Math.max(2.6, Math.min(W * 0.20, H * 0.062, 13));
  const ht = th * 0.5;
  const sx = xStart + dir * (W * 0.50);
  const sxOut = sx + dir * ht;
  const sxIn = sx - dir * ht;
  const rOut = Math.max(0.5, Math.min(Math.abs(sxOut - xStart) * 0.88, (H * 0.5 - th * 0.6) * 0.44));
  const rIn = Math.max(0.4, Math.min(Math.abs(sxIn - xStart) * 0.85, rOut * 0.82));
  const innerTipX = xTip - dir * Math.max(th * 1.25, W * 0.24);

  c.moveTo(xStart, y);
  c.lineTo(sxOut - dir * rOut, y);
  c.quadraticCurveTo(sxOut, y, sxOut, y + rOut);
  c.lineTo(sxOut, midY - rOut);
  c.quadraticCurveTo(sxOut, midY - rOut * 0.14, xTip, midY);
  c.quadraticCurveTo(sxOut, midY + rOut * 0.14, sxOut, midY + rOut);
  c.lineTo(sxOut, y + H - rOut);
  c.quadraticCurveTo(sxOut, y + H, sxOut - dir * rOut, y + H);
  c.lineTo(xStart, y + H);
  c.lineTo(xStart, y + H - th);
  c.lineTo(sxIn - dir * rIn, y + H - th);
  c.quadraticCurveTo(sxIn, y + H - th, sxIn, y + H - th - rIn);
  c.lineTo(sxIn, midY + ht + rIn * 0.85);
  c.quadraticCurveTo(sxIn, midY + ht * 0.45, innerTipX, midY);
  c.quadraticCurveTo(sxIn, midY - ht * 0.45, sxIn, midY - ht - rIn * 0.85);
  c.lineTo(sxIn, y + th + rIn);
  c.quadraticCurveTo(sxIn, y + th, sxIn - dir * rIn, y + th);
  c.lineTo(xStart, y + th);
  c.closePath();
}
function traceShapePath(c, type, x, y, w, h) {
  c.beginPath();
  if (type === 'rect' || type === 'square') {
    c.roundRect(x, y, w, h, Math.min(8, Math.abs(w) / 4, Math.abs(h) / 4));
  } else if (type === 'circle' || type === 'ellipse') {
    c.ellipse(x + w / 2, y + h / 2, Math.max(0.5, Math.abs(w) / 2), Math.max(0.5, Math.abs(h) / 2), 0, 0, Math.PI * 2);
  } else if (type === 'oval') {
    c.roundRect(x, y, w, h, Math.min(Math.abs(w), Math.abs(h)) / 2);
  } else if (type === 'brace_left' || type === 'brace_right') {
    traceBracePath(c, type === 'brace_right', x, y, w, h);
  } else if (SHAPE_POLYS[type]) {
    SHAPE_POLYS[type].forEach((pt, idx) => {
      const px = x + pt[0] * w, py = y + pt[1] * h;
      if (idx === 0) c.moveTo(px, py); else c.lineTo(px, py);
    });
    c.closePath();
  } else {
    c.rect(x, y, w, h);
  }
}

const TOOL_DEFS = {
  select:        { id: 'select',        label: 'Selecionar (V)',        title: 'Selecionar e Mover (V)', html: '<svg viewBox="0 0 24 24"><path d="M5.6 3.8L8.1 19.1L10.5 15L13.4 19.8L16.3 18L13.4 13.2L18.4 12.7Z" stroke-width="2"/></svg>', isTool: true },
  hand:          { id: 'hand',          label: 'Arrastar Tela (H)',     title: 'Arrastar Tela (H ou Espaço)', html: '<svg viewBox="0 0 24 24"><path d="M8 13.5V6.3a1.5 1.5 0 0 1 3 0V5a1.5 1.5 0 0 1 3 0v1.3a1.5 1.5 0 0 1 3 0v2.4a1.5 1.5 0 0 1 3 0v5.5a6.5 6.6 0 0 1-6.5 6.6C10.2 20.8 7.8 19.2 6 16.8L4.3 14.2a1.6 1.6 0 0 1 2.4-2L8 13.5Z"/><path d="M11 6.3v5.2M14 6.3v5.2M17 8.7v3.3"/></svg>', isTool: true },
  text:          { id: 'text',          label: 'Texto (T)',             title: 'Texto (T) — Suporta [ ] tarefas e URLs', html: '<b>T</b>', isTool: true },
  note:          { id: 'note',          label: 'Post-it (N)',           title: 'Post-it com borda arredondada (N)', html: '<svg viewBox="0 0 24 24"><path d="M5.5 3.5h13a2 2 0 0 1 2 2v9l-6 6H5.5a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z"/><path d="M14.5 20.5V16a1.5 1.5 0 0 1 1.5-1.5h4.5"/><line x1="7.5" y1="8.5" x2="16.5" y2="8.5"/><line x1="7.5" y1="12.2" x2="12.8" y2="12.2"/></svg>', isTool: true },
  frame:         { id: 'frame',         label: 'Frame / Seção (F)',     title: 'Frame / Seção que move itens juntos (F)', html: '<svg viewBox="0 0 24 24"><rect x="3" y="6.5" width="18" height="14.5" rx="2.6" stroke-dasharray="3.4 2.4"/><path d="M5.5 3.5h6.5"/></svg>', isTool: true },
  checklist:     { id: 'checklist',     label: 'Checklist (L)',         title: 'Card de Checklist / Tarefas clicáveis (L)', html: '<svg viewBox="0 0 24 24"><path d="M3.5 6.8l1.8 1.8 3.4-3.6"/><line x1="12" y1="6.8" x2="20.5" y2="6.8"/><path d="M3.5 12.8l1.8 1.8 3.4-3.6"/><line x1="12" y1="12.8" x2="20.5" y2="12.8"/><rect x="4" y="16.8" width="4.4" height="4.4" rx="1.1"/><line x1="12" y1="19" x2="20.5" y2="19"/></svg>', isTool: true },
  table:         { id: 'table',         label: 'Tabela (G)',            title: 'Tabela editável (G)', html: '<svg viewBox="0 0 24 24"><path d="M3.5 6.5a2.5 2.5 0 0 1 2.5-2.5h12a2.5 2.5 0 0 1 2.5 2.5V9.5h-17Z" fill="currentColor" fill-opacity="0.22" stroke="none"/><rect x="3" y="4" width="18" height="16" rx="2.6"/><line x1="3" y1="9.5" x2="21" y2="9.5"/><line x1="3" y1="14.8" x2="21" y2="14.8"/><line x1="9.5" y1="4" x2="9.5" y2="20"/><line x1="15.5" y1="4" x2="15.5" y2="20"/></svg>', isTool: true },
  rect:          { id: 'rect',          label: 'Retângulo (R)',         title: 'Retângulo (R)', html: '<svg viewBox="0 0 18 18"><rect x="2" y="4.5" width="14" height="9" rx="1.8"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  square:        { id: 'square',        label: 'Quadrado (Q)',          title: 'Quadrado (Q)', html: '<svg viewBox="0 0 18 18"><rect x="3.5" y="3.5" width="11" height="11" rx="1.8"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  circle:        { id: 'circle',        label: 'Círculo',               title: 'Círculo', html: '<svg viewBox="0 0 18 18"><circle cx="9" cy="9" r="6.3"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  ellipse:       { id: 'ellipse',       label: 'Elipse (E)',            title: 'Elipse (E)', html: '<svg viewBox="0 0 18 18"><ellipse cx="9" cy="9" rx="7" ry="4.8"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  oval:          { id: 'oval',          label: 'Oval / Cápsula',        title: 'Oval / Cápsula (Pílula)', html: '<svg viewBox="0 0 18 18"><rect x="1.8" y="5" width="14.4" height="8" rx="4"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  triangle:      { id: 'triangle',      label: 'Triângulo',             title: 'Triângulo', html: '<svg viewBox="0 0 18 18"><polygon points="9,2.8 15.5,14.8 2.5,14.8"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  tri_right:     { id: 'tri_right',     label: 'Triângulo Direita',     title: 'Triângulo para Direita', html: '<svg viewBox="0 0 18 18"><polygon points="3.5,2.5 15,9 3.5,15.5"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  tri_left:      { id: 'tri_left',      label: 'Triângulo Esquerda',    title: 'Triângulo para Esquerda', html: '<svg viewBox="0 0 18 18"><polygon points="14.5,2.5 14.5,15.5 3,9"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  pentagon:      { id: 'pentagon',      label: 'Pentágono',             title: 'Pentágono', html: '<svg viewBox="0 0 18 18"><polygon points="9,2.3 15.4,6.9 13,14.4 5,14.4 2.6,6.9"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  hexagon:       { id: 'hexagon',       label: 'Hexágono',              title: 'Hexágono', html: '<svg viewBox="0 0 18 18"><polygon points="5.5,3 12.5,3 16,9 12.5,15 5.5,15 2,9"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  heptagon:      { id: 'heptagon',      label: 'Heptágono',             title: 'Heptágono', html: '<svg viewBox="0 0 18 18"><polygon points="9,2 14.2,4.5 15.6,10.2 11.9,14.9 6.1,14.9 2.4,10.2 3.8,4.5"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  trapezoid:     { id: 'trapezoid',     label: 'Trapézio',              title: 'Trapézio', html: '<svg viewBox="0 0 18 18"><polygon points="4.8,4 13.2,4 16,14 2,14"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  parallelogram: { id: 'parallelogram', label: 'Paralelogramo',         title: 'Paralelogramo', html: '<svg viewBox="0 0 18 18"><polygon points="5.2,4.2 15.8,4.2 12.8,13.8 2.2,13.8"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  prism:         { id: 'prism',         label: 'Prisma 3D',             title: 'Prisma Triangular 3D', html: '<svg viewBox="0 0 18 18"><polygon points="7,4.5 11.5,2 16,12.5 11.5,15.5 2.5,15.5"/><line x1="7" y1="4.5" x2="11.5" y2="15.5"/></svg>', isTool: true, defaultGroup: 'grp_shapes' },
  star:          { id: 'star',          label: 'Estrela',               title: 'Estrela', html: '<svg viewBox="0 0 18 18"><polygon points="9,2.2 11,6.5 15.7,7.1 12.2,10.3 13.1,15 9,12.7 4.9,15 5.8,10.3 2.3,7.1 7,6.5"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  asterisk:      { id: 'asterisk',      label: 'Asterisco (*)',         title: 'Asterisco (*)', html: '<svg viewBox="0 0 18 18"><polygon points="8.22,2.2 9.78,2.2 9.78,7.65 14.5,4.92 15.28,6.28 10.56,9 15.28,11.72 14.5,13.08 9.78,10.35 9.78,15.8 8.22,15.8 8.22,10.35 3.5,13.08 2.72,11.72 7.44,9 2.72,6.28 3.5,4.92 8.22,7.65"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  cross_x:       { id: 'cross_x',       label: 'Forma X',               title: 'Forma X', html: '<svg viewBox="0 0 18 18"><polygon points="4.5,2.7 9,7.2 13.5,2.7 15.3,4.5 10.8,9 15.3,13.5 13.5,15.3 9,10.8 4.5,15.3 2.7,13.5 7.2,9 2.7,4.5"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  brace_left:    { id: 'brace_left',    label: 'Chave Esquerda {',      title: 'Chave Esquerda { (conecta setas na ponta)', html: '<svg viewBox="0 0 18 18"><path d="M13.5 2 L10.6 2 Q8.3 2 8.3 4.3 L8.3 7.1 Q8.3 8.5 4.5 9 Q8.3 9.5 8.3 10.9 L8.3 13.7 Q8.3 16 10.6 16 L13.5 16 L13.5 14.1 L11.1 14.1 Q10.2 14.1 10.2 13.2 L10.2 10.6 Q10.2 9.4 7.7 9 Q10.2 8.6 10.2 7.4 L10.2 4.8 Q10.2 3.9 11.1 3.9 L13.5 3.9 Z"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  brace_right:   { id: 'brace_right',   label: 'Chave Direita }',       title: 'Chave Direita } (conecta setas na ponta)', html: '<svg viewBox="0 0 18 18"><path d="M4.5 2 L7.4 2 Q9.7 2 9.7 4.3 L9.7 7.1 Q9.7 8.5 13.5 9 Q9.7 9.5 9.7 10.9 L9.7 13.7 Q9.7 16 7.4 16 L4.5 16 L4.5 14.1 L6.9 14.1 Q7.8 14.1 7.8 13.2 L7.8 10.6 Q7.8 9.4 10.3 9 Q7.8 8.6 7.8 7.4 L7.8 4.8 Q7.8 3.9 6.9 3.9 L4.5 3.9 Z"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  arrow_right:   { id: 'arrow_right',   label: 'Seta Forma (Direita)',  title: 'Seta em Forma (Direita)', html: '<svg viewBox="0 0 18 18"><polygon points="2,6.5 10.5,6.5 10.5,3.2 16,9 10.5,14.8 10.5,11.5 2,11.5"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  arrow_left:    { id: 'arrow_left',    label: 'Seta Forma (Esquerda)', title: 'Seta em Forma (Esquerda)', html: '<svg viewBox="0 0 18 18"><polygon points="16,6.5 7.5,6.5 7.5,3.2 2,9 7.5,14.8 7.5,11.5 16,11.5"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  arrow_up:      { id: 'arrow_up',      label: 'Seta Forma (Cima)',     title: 'Seta em Forma (Cima)', html: '<svg viewBox="0 0 18 18"><polygon points="6.5,16 6.5,7.5 3.2,7.5 9,2 14.8,7.5 11.5,7.5 11.5,16"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  arrow_down:    { id: 'arrow_down',    label: 'Seta Forma (Baixo)',    title: 'Seta em Forma (Baixo)', html: '<svg viewBox="0 0 18 18"><polygon points="6.5,2 6.5,10.5 3.2,10.5 9,16 14.8,10.5 11.5,10.5 11.5,2"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  arrow_both:    { id: 'arrow_both',    label: 'Seta Forma (Dupla)',    title: 'Seta em Forma (Dupla)', html: '<svg viewBox="0 0 18 18"><polygon points="1.5,9 5.5,4.2 5.5,6.8 12.5,6.8 12.5,4.2 16.5,9 12.5,13.8 12.5,11.2 5.5,11.2 5.5,13.8"/></svg>', isTool: true, defaultGroup: 'grp_shapes', shapePreview: true },
  line:          { id: 'line',          label: 'Linha (Reta / Curvável)', title: 'Linha Reta (arraste o meio para curvar)', html: '<svg viewBox="0 0 18 18"><line x1="3" y1="14" x2="15" y2="4" stroke-width="2.1"/></svg>', isTool: true, defaultGroup: 'grp_shapes' },
  line_curve:    { id: 'line_curve',    label: 'Linha Curva',           title: 'Linha Curva', html: '<svg viewBox="0 0 18 18"><path d="M2.5 13 C5.5 3.5, 12.5 14.5, 15.5 5" stroke-width="2.1"/></svg>', isTool: true, defaultGroup: 'grp_shapes' },
  arrow:         { id: 'arrow',         label: 'Seta (A)',              title: 'Seta / Conector (A)', html: '➜', isTool: true },
  fixed_link:    { id: 'fixed_link',    label: 'Seta Fixa / Grudar (C)', title: 'Seta Fixa — Gruda itens próximos (Kanban, Calc, Tabela, Post-it, Texto...)', html: '<svg viewBox="0 0 24 24"><ellipse cx="9.4" cy="9.4" rx="7.2" ry="4.2"/><ellipse cx="9.4" cy="9.4" rx="2.9" ry="1.5"/><path d="M2.2 9.4V15a7.2 4.2 0 0 0 7.2 4.2H21l1.2-.9-1.2-1 1.2-.9-1.2-.9 1.2-1-1.2-.9H9.4"/><line x1="16.6" y1="9.4" x2="16.6" y2="13.6"/></svg>', isTool: true },
  pen:           { id: 'pen',           label: 'Lápis (P)',             title: 'Lápis / Caneta Livre (P)', html: '✏️', isTool: true },
  highlighter:   { id: 'highlighter',   label: 'Marca-texto (M)',       title: 'Marca-texto Translúcido (M)', html: '🖍', isTool: true },
  eraser:        { id: 'eraser',        label: 'Borracha (X)',          title: 'Borracha para traços de Lápis e Marca-texto (X)', html: '🧹', isTool: true },
  calc:          { id: 'calc',          label: 'Calculadora',           title: 'Abrir / Fechar Calculadora', html: '<svg viewBox="0 0 24 24"><rect x="4.5" y="2.5" width="15" height="19" rx="2.8"/><rect x="7.5" y="5.2" width="9" height="3.6" rx="1" fill="currentColor" fill-opacity="0.2"/><circle cx="8.5" cy="12.4" r=".95" fill="currentColor" stroke="none"/><circle cx="12" cy="12.4" r=".95" fill="currentColor" stroke="none"/><circle cx="15.5" cy="12.4" r=".95" fill="currentColor" stroke="none"/><circle cx="8.5" cy="15.5" r=".95" fill="currentColor" stroke="none"/><circle cx="12" cy="15.5" r=".95" fill="currentColor" stroke="none"/><circle cx="15.5" cy="15.5" r=".95" fill="currentColor" stroke="none"/><circle cx="8.5" cy="18.6" r=".95" fill="currentColor" stroke="none"/><circle cx="12" cy="18.6" r=".95" fill="currentColor" stroke="none"/><rect x="14.5" y="17.7" width="2.2" height="1.8" rx=".6" fill="currentColor" stroke="none"/></svg>', isTool: false },
  kanban:        { id: 'kanban',        label: 'Kanban (K)',            title: 'Quadros Kanban deste quadro (K)', html: '<svg viewBox="0 0 24 24"><rect x="3" y="3.5" width="18" height="17" rx="2.5"/><rect x="6" y="6.8" width="3.2" height="10.2" rx="1"/><rect x="10.4" y="6.8" width="3.2" height="6.8" rx="1"/><rect x="14.8" y="6.8" width="3.2" height="8.6" rx="1"/></svg>', isTool: false },
  style:         { id: 'style',         label: 'Cor & Grossura',        title: 'Cor & Grossura', html: '🎨', isTool: false },
  menu:          { id: 'menu',          label: 'Menu Geral (☰)',        title: 'Menu: Subir Imagem, Fundo, Barra e Exportar', html: '☰', isTool: false, lockHide: true, noGroup: true }
};
const ALL_BAR_ITEMS = Object.keys(TOOL_DEFS);

const TOP_BAR_DEFS = {
  undo:   { id: 'undo',   label: 'Desfazer (Ctrl+Z)',     icon: '↶' },
  redo:   { id: 'redo',   label: 'Refazer (Ctrl+Y)',      icon: '↷' },
  search: { id: 'search', label: 'Buscar (Ctrl+F)',       icon: '🔍' },
  fit:    { id: 'fit',    label: 'Ajustar / Centralizar', icon: '🎯' },
  zoom:   { id: 'zoom',   label: 'Zoom (%)',              icon: '%' }
};
const ALL_TOP_BAR_ITEMS = Object.keys(TOP_BAR_DEFS);
const TOP_BAR_NODES = {
  undo: $('undoBtn'),
  redo: $('redoBtn'),
  search: $('searchBtn'),
  fit: $('fitBtn'),
  zoom: $('zoomVal')
};

function defaultTopRightConfig() {
  return {
    dock: 'top',
    orient: 'h',
    floatX: null,
    floatY: null,
    entries: [
      { kind: 'item', id: 'undo', hidden: false },
      { kind: 'item', id: 'redo', hidden: false },
      { kind: 'sep', id: 'tr_sep_1' },
      { kind: 'item', id: 'search', hidden: false },
      { kind: 'item', id: 'fit', hidden: false },
      { kind: 'item', id: 'zoom', hidden: false }
    ]
  };
}

function normalizeTopRightConfig(trCfg, legacyPos) {
  const def = defaultTopRightConfig();
  if (!trCfg || typeof trCfg !== 'object' || !Array.isArray(trCfg.entries)) {
    if (legacyPos && typeof legacyPos.x === 'number') {
      return { ...def, dock: 'float', orient: 'h', floatX: legacyPos.x, floatY: legacyPos.y };
    }
    return def;
  }
  const out = {
    dock: ['top','bottom','left','right','float'].includes(trCfg.dock) ? trCfg.dock : 'top',
    orient: trCfg.orient === 'v' ? 'v' : 'h',
    floatX: typeof trCfg.floatX === 'number' ? trCfg.floatX : null,
    floatY: typeof trCfg.floatY === 'number' ? trCfg.floatY : null,
    entries: []
  };
  if (out.dock === 'left' || out.dock === 'right') out.orient = 'v';
  if (out.dock === 'top' || out.dock === 'bottom') out.orient = 'h';

  const seen = new Set();
  trCfg.entries.forEach((e, idx) => {
    if (!e || typeof e !== 'object') return;
    if (e.kind === 'sep') {
      out.entries.push({ kind: 'sep', id: e.id || ('tr_sep_' + idx + '_' + (++uid)) });
    } else if (e.kind === 'item' && TOP_BAR_DEFS[e.id] && !seen.has(e.id)) {
      seen.add(e.id);
      out.entries.push({ kind: 'item', id: e.id, hidden: !!e.hidden });
    }
  });
  ALL_TOP_BAR_ITEMS.forEach(tid => {
    if (!seen.has(tid)) out.entries.push({ kind: 'item', id: tid, hidden: false });
  });
  // Collapse leading, trailing, or consecutive separators left over from removed items
  const cleaned = [];
  out.entries.forEach(e => {
    if (e.kind === 'sep') {
      if (cleaned.length && cleaned[cleaned.length - 1].kind !== 'sep') cleaned.push(e);
    } else {
      cleaned.push(e);
    }
  });
  while (cleaned.length && cleaned[cleaned.length - 1].kind === 'sep') cleaned.pop();
  out.entries = cleaned;
  return out;
}

function defaultToolbarConfig() {
  return {
    dock: 'right',
    orient: 'v',
    floatX: null,
    floatY: null,
    topRightPos: null,
    topRight: defaultTopRightConfig(),
    entries: [
      { kind: 'item', id: 'select', hidden: false },
      { kind: 'item', id: 'hand', hidden: false },
      { kind: 'sep', id: 'sep_1' },
      { kind: 'item', id: 'text', hidden: false },
      { kind: 'item', id: 'note', hidden: false },
      { kind: 'group', id: 'grp_org', name: 'Organização', items: ['frame', 'checklist', 'table'], hiddenItems: [], lastTool: 'frame' },
      { kind: 'sep', id: 'sep_2' },
      {
        kind: 'group', id: 'grp_shapes', name: 'Formas',
        items: [
          'rect', 'square', 'circle', 'ellipse',
          'oval', 'triangle', 'tri_right', 'tri_left', 'pentagon',
          'hexagon', 'heptagon', 'trapezoid', 'parallelogram', 'prism',
          'star', 'asterisk', 'cross_x', 'brace_left', 'brace_right',
          'arrow_right', 'arrow_left', 'arrow_up',
          'arrow_down', 'arrow_both', 'line', 'line_curve'
        ],
        hiddenItems: [], lastTool: 'rect'
      },
      { kind: 'item', id: 'arrow', hidden: false },
      { kind: 'item', id: 'fixed_link', hidden: false },
      { kind: 'sep', id: 'sep_3' },
      { kind: 'group', id: 'grp_draw', name: 'Ferramentas', items: ['pen', 'highlighter', 'eraser'], hiddenItems: [], lastTool: 'pen' },
      { kind: 'sep', id: 'sep_4' },
      { kind: 'item', id: 'kanban', hidden: false },
      { kind: 'item', id: 'calc', hidden: false },
      { kind: 'item', id: 'style', hidden: false },
      { kind: 'item', id: 'menu', hidden: false }
    ]
  };
}
let toolbarConfig = defaultToolbarConfig();

function normalizeToolbarConfig(cfg) {
  const def = defaultToolbarConfig();
  if (!cfg || typeof cfg !== 'object' || !Array.isArray(cfg.entries)) return def;
  const legacyTopPos = (cfg.topRightPos && typeof cfg.topRightPos.x === 'number') ? { x: cfg.topRightPos.x, y: cfg.topRightPos.y } : null;
  const out = {
    dock: ['right','left','top','bottom','float'].includes(cfg.dock) ? cfg.dock : 'right',
    orient: cfg.orient === 'h' ? 'h' : 'v',
    floatX: typeof cfg.floatX === 'number' ? cfg.floatX : null,
    floatY: typeof cfg.floatY === 'number' ? cfg.floatY : null,
    topRightPos: legacyTopPos,
    topRight: normalizeTopRightConfig(cfg.topRight, legacyTopPos),
    entries: []
  };
  if (out.dock === 'left' || out.dock === 'right') out.orient = 'v';
  if (out.dock === 'top' || out.dock === 'bottom') out.orient = 'h';

  const migrateTid = tid => (tid === 'circle_solid' || tid === 'circle_ring') ? 'circle' : tid;
  const seen = new Set();
  cfg.entries.forEach((e, idx) => {
    if (!e || typeof e !== 'object') return;
    if (e.kind === 'sep') {
      out.entries.push({ kind: 'sep', id: e.id || ('sep_' + idx + '_' + (++uid)) });
    } else if (e.kind === 'item') {
      const id = migrateTid(e.id);
      if (TOOL_DEFS[id] && !seen.has(id)) {
        seen.add(id);
        out.entries.push({ kind: 'item', id, hidden: TOOL_DEFS[id].lockHide ? false : !!e.hidden });
      }
    } else if (e.kind === 'group') {
      const items = [];
      (Array.isArray(e.items) ? e.items : []).forEach(rawTid => {
        const tid = migrateTid(rawTid);
        if (TOOL_DEFS[tid] && !seen.has(tid)) {
          seen.add(tid);
          items.push(tid);
        }
      });
      const hiddenSet = new Set((Array.isArray(e.hiddenItems) ? e.hiddenItems : []).map(migrateTid));
      const hiddenItems = items.filter(tid => hiddenSet.has(tid) && !TOOL_DEFS[tid].lockHide);
      const migratedLast = migrateTid(e.lastTool);
      out.entries.push({
        kind: 'group',
        id: e.id || ('grp_' + (++uid)),
        name: (e.name || 'Aba').slice(0, 28),
        items,
        hiddenItems,
        lastTool: items.includes(migratedLast) ? migratedLast : (items[0] || '')
      });
    }
  });
  ALL_BAR_ITEMS.forEach(tid => {
    if (!seen.has(tid)) {
      const defGroupId = TOOL_DEFS[tid] && TOOL_DEFS[tid].defaultGroup;
      const targetGrp = defGroupId ? out.entries.find(x => x.kind === 'group' && x.id === defGroupId) : null;
      if (targetGrp) {
        const linePos = targetGrp.id === 'grp_shapes' ? targetGrp.items.indexOf('line') : -1;
        if (linePos >= 0 && tid !== 'line' && tid !== 'line_curve') targetGrp.items.splice(linePos, 0, tid);
        else targetGrp.items.push(tid);
      } else {
        const newEntry = { kind: 'item', id: tid, hidden: false };
        const arrowIdx = tid === 'fixed_link' ? out.entries.findIndex(x => x.kind === 'item' && x.id === 'arrow') : -1;
        const menuIdx = out.entries.findIndex(x => x.kind === 'item' && x.id === 'menu');
        if (arrowIdx >= 0) out.entries.splice(arrowIdx + 1, 0, newEntry);
        else if (menuIdx >= 0 && tid !== 'menu') out.entries.splice(menuIdx, 0, newEntry);
        else out.entries.push(newEntry);
      }
    }
  });
  return out;
}

// Auto-save File System Access API & Modo Desktop (.exe PyWebView)
let fileHandle = null, autoSaveTimer = null;
let isDesktopApp = false, desktopInitDone = false;
let desktopSaveDir = '', activeFileName = 'Principal.wboard', desktopFiles = [];
let confirmDeleteFile = null;
// Busca Ctrl+F
let searchMatches = [], searchIdx = -1;

const isConnectable = o => o && (
  ['text','image','note','checklist','frame','table'].includes(o.type) ||
  isShape(o) ||
  isLineObj(o) ||
  (o.type === 'kanban' && !o.kbClosed) ||
  (o.type === 'calc' && !o.calcClosed)
);
const isResizable = o => o && (['image','note','checklist','frame','table'].includes(o.type) || isShape(o));
const isRotatable = o => o && (['image','text','note','checklist','table'].includes(o.type) || isShape(o));
const get = id => objs.find(o => o.id === id);
const s2w = (x, y) => ({ x: (x - cam.x) / cam.z, y: (y - cam.y) / cam.z });
const w2s = (x, y) => ({ x: x * cam.z + cam.x, y: y * cam.z + cam.y });

// ---------- Matemática de Rotação (Espaço Local <-> Mundo) ----------
function objCenter(o) {
  if (o && o.type === 'arrow') return arrowGeom(o).mid;
  const b = objBox(o);
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}
function rotPt(p, cx, cy, ang) {
  if (!ang) return { x: p.x, y: p.y };
  const c = Math.cos(ang), s = Math.sin(ang);
  const dx = p.x - cx, dy = p.y - cy;
  return { x: cx + dx * c - dy * s, y: cy + dx * s + dy * c };
}
function toLocal(o, p) {
  if (!o || !o.rot) return p;
  const c = objCenter(o);
  return rotPt(p, c.x, c.y, -o.rot);
}
function toWorld(o, p) {
  if (!o || !o.rot) return p;
  const c = objCenter(o);
  return rotPt(p, c.x, c.y, o.rot);
}

// ---------- Múltiplos Quadros / Abas ----------
function syncCurrentBoard() {
  const b = boards.find(x => x.id === activeBoardId);
  if (b) { b.objs = objs; b.cam = { ...cam }; b.bgMode = bgMode; b.bgColor = bgColor; }
}

function switchBoard(id) {
  if (editing) finishEdit();
  syncCurrentBoard();
  const target = boards.find(x => x.id === id) || boards[0];
  if (!target) return;
  activeBoardId = target.id;
  objs = target.objs || [];
  if (typeof recalcTableRules === 'function') {
    objs.forEach(o => { if (o && o.type === 'table' && o.calcRules && o.calcRules.length) recalcTableRules(o); });
  }
  cam = target.cam || { x: 0, y: 0, z: 1 };
  bgMode = target.bgMode || 'dots';
  bgColor = target.bgColor || '#000000';
  document.body.style.background = bgColor;
  cv.style.background = bgColor;
  sel = new Set();
  undoS = [snapshot()];
  redoS = [];
  updateHistoryButtons();
  updateBgButtons();
  renderBgColorUI();
  if (typeof applyCalcVisuals === 'function') applyCalcVisuals();
  if (typeof renderKanbanLayer === 'function') { closeKanbanModals(); renderKanbanLayer(); updateKanbanToolbarUI(); }
  persist();
  draw();
}

// ---------- Popovers, Flyouts & Barra Personalizável ----------
const STATIC_POPOVER_IDS = ['stylePopover','filePopover','kanbanPopover'];
const CTX_POP_MAP = {
  colors: { btn: 'ctxBtnColors', pop: 'ctxPopColors' },
  expand: { btn: 'ctxBtnExpand', pop: 'ctxPopExpand' },
  sort:   { btn: 'ctxBtnSort',   pop: 'ctxPopSort' },
  font:   { btn: 'ctxBtnFont',   pop: 'ctxPopFont' },
  arrow:  { btn: 'ctxBtnArrow',  pop: 'ctxPopArrow' }
};
let activeCtxPop = null;

function closeCtxPops(exceptKind = null) {
  Object.entries(CTX_POP_MAP).forEach(([k, v]) => {
    if (k !== exceptKind) {
      const p = $(v.pop), b = $(v.btn);
      if (p) { p.classList.remove('open'); p.classList.remove('no-caret'); }
      if (b) b.classList.remove('on');
    }
  });
  if (exceptKind !== 'font' && standaloneFontAnchor) {
    standaloneFontAnchor.classList.remove('on');
    standaloneFontAnchor = null;
  }
  if (!exceptKind) activeCtxPop = null;
}

function positionActiveCtxPop() {
  if (!activeCtxPop || !CTX_POP_MAP[activeCtxPop]) return;
  if (activeCtxPop === 'font' && standaloneFontAnchor) {
    if (!document.body.contains(standaloneFontAnchor)) { closeCtxPops(); return; }
    const pop = $('ctxPopFont');
    if (!pop) return;
    pop.classList.add('open', 'no-caret');
    standaloneFontAnchor.classList.add('on');
    const pw = pop.offsetWidth || 248, ph = pop.offsetHeight || 170;
    const r = standaloneFontAnchor.getBoundingClientRect();
    const left = Math.max(8, Math.min(innerWidth - pw - 8, r.left + r.width / 2 - pw / 2));
    const top = (r.top - ph - 10 >= 8) ? (r.top - ph - 8) : Math.min(innerHeight - ph - 8, r.bottom + 8);
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';
    return;
  }
  const { btn: btnId, pop: popId } = CTX_POP_MAP[activeCtxPop];
  const btn = $(btnId), pop = $(popId), bar = $('ctxBar');
  if (!btn || !pop || !bar || bar.style.display === 'none' || btn.style.display === 'none') {
    closeCtxPops();
    return;
  }
  pop.classList.remove('no-caret');
  pop.classList.add('open');
  btn.classList.add('on');

  const pw = pop.offsetWidth || 200;
  const ph = pop.offsetHeight || 120;
  let barRect = bar.getBoundingClientRect();

  // Garante espaço acima da linha geral (#ctxBar) para abrir sempre para cima
  if (barRect.top - ph - 10 < 8) {
    bar.style.top = Math.min(innerHeight - barRect.height - 8, ph + 18) + 'px';
    barRect = bar.getBoundingClientRect();
  }
  const btnRect = btn.getBoundingClientRect();
  const left = Math.max(8, Math.min(innerWidth - pw - 8, btnRect.left + btnRect.width / 2 - pw / 2));
  const top = Math.max(8, barRect.top - ph - 9);
  pop.style.left = Math.round(left) + 'px';
  pop.style.top = Math.round(top) + 'px';
  const caretX = Math.max(14, Math.min(pw - 14, (btnRect.left + btnRect.width / 2) - left));
  pop.style.setProperty('--caret-pos', Math.round(caretX) + 'px');
}

function toggleCtxPop(kind) {
  if (activeCtxPop === kind && !standaloneFontAnchor) {
    closeCtxPops();
    draw();
    return;
  }
  standaloneFontAnchor = null;
  closeTableCalcPanel();
  closePopovers('ctxPop');
  closeCtxPops(kind);
  activeCtxPop = kind;
  updateContextBar();
}

function openStandaloneFontPop(anchorBtn) {
  if (!anchorBtn) return;
  lastFormatUiInteractAt = performance.now();
  if (activeCtxPop === 'font' && standaloneFontAnchor === anchorBtn) {
    closeCtxPops();
    return;
  }
  if (standaloneFontAnchor) standaloneFontAnchor.classList.remove('on');
  closePopovers('ctxPop');
  closeCtxPops('font');
  standaloneFontAnchor = anchorBtn;
  activeCtxPop = 'font';
  syncFontPopControlsFromRichTarget();
  positionActiveCtxPop();
}

function closePopovers(exceptId = null) {
  STATIC_POPOVER_IDS.forEach(id => {
    const el = $(id);
    if (el && id !== exceptId) el.classList.remove('open');
  });
  document.querySelectorAll('.tool-flyout.open').forEach(el => {
    if (el.id !== exceptId) el.classList.remove('open');
  });
  if (exceptId !== 'ctxPop') closeCtxPops();
  if (exceptId !== 'kbColorPop' && $('kbColorPop')) $('kbColorPop').classList.remove('open');
  if (exceptId !== 'wbSubColorPop' && $('wbSubColorPop')) $('wbSubColorPop').classList.remove('open');
  $('ctxMenu').style.display = 'none';
}

function isHorizBar() {
  return toolbarConfig.orient === 'h' || toolbarConfig.dock === 'top' || toolbarConfig.dock === 'bottom';
}

function isLeftSideBar() {
  if (toolbarConfig.dock === 'left') return true;
  if (toolbarConfig.dock === 'right') return false;
  const r = $('rightDock').getBoundingClientRect();
  return (r.left + r.width / 2) < innerWidth / 2;
}

function openAnchoredPanel(panelId, btnEl, isFlyout = false) {
  const panel = $(panelId);
  if (!panel || !btnEl) return;
  const wasOpen = panel.classList.contains('open');
  closePopovers(panelId);
  if (wasOpen) {
    panel.classList.remove('open');
    return;
  }
  panel.style.left = 'auto';
  panel.style.right = 'auto';
  panel.style.top = 'auto';
  panel.style.bottom = 'auto';
  panel.style.transform = 'none';
  panel.classList.add('open');

  const r = btnEl.getBoundingClientRect();
  const pw = panel.offsetWidth || (isFlyout ? 136 : 230);
  const ph = panel.offsetHeight || (isFlyout ? 50 : 300);
  const horiz = isHorizBar() && btnEl.closest('#rightDock');
  const gap = 10;

  if (horiz) {
    const openUp = (r.top + r.height / 2) > innerHeight / 2;
    const left = Math.max(8, Math.min(innerWidth - pw - 8, r.left + r.width / 2 - pw / 2));
    const top = openUp ? Math.max(8, r.top - ph - gap) : Math.min(innerHeight - ph - 8, r.bottom + gap);
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
    if (isFlyout) {
      panel.dataset.side = openUp ? 'bottom' : 'top';
      const arrowX = Math.max(14, Math.min(pw - 14, (r.left + r.width / 2) - left));
      panel.style.setProperty('--caret-pos', arrowX + 'px');
    }
  } else {
    const openLeft = (r.left + r.width / 2) > innerWidth / 2;
    const left = openLeft ? Math.max(8, r.left - pw - gap) : Math.min(innerWidth - pw - 8, r.right + gap);
    const top = Math.max(8, Math.min(innerHeight - ph - 8, r.top + r.height / 2 - ph / 2));
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
    if (isFlyout) {
      panel.dataset.side = openLeft ? 'right' : 'left';
      const arrowY = Math.max(14, Math.min(ph - 14, (r.top + r.height / 2) - top));
      panel.style.setProperty('--caret-pos', arrowY + 'px');
    }
  }
}

[...STATIC_POPOVER_IDS, 'ctxBar', 'ctxPopColors', 'ctxPopExpand', 'ctxPopSort', 'ctxPopFont', 'ctxPopArrow', 'toolbarEditor', 'topBarEditor', 'topRightBody', 'topRightControls', 'ctxMenu', 'calcWindow', 'tableCalcPanel', 'kbColorPop', 'wbSubColorPop', 'wbFavSlotColorInput', 'kbCardModal', 'kbExportModal'].forEach(id => {
  const el = $(id);
  if (!el) return;
  el.addEventListener('pointerdown', e => {
    e.stopPropagation();
    if (['ctxBar','ctxPopColors','ctxPopExpand','ctxPopSort','ctxPopFont','ctxPopArrow','wbSubColorPop','stylePopover','wbFavSlotColorInput'].includes(id)) {
      lastFormatUiInteractAt = performance.now();
    }
  });
  if (['ctxBar','ctxPopColors','ctxPopFont','wbSubColorPop','stylePopover'].includes(id)) {
    el.addEventListener('mousedown', e => {
      lastFormatUiInteractAt = performance.now();
      if (!activeRichTarget || !document.body.contains(activeRichTarget.el)) return;
      const tag = e.target.tagName;
      if (tag === 'SELECT' || tag === 'OPTION' || (tag === 'INPUT' && e.target.type === 'range')) {
        saveActiveRichSelection();
        return;
      }
      if (e.target.closest('button, .wb-pal-sw, .ctx-exp-btn')) {
        saveActiveRichSelection();
        e.preventDefault();
      }
    });
  }
});
if ($('topRightBody')) {
  $('topRightBody').addEventListener('click', e => {
    if (editTopBarMode) { e.preventDefault(); e.stopPropagation(); }
  }, true);
}

function updateCollapseGlyph() {
  const collapsed = $('rightDock').classList.contains('collapsed');
  const d = toolbarConfig.dock;
  if (d === 'left') $('collapseBtn').textContent = collapsed ? '›' : '‹';
  else if (d === 'top') $('collapseBtn').textContent = collapsed ? '▾' : '▴';
  else if (d === 'bottom') $('collapseBtn').textContent = collapsed ? '▴' : '▾';
  else if (d === 'float') {
    if (toolbarConfig.orient === 'h') $('collapseBtn').textContent = collapsed ? '›' : '‹';
    else $('collapseBtn').textContent = isLeftSideBar() ? (collapsed ? '›' : '‹') : (collapsed ? '‹' : '›');
  }
  else $('collapseBtn').textContent = collapsed ? '‹' : '›';
}

function isLeftSideTopBar() {
  const trCfg = toolbarConfig.topRight || defaultTopRightConfig();
  if (trCfg.dock === 'left') return true;
  if (trCfg.dock === 'right') return false;
  const r = $('topRight').getBoundingClientRect();
  return (r.left + r.width / 2) < innerWidth / 2;
}

function updateTopRightCollapseGlyph() {
  const tr = $('topRight');
  const collapsed = tr.classList.contains('collapsed');
  const trCfg = toolbarConfig.topRight || defaultTopRightConfig();
  const d = trCfg.dock || 'top';
  const orient = tr.dataset.orient || trCfg.orient || 'h';
  const btn = $('trCollapseBtn');
  if (!btn) return;
  if (orient === 'v') {
    if (d === 'left') btn.textContent = collapsed ? '›' : '‹';
    else if (d === 'right') btn.textContent = collapsed ? '‹' : '›';
    else btn.textContent = isLeftSideTopBar() ? (collapsed ? '›' : '‹') : (collapsed ? '‹' : '›');
  } else {
    if (d === 'bottom') btn.textContent = collapsed ? '▴' : '▾';
    else btn.textContent = collapsed ? '‹' : '›';
  }
}

function applyDockLayout() {
  const dockEl = $('rightDock');
  const d = toolbarConfig.dock || 'right';
  const orient = (d === 'top' || d === 'bottom') ? 'h' : (d === 'left' || d === 'right' ? 'v' : (toolbarConfig.orient || 'v'));
  toolbarConfig.orient = orient;
  dockEl.dataset.dock = d;
  dockEl.dataset.orient = orient;
  dockEl.style.left = '';
  dockEl.style.right = '';
  dockEl.style.top = '';
  dockEl.style.bottom = '';
  if (d === 'float') {
    const dr = dockEl.getBoundingClientRect();
    const bw = Math.max(60, dr.width || 60);
    const bh = Math.max(60, dr.height || 60);
    const fx = Math.max(4, Math.min(Math.max(4, innerWidth - bw - 4), toolbarConfig.floatX ?? (innerWidth - bw - 12)));
    const fy = Math.max(4, Math.min(Math.max(4, innerHeight - bh - 4), toolbarConfig.floatY ?? Math.max(60, innerHeight / 2 - 200)));
    dockEl.style.left = fx + 'px';
    dockEl.style.top = fy + 'px';
  }
  const tr = $('topRight');
  const trCfg = toolbarConfig.topRight || (toolbarConfig.topRight = defaultTopRightConfig());
  const trDock = trCfg.dock || 'top';
  const trOrient = (trDock === 'left' || trDock === 'right') ? 'v' : ((trDock === 'top' || trDock === 'bottom') ? 'h' : (trCfg.orient === 'v' ? 'v' : 'h'));
  trCfg.orient = trOrient;
  tr.dataset.dock = trDock;
  tr.dataset.orient = trOrient;
  tr.style.left = '';
  tr.style.right = '';
  tr.style.top = '';
  tr.style.bottom = '';
  if (trDock === 'float') {
    const trRect = tr.getBoundingClientRect();
    const tw = Math.max(56, trRect.width || 76);
    const th = Math.max(32, trRect.height || 40);
    const defFx = Math.max(6, innerWidth - tw - 12);
    const fx = Math.max(6, Math.min(Math.max(6, innerWidth - tw - 6), trCfg.floatX ?? defFx));
    const fy = Math.max(6, Math.min(Math.max(6, innerHeight - th - 6), trCfg.floatY ?? 12));
    tr.style.left = Math.round(fx) + 'px';
    tr.style.top = Math.round(fy) + 'px';
    tr.style.right = 'auto';
  }
  document.querySelectorAll('[data-dock-btn]').forEach(b => b.classList.toggle('on', b.dataset.dockBtn === d));
  document.querySelectorAll('[data-orient-btn]').forEach(b => b.classList.toggle('on', b.dataset.orientBtn === orient));
  document.querySelectorAll('[data-tr-dock-btn]').forEach(b => b.classList.toggle('on', b.dataset.trDockBtn === trDock));
  document.querySelectorAll('[data-tr-orient-btn]').forEach(b => b.classList.toggle('on', b.dataset.trOrientBtn === trOrient));
  updateCollapseGlyph();
  updateTopRightCollapseGlyph();
}

function getCaretSymbol() {
  if (isHorizBar()) return toolbarConfig.dock === 'bottom' ? '▴' : '▾';
  return isLeftSideBar() ? '▸' : '◂';
}

function appendToolKeyBadge(btn, tid) {
  if (!btn || !tid) return;
  if (typeof wbColorPrefs !== 'undefined' && wbColorPrefs && wbColorPrefs.showToolbarShortcuts === false) return;
  const k = typeof getToolKeyCompactDisplay === 'function'
    ? getToolKeyCompactDisplay(tid)
    : (typeof getToolKeyDisplay === 'function' ? getToolKeyDisplay(tid) : '');
  if (!k) return;
  const sp = document.createElement('span');
  sp.className = 'tool-key-badge';
  if (k.length >= 3) sp.dataset.long = '1';
  sp.textContent = k;
  btn.appendChild(sp);
}

function getFolderBadgeId(entryId, tid) {
  return (typeof getToolKeyDisplay === 'function' && getToolKeyDisplay(entryId)) ? entryId : tid;
}

function createBarToolButton(tid) {
  const def = TOOL_DEFS[tid];
  if (!def) return null;
  const btn = document.createElement('button');
  btn.className = 'icon-btn' + (def.isTool && tool === tid ? ' on' : '');
  btn.title = typeof getLocalizedToolLabel === 'function' ? getLocalizedToolLabel(tid, true) : def.title;
  if (tid === 'style') {
    btn.id = 'stylePopBtn';
    btn.innerHTML = `<span id="styleDot" style="width:18px;height:18px;border-radius:50%;background:${color};border:2px solid #52525b;display:block"></span>`;
    btn.onclick = e => {
      e.stopPropagation();
      if (editBarMode) return;
      openAnchoredPanel('stylePopover', btn, false);
    };
  } else if (tid === 'kanban') {
    btn.id = 'kanbanPopBtn';
    btn.style.position = 'relative';
    btn.innerHTML = def.html + '<span class="kb-tool-badge" id="kbToolBadge" style="display:none"></span>';
    appendToolKeyBadge(btn, tid);
    btn.onclick = e => {
      e.stopPropagation();
      if (editBarMode) return;
      renderKanbanPopover();
      openAnchoredPanel('kanbanPopover', btn, false);
    };
  } else if (tid === 'calc') {
    btn.id = 'calcToggleBtn';
    btn.classList.toggle('on', !!calcState.open);
    btn.innerHTML = def.html;
    appendToolKeyBadge(btn, tid);
    btn.onclick = e => {
      e.stopPropagation();
      if (editBarMode) return;
      closePopovers();
      toggleCalculator();
    };
  } else if (tid === 'menu') {
    btn.id = 'filePopBtn';
    btn.innerHTML = '☰';
    btn.onclick = e => {
      e.stopPropagation();
      if (editBarMode) return;
      if (typeof syncBoxMaxWidthUI === 'function') syncBoxMaxWidthUI();
      openAnchoredPanel('filePopover', btn, false);
    };
  } else {
    btn.dataset.tool = tid;
    if (def.shapePreview) btn.classList.add('shape-preview-btn');
    btn.innerHTML = def.html;
    appendToolKeyBadge(btn, tid);
    btn.onclick = e => {
      e.stopPropagation();
      if (editBarMode) return;
      if (editing) finishEdit();
      closePopovers();
      setTool(tid);
    };
  }
  return btn;
}

function renderToolbar() {
  toolbarConfig = normalizeToolbarConfig(toolbarConfig);
  const bar = $('toolBar');
  const flyCont = $('flyoutsContainer');
  bar.innerHTML = '';
  flyCont.innerHTML = '';
  bar.classList.toggle('editing-bar', editBarMode);

  const caretSym = getCaretSymbol();
  const segments = [[]];

  toolbarConfig.entries.forEach((entry, idx) => {
    let el = null;
    if (entry.kind === 'sep') {
      if (segments[segments.length - 1].length) segments.push([]);
      return;
    } else if (entry.kind === 'item') {
      if (entry.hidden && !editBarMode) return;
      el = createBarToolButton(entry.id);
      if (el && entry.hidden) el.style.opacity = '0.35';
    } else if (entry.kind === 'group') {
      const vis = entry.items.filter(tid => !(entry.hiddenItems || []).includes(tid) && TOOL_DEFS[tid]);
      if (!vis.length && !editBarMode) return;
      const activeInGrp = vis.includes(tool);
      if (activeInGrp) entry.lastTool = tool;
      const iconTid = (activeInGrp ? tool : (vis.includes(entry.lastTool) ? entry.lastTool : vis[0])) || entry.items[0];
      const iconHtml = (iconTid && TOOL_DEFS[iconTid]) ? TOOL_DEFS[iconTid].html : '📁';

      const btn = document.createElement('button');
      btn.className = 'icon-btn' + (activeInGrp ? ' on' : '');
      btn.id = 'catBtn_' + entry.id;
      const grpKeyInfo = iconTid && typeof getLocalizedToolLabel === 'function' ? ` — ${getLocalizedToolLabel(iconTid, true)}` : '';
      btn.title = entry.name + grpKeyInfo;
      btn.innerHTML = `<span class="cat-icon">${iconHtml}</span><span class="cat-caret">${caretSym}</span>`;
      appendToolKeyBadge(btn, getFolderBadgeId(entry.id, iconTid));
      if (!vis.length && editBarMode) btn.style.opacity = '0.4';

      const fly = document.createElement('div');
      const isGrid = vis.length > 6 || entry.id === 'grp_shapes';
      const hasShapeTools = vis.some(tid => SHAPE_TOOLS.includes(tid));
      fly.className = 'tool-flyout' + (isGrid ? ' flyout-grid' : '');
      fly.id = 'flyout_' + entry.id;
      if (hasShapeTools) fly.dataset.shapeFill = defaultShapeFill;
      fly.addEventListener('pointerdown', ev => ev.stopPropagation());

      if (hasShapeTools) {
        const sbar = document.createElement('div');
        sbar.className = 'flyout-style-bar';
        [
          { id: 'solid', label: '⬤ Sólida', title: 'Criar formas sólidas (preenchidas)' },
          { id: 'soft',  label: '▨ Suave',  title: 'Criar formas translúcidas com borda' },
          { id: 'none',  label: '〇 Vazada', title: 'Criar formas vazadas (só borda)' }
        ].forEach(st => {
          const sb = document.createElement('button');
          sb.type = 'button';
          sb.dataset.sfill = st.id;
          sb.title = st.title;
          sb.textContent = st.label;
          if (defaultShapeFill === st.id) sb.classList.add('on');
          sb.onclick = ev => {
            ev.stopPropagation();
            defaultShapeFill = st.id;
            document.querySelectorAll('.tool-flyout').forEach(fl => {
              if (fl.dataset.shapeFill !== undefined) fl.dataset.shapeFill = st.id;
            });
            document.querySelectorAll('.flyout-style-bar button').forEach(b => {
              b.classList.toggle('on', b.dataset.sfill === st.id);
            });
            persist();
            scheduleFileAutoSave();
          };
          sbar.appendChild(sb);
        });
        fly.appendChild(sbar);
      }

      const itemsHost = isGrid ? document.createElement('div') : fly;
      if (isGrid) {
        itemsHost.className = 'flyout-grid-items';
        fly.appendChild(itemsHost);
      }
      vis.forEach(tid => {
        const fb = createBarToolButton(tid);
        if (fb) itemsHost.appendChild(fb);
      });
      flyCont.appendChild(fly);

      btn.onclick = ev => {
        ev.stopPropagation();
        if (editBarMode) return;
        if (editing) finishEdit();
        openAnchoredPanel(fly.id, btn, true);
      };
      el = btn;
    }

    if (el) {
      if (editBarMode) {
        el.draggable = true;
        el.addEventListener('dragstart', ev => {
          ev.stopPropagation();
          ev.dataTransfer.setData('text/plain', JSON.stringify({ src: 'bar', idx }));
        });
        el.addEventListener('dragover', ev => { ev.preventDefault(); });
        el.addEventListener('drop', ev => {
          ev.preventDefault();
          ev.stopPropagation();
          try {
            const d = JSON.parse(ev.dataTransfer.getData('text/plain'));
            if (d.src === 'bar' && typeof d.idx === 'number' && d.idx !== idx) {
              const [moved] = toolbarConfig.entries.splice(d.idx, 1);
              toolbarConfig.entries.splice(idx, 0, moved);
              saveToolbarChanges();
            }
          } catch (err) {}
        });
      }
      segments[segments.length - 1].push(el);
    }
  });

  segments.forEach(seg => {
    if (!seg.length) return;
    const pill = document.createElement('div');
    pill.className = 'tb-pill';
    seg.forEach(el => pill.appendChild(el));
    bar.appendChild(pill);
  });
  if (typeof updateKanbanToolbarUI === 'function') updateKanbanToolbarUI();
}

function renderTopRightBar() {
  toolbarConfig = normalizeToolbarConfig(toolbarConfig);
  const trCfg = toolbarConfig.topRight;
  const body = $('topRightBody');
  if (!body) return;

  // Preserva os nós DOM vivos (com seus event listeners intactos) antes de remontar as pílulas
  const park = document.createDocumentFragment();
  ALL_TOP_BAR_ITEMS.forEach(id => {
    if (TOP_BAR_NODES[id]) park.appendChild(TOP_BAR_NODES[id]);
  });
  body.innerHTML = '';
  body.classList.toggle('editing-bar', editTopBarMode);

  const segments = [[]];
  trCfg.entries.forEach((entry, idx) => {
    if (entry.kind === 'sep') {
      if (segments[segments.length - 1].length) segments.push([]);
    } else if (entry.kind === 'item' && TOP_BAR_NODES[entry.id]) {
      if (!entry.hidden || editTopBarMode) {
        segments[segments.length - 1].push({ entry, idx });
      }
    }
  });

  segments.forEach(seg => {
    if (!seg.length) return;
    const pill = document.createElement('div');
    pill.className = 'tr-pill';
    seg.forEach(({ entry, idx }, sIdx) => {
      const slot = document.createElement('span');
      slot.className = 'tr-item-slot' + (entry.hidden ? ' is-hidden' : '');
      slot.dataset.trIdx = String(idx);
      slot.appendChild(TOP_BAR_NODES[entry.id]);

      if (editTopBarMode) {
        slot.draggable = true;
        slot.addEventListener('dragstart', ev => {
          ev.stopPropagation();
          ev.dataTransfer.setData('text/plain', JSON.stringify({ src: 'trbar', idx }));
        });
        slot.addEventListener('dragover', ev => { ev.preventDefault(); });
        slot.addEventListener('drop', ev => {
          ev.preventDefault();
          ev.stopPropagation();
          try {
            const d = JSON.parse(ev.dataTransfer.getData('text/plain'));
            if (d.src === 'trbar' && typeof d.idx === 'number' && d.idx !== idx) {
              const [moved] = trCfg.entries.splice(d.idx, 1);
              trCfg.entries.splice(idx, 0, moved);
              saveToolbarChanges();
            }
          } catch (err) {}
        });
      }

      pill.appendChild(slot);
    });
    body.appendChild(pill);
  });
}

function saveToolbarChanges() {
  renderToolbar();
  renderTopRightBar();
  applyDockLayout();
  applyCalcVisuals();
  updateCalcDisplay();
  if (editBarMode) renderToolbarEditor();
  if (editTopBarMode) renderTopBarEditor();
  if (typeof renderSettingsToolbarTab === 'function') renderSettingsToolbarTab();
  try { localStorage.setItem('wb_toolbar', JSON.stringify(toolbarConfig)); } catch (e) {}
  persist();
  scheduleFileAutoSave();
}

function setupToolbarDragGrip(gripEl) {
  gripEl.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    closePopovers();
    gripEl.setPointerCapture(e.pointerId);
    const dockEl = $('rightDock');
    const r0 = dockEl.getBoundingClientRect();
    const ox = e.clientX - r0.left, oy = e.clientY - r0.top;
    const snapEl = $('dockSnapPreview');
    snapEl.style.display = 'none';

    const onMove = ev => {
      const nx = Math.max(4, Math.min(Math.max(4, innerWidth - r0.width - 4), ev.clientX - ox));
      const ny = Math.max(4, Math.min(Math.max(4, innerHeight - r0.height - 4), ev.clientY - oy));
      dockEl.dataset.dock = 'float';
      dockEl.style.left = nx + 'px';
      dockEl.style.top = ny + 'px';
      dockEl.style.right = 'auto';
      dockEl.style.bottom = 'auto';
    };
    const onUp = () => {
      gripEl.removeEventListener('pointermove', onMove);
      gripEl.removeEventListener('pointerup', onUp);
      snapEl.style.display = 'none';
      const rf = dockEl.getBoundingClientRect();
      toolbarConfig.dock = 'float';
      toolbarConfig.floatX = Math.round(rf.left);
      toolbarConfig.floatY = Math.round(rf.top);
      saveToolbarChanges();
    };
    gripEl.addEventListener('pointermove', onMove);
    gripEl.addEventListener('pointerup', onUp);
  });
}
setupToolbarDragGrip($('barDragGrip'));

// Alça de arrastar da barra superior (#topRightGrip)
$('topRightGrip').addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  e.stopPropagation();
  e.preventDefault();
  const grip = $('topRightGrip'), tr = $('topRight');
  grip.setPointerCapture(e.pointerId);
  const r0 = tr.getBoundingClientRect();
  const ox = e.clientX - r0.left, oy = e.clientY - r0.top;
  let moved = false;
  const onMove = ev => {
    if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 3) moved = true;
    if (!moved) return;
    const nx = Math.max(6, Math.min(Math.max(6, innerWidth - r0.width - 6), ev.clientX - ox));
    const ny = Math.max(6, Math.min(Math.max(6, innerHeight - r0.height - 6), ev.clientY - oy));
    const trCfg = toolbarConfig.topRight || (toolbarConfig.topRight = defaultTopRightConfig());
    trCfg.dock = 'float';
    trCfg.floatX = Math.round(nx);
    trCfg.floatY = Math.round(ny);
    toolbarConfig.topRightPos = { x: trCfg.floatX, y: trCfg.floatY };
    applyDockLayout();
  };
  const onUp = () => {
    grip.removeEventListener('pointermove', onMove);
    grip.removeEventListener('pointerup', onUp);
    if (moved) saveToolbarChanges();
  };
  grip.addEventListener('pointermove', onMove);
  grip.addEventListener('pointerup', onUp);
});
$('topRightGrip').addEventListener('dblclick', e => {
  e.stopPropagation();
  const curEntries = toolbarConfig.topRight ? toolbarConfig.topRight.entries : defaultTopRightConfig().entries;
  toolbarConfig.topRight = { ...defaultTopRightConfig(), entries: curEntries };
  toolbarConfig.topRightPos = null;
  saveToolbarChanges();
});

// Arrastar o próprio painel #toolbarEditor pelo cabeçalho
$('tbEditorHdr').addEventListener('pointerdown', e => {
  if (e.target.closest('button')) return;
  const ed = $('toolbarEditor');
  ed.setPointerCapture(e.pointerId);
  const r0 = ed.getBoundingClientRect();
  const ox = e.clientX - r0.left, oy = e.clientY - r0.top;
  const onMove = ev => {
    ed.style.left = Math.max(8, Math.min(innerWidth - r0.width - 8, ev.clientX - ox)) + 'px';
    ed.style.top = Math.max(8, Math.min(innerHeight - r0.height - 8, ev.clientY - oy)) + 'px';
  };
  const onUp = () => {
    ed.removeEventListener('pointermove', onMove);
    ed.removeEventListener('pointerup', onUp);
  };
  ed.addEventListener('pointermove', onMove);
  ed.addEventListener('pointerup', onUp);
});

// Arrastar o próprio painel #topBarEditor pelo cabeçalho
$('trEditorHdr').addEventListener('pointerdown', e => {
  if (e.target.closest('button')) return;
  const ed = $('topBarEditor');
  ed.setPointerCapture(e.pointerId);
  const r0 = ed.getBoundingClientRect();
  const ox = e.clientX - r0.left, oy = e.clientY - r0.top;
  const onMove = ev => {
    ed.style.left = Math.max(8, Math.min(innerWidth - r0.width - 8, ev.clientX - ox)) + 'px';
    ed.style.top = Math.max(8, Math.min(innerHeight - r0.height - 8, ev.clientY - oy)) + 'px';
  };
  const onUp = () => {
    ed.removeEventListener('pointermove', onMove);
    ed.removeEventListener('pointerup', onUp);
  };
  ed.addEventListener('pointermove', onMove);
  ed.addEventListener('pointerup', onUp);
});

function toggleBarEditor(forceState = null) {
  closePopovers();
  const next = forceState !== null ? forceState : !editBarMode;
  if (next && editTopBarMode) toggleTopBarEditor(false);
  editBarMode = next;
  $('editBarBtn').classList.toggle('on', editBarMode);
  const ed = $('toolbarEditor');
  if (editBarMode) {
    ed.classList.add('open');
    if (!ed.style.left) {
      const r = $('rightDock').getBoundingClientRect();
      const ew = 348;
      const lx = (r.left + r.width / 2) > innerWidth / 2 ? Math.max(12, r.left - ew - 14) : Math.min(innerWidth - ew - 12, r.right + 14);
      ed.style.left = lx + 'px';
      ed.style.top = Math.max(60, Math.min(innerHeight - 440, innerHeight / 2 - 210)) + 'px';
    }
    renderToolbarEditor();
  } else {
    ed.classList.remove('open');
  }
  renderToolbar();
}

function toggleTopBarEditor(forceState = null) {
  closePopovers();
  const next = forceState !== null ? forceState : !editTopBarMode;
  if (next && editBarMode) toggleBarEditor(false);
  editTopBarMode = next;
  $('trEditBtn').classList.toggle('on', editTopBarMode);
  const ed = $('topBarEditor');
  if (editTopBarMode) {
    ed.classList.add('open');
    if (!ed.style.left) {
      const r = $('topRight').getBoundingClientRect();
      const ew = ed.offsetWidth || 348;
      const eh = ed.offsetHeight || 390;
      const trOrient = ($('topRight').dataset.orient) || 'h';
      let lx, ly;
      if (trOrient === 'v') {
        lx = (r.left + r.width / 2) > innerWidth / 2 ? Math.max(12, r.left - ew - 14) : Math.min(innerWidth - ew - 12, r.right + 14);
        ly = Math.max(12, Math.min(innerHeight - eh - 12, r.top));
      } else {
        lx = Math.max(12, Math.min(innerWidth - ew - 12, r.right - ew));
        ly = (r.top + r.height / 2) > innerHeight / 2 ? Math.max(12, r.top - eh - 12) : Math.min(innerHeight - eh - 12, r.bottom + 12);
      }
      ed.style.left = Math.round(lx) + 'px';
      ed.style.top = Math.round(ly) + 'px';
    }
    renderTopBarEditor();
  } else {
    ed.classList.remove('open');
  }
  renderTopRightBar();
}

function setToolbarOrientation(want) {
  const dockEl = $('rightDock');
  const rBefore = dockEl.getBoundingClientRect();
  const nearRight = (rBefore.left + rBefore.width / 2) > innerWidth / 2;
  const nearBottom = (rBefore.top + rBefore.height / 2) > innerHeight / 2;
  toolbarConfig.dock = 'float';
  toolbarConfig.orient = want;
  dockEl.dataset.dock = 'float';
  dockEl.dataset.orient = want;
  renderToolbar();
  const rAfter = dockEl.getBoundingClientRect();
  const rawX = nearRight ? (rBefore.right - rAfter.width) : rBefore.left;
  const rawY = nearBottom ? (rBefore.bottom - rAfter.height) : rBefore.top;
  toolbarConfig.floatX = Math.round(Math.max(4, Math.min(Math.max(4, innerWidth - rAfter.width - 4), rawX)));
  toolbarConfig.floatY = Math.round(Math.max(4, Math.min(Math.max(4, innerHeight - rAfter.height - 4), rawY)));
  saveToolbarChanges();
}

function setTopRightOrientation(want) {
  const tr = $('topRight');
  const rBefore = tr.getBoundingClientRect();
  const nearRight = (rBefore.left + rBefore.width / 2) > innerWidth / 2;
  const nearBottom = (rBefore.top + rBefore.height / 2) > innerHeight / 2;
  const trCfg = toolbarConfig.topRight || (toolbarConfig.topRight = defaultTopRightConfig());
  trCfg.dock = 'float';
  trCfg.orient = want === 'v' ? 'v' : 'h';
  tr.dataset.dock = 'float';
  tr.dataset.orient = trCfg.orient;
  renderTopRightBar();
  const rAfter = tr.getBoundingClientRect();
  const rawX = nearRight ? (rBefore.right - rAfter.width) : rBefore.left;
  const rawY = nearBottom ? (rBefore.bottom - rAfter.height) : rBefore.top;
  trCfg.floatX = Math.round(Math.max(6, Math.min(Math.max(6, innerWidth - rAfter.width - 6), rawX)));
  trCfg.floatY = Math.round(Math.max(6, Math.min(Math.max(6, innerHeight - rAfter.height - 6), rawY)));
  toolbarConfig.topRightPos = { x: trCfg.floatX, y: trCfg.floatY };
  saveToolbarChanges();
}

$('editBarBtn').onclick = e => { e.stopPropagation(); toggleBarEditor(); };
$('orientBarBtn').onclick = e => {
  e.stopPropagation();
  closePopovers();
  setToolbarOrientation(toolbarConfig.orient === 'h' ? 'v' : 'h');
};
$('closeBarEditorBtn').onclick = () => toggleBarEditor(false);
if ($('openBarEditorMenuBtn')) $('openBarEditorMenuBtn').onclick = () => toggleBarEditor(true);

$('trEditBtn').onclick = e => { e.stopPropagation(); toggleTopBarEditor(); };
$('trOrientBtn').onclick = e => {
  e.stopPropagation();
  closePopovers();
  const trCfg = toolbarConfig.topRight || defaultTopRightConfig();
  setTopRightOrientation(trCfg.orient === 'v' ? 'h' : 'v');
};
$('trCollapseBtn').onclick = e => {
  e.stopPropagation();
  closePopovers();
  const tr = $('topRight');
  const ctrlBefore = $('topRightControls').getBoundingClientRect();
  tr.classList.toggle('collapsed');
  const trCfg = toolbarConfig.topRight || (toolbarConfig.topRight = defaultTopRightConfig());
  if (trCfg.dock === 'float') {
    const ctrlAfter = $('topRightControls').getBoundingClientRect();
    const trAfter = tr.getBoundingClientRect();
    const dx = ctrlBefore.left - ctrlAfter.left;
    const dy = ctrlBefore.top - ctrlAfter.top;
    trCfg.floatX = Math.round(Math.max(6, Math.min(Math.max(6, innerWidth - trAfter.width - 6), (trCfg.floatX ?? trAfter.left) + dx)));
    trCfg.floatY = Math.round(Math.max(6, Math.min(Math.max(6, innerHeight - trAfter.height - 6), (trCfg.floatY ?? trAfter.top) + dy)));
    toolbarConfig.topRightPos = { x: trCfg.floatX, y: trCfg.floatY };
    applyDockLayout();
  }
  updateTopRightCollapseGlyph();
};
$('closeTopBarEditorBtn').onclick = () => toggleTopBarEditor(false);

document.querySelectorAll('[data-tr-dock-btn]').forEach(btn => {
  btn.onclick = () => {
    const d = btn.dataset.trDockBtn;
    const trCfg = toolbarConfig.topRight || (toolbarConfig.topRight = defaultTopRightConfig());
    trCfg.dock = d;
    trCfg.orient = (d === 'left' || d === 'right') ? 'v' : 'h';
    if (d !== 'float') toolbarConfig.topRightPos = null;
    saveToolbarChanges();
  };
});
document.querySelectorAll('[data-tr-orient-btn]').forEach(btn => {
  btn.onclick = () => {
    setTopRightOrientation(btn.dataset.trOrientBtn);
  };
});
$('trAddSepBtn').onclick = () => {
  const trCfg = toolbarConfig.topRight || (toolbarConfig.topRight = defaultTopRightConfig());
  trCfg.entries.splice(Math.max(0, trCfg.entries.length - 1), 0, {
    kind: 'sep', id: 'tr_sep_' + (++uid)
  });
  saveToolbarChanges();
};
$('trResetBtn').onclick = () => {
  toolbarConfig.topRight = defaultTopRightConfig();
  toolbarConfig.topRightPos = null;
  saveToolbarChanges();
};

function attachTopEditorRowDnD(el, idx) {
  el.addEventListener('dragstart', ev => {
    ev.stopPropagation();
    ev.dataTransfer.setData('text/plain', JSON.stringify({ src: 'tred', idx }));
  });
  el.addEventListener('dragover', ev => {
    ev.preventDefault();
    ev.stopPropagation();
    el.classList.add('drag-over');
  });
  el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
  el.addEventListener('drop', ev => {
    ev.preventDefault();
    ev.stopPropagation();
    el.classList.remove('drag-over');
    try {
      const d = JSON.parse(ev.dataTransfer.getData('text/plain'));
      const trCfg = toolbarConfig.topRight;
      if (d.src === 'tred' && typeof d.idx === 'number' && d.idx !== idx && trCfg) {
        const [moved] = trCfg.entries.splice(d.idx, 1);
        trCfg.entries.splice(idx, 0, moved);
        saveToolbarChanges();
      }
    } catch (err) {}
  });
}

function renderTopBarEditor() {
  const list = $('trEditorList');
  if (!list) return;
  list.innerHTML = '';
  const trCfg = toolbarConfig.topRight || (toolbarConfig.topRight = defaultTopRightConfig());

  trCfg.entries.forEach((entry, idx) => {
    if (entry.kind === 'sep') {
      const row = document.createElement('div');
      row.className = 'tbe-row';
      row.draggable = true;
      row.innerHTML = `<span class="bar-grip">⋮⋮</span><span class="tbe-lbl" style="color:#71717a">── Divisor ──</span>`;
      const upB = document.createElement('button');
      upB.className = 'tbe-mini'; upB.textContent = '↑'; upB.disabled = idx === 0;
      upB.onclick = () => { [trCfg.entries[idx - 1], trCfg.entries[idx]] = [trCfg.entries[idx], trCfg.entries[idx - 1]]; saveToolbarChanges(); };
      const dnB = document.createElement('button');
      dnB.className = 'tbe-mini'; dnB.textContent = '↓'; dnB.disabled = idx === trCfg.entries.length - 1;
      dnB.onclick = () => { [trCfg.entries[idx + 1], trCfg.entries[idx]] = [trCfg.entries[idx], trCfg.entries[idx + 1]]; saveToolbarChanges(); };
      const delB = document.createElement('button');
      delB.className = 'tbe-mini'; delB.style.color = '#fca5a5'; delB.textContent = '✕'; delB.title = 'Remover divisor';
      delB.onclick = () => { trCfg.entries.splice(idx, 1); saveToolbarChanges(); };
      row.append(upB, dnB, delB);
      attachTopEditorRowDnD(row, idx);
      list.appendChild(row);
      return;
    }

    if (entry.kind === 'item') {
      const def = TOP_BAR_DEFS[entry.id];
      if (!def) return;
      const row = document.createElement('div');
      row.className = 'tbe-row' + (entry.hidden ? ' is-hidden' : '');
      row.draggable = true;
      row.innerHTML = `<span class="bar-grip">⋮⋮</span><span class="tbe-ico">${def.icon}</span><span class="tbe-lbl">${def.label}</span>`;

      const upB = document.createElement('button');
      upB.className = 'tbe-mini'; upB.textContent = '↑'; upB.disabled = idx === 0;
      upB.onclick = () => { [trCfg.entries[idx - 1], trCfg.entries[idx]] = [trCfg.entries[idx], trCfg.entries[idx - 1]]; saveToolbarChanges(); };
      const dnB = document.createElement('button');
      dnB.className = 'tbe-mini'; dnB.textContent = '↓'; dnB.disabled = idx === trCfg.entries.length - 1;
      dnB.onclick = () => { [trCfg.entries[idx + 1], trCfg.entries[idx]] = [trCfg.entries[idx], trCfg.entries[idx + 1]]; saveToolbarChanges(); };
      const visB = document.createElement('button');
      visB.className = 'tbe-mini';
      visB.textContent = entry.hidden ? '🚫' : '👁';
      visB.title = entry.hidden ? 'Item oculto (clique para mostrar)' : 'Ocultar este item';
      visB.onclick = () => { entry.hidden = !entry.hidden; saveToolbarChanges(); };

      row.append(upB, dnB, visB);
      attachTopEditorRowDnD(row, idx);
      list.appendChild(row);
    }
  });
}

document.querySelectorAll('[data-dock-btn]').forEach(btn => {
  btn.onclick = () => {
    const d = btn.dataset.dockBtn;
    toolbarConfig.dock = d;
    toolbarConfig.orient = (d === 'top' || d === 'bottom') ? 'h' : 'v';
    saveToolbarChanges();
  };
});
document.querySelectorAll('[data-orient-btn]').forEach(btn => {
  btn.onclick = () => {
    setToolbarOrientation(btn.dataset.orientBtn);
  };
});

$('tbAddGroupBtn').onclick = () => {
  const n = toolbarConfig.entries.filter(e => e.kind === 'group').length + 1;
  toolbarConfig.entries.splice(Math.max(0, toolbarConfig.entries.length - 2), 0, {
    kind: 'group', id: 'grp_' + (++uid), name: 'Nova Aba ' + n, items: [], hiddenItems: [], lastTool: ''
  });
  saveToolbarChanges();
};
$('tbAddSepBtn').onclick = () => {
  toolbarConfig.entries.splice(Math.max(0, toolbarConfig.entries.length - 2), 0, {
    kind: 'sep', id: 'sep_' + (++uid)
  });
  saveToolbarChanges();
};
$('tbResetBtn').onclick = () => {
  const prevTr = toolbarConfig.topRight;
  toolbarConfig = defaultToolbarConfig();
  if (prevTr) toolbarConfig.topRight = prevTr;
  saveToolbarChanges();
};

function renderToolbarEditor(targetContainer = null) {
  const list = targetContainer || $('tbEditorList');
  if (!list) return;
  list.innerHTML = '';
  const groups = toolbarConfig.entries.filter(e => e.kind === 'group');

  toolbarConfig.entries.forEach((entry, idx) => {
    if (entry.kind === 'sep') {
      const row = document.createElement('div');
      row.className = 'tbe-row';
      row.draggable = true;
      row.innerHTML = `<span class="bar-grip">⋮⋮</span><span class="tbe-lbl" style="color:#71717a">── Divisor ──</span>`;
      const upB = document.createElement('button');
      upB.className = 'tbe-mini'; upB.textContent = '↑'; upB.disabled = idx === 0;
      upB.onclick = () => { [toolbarConfig.entries[idx - 1], toolbarConfig.entries[idx]] = [toolbarConfig.entries[idx], toolbarConfig.entries[idx - 1]]; saveToolbarChanges(); };
      const dnB = document.createElement('button');
      dnB.className = 'tbe-mini'; dnB.textContent = '↓'; dnB.disabled = idx === toolbarConfig.entries.length - 1;
      dnB.onclick = () => { [toolbarConfig.entries[idx + 1], toolbarConfig.entries[idx]] = [toolbarConfig.entries[idx], toolbarConfig.entries[idx + 1]]; saveToolbarChanges(); };
      const delB = document.createElement('button');
      delB.className = 'tbe-mini'; delB.style.color = '#fca5a5'; delB.textContent = '✕'; delB.title = 'Remover divisor';
      delB.onclick = () => { toolbarConfig.entries.splice(idx, 1); saveToolbarChanges(); };
      row.append(upB, dnB, delB);
      attachEditorRowDnD(row, { kind: 'top', idx });
      list.appendChild(row);
      return;
    }

    if (entry.kind === 'item') {
      const def = TOOL_DEFS[entry.id];
      if (!def) return;
      const row = document.createElement('div');
      row.className = 'tbe-row' + (entry.hidden ? ' is-hidden' : '');
      row.draggable = true;
      row.innerHTML = `<span class="bar-grip">⋮⋮</span><span class="tbe-ico">${def.html}</span><span class="tbe-lbl">${def.label}</span>`;

      if (groups.length && !def.noGroup) {
        const selG = document.createElement('select');
        selG.className = 'tbe-select';
        selG.title = 'Colocar este ícone dentro de uma aba expansível';
        selG.innerHTML = `<option value="">📁 Aba...</option>` + groups.map(g => `<option value="${g.id}">→ ${g.name}</option>`).join('');
        selG.onchange = () => {
          const targetGrp = groups.find(g => g.id === selG.value);
          if (!targetGrp) return;
          toolbarConfig.entries.splice(idx, 1);
          targetGrp.items.push(entry.id);
          if (entry.hidden) targetGrp.hiddenItems = [...(targetGrp.hiddenItems || []), entry.id];
          saveToolbarChanges();
        };
        row.appendChild(selG);
      }

      const upB = document.createElement('button');
      upB.className = 'tbe-mini'; upB.textContent = '↑'; upB.disabled = idx === 0;
      upB.onclick = () => { [toolbarConfig.entries[idx - 1], toolbarConfig.entries[idx]] = [toolbarConfig.entries[idx], toolbarConfig.entries[idx - 1]]; saveToolbarChanges(); };
      const dnB = document.createElement('button');
      dnB.className = 'tbe-mini'; dnB.textContent = '↓'; dnB.disabled = idx === toolbarConfig.entries.length - 1;
      dnB.onclick = () => { [toolbarConfig.entries[idx + 1], toolbarConfig.entries[idx]] = [toolbarConfig.entries[idx], toolbarConfig.entries[idx + 1]]; saveToolbarChanges(); };
      row.append(upB, dnB);

      if (!def.lockHide) {
        const visB = document.createElement('button');
        visB.className = 'tbe-mini';
        visB.textContent = entry.hidden ? '🚫' : '👁';
        visB.title = entry.hidden ? 'Ferramenta oculta (clique para mostrar)' : 'Ocultar esta ferramenta';
        visB.onclick = () => { entry.hidden = !entry.hidden; saveToolbarChanges(); };
        row.appendChild(visB);
      }
      attachEditorRowDnD(row, { kind: 'top', idx, toolId: entry.id });
      list.appendChild(row);
      return;
    }

    if (entry.kind === 'group') {
      const box = document.createElement('div');
      box.className = 'tbe-group';
      const hdr = document.createElement('div');
      hdr.className = 'tbe-group-hdr';
      hdr.draggable = true;
      const grip = document.createElement('span');
      grip.className = 'bar-grip'; grip.textContent = '⋮⋮';
      const folderIco = document.createElement('span');
      folderIco.textContent = '📁';
      const nameInp = document.createElement('input');
      nameInp.className = 'tbe-group-name';
      nameInp.value = entry.name;
      nameInp.title = 'Nome da aba/categoria';
      nameInp.addEventListener('keydown', ev => ev.stopPropagation());
      nameInp.onchange = () => { entry.name = nameInp.value.trim() || 'Aba'; saveToolbarChanges(); };

      const upB = document.createElement('button');
      upB.className = 'tbe-mini'; upB.textContent = '↑'; upB.disabled = idx === 0;
      upB.onclick = () => { [toolbarConfig.entries[idx - 1], toolbarConfig.entries[idx]] = [toolbarConfig.entries[idx], toolbarConfig.entries[idx - 1]]; saveToolbarChanges(); };
      const dnB = document.createElement('button');
      dnB.className = 'tbe-mini'; dnB.textContent = '↓'; dnB.disabled = idx === toolbarConfig.entries.length - 1;
      dnB.onclick = () => { [toolbarConfig.entries[idx + 1], toolbarConfig.entries[idx]] = [toolbarConfig.entries[idx], toolbarConfig.entries[idx + 1]]; saveToolbarChanges(); };
      const unpackB = document.createElement('button');
      unpackB.className = 'tbe-mini'; unpackB.style.color = '#fca5a5'; unpackB.textContent = '✕';
      unpackB.title = 'Desfazer aba (soltar seus ícones direto na barra)';
      unpackB.onclick = () => {
        const unpacked = entry.items.map(tid => ({ kind: 'item', id: tid, hidden: (entry.hiddenItems || []).includes(tid) }));
        toolbarConfig.entries.splice(idx, 1, ...unpacked);
        saveToolbarChanges();
      };
      hdr.append(grip, folderIco, nameInp, upB, dnB, unpackB);
      box.appendChild(hdr);

      const sub = document.createElement('div');
      sub.className = 'tbe-sublist';
      if (!entry.items.length) {
        const emp = document.createElement('div');
        emp.style.cssText = 'font-size:11px;color:#71717a;padding:3px 4px';
        emp.textContent = 'Aba vazia — arraste ferramentas para cá ou escolha "📁 Aba..."';
        sub.appendChild(emp);
      }
      entry.items.forEach((tid, sIdx) => {
        const def = TOOL_DEFS[tid];
        if (!def) return;
        const isHid = (entry.hiddenItems || []).includes(tid);
        const sRow = document.createElement('div');
        sRow.className = 'tbe-row' + (isHid ? ' is-hidden' : '');
        sRow.draggable = true;
        sRow.innerHTML = `<span class="bar-grip">⋮⋮</span><span class="tbe-ico">${def.html}</span><span class="tbe-lbl">${def.label}</span>`;

        const outB = document.createElement('button');
        outB.className = 'tbe-mini';
        outB.textContent = '📤';
        outB.title = 'Tirar da aba (deixar direto na barra principal)';
        outB.onclick = () => {
          entry.items.splice(sIdx, 1);
          entry.hiddenItems = (entry.hiddenItems || []).filter(x => x !== tid);
          toolbarConfig.entries.splice(idx + 1, 0, { kind: 'item', id: tid, hidden: isHid });
          saveToolbarChanges();
        };

        const sUp = document.createElement('button');
        sUp.className = 'tbe-mini'; sUp.textContent = '↑'; sUp.disabled = sIdx === 0;
        sUp.onclick = () => { [entry.items[sIdx - 1], entry.items[sIdx]] = [entry.items[sIdx], entry.items[sIdx - 1]]; saveToolbarChanges(); };
        const sDn = document.createElement('button');
        sDn.className = 'tbe-mini'; sDn.textContent = '↓'; sDn.disabled = sIdx === entry.items.length - 1;
        sDn.onclick = () => { [entry.items[sIdx + 1], entry.items[sIdx]] = [entry.items[sIdx], entry.items[sIdx + 1]]; saveToolbarChanges(); };

        const visB = document.createElement('button');
        visB.className = 'tbe-mini';
        visB.textContent = isHid ? '🚫' : '👁';
        visB.title = isHid ? 'Mostrar ferramenta' : 'Ocultar ferramenta';
        visB.onclick = () => {
          entry.hiddenItems = entry.hiddenItems || [];
          if (isHid) entry.hiddenItems = entry.hiddenItems.filter(x => x !== tid);
          else entry.hiddenItems.push(tid);
          saveToolbarChanges();
        };

        sRow.append(outB, sUp, sDn, visB);
        attachEditorRowDnD(sRow, { kind: 'sub', grpId: entry.id, sIdx, toolId: tid });
        sub.appendChild(sRow);
      });
      box.appendChild(sub);
      attachGroupDropZone(box, hdr, entry, idx);
      list.appendChild(box);
    }
  });
}

function attachEditorRowDnD(el, meta) {
  el.addEventListener('dragstart', ev => {
    ev.stopPropagation();
    ev.dataTransfer.setData('text/plain', JSON.stringify(meta));
  });
  el.addEventListener('dragover', ev => {
    ev.preventDefault();
    ev.stopPropagation();
    el.classList.add('drag-over');
  });
  el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
  el.addEventListener('drop', ev => {
    ev.preventDefault();
    ev.stopPropagation();
    el.classList.remove('drag-over');
    try {
      const src = JSON.parse(ev.dataTransfer.getData('text/plain'));
      handleEditorDrop(src, meta);
    } catch (e) {}
  });
}

function attachGroupDropZone(box, hdr, grp, grpIdx) {
  hdr.addEventListener('dragstart', ev => {
    ev.stopPropagation();
    ev.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'top', idx: grpIdx }));
  });
  box.addEventListener('dragover', ev => {
    ev.preventDefault();
    box.classList.add('drag-over');
  });
  box.addEventListener('dragleave', () => box.classList.remove('drag-over'));
  box.addEventListener('drop', ev => {
    ev.preventDefault();
    ev.stopPropagation();
    box.classList.remove('drag-over');
    try {
      const src = JSON.parse(ev.dataTransfer.getData('text/plain'));
      if (src.toolId && !TOOL_DEFS[src.toolId]?.noGroup) {
        const extracted = extractToolFromConfig(src);
        if (extracted) {
          grp.items.push(extracted.id);
          if (extracted.hidden) grp.hiddenItems = [...(grp.hiddenItems || []), extracted.id];
          saveToolbarChanges();
        }
      } else if (src.kind === 'top' && typeof src.idx === 'number' && src.idx !== grpIdx) {
        const [moved] = toolbarConfig.entries.splice(src.idx, 1);
        toolbarConfig.entries.splice(grpIdx, 0, moved);
        saveToolbarChanges();
      }
    } catch (e) {}
  });
}

function extractToolFromConfig(src) {
  if (src.kind === 'top' && typeof src.idx === 'number') {
    const e = toolbarConfig.entries[src.idx];
    if (e && e.kind === 'item') {
      toolbarConfig.entries.splice(src.idx, 1);
      return { id: e.id, hidden: !!e.hidden };
    }
  } else if (src.kind === 'sub' && src.grpId) {
    const g = toolbarConfig.entries.find(x => x.kind === 'group' && x.id === src.grpId);
    if (g && g.items[src.sIdx] === src.toolId) {
      const hidden = (g.hiddenItems || []).includes(src.toolId);
      g.items.splice(src.sIdx, 1);
      g.hiddenItems = (g.hiddenItems || []).filter(x => x !== src.toolId);
      return { id: src.toolId, hidden };
    }
  }
  return null;
}

function handleEditorDrop(src, dst) {
  if (!src || !dst) return;
  if (src.kind === 'top' && dst.kind === 'top') {
    if (src.idx === dst.idx) return;
    const [moved] = toolbarConfig.entries.splice(src.idx, 1);
    toolbarConfig.entries.splice(dst.idx, 0, moved);
    saveToolbarChanges();
  } else if (src.kind === 'sub' && dst.kind === 'top') {
    const ext = extractToolFromConfig(src);
    if (ext) {
      toolbarConfig.entries.splice(dst.idx, 0, { kind: 'item', id: ext.id, hidden: ext.hidden });
      saveToolbarChanges();
    }
  } else if (src.toolId && dst.kind === 'sub' && !TOOL_DEFS[src.toolId]?.noGroup) {
    if (src.kind === 'sub' && src.grpId === dst.grpId && src.sIdx === dst.sIdx) return;
    const ext = extractToolFromConfig(src);
    const g = toolbarConfig.entries.find(x => x.kind === 'group' && x.id === dst.grpId);
    if (ext && g) {
      g.items.splice(dst.sIdx, 0, ext.id);
      if (ext.hidden) g.hiddenItems = [...(g.hiddenItems || []), ext.id];
      saveToolbarChanges();
    }
  }
}

function normalizeHex6(c, fallback = '#38bdf8') {
  if (typeof c !== 'string') return fallback;
  const s = c.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  if (/^#[0-9a-f]{3}$/.test(s)) return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  return fallback;
}
function hexToRgbTuple(hex) {
  const h = normalizeHex6(hex, '#000000');
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}
function mixHexColors(hexA, hexB, t = 0.5) {
  const [r1, g1, b1] = hexToRgbTuple(hexA);
  const [r2, g2, b2] = hexToRgbTuple(hexB);
  const k = Math.max(0, Math.min(1, t));
  const r = Math.round(r1 + (r2 - r1) * k);
  const g = Math.round(g1 + (g2 - g1) * k);
  const b = Math.round(b1 + (b2 - b1) * k);
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
}
function hexColorDist(hexA, hexB) {
  const [r1, g1, b1] = hexToRgbTuple(hexA);
  const [r2, g2, b2] = hexToRgbTuple(hexB);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

function makeFactoryKanbanDefault() {
  return {
    bgColor: '#27272a',
    barColor: '#1f1f23',
    borderColor: '#71717a',
    cols: [
      { title: 'A Fazer', headerColor: '#3f3f46', bodyColor: '#323238', cards: ['Exemplo de tarefa — clique para editar'] },
      { title: 'Em Progresso', headerColor: '#3f3f46', bodyColor: '#323238', cards: [] },
      { title: 'Revisão', headerColor: '#3f3f46', bodyColor: '#323238', cards: [] },
      { title: 'Concluído', headerColor: '#3f3f46', bodyColor: '#323238', cards: [] }
    ]
  };
}

function normalizeKanbanDefaultPref(rawKb) {
  const def = makeFactoryKanbanDefault();
  if (!rawKb || typeof rawKb !== 'object') return def;
  const out = {
    bgColor: normalizeHex6(rawKb.bgColor, def.bgColor),
    barColor: normalizeHex6(rawKb.barColor, def.barColor),
    borderColor: normalizeHex6(rawKb.borderColor, def.borderColor),
    cols: []
  };
  if (Array.isArray(rawKb.cols) && rawKb.cols.length > 0) {
    rawKb.cols.slice(0, 16).forEach((c, idx) => {
      if (!c || typeof c !== 'object') return;
      const cards = Array.isArray(c.cards)
        ? c.cards.map(x => String(x || '').trim()).filter(Boolean).slice(0, 30)
        : [];
      out.cols.push({
        title: String(c.title ?? ('Coluna ' + (idx + 1))).trim().slice(0, 48) || ('Coluna ' + (idx + 1)),
        headerColor: normalizeHex6(c.headerColor, '#3f3f46'),
        bodyColor: normalizeHex6(c.bodyColor, '#323238'),
        cards
      });
    });
  }
  if (!out.cols.length) out.cols = def.cols;
  return out;
}

const HOME_MODULE_IDS = ['whiteboard', 'pixel', 'draw', 'editor'];
function normalizeHomeOrder(arr) {
  const out = [];
  if (Array.isArray(arr)) {
    arr.forEach(id => {
      if (HOME_MODULE_IDS.includes(id) && !out.includes(id)) out.push(id);
    });
  }
  HOME_MODULE_IDS.forEach(id => {
    if (!out.includes(id)) out.push(id);
  });
  return out;
}

function normalizeWbColorPrefs(raw) {
  const defShortcuts = (typeof WB_DEFAULT_SHORTCUTS !== 'undefined')
    ? { ...WB_DEFAULT_SHORTCUTS }
    : { select: 'v', hand: 'h', text: 't', note: 'n', checklist: 'l', frame: 'f', table: 'g', rect: '', square: '', ellipse: '', arrow: 'a', fixed_link: 'c', pen: 'p', highlighter: 'm', eraser: 'x', kanban: 'k' };
  const out = {
    lang: 'pt',
    favs: [...DEFAULT_FAV_PALETTE],
    recents: [],
    quickThemes: [],
    noteMaxW: 380,
    textMaxW: 450,
    boxMaxW: 450,
    defaultBoardBgMode: 'dots',
    defaultBoardBgColor: '#000000',
    defaultTableThemeId: '',
    defaultChecklistThemeId: '',
    kanbanDefault: makeFactoryKanbanDefault(),
    toolShortcuts: defShortcuts,
    toolShortcutModes: {},
    showToolbarShortcuts: true,
    trackpadMode: false,
    autoReturnTools: {},
    shapeKeysCleared: true,
    zoomSpeed: 1.0,
    mouseBounceMs: 55,
    undoLimit: 80,
    homeSidebarOrder: [...HOME_MODULE_IDS],
    homeSectionOrder: [...HOME_MODULE_IDS]
  };
  if (!raw || typeof raw !== 'object') return out;
  if (raw.lang === 'en' || raw.lang === 'pt') out.lang = raw.lang;
  const legacyBw = (raw.boxMaxW !== undefined && raw.boxMaxW !== null && raw.boxMaxW !== '') ? Math.round(Number(raw.boxMaxW)) : NaN;
  if (Number.isFinite(legacyBw) && legacyBw >= 40) {
    out.boxMaxW = legacyBw;
    out.noteMaxW = legacyBw;
    out.textMaxW = legacyBw;
  }
  if (raw.noteMaxW !== undefined && raw.noteMaxW !== null && raw.noteMaxW !== '') {
    const nw = Math.round(Number(raw.noteMaxW));
    if (Number.isFinite(nw) && nw >= 40) out.noteMaxW = Math.min(4000, nw);
  }
  if (raw.textMaxW !== undefined && raw.textMaxW !== null && raw.textMaxW !== '') {
    const tw = Math.round(Number(raw.textMaxW));
    if (Number.isFinite(tw) && tw >= 40) {
      out.textMaxW = Math.min(4000, tw);
      out.boxMaxW = out.textMaxW;
    }
  }
  if (['none', 'dots', 'grid'].includes(raw.defaultBoardBgMode)) out.defaultBoardBgMode = raw.defaultBoardBgMode;
  if (raw.defaultBoardBgColor) out.defaultBoardBgColor = normalizeHex6(raw.defaultBoardBgColor, '#000000');
  if (typeof raw.defaultTableThemeId === 'string') out.defaultTableThemeId = raw.defaultTableThemeId;
  if (typeof raw.defaultChecklistThemeId === 'string') out.defaultChecklistThemeId = raw.defaultChecklistThemeId;
  if (raw.kanbanDefault) out.kanbanDefault = normalizeKanbanDefaultPref(raw.kanbanDefault);
  if (raw.toolShortcuts && typeof raw.toolShortcuts === 'object') {
    const sc = { ...defShortcuts };
    for (const k of Object.keys(raw.toolShortcuts)) {
      if (!/^[a-z0-9_\-]{1,40}$/.test(k)) continue;
      if (typeof raw.toolShortcuts[k] === 'string') {
        const rawTok = raw.toolShortcuts[k].trim();
        sc[k] = rawTok ? (typeof normalizeShortcutToken === 'function' ? normalizeShortcutToken(rawTok) : rawTok.toLowerCase().slice(0, 32)) : '';
      }
    }
    out.toolShortcuts = sc;
  }
  if (raw.shapeKeysCleared !== true) {
    const oldK = { rect: 'r', square: 'q', ellipse: 'e' };
    Object.keys(oldK).forEach(k => { if (out.toolShortcuts[k] === oldK[k]) out.toolShortcuts[k] = ''; });
  }
  if (raw.toolShortcutModes && typeof raw.toolShortcutModes === 'object') {
    const sm = {};
    for (const k of Object.keys(raw.toolShortcutModes)) {
      if (!/^[a-z0-9_\-]{1,40}$/.test(k)) continue;
      if (raw.toolShortcutModes[k] === 'hold' || raw.toolShortcutModes[k] === 'toggle') {
        sm[k] = raw.toolShortcutModes[k];
      }
    }
    out.toolShortcutModes = sm;
  }
  if (typeof raw.showToolbarShortcuts === 'boolean') out.showToolbarShortcuts = raw.showToolbarShortcuts;
  if (typeof raw.trackpadMode === 'boolean') out.trackpadMode = raw.trackpadMode;
  if (raw.autoReturnTools && typeof raw.autoReturnTools === 'object') {
    Object.keys(raw.autoReturnTools).forEach(k => {
      if (/^[a-z0-9_\-]{1,40}$/.test(k) && typeof raw.autoReturnTools[k] === 'boolean') out.autoReturnTools[k] = raw.autoReturnTools[k];
    });
  } else if (raw.autoReturnSelect === false) {
    ['shapes','line','arrow','fixed_link','pen','highlighter','eraser','text','note','checklist','frame','table','kanban','image'].forEach(k => { out.autoReturnTools[k] = false; });
  }
  if (raw.zoomSpeed !== undefined) {
    const zs = Number(raw.zoomSpeed);
    if (Number.isFinite(zs)) out.zoomSpeed = Math.max(0.4, Math.min(2.5, Math.round(zs * 10) / 10));
  }
  if (raw.mouseBounceMs !== undefined) {
    const mb = Math.round(Number(raw.mouseBounceMs));
    if (Number.isFinite(mb) && mb >= 0) out.mouseBounceMs = Math.min(200, mb);
  }
  if (raw.undoLimit !== undefined) {
    const ul = Math.round(Number(raw.undoLimit));
    if (Number.isFinite(ul) && ul >= 20) out.undoLimit = Math.min(300, ul);
  }
  out.homeSidebarOrder = normalizeHomeOrder(raw.homeSidebarOrder);
  out.homeSectionOrder = normalizeHomeOrder(raw.homeSectionOrder);
  if (Array.isArray(raw.favs)) {
    for (let i = 0; i < 25; i++) {
      if (raw.favs[i]) out.favs[i] = normalizeHex6(raw.favs[i], DEFAULT_FAV_PALETTE[i]);
    }
  }
  if (Array.isArray(raw.recents)) {
    const seen = new Set();
    raw.recents.forEach(c => {
      const hx = normalizeHex6(c, '');
      if (hx && !seen.has(hx) && out.recents.length < 5) {
        seen.add(hx);
        out.recents.push(hx);
      }
    });
  }
  if (Array.isArray(raw.quickThemes)) {
    raw.quickThemes.forEach((qt, idx) => {
      if (!qt || typeof qt !== 'object' || !qt.name) return;
      out.quickThemes.push({
        id: qt.id || ('qt_' + Date.now() + '_' + idx),
        name: String(qt.name).trim().slice(0, 28) || 'Tema',
        bgColor: normalizeHex6(qt.bgColor, '#18181b'),
        barColor: normalizeHex6(qt.barColor, '#24242c'),
        borderColor: normalizeHex6(qt.borderColor, '#d4d4d8')
      });
    });
  }
  return out;
}

function loadWbColorPrefsFromStorage(extraObj = null) {
  let parsed = null;
  try {
    const raw = localStorage.getItem('wb_color_prefs_v1');
    if (raw) parsed = JSON.parse(raw);
  } catch (e) {}
  const hasExtra = extraObj && typeof extraObj === 'object' && Object.keys(extraObj).length > 0;
  const src = hasExtra ? extraObj : parsed;
  wbColorPrefs = normalizeWbColorPrefs(src || {});
}
loadWbColorPrefsFromStorage();

function getNoteMaxW() {
  const v = wbColorPrefs && Number(wbColorPrefs.noteMaxW);
  return (Number.isFinite(v) && v >= 40) ? Math.round(v) : 380;
}

function getTextMaxW() {
  const v = wbColorPrefs && Number(wbColorPrefs.textMaxW);
  return (Number.isFinite(v) && v >= 40) ? Math.round(v) : 450;
}

function getBoxTextMaxW(kind = 'text') {
  return kind === 'note' ? getNoteMaxW() : getTextMaxW();
}

const AUTO_RETURN_KEYS = ['shapes','line','arrow','fixed_link','pen','highlighter','eraser','text','note','checklist','frame','table','kanban','image'];
function autoReturnKeyForTool(tid) {
  if (!tid) return '';
  if (tid === 'line' || tid === 'line_curve') return 'line';
  if (typeof SHAPE_TOOLS !== 'undefined' && SHAPE_TOOLS.includes(tid)) return 'shapes';
  return tid;
}
function shouldAutoReturnFrom(tid) {
  const k = autoReturnKeyForTool(tid);
  const m = wbColorPrefs && wbColorPrefs.autoReturnTools;
  if (m && Object.prototype.hasOwnProperty.call(m, k)) return m[k] !== false;
  return true;
}
function finishToolToSelect(toolId) {
  if (typeof activeHoldShortcut !== 'undefined' && activeHoldShortcut) return;
  const cur = toolId || (typeof tool !== 'undefined' ? tool : '');
  if (cur === 'select') return;
  if (shouldAutoReturnFrom(cur)) setTool('select');
}

function getDefaultComponentTheme(kind) {
  if (!wbColorPrefs) return null;
  const id = kind === 'table' ? wbColorPrefs.defaultTableThemeId : wbColorPrefs.defaultChecklistThemeId;
  if (!id) return null;
  return getAllQuickThemes().find(x => x.id === id) || null;
}

function syncBoxMaxWidthUI() {
  const pairs = [
    ['noteMaxWidthInput', getNoteMaxW()],
    ['cfgNoteMaxWInput', getNoteMaxW()],
    ['textMaxWidthInput', getTextMaxW()],
    ['cfgTextMaxWInput', getTextMaxW()]
  ];
  pairs.forEach(([id, val]) => {
    const el = $(id);
    if (el && document.activeElement !== el) el.value = String(val);
  });
}

function _refitUnlockedBoxesOfType(targetType, persistBoard = true) {
  if (typeof objs !== 'undefined' && Array.isArray(objs)) {
    let changed = false;
    for (const o of objs) {
      if (o.type === targetType && !o.customW) {
        if (typeof _textNoteBoundCache !== 'undefined') _textNoteBoundCache.delete(o);
        if (o.type === 'note') fitNote(o);
        else fitText(o);
        if (typeof enforceFixedLinks === 'function') enforceFixedLinks(o.id);
        changed = true;
      }
    }
    if (typeof activeRichTarget !== 'undefined' && activeRichTarget && typeof activeRichTarget.onAfterRender === 'function') {
      activeRichTarget.onAfterRender();
    }
    if (changed && persistBoard) {
      if (typeof syncCurrentBoard === 'function') syncCurrentBoard();
      if (typeof persist === 'function') persist();
      if (typeof scheduleFileAutoSave === 'function') scheduleFileAutoSave();
    }
    if (typeof draw === 'function') draw();
  }
}

function applyNoteMaxWidth(rawVal, persistBoard = true) {
  const v = Math.max(40, Math.min(4000, Math.round(Number(rawVal) || 380)));
  wbColorPrefs.noteMaxW = v;
  saveWbColorPrefs();
  syncBoxMaxWidthUI();
  _refitUnlockedBoxesOfType('note', persistBoard);
}

function applyTextMaxWidth(rawVal, persistBoard = true) {
  const v = Math.max(40, Math.min(4000, Math.round(Number(rawVal) || 450)));
  wbColorPrefs.textMaxW = v;
  wbColorPrefs.boxMaxW = v;
  saveWbColorPrefs();
  syncBoxMaxWidthUI();
  _refitUnlockedBoxesOfType('text', persistBoard);
}

function bindMaxWidthNumberInput(inputId, getterFn, applyFn) {
  const inp = $(inputId);
  if (!inp) return;
  inp.value = String(getterFn());
  inp.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); inp.blur(); }
    else if (e.key === 'Escape') { e.preventDefault(); inp.value = String(getterFn()); inp.blur(); }
  });
  ['paste', 'copy', 'cut'].forEach(evName => inp.addEventListener(evName, e => e.stopPropagation()));
  inp.addEventListener('input', () => {
    const raw = inp.value.trim();
    if (!raw) return;
    const n = Math.round(Number(raw));
    if (Number.isFinite(n) && n >= 40) applyFn(n, true);
  });
  const commitVal = () => {
    const n = Math.round(Number(inp.value));
    const finalV = (Number.isFinite(n) && n >= 40) ? Math.min(4000, n) : getterFn();
    inp.value = String(finalV);
    applyFn(finalV, true);
  };
  inp.addEventListener('change', commitVal);
  inp.addEventListener('blur', commitVal);
}
bindMaxWidthNumberInput('noteMaxWidthInput', getNoteMaxW, applyNoteMaxWidth);
bindMaxWidthNumberInput('textMaxWidthInput', getTextMaxW, applyTextMaxWidth);

function saveWbColorPrefs() {
  try { localStorage.setItem('wb_color_prefs_v1', JSON.stringify(wbColorPrefs)); } catch (e) {}
  if (isDesktopApp && window.pywebview && window.pywebview.api && typeof window.pywebview.api.save_color_prefs === 'function') {
    window.pywebview.api.save_color_prefs(wbColorPrefs).catch(() => {});
  }
}

function pushRecentColor(hex) {
  const hx = normalizeHex6(hex, '');
  if (!hx) return;
  wbColorPrefs.recents = [hx, ...wbColorPrefs.recents.filter(x => x.toLowerCase() !== hx)].slice(0, 5);
  saveWbColorPrefs();
}

let _editingFavSlotIdx = -1;
(function initFavSlotPicker() {
  const inp = $('wbFavSlotColorInput');
  if (!inp) return;
  const applySlot = () => {
    if (_editingFavSlotIdx < 0 || _editingFavSlotIdx >= 25) return;
    wbColorPrefs.favs[_editingFavSlotIdx] = normalizeHex6(inp.value, wbColorPrefs.favs[_editingFavSlotIdx]);
    saveWbColorPrefs();
    refreshAllVisiblePalettes();
    if (typeof renderSettingsFavGrid === 'function') renderSettingsFavGrid();
  };
  inp.addEventListener('input', applySlot);
  inp.addEventListener('change', () => { applySlot(); _editingFavSlotIdx = -1; });
})();

function openFavSlotPicker(slotIdx, ev) {
  const inp = $('wbFavSlotColorInput');
  if (!inp || slotIdx < 0 || slotIdx >= 25) return;
  _editingFavSlotIdx = slotIdx;
  inp.value = normalizeHex6(wbColorPrefs.favs[slotIdx], '#38bdf8');
  inp.style.left = Math.max(8, Math.min(innerWidth - 24, ev.clientX)) + 'px';
  inp.style.top = Math.max(8, Math.min(innerHeight - 24, ev.clientY)) + 'px';
  inp.click();
}

const _mountedPalettes = new Map();
function refreshAllVisiblePalettes() {
  _mountedPalettes.forEach((opts, el) => {
    if (!el || !document.body.contains(el)) { _mountedPalettes.delete(el); return; }
    renderWbPaletteGrid(el, opts);
  });
}

function renderWbPaletteGrid(container, opts) {
  if (!container) return;
  _mountedPalettes.set(container, opts);
  container.innerHTML = '';
  const curHex = normalizeHex6(opts.getCurrent ? opts.getCurrent() : color, '').toLowerCase();
  const favLimit = Math.max(1, Math.min(25, Number(opts.favLimit) || 25));

  const favHdr = document.createElement('div');
  favHdr.className = 'wb-pal-hdr';
  favHdr.innerHTML = `<span>${favLimit <= 5 ? t('pal.fav5') : t('pal.fav25')}</span><span style="font-weight:400;text-transform:none;opacity:.8">${t('pal.right_edit')}</span>`;

  const favGrid = document.createElement('div');
  favGrid.className = 'wb-pal-grid5';
  for (let i = 0; i < favLimit; i++) {
    const hx = normalizeHex6(wbColorPrefs.favs[i], DEFAULT_FAV_PALETTE[i]);
    const sw = document.createElement('button');
    sw.type = 'button';
    sw.className = 'wb-pal-sw' + (curHex === hx ? ' active' : '');
    sw.style.background = hx;
    sw.title = `${hx.toUpperCase()} — Clique p/ aplicar · Botão direito p/ trocar cor favorita`;
    sw.onclick = ev => {
      ev.stopPropagation();
      pushRecentColor(hx);
      opts.onPick(hx, true);
      refreshAllVisiblePalettes();
    };
    sw.oncontextmenu = ev => {
      ev.preventDefault();
      ev.stopPropagation();
      openFavSlotPicker(i, ev);
    };
    favGrid.appendChild(sw);
  }

  if (opts.hideRecents) {
    container.append(favHdr, favGrid);
    return;
  }

  const recHdr = document.createElement('div');
  recHdr.className = 'wb-pal-hdr';
  recHdr.style.marginTop = '3px';
  recHdr.innerHTML = `<span>${t('pal.recents')}</span>`;

  const recGrid = document.createElement('div');
  recGrid.className = 'wb-pal-grid5';
  for (let i = 0; i < 5; i++) {
    const hx = wbColorPrefs.recents[i] ? normalizeHex6(wbColorPrefs.recents[i], '') : '';
    const sw = document.createElement('button');
    sw.type = 'button';
    if (hx) {
      sw.className = 'wb-pal-sw' + (curHex === hx ? ' active' : '');
      sw.style.background = hx;
      sw.title = `Recente: ${hx.toUpperCase()}`;
      sw.onclick = ev => {
        ev.stopPropagation();
        pushRecentColor(hx);
        opts.onPick(hx, true);
        refreshAllVisiblePalettes();
      };
    } else {
      sw.className = 'wb-pal-sw is-empty';
      sw.tabIndex = -1;
    }
    recGrid.appendChild(sw);
  }

  container.append(favHdr, favGrid, recHdr, recGrid);
}

function openWbSubColorPop(anchorEl, title, getVal, onPick) {
  const pop = $('wbSubColorPop');
  if (!pop || !anchorEl) return;
  pop.innerHTML = '';

  const hdr = document.createElement('div');
  hdr.style.cssText = 'display:flex;align-items:center;justify-content:space-between;font-weight:700';
  hdr.innerHTML = `<span>🎨 ${title}</span><button type="button" style="padding:1px 6px;font-size:11px">✕</button>`;
  hdr.querySelector('button').onclick = () => pop.classList.remove('open');
  pop.appendChild(hdr);

  const customRow = document.createElement('div');
  customRow.className = 'kb-color-row';
  customRow.innerHTML = '<span style="font-size:11.5px;color:#d4d4d8">Personalizada</span>';
  const cInp = document.createElement('input');
  cInp.type = 'color';
  cInp.value = normalizeHex6(getVal(), '#ffffff');
  const palMount = document.createElement('div');
  palMount.className = 'wb-pal-wrap';

  cInp.oninput = () => { onPick(cInp.value, false); };
  cInp.onchange = () => {
    pushRecentColor(cInp.value);
    onPick(cInp.value, true);
    refreshAllVisiblePalettes();
  };
  customRow.appendChild(cInp);
  pop.append(customRow, palMount);

  renderWbPaletteGrid(palMount, {
    getCurrent: getVal,
    onPick: (hx, isFinal) => {
      cInp.value = hx;
      onPick(hx, isFinal);
    }
  });

  pop.classList.add('open');
  const ar = anchorEl.getBoundingClientRect();
  const pw = pop.offsetWidth || 246, ph = pop.offsetHeight || 260;
  let left = ar.right + 8;
  if (left + pw > innerWidth - 8) left = Math.max(8, ar.left - pw - 8);
  const top = Math.max(8, Math.min(innerHeight - ph - 8, ar.top - 12));
  pop.style.left = Math.round(left) + 'px';
  pop.style.top = Math.round(top) + 'px';
}

function bindSubColorInput(inputEl, title) {
  if (!inputEl || inputEl._wbSubBound) return;
  inputEl._wbSubBound = true;
  const wrap = inputEl.closest('label') || inputEl;
  inputEl.addEventListener('click', ev => {
    ev.preventDefault();
    ev.stopPropagation();
    openWbSubColorPop(wrap, title, () => inputEl.value, (hx, isFinal) => {
      inputEl.value = hx;
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      if (isFinal) inputEl.dispatchEvent(new Event('change', { bubbles: true }));
    });
  });
}

function getAllQuickThemes() {
  return [...DEFAULT_QUICK_THEMES, ...(wbColorPrefs.quickThemes || [])];
}

function applyQuickThemeToKanban(kb, th) {
  if (!kb || !th) return;
  kb.bgColor = th.bgColor;
  kb.barColor = th.barColor;
  kb.borderColor = th.borderColor;
  const lightBg = isColorVeryLight(th.bgColor);
  const colHead = th.id === 'builtin_dark' ? '#27272f' : (th.id === 'builtin_light' ? '#e2e8f0' : th.barColor);
  const colBody = th.id === 'builtin_dark' ? '#1f1f27' : (th.id === 'builtin_light' ? '#f8fafc' : mixHexColors(th.bgColor, lightBg ? '#ffffff' : '#272732', 0.38));
  const cardBg  = th.id === 'builtin_dark' ? '#131318' : (th.id === 'builtin_light' ? '#ffffff' : (lightBg ? '#ffffff' : mixHexColors(th.bgColor, '#09090b', 0.36)));
  kb.cols.forEach(col => {
    col.headerColor = colHead;
    col.bodyColor = colBody;
    col.cards.forEach(cd => { cd.color = cardBg; });
  });
}

function applyQuickThemeToCanvasObj(o, th) {
  if (!o || o.locked || !th) return false;
  if (o.type === 'table') {
    o.bg = th.bgColor;
    o.rowColors = { ...(o.rowColors || {}), 0: th.barColor };
    o.c = th.borderColor;
    if (o.s === 0) o.s = 2;
    delete o.tc;
    return true;
  }
  if (o.type === 'checklist') {
    o.bg = th.bgColor;
    o.hc = th.barColor;
    o.c = th.borderColor;
    if (o.s === 0) o.s = 1.8;
    delete o.tc;
    if (!o.addBtnManual) o.addBtnMode = isColorVeryLight(th.bgColor) ? 'white' : 'black';
    return true;
  }
  return false;
}

function extractQuickThemeFromCanvasObj(o) {
  if (!o) return { bgColor: '#18181b', barColor: '#24242c', borderColor: '#d4d4d8' };
  if (o.type === 'table') {
    const bg = normalizeHex6(o.bg || '#141419');
    const bar = normalizeHex6((o.rowColors && o.rowColors[0]) || mixHexColors(bg, isColorVeryLight(bg) ? '#000000' : '#ffffff', 0.08));
    let brd = normalizeHex6(o.c || '#38bdf8');
    if (brd === bg) brd = isColorVeryLight(bg) ? '#475569' : '#d4d4d8';
    return { bgColor: bg, barColor: bar, borderColor: brd };
  }
  if (o.type === 'checklist') {
    const bg = normalizeHex6(o.bg || '#181820');
    const bar = normalizeHex6(o.hc || mixHexColors(bg, isColorVeryLight(bg) ? '#000000' : '#ffffff', 0.08));
    let brd = normalizeHex6(o.c || '#38bdf8');
    if (brd === bg) brd = isColorVeryLight(bg) ? '#475569' : '#d4d4d8';
    return { bgColor: bg, barColor: bar, borderColor: brd };
  }
  return { bgColor: '#18181b', barColor: '#24242c', borderColor: '#d4d4d8' };
}

function renderQuickThemesBar(container, opts) {
  if (!container) return;
  container.innerHTML = '';
  const lbl = document.createElement('div');
  lbl.className = 'kb-sec-lbl';
  lbl.style.marginBottom = '2px';
  lbl.textContent = 'Temas Rápidos';

  const row = document.createElement('div');
  row.className = 'wb-qthemes-row';

  getAllQuickThemes().forEach(th => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wb-qt-btn';
    const txtCol = isColorVeryLight(th.bgColor) ? '#0f172a' : '#f4f4f5';
    b.style.background = th.bgColor;
    b.style.color = txtCol;
    b.style.border = `1.5px solid ${th.borderColor}`;
    b.title = th.builtin
      ? `Aplicar tema "${th.name}"`
      : `Aplicar "${th.name}" (clique direito ou × para remover)`;
    const sp = document.createElement('span');
    sp.textContent = th.name;
    b.appendChild(sp);

    if (!th.builtin) {
      const del = document.createElement('span');
      del.className = 'wb-qt-del';
      del.textContent = '×';
      del.title = 'Excluir tema rápido';
      del.onclick = async ev => {
        ev.stopPropagation();
        if (!(await wbConfirm(`Remover o tema rápido "${th.name}"?`, { confirmText: 'Remover', cancelText: 'Cancelar', danger: true }))) return;
        wbColorPrefs.quickThemes = wbColorPrefs.quickThemes.filter(x => x.id !== th.id);
        saveWbColorPrefs();
        if (opts.onRefresh) opts.onRefresh();
      };
      b.appendChild(del);
      b.oncontextmenu = async ev => {
        ev.preventDefault();
        ev.stopPropagation();
        del.click();
      };
    }

    b.onclick = ev => {
      ev.stopPropagation();
      opts.onApply(th);
    };
    row.appendChild(b);
  });

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'wb-qt-add';
  addBtn.textContent = '+ Add';
  addBtn.title = 'Salvar cores atuais (Fundo, Barra Superior e Borda) como novo Tema Rápido';
  addBtn.onclick = async ev => {
    ev.stopPropagation();
    const cur = opts.getCurrentTheme ? opts.getCurrentTheme() : { bgColor: '#18181b', barColor: '#24242c', borderColor: '#d4d4d8' };
    const defName = 'Tema ' + ((wbColorPrefs.quickThemes?.length || 0) + 1);
    const nv = await wbPrompt('Nome do novo Tema Rápido (salva Fundo + Barra Superior + Borda atuais):', defName, { confirmText: 'Salvar Tema', cancelText: 'Cancelar' });
    if (!nv || !nv.trim()) return;
    let brd = normalizeHex6(cur.borderColor, '#d4d4d8');
    const bg = normalizeHex6(cur.bgColor, '#18181b');
    if (brd === bg) brd = isColorVeryLight(bg) ? '#475569' : '#d4d4d8';
    wbColorPrefs.quickThemes.push({
      id: 'qt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      name: nv.trim().slice(0, 28),
      bgColor: bg,
      barColor: normalizeHex6(cur.barColor, '#24242c'),
      borderColor: brd
    });
    saveWbColorPrefs();
    showKbToast(`Tema rápido "${nv.trim()}" adicionado!`);
    if (opts.onRefresh) opts.onRefresh();
  };
  row.appendChild(addBtn);

  container.append(lbl, row);
}

function setDualColorTarget(tgt) {
  styleColorTarget = tgt;
  $('targetFillBtn')?.classList.toggle('on', tgt === 'fill');
  $('targetBorderBtn')?.classList.toggle('on', tgt === 'border');
  $('ctxTargetFillBtn')?.classList.toggle('on', tgt === 'fill');
  $('ctxTargetBorderBtn')?.classList.toggle('on', tgt === 'border');
  updateContextBar();
  renderColorButtons();
}
$('targetFillBtn').onclick = () => setDualColorTarget('fill');
$('targetBorderBtn').onclick = () => setDualColorTarget('border');
if ($('ctxTargetFillBtn')) $('ctxTargetFillBtn').onclick = () => setDualColorTarget('fill');
if ($('ctxTargetBorderBtn')) $('ctxTargetBorderBtn').onclick = () => setDualColorTarget('border');

function setChecklistColorTarget(tgt) {
  checklistColorTarget = tgt;
  document.querySelectorAll('[data-cltarget]').forEach(b => b.classList.toggle('on', b.dataset.cltarget === tgt));
  updateContextBar();
  renderColorButtons();
  draw();
}
document.querySelectorAll('[data-cltarget]').forEach(b => {
  b.onclick = () => setChecklistColorTarget(b.dataset.cltarget);
});
document.querySelectorAll('[data-cltasksub]').forEach(b => {
  b.onclick = () => {
    checklistTaskSubTarget = b.dataset.cltasksub;
    document.querySelectorAll('[data-cltasksub]').forEach(x => x.classList.toggle('on', x.dataset.cltasksub === checklistTaskSubTarget));
    updateContextBar();
    renderColorButtons();
  };
});
if ($('ctxChecklistTaskSel')) {
  $('ctxChecklistTaskSel').onchange = e => {
    checklistTaskSelection = e.target.value;
    const one = sel.size === 1 ? get([...sel][0]) : null;
    if (one && one.type === 'checklist' && checklistTaskSelection !== 'all') {
      activeChecklistItem = { id: one.id, idx: Math.max(0, parseInt(checklistTaskSelection, 10) || 0) };
    }
    updateContextBar();
    renderColorButtons();
    draw();
  };
}
if ($('ctxClearChecklistTaskCol')) {
  $('ctxClearChecklistTaskCol').onclick = () => {
    let changed = false;
    sel.forEach(id => {
      const o = get(id);
      if (!o || o.locked || o.type !== 'checklist' || !Array.isArray(o.items)) return;
      if (checklistTaskSelection === 'all') {
        o.items.forEach(it => {
          if (it.bg || it.tc) { delete it.bg; delete it.tc; changed = true; }
        });
      } else {
        const idx = Math.max(0, Math.min(o.items.length - 1, parseInt(checklistTaskSelection, 10) || 0));
        const it = o.items[idx];
        if (it && (it.bg || it.tc)) { delete it.bg; delete it.tc; changed = true; }
      }
    });
    if (changed) { commit(); updateContextBar(); draw(); }
  };
}
function setChecklistAddBtnColorMode(mode) {
  const m = mode === 'white' ? 'white' : 'black';
  let changed = false;
  sel.forEach(id => {
    const o = get(id);
    if (o && !o.locked && o.type === 'checklist') {
      o.addBtnMode = m;
      o.addBtnManual = true;
      changed = true;
    }
  });
  if (changed) { commit(); updateContextBar(); draw(); }
}
if ($('clAddBlackBtn')) $('clAddBlackBtn').onclick = () => setChecklistAddBtnColorMode('black');
if ($('clAddWhiteBtn')) $('clAddWhiteBtn').onclick = () => setChecklistAddBtnColorMode('white');

function setTableColorScope(sc) {
  tableColorScope = sc;
  document.querySelectorAll('[data-tscope]').forEach(b => b.classList.toggle('on', b.dataset.tscope === sc));
  updateContextBar();
  draw();
}
document.querySelectorAll('[data-tscope]').forEach(b => {
  b.onclick = () => setTableColorScope(b.dataset.tscope);
});

$('ctxClearCellColor').onclick = () => {
  let changed = false;
  sel.forEach(id => {
    const o = get(id);
    if (!o || o.locked || o.type !== 'table') return;
    const rc = getActiveCellForTable(o);
    if (tableColorScope === 'cell' && o.cellColors) {
      delete o.cellColors[rc.r + ',' + rc.c];
      changed = true;
    } else if (tableColorScope === 'row') {
      if (o.rowColors) delete o.rowColors[rc.r];
      if (o.cellColors) { for (let ci = 0; ci < o.cols; ci++) delete o.cellColors[rc.r + ',' + ci]; }
      changed = true;
    } else if (tableColorScope === 'col') {
      if (o.colColors) delete o.colColors[rc.c];
      if (o.cellColors) { for (let ri = 0; ri < o.rows; ri++) delete o.cellColors[ri + ',' + rc.c]; }
      changed = true;
    } else if (tableColorScope === 'table') {
      delete o.cellColors; delete o.rowColors; delete o.colColors;
      changed = true;
    }
  });
  if (changed) { commit(); draw(); }
};

$('collapseBtn').onclick = e => {
  e.stopPropagation();
  closePopovers();
  $('rightDock').classList.toggle('collapsed');
  updateCollapseGlyph();
};

function updateBgButtons() {
  document.querySelectorAll('[data-bg]').forEach(b => b.classList.toggle('on', b.dataset.bg === bgMode));
}
document.querySelectorAll('[data-bg]').forEach(b => b.onclick = () => {
  bgMode = b.dataset.bg;
  updateBgButtons();
  syncCurrentBoard();
  persist();
  scheduleFileAutoSave();
  draw();
});

function renderBgColorUI() {
  const grid = $('bgColsGrid');
  if (!grid) return;
  const cur = normalizeHex6(bgColor || '#000000', '#000000');
  renderWbPaletteGrid(grid, {
    favLimit: 5,
    hideRecents: true,
    getCurrent: () => bgColor || '#000000',
    onPick: (c, isFinal) => setBoardBgColor(c, isFinal)
  });
  $('bgColorPicker').value = cur;
  $('bgPickerPreview').style.background = cur;
}

function setBoardBgColor(c, shouldSave = true) {
  bgColor = c || '#000000';
  document.body.style.background = bgColor;
  cv.style.background = bgColor;
  syncCurrentBoard();
  if (shouldSave) pushRecentColor(bgColor);
  renderBgColorUI();
  if (shouldSave) {
    persist();
    scheduleFileAutoSave();
  }
  draw();
}
$('bgColorPicker').addEventListener('input', e => setBoardBgColor(e.target.value, false));
$('bgColorPicker').addEventListener('change', e => setBoardBgColor(e.target.value, true));

function getActiveCellForTable(o) {
  ensureTableMetrics(o);
  if (activeTableCell && activeTableCell.id === o.id) {
    return {
      r: Math.max(0, Math.min(o.rows - 1, activeTableCell.r)),
      c: Math.max(0, Math.min(o.cols - 1, activeTableCell.c))
    };
  }
  return { r: 0, c: 0 };
}

function getEffectiveCellBg(o, r, c) {
  const ck = r + ',' + c;
  if (o.cellColors && o.cellColors[ck]) return o.cellColors[ck];
  if (o.rowColors && o.rowColors[r]) return o.rowColors[r];
  if (o.colColors && o.colColors[c]) return o.colColors[c];
  return o.bg || '#141419';
}

function applyTableScopedColor(o, c) {
  const rc = getActiveCellForTable(o);
  if (tableColorScope === 'cell') {
    o.cellColors = o.cellColors || {};
    o.cellColors[rc.r + ',' + rc.c] = c;
  } else if (tableColorScope === 'row') {
    o.rowColors = o.rowColors || {};
    o.rowColors[rc.r] = c;
    if (o.cellColors) { for (let ci = 0; ci < o.cols; ci++) delete o.cellColors[rc.r + ',' + ci]; }
  } else if (tableColorScope === 'col') {
    o.colColors = o.colColors || {};
    o.colColors[rc.c] = c;
    if (o.cellColors) { for (let ri = 0; ri < o.rows; ri++) delete o.cellColors[ri + ',' + rc.c]; }
  } else {
    o.bg = c;
  }
}

