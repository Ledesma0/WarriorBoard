// ---------- Ordenação Inteligente (Alfabética & Numérica), Calculadora e Cálculos da Tabela ----------
const ptCollator = new Intl.Collator('pt-BR', { usage: 'sort', sensitivity: 'base', numeric: true });

function parseFormattedNumToken(tok) {
  if (!tok) return NaN;
  let s = tok;
  if (s.includes(',') && s.includes('.')) {
    // Último separador define o decimal: "1.250,50" (PT) vs "1,250.50" (EN)
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (/^[+-]?[1-9]\d{0,2}(?:\.\d{3})+$/.test(s)) {
    // Milhar inteiro PT-BR sem casas decimais (ex: "2.950", "-1.450", "1.250.000")
    s = s.replace(/\./g, '');
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  }
  return parseFloat(s);
}

function parseListLineForSort(raw) {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { empty: true, raw };
  const rest = trimmed.replace(/^(?:[-*•]\s*)?(?:\[(?: |x|X)\]\s*)?/, '').trim();
  const m = rest.match(/^([+-]?(?:\d{1,3}(?:\.\d{3})+,\d+|\d{1,3}(?:,\d{3})+\.\d+|[1-9]\d{0,2}(?:\.\d{3})+(?![.,\d])|\d+(?:[.,]\d+)?))(?:\s*(?:[×xX*]|un\.?|pçs?\.?))?(?:\s+|$)(.*)$/u);
  let hasNum = false, num = NaN, alpha = rest;
  if (m) {
    num = parseFormattedNumToken(m[1]);
    hasNum = isFinite(num);
    alpha = (m[2] || '').trim() || rest;
  }
  alpha = alpha.replace(/^[-–—:]+\s*/, '').trim() || rest;
  return { empty: false, raw, hasNum, num, alpha };
}

function compareParsedSortItems(a, b, mode) {
  if (a.empty && b.empty) return 0;
  if (a.empty) return 1;
  if (b.empty) return -1;
  if (mode === 'az' || mode === 'za') {
    const dir = mode === 'az' ? 1 : -1;
    const c = ptCollator.compare(a.alpha, b.alpha) * dir;
    if (c !== 0) return c;
    if (a.hasNum && b.hasNum && a.num !== b.num) return (a.num - b.num) * dir;
    return ptCollator.compare(a.raw, b.raw) * dir;
  }
  // Numérica ('19' crescente | '91' decrescente): linhas com número vêm primeiro
  if (a.hasNum !== b.hasNum) return a.hasNum ? -1 : 1;
  if (a.hasNum && b.hasNum && a.num !== b.num) {
    return mode === '19' ? (a.num - b.num) : (b.num - a.num);
  }
  return ptCollator.compare(a.alpha, b.alpha);
}

function sortMultilineRich(text, runs, mode) {
  const str = String(text || '');
  const rawLines = str.split('\n');
  if (rawLines.length <= 1) return { text: str, runs };
  const norm = normalizeRuns(runs, str.length);
  let offset = 0;
  const parsed = rawLines.map(l => {
    const s0 = offset, e0 = offset + l.length;
    offset = e0 + 1;
    const subRuns = [];
    if (norm) {
      for (const r of norm) {
        if (r.e <= s0 || r.s >= e0) continue;
        const a = Math.max(s0, r.s) - s0, b = Math.min(e0, r.e) - s0;
        if (b > a) subRuns.push({ ...r, s: a, e: b });
      }
    }
    return { ...parseListLineForSort(l), subRuns };
  });
  parsed.sort((a, b) => compareParsedSortItems(a, b, mode));
  while (parsed.length > 1 && parsed[parsed.length - 1].empty) parsed.pop();
  let curPos = 0;
  const mergedRuns = [];
  const outLines = parsed.map(item => {
    for (const sr of item.subRuns) {
      mergedRuns.push({ ...sr, s: sr.s + curPos, e: sr.e + curPos });
    }
    curPos += item.raw.length + 1;
    return item.raw;
  });
  const outText = outLines.join('\n');
  return { text: outText, runs: normalizeRuns(mergedRuns, outText.length) };
}

function sortSelectedItems(mode) {
  let changed = false;
  sel.forEach(id => {
    const o = get(id);
    if (!o || o.locked) return;
    if (o.type === 'checklist' && Array.isArray(o.items) && o.items.length > 1) {
      const wrapped = o.items.map(it => ({ it, p: parseListLineForSort(it.t || '') }));
      wrapped.sort((a, b) => compareParsedSortItems(a.p, b.p, mode));
      o.items = wrapped.map(w => w.it);
      fitChecklist(o);
      changed = true;
    } else if (o.type === 'table' && o.rows > 2) {
      ensureTableMetrics(o);
      const col = getActiveCellForTable(o).c;
      const calcTargetRows = new Set((o.calcRules || []).filter(r => r.targetMode !== 'panel').map(r => r.tr));
      const bodyIdxs = [];
      for (let r = 1; r < o.rows; r++) {
        if (!calcTargetRows.has(r)) bodyIdxs.push(r);
      }
      if (bodyIdxs.length > 1) {
        const rowsCopy = bodyIdxs.map(r => ({
          cells: [...o.cells[r]],
          rowCol: o.rowColors ? o.rowColors[r] : undefined,
          rowTxtCol: o.rowTextColors ? o.rowTextColors[r] : undefined,
          rowAlign: o.rowAligns ? o.rowAligns[r] : undefined,
          cellCols: o.cellColors ? Object.fromEntries(Array.from({ length: o.cols }, (_, ci) => [ci, o.cellColors[r + ',' + ci]]).filter(([, v]) => v)) : {},
          cellTxtCols: o.cellTextColors ? Object.fromEntries(Array.from({ length: o.cols }, (_, ci) => [ci, o.cellTextColors[r + ',' + ci]]).filter(([, v]) => v)) : {},
          cellAls: o.cellAligns ? Object.fromEntries(Array.from({ length: o.cols }, (_, ci) => [ci, o.cellAligns[r + ',' + ci]]).filter(([, v]) => v)) : {},
          cellRns: o.cellRuns ? Object.fromEntries(Array.from({ length: o.cols }, (_, ci) => [ci, o.cellRuns[r + ',' + ci]]).filter(([, v]) => v)) : {},
          p: parseListLineForSort(o.cells[r][col] || '')
        }));
        rowsCopy.sort((a, b) => compareParsedSortItems(a.p, b.p, mode));
        bodyIdxs.forEach((r, idx) => {
          const item = rowsCopy[idx];
          o.cells[r] = item.cells;
          if (o.rowColors) {
            if (item.rowCol) o.rowColors[r] = item.rowCol; else delete o.rowColors[r];
          }
          if (o.rowTextColors) {
            if (item.rowTxtCol) o.rowTextColors[r] = item.rowTxtCol; else delete o.rowTextColors[r];
          }
          if (o.rowAligns) {
            if (item.rowAlign) o.rowAligns[r] = item.rowAlign; else delete o.rowAligns[r];
          }
          if (o.cellColors) {
            for (let ci = 0; ci < o.cols; ci++) {
              if (item.cellCols[ci]) o.cellColors[r + ',' + ci] = item.cellCols[ci];
              else delete o.cellColors[r + ',' + ci];
            }
          }
          if (o.cellTextColors) {
            for (let ci = 0; ci < o.cols; ci++) {
              if (item.cellTxtCols[ci]) o.cellTextColors[r + ',' + ci] = item.cellTxtCols[ci];
              else delete o.cellTextColors[r + ',' + ci];
            }
          }
          if (o.cellAligns) {
            for (let ci = 0; ci < o.cols; ci++) {
              if (item.cellAls[ci]) o.cellAligns[r + ',' + ci] = item.cellAls[ci];
              else delete o.cellAligns[r + ',' + ci];
            }
          }
          if (o.cellRuns) {
            for (let ci = 0; ci < o.cols; ci++) {
              if (item.cellRns[ci]) o.cellRuns[r + ',' + ci] = item.cellRns[ci];
              else delete o.cellRuns[r + ',' + ci];
            }
          }
        });
        recalcTableRules(o);
        fitTableToText(o);
        changed = true;
      }
    } else if ((['note','text'].includes(o.type) || isShape(o)) && o.t && o.t.includes('\n')) {
      const sorted = sortMultilineRich(o.t, o.runs, mode);
      if (sorted.text !== o.t) {
        o.t = sorted.text;
        if (sorted.runs) o.runs = sorted.runs; else delete o.runs;
        if (o.type === 'text') fitText(o);
        if (o.type === 'note') fitNote(o);
        changed = true;
      }
    }
  });
  if (changed) { commit(); draw(); }
}

// ---------- Motor da Calculadora Segura ----------
function evalMathExpression(rawExpr) {
  if (!rawExpr || !rawExpr.trim()) return null;
  let s = rawExpr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/,/g, '.')
    .replace(/\s+/g, '');

  // Multiplicação implícita: 2(3) -> 2*(3), (2)(3) -> (2)*(3), )2 -> )*2
  s = s.replace(/(\d|\))(?=\()/g, '$1*').replace(/\)(?=\d)/g, ')*');

  // Porcentagem contextual: A + B% -> A + (A*B/100), A - B% -> A - (A*B/100), demais B% -> (B/100)
  // Tokenizador seguro (apenas números, +, -, *, /, %, (, ))
  if (!/^[0-9.+\-*/%()]+$/.test(s)) return null;

  const tokens = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let numStr = '';
      while (i < s.length && ((s[i] >= '0' && s[i] <= '9') || s[i] === '.')) numStr += s[i++];
      if ((numStr.match(/\./g) || []).length > 1) return null;
      const val = parseFloat(numStr);
      if (!isFinite(val)) return null;
      tokens.push({ type: 'num', val });
    } else if ('+-*/%()'.includes(ch)) {
      tokens.push({ type: 'op', op: ch });
      i++;
    } else return null;
  }
  if (!tokens.length) return null;

  // Parser recursivo descendente com suporte a unário +/- e % contextual
  let pos = 0;
  function parseExpr() {
    let left = parseTerm();
    if (left === null) return null;
    while (pos < tokens.length && (tokens[pos].op === '+' || tokens[pos].op === '-')) {
      const op = tokens[pos++].op;
      const rStart = pos;
      let right = parseTerm();
      if (right === null) return null;
      // Verifica se o termo direito era diretamente seguido de % (ex: 200 + 10%)
      if (tokens[pos - 1] && tokens[pos - 1]._wasPct && pos - rStart === 2) {
        right = left * right;
      }
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }
  function parseTerm() {
    let left = parseFactor();
    if (left === null) return null;
    while (pos < tokens.length && (tokens[pos].op === '*' || tokens[pos].op === '/')) {
      const op = tokens[pos++].op;
      const right = parseFactor();
      if (right === null) return null;
      if (op === '/' && right === 0) return Infinity;
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }
  function parseFactor() {
    if (pos >= tokens.length) return null;
    if (tokens[pos].op === '+') { pos++; return parseFactor(); }
    if (tokens[pos].op === '-') { pos++; const v = parseFactor(); return v === null ? null : -v; }
    let val = null;
    if (tokens[pos].type === 'num') {
      val = tokens[pos++].val;
    } else if (tokens[pos].op === '(') {
      pos++;
      val = parseExpr();
      if (val === null) return null;
      if (pos < tokens.length && tokens[pos].op === ')') pos++;
      // Permite prévia mesmo com parênteses ainda abertos no fim
    } else return null;

    while (pos < tokens.length && tokens[pos].op === '%') {
      tokens[pos]._wasPct = true;
      pos++;
      val = val / 100;
    }
    return val;
  }

  const res = parseExpr();
  if (pos !== tokens.length || res === null || Number.isNaN(res)) return null;
  return res;
}

function formatCalcNumber(n) {
  if (!isFinite(n)) return 'Erro (÷0)';
  const rounded = Math.round((n + Number.EPSILON) * 1e8) / 1e8;
  const parts = String(rounded).split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return parts.length > 1 ? parts[0] + ',' + parts[1] : parts[0];
}

function formatPlainCalcInput(n) {
  if (!isFinite(n)) return '';
  const rounded = Math.round((n + Number.EPSILON) * 1e8) / 1e8;
  return String(rounded).replace('.', ',');
}

const WB_RESIZE_TITLES = {
  nw: 'Ajustar tamanho (Shift: proporcional)',
  ne: 'Ajustar tamanho (Shift: proporcional)',
  se: 'Ajustar tamanho (Shift: proporcional)',
  sw: 'Ajustar tamanho (Shift: proporcional)',
  n: 'Ajustar altura (topo)',
  s: 'Ajustar altura (base)',
  e: 'Ajustar largura (direita)',
  w: 'Ajustar largura (esquerda)'
};

function attachWbResizeHandles(el, opts) {
  if (!el || !opts) return;
  el.classList.add('wb-resizable');
  Array.from(el.children).forEach(ch => {
    if (ch.classList && (ch.classList.contains('wb-redge') || ch.classList.contains('wb-rhandle'))) ch.remove();
  });

  const bindDir = (node, dir) => {
    node.dataset.wbDir = dir;
    node.title = WB_RESIZE_TITLES[dir] || 'Ajustar tamanho';
    node.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      if (opts.isLocked && opts.isLocked()) return;
      e.stopPropagation();
      e.preventDefault();
      if (opts.onStart) opts.onStart(dir);
      const sx = e.clientX, sy = e.clientY;
      const b0 = opts.getBox();
      const isCorner = dir.length === 2;
      let changed = false;

      const onMove = mv => {
        const scale = (opts.getScale ? opts.getScale() : 1) || 1;
        const dx = (mv.clientX - sx) / scale;
        const dy = (mv.clientY - sy) / scale;
        const minW = opts.minW ?? 36, minH = opts.minH ?? 32;
        const maxW = opts.maxW ?? Infinity, maxH = opts.maxH ?? Infinity;
        let nx = b0.x, ny = b0.y, nw = b0.w, nh = b0.h;

        if (isCorner && mv.shiftKey) {
          const rawW = dir.includes('w') ? (b0.w - dx) : (b0.w + dx);
          const rawH = dir.includes('n') ? (b0.h - dy) : (b0.h + dy);
          const minS = Math.max(minW / Math.max(1, b0.w), minH / Math.max(1, b0.h));
          const maxS = Math.min(maxW / Math.max(1, b0.w), maxH / Math.max(1, b0.h));
          const proj = (rawW * b0.w + rawH * b0.h) / Math.max(1, b0.w * b0.w + b0.h * b0.h);
          const s = Math.max(minS, Math.min(maxS, proj));
          nw = b0.w * s;
          nh = b0.h * s;
          nx = dir.includes('w') ? (b0.x + b0.w - nw) : b0.x;
          ny = dir.includes('n') ? (b0.y + b0.h - nh) : b0.y;
        } else {
          if (dir.includes('e')) nw = Math.max(minW, Math.min(maxW, b0.w + dx));
          if (dir.includes('w')) {
            nw = Math.max(minW, Math.min(maxW, b0.w - dx));
            nx = b0.x + (b0.w - nw);
          }
          if (dir.includes('s')) nh = Math.max(minH, Math.min(maxH, b0.h + dy));
          if (dir.includes('n')) {
            nh = Math.max(minH, Math.min(maxH, b0.h - dy));
            ny = b0.y + (b0.h - nh);
          }
        }

        if (opts.round) {
          nw = Math.max(minW, Math.min(maxW, Math.round(nw)));
          nh = Math.max(minH, Math.min(maxH, Math.round(nh)));
          nx = dir.includes('w') ? Math.round(b0.x + b0.w - nw) : Math.round(nx);
          ny = dir.includes('n') ? Math.round(b0.y + b0.h - nh) : Math.round(ny);
        }

        if (nx !== b0.x || ny !== b0.y || nw !== b0.w || nh !== b0.h) changed = true;
        opts.setBox({ x: nx, y: ny, w: nw, h: nh });
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        if (opts.onEnd) opts.onEnd(changed);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });
    el.appendChild(node);
  };

  ['n', 'e', 's', 'w'].forEach(dir => {
    const edge = document.createElement('div');
    edge.className = 'wb-redge';
    bindDir(edge, dir);
  });
  ['nw', 'ne', 'se', 'sw', 'n', 'e', 's', 'w'].forEach(dir => {
    const h = document.createElement('div');
    h.className = 'wb-rhandle';
    bindDir(h, dir);
  });
}

function getCalcObj() {
  return objs.find(o => o.type === 'calc') || null;
}

function createCalcObj(wx, wy) {
  const w = Math.max(214, Math.min(560, calcState.w || 276));
  const h = Math.max(296, Math.min(720, calcState.h || 386));
  return {
    id: ++uid,
    type: 'calc',
    x: Math.round(wx),
    y: Math.round(wy),
    w,
    h,
    locked: !!calcState.locked,
    calcClosed: false,
    bgCol: calcState.bgCol || '#181820',
    btnCol: calcState.btnCol || '#272734',
    numCol: calcState.numCol || '#f4f4f5'
  };
}

function syncCalcTransform() {
  const win = $('calcWindow');
  if (!win) return;
  const co = getCalcObj();
  const isOpen = !!(co && !co.calcClosed);
  calcState.open = isOpen;
  win.classList.toggle('open', isOpen);
  if ($('calcToggleBtn')) $('calcToggleBtn').classList.toggle('on', isOpen);
  if (!isOpen) return;
  const sx = co.x * cam.z + cam.x;
  const sy = co.y * cam.z + cam.y;
  const invZ = (1 / Math.max(0.08, cam.z)).toFixed(4);
  win.style.transform = `translate3d(${sx}px, ${sy}px, 0) scale(${cam.z})`;
  win.style.setProperty('--wb-inv-z', invZ);
}

function setCalcFocus(f) {
  const co = getCalcObj();
  calcState.focused = !!(f && co && !co.calcClosed);
  const win = $('calcWindow');
  const active = !!(calcState.focused && co && !co.calcClosed);
  const isLocked = !!(co ? co.locked : calcState.locked);
  win.classList.toggle('focused', active);
  win.classList.toggle('wb-selected', active);
  win.classList.toggle('wb-locked', isLocked);
  if (!active) win.style.cursor = '';
  else {
    if (typeof setKanbanFocus === 'function') setKanbanFocus(0);
    if (sel.size > 0) {
      sel = new Set();
      updateContextBar();
      draw();
    }
  }
}

function applyCalcVisuals() {
  const win = $('calcWindow');
  if (!win) return;
  const co = getCalcObj();
  const isOpen = !!(co && !co.calcClosed);
  calcState.open = isOpen;
  if (co) {
    co.w = Math.max(214, Math.min(560, co.w || 276));
    co.h = Math.max(296, Math.min(720, co.h || 386));
    calcState.w = co.w;
    calcState.h = co.h;
    calcState.locked = !!co.locked;
    calcState.bgCol = co.bgCol || '#181820';
    calcState.btnCol = co.btnCol || '#272734';
    calcState.numCol = co.numCol || '#f4f4f5';
  }
  const w = Math.max(214, Math.min(560, (co ? co.w : calcState.w) || 276));
  const h = Math.max(296, Math.min(720, (co ? co.h : calcState.h) || 386));
  const isLocked = !!(co ? co.locked : calcState.locked);
  if (!isOpen) calcState.focused = false;
  const calcActive = !!(calcState.focused && isOpen);

  win.classList.toggle('open', isOpen);
  win.classList.toggle('focused', calcActive);
  win.classList.toggle('wb-selected', calcActive);
  win.classList.toggle('locked', isLocked);
  win.classList.toggle('wb-locked', isLocked);
  if ($('calcToggleBtn')) $('calcToggleBtn').classList.toggle('on', isOpen);
  if ($('calcLockBtn')) {
    $('calcLockBtn').textContent = isLocked ? '🔒 Calculadora travada (destravar)' : '🔓 Travar posição e tamanho';
    $('calcLockBtn').classList.toggle('on', isLocked);
  }

  win.style.width = w + 'px';
  win.style.height = h + 'px';

  const scale = Math.max(0.76, Math.min(1.65, Math.min(w / 276, h / 386)));
  win.style.setProperty('--calc-scale', scale.toFixed(3));
  win.style.setProperty('--calc-bg', calcState.bgCol || '#181820');
  win.style.setProperty('--calc-btn', calcState.btnCol || '#272734');
  win.style.setProperty('--calc-num', calcState.numCol || '#f4f4f5');
  $('calcBgColInp').value = calcState.bgCol || '#181820';
  $('calcBtnColInp').value = calcState.btnCol || '#272734';
  $('calcNumColInp').value = calcState.numCol || '#f4f4f5';
  syncCalcTransform();
}

function updateCalcDisplay() {
  const dispExpr = (calcState.expr || '')
    .replace(/\*/g, ' × ')
    .replace(/\//g, ' ÷ ')
    .replace(/\+/g, ' + ')
    .replace(/-/g, ' − ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!calcState.expr) {
    $('calcExpr').textContent = '';
    $('calcVal').textContent = '0';
    return;
  }
  const hasOp = /[+\-*/%()]/.test(calcState.expr.replace(/^-/, ''));
  const preview = evalMathExpression(calcState.expr);
  if (calcState.justEval) {
    $('calcVal').textContent = dispExpr;
  } else {
    $('calcExpr').textContent = (hasOp && preview !== null) ? ('= ' + formatCalcNumber(preview)) : '';
    $('calcVal').textContent = dispExpr;
  }
}

function handleCalcInput(key) {
  setCalcFocus(true);
  if (key === 'C') {
    calcState.expr = '';
    calcState.justEval = false;
    $('calcExpr').textContent = '';
    updateCalcDisplay();
    return;
  }
  if (key === 'BACK') {
    if (calcState.justEval) calcState.justEval = false;
    calcState.expr = (calcState.expr || '').slice(0, -1);
    updateCalcDisplay();
    return;
  }
  if (key === '=') {
    if (!calcState.expr) return;
    const val = evalMathExpression(calcState.expr);
    if (val === null) {
      $('calcExpr').textContent = 'Expressão incompleta';
      return;
    }
    const prettyExpr = calcState.expr.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−');
    $('calcExpr').textContent = prettyExpr + ' =';
    if (!isFinite(val)) {
      $('calcVal').textContent = 'Erro (÷0)';
      calcState.expr = '';
      calcState.justEval = false;
      return;
    }
    calcState.expr = formatPlainCalcInput(val);
    calcState.justEval = true;
    $('calcVal').textContent = formatCalcNumber(val);
    return;
  }

  const isDigit = /^[0-9]$/.test(key);
  const isOp = ['+','-','*','/'].includes(key);

  if (calcState.justEval) {
    if (isDigit || key === '(' || key === ',') calcState.expr = '';
    calcState.justEval = false;
  }

  if (key === ',' || key === '.') {
    const seg = (calcState.expr.split(/[+\-*/%()]/).pop() || '');
    if (seg.includes(',')) return;
    calcState.expr += seg === '' ? '0,' : ',';
  } else if (isOp) {
    if (!calcState.expr && key !== '-') return;
    if (/[+\-*/]$/.test(calcState.expr)) {
      calcState.expr = calcState.expr.slice(0, -1) + key;
    } else {
      calcState.expr += key;
    }
  } else {
    calcState.expr += key;
  }
  updateCalcDisplay();
}

function toggleCalculator(force = null) {
  let co = getCalcObj();
  const currentlyOpen = !!(co && !co.calcClosed);
  const wantOpen = force !== null ? !!force : !currentlyOpen;
  if (wantOpen) {
    const w = Math.max(214, Math.min(560, (co ? co.w : calcState.w) || 276));
    const h = Math.max(296, Math.min(720, (co ? co.h : calcState.h) || 386));
    if (!co) {
      const c = midWorld();
      co = createCalcObj(c.x - w / 2, c.y - h / 2);
      objs.push(co);
    } else {
      co.calcClosed = false;
      const sx = co.x * cam.z + cam.x, sy = co.y * cam.z + cam.y;
      const sw = w * cam.z, sh = h * cam.z;
      const hasLinkedArrow = objs.some(a => a.type === 'arrow' && (a.a.id === co.id || a.b.id === co.id));
      if (!hasLinkedArrow && (sx + sw < 40 || sx > innerWidth - 40 || sy + sh < 40 || sy > innerHeight - 40)) {
        const c = midWorld();
        co.x = Math.round(c.x - w / 2);
        co.y = Math.round(c.y - h / 2);
      }
    }
    calcState.open = true;
    calcState.focused = true;
  } else {
    if (co) co.calcClosed = true;
    calcState.open = false;
    calcState.focused = false;
  }
  applyCalcVisuals();
  updateCalcDisplay();
  commit();
  draw();
}

$('calcWindow').addEventListener('pointerdown', e => {
  if (e.button === 1) {
    e.preventDefault();
    e.stopPropagation();
    const sx = e.clientX, sy = e.clientY, cx = cam.x, cy = cam.y;
    const onMove = mv => { cam.x = cx + (mv.clientX - sx); cam.y = cy + (mv.clientY - sy); draw(); };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      syncCurrentBoard(); persist(); scheduleFileAutoSave();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return;
  }
  e.stopPropagation();
  setCalcFocus(true);
});
$('calcWindow').addEventListener('wheel', e => {
  e.preventDefault();
  e.stopPropagation();
  if (editing) finishEdit();
  const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
  const nz = Math.min(8, Math.max(0.08, cam.z * f));
  cam.x = e.clientX - (e.clientX - cam.x) * nz / cam.z;
  cam.y = e.clientY - (e.clientY - cam.y) * nz / cam.z;
  cam.z = nz;
  syncCurrentBoard(); persist(); draw();
}, { passive: false });
document.addEventListener('pointerdown', e => {
  if (calcState.focused && !e.target.closest('#calcWindow, #calcToggleBtn')) {
    setCalcFocus(false);
  }
}, true);
document.querySelectorAll('[data-ckey]').forEach(btn => {
  btn.onclick = () => handleCalcInput(btn.dataset.ckey);
});
$('calcCloseBtn').onclick = () => toggleCalculator(false);
$('calcGearBtn').onclick = () => {
  const open = $('calcSettingsBar').classList.toggle('open');
  $('calcGearBtn').classList.toggle('on', open);
};
$('calcLockBtn').onclick = () => {
  const co = getCalcObj();
  const nextLocked = !(co ? co.locked : calcState.locked);
  calcState.locked = nextLocked;
  if (co) co.locked = nextLocked;
  applyCalcVisuals();
  commit();
};
['calcBgColInp','calcBtnColInp','calcNumColInp'].forEach(id => {
  $(id).addEventListener('input', () => {
    const bg = $('calcBgColInp').value, btnC = $('calcBtnColInp').value, numC = $('calcNumColInp').value;
    calcState.bgCol = bg; calcState.btnCol = btnC; calcState.numCol = numC;
    const co = getCalcObj();
    if (co) { co.bgCol = bg; co.btnCol = btnC; co.numCol = numC; }
    applyCalcVisuals();
  });
  $(id).addEventListener('change', () => { commit(); });
});
$('calcResetThemeBtn').onclick = () => {
  calcState.bgCol = '#181820'; calcState.btnCol = '#272734'; calcState.numCol = '#f4f4f5';
  const co = getCalcObj();
  if (co) { co.bgCol = calcState.bgCol; co.btnCol = calcState.btnCol; co.numCol = calcState.numCol; }
  applyCalcVisuals(); commit();
};

// Arrastar a Calculadora em coordenadas de mundo (acompanha Seta Fixa / itens grudados)
$('calcHeader').addEventListener('pointerdown', e => {
  if (e.button !== 0 || e.target.closest('button')) return;
  const co = getCalcObj();
  if (!co || co.locked) return;
  e.preventDefault();
  e.stopPropagation();
  setCalcFocus(true);
  const sx = e.clientX, sy = e.clientY;
  const snaps = captureClusterMove([co.id]);
  let moved = false;
  const onMove = ev => {
    if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 2) moved = true;
    if (!moved) return;
    applyClusterMove(snaps, (ev.clientX - sx) / cam.z, (ev.clientY - sy) / cam.z);
    draw();
  };
  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    if (moved) commit();
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
});

// Redimensionar a Calculadora usando o sistema unificado do WarriorBoard (com zoom do canvas e Seta Fixa)
attachWbResizeHandles($('calcWindow'), {
  minW: 214, maxW: 560,
  minH: 296, maxH: 720,
  round: true,
  isLocked: () => { const co = getCalcObj(); return !!(co ? co.locked : calcState.locked); },
  getScale: () => cam.z,
  getBox: () => { const co = getCalcObj(); return co ? { x: co.x, y: co.y, w: co.w, h: co.h } : { x: 0, y: 0, w: 276, h: 386 }; },
  setBox: b => {
    const co = getCalcObj();
    if (!co) return;
    co.x = b.x;
    co.y = b.y;
    co.w = b.w;
    co.h = b.h;
    enforceFixedLinks(co.id);
    applyCalcVisuals();
    draw();
  },
  onStart: () => setCalcFocus(true),
  onEnd: changed => {
    if (changed) commit();
  }
});

// ---------- Aba de Configurações de Cálculos da Tabela ----------
function extractCellNumber(raw) {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;
  // Suporta "2.950", "R$ 1.250,50", "1,250.50", "8 × Couro de Javali", "12,5", "-40", "0.125"
  const m = s.match(/[+-]?(?:\d{1,3}(?:\.\d{3})+,\d+|\d{1,3}(?:,\d{3})+\.\d+|[1-9]\d{0,2}(?:\.\d{3})+(?![.,\d])|\d+,\d+|\d+\.\d+|\d+)/);
  if (!m) return null;
  const v = parseFormattedNumToken(m[0]);
  return isFinite(v) ? v : null;
}

function evaluateTableRule(o, rule, computedMap = null) {
  ensureTableMetrics(o);
  const excludeKey = rule.targetMode !== 'panel' ? (rule.tr + ',' + rule.tc) : '';
  const nums = [];
  const readVal = (r, c) => {
    const k = r + ',' + c;
    if (computedMap && computedMap.has(k)) {
      const cv = computedMap.get(k);
      return (cv !== null && cv !== undefined && !Number.isNaN(cv)) ? cv : null;
    }
    return extractCellNumber(o.cells[r][c]);
  };

  if (rule.srcType === 'col') {
    const c = Math.max(0, Math.min(o.cols - 1, rule.col ?? 0));
    const rStart = rule.skipHdr ? 1 : 0;
    for (let r = rStart; r < o.rows; r++) {
      if ((r + ',' + c) === excludeKey) continue;
      const v = readVal(r, c);
      if (v !== null) nums.push(v);
    }
  } else if (rule.srcType === 'row') {
    const r = Math.max(0, Math.min(o.rows - 1, rule.row ?? 0));
    const cStart = rule.skipCol0 ? 1 : 0;
    for (let c = cStart; c < o.cols; c++) {
      if ((r + ',' + c) === excludeKey) continue;
      const v = readVal(r, c);
      if (v !== null) nums.push(v);
    }
  } else if (rule.srcType === 'cells' && Array.isArray(rule.cells)) {
    rule.cells.forEach(rc => {
      if (!rc || rc.r < 0 || rc.r >= o.rows || rc.c < 0 || rc.c >= o.cols) return;
      if ((rc.r + ',' + rc.c) === excludeKey) return;
      const v = readVal(rc.r, rc.c);
      if (v !== null) nums.push(v);
    });
  }

  if (!nums.length) return 0;
  if (rule.op === 'sum') return nums.reduce((a, b) => a + b, 0);
  if (rule.op === 'sub') return nums.slice(1).reduce((a, b) => a - b, nums[0]);
  if (rule.op === 'mul') return nums.reduce((a, b) => a * b, 1);
  if (rule.op === 'div') {
    let acc = nums[0];
    for (let i = 1; i < nums.length; i++) {
      if (nums[i] === 0) return Infinity;
      acc /= nums[i];
    }
    return acc;
  }
  return 0;
}

function recalcTableRules(o) {
  if (!o || o.type !== 'table' || !Array.isArray(o.calcRules) || !o.calcRules.length) return false;
  ensureTableMetrics(o);
  let cellUpdated = false;
  const computedMap = new Map();
  const maxPasses = Math.min(8, o.calcRules.length);
  for (let pass = 0; pass < maxPasses; pass++) {
    let passChanged = false;
    o.calcRules.forEach(rl => {
      const val = evaluateTableRule(o, rl, computedMap);
      const formatted = formatCalcNumber(val);
      if (rl.lastResult !== formatted) {
        rl.lastResult = formatted;
        passChanged = true;
      }
      if (rl.targetMode !== 'panel' && rl.tr >= 0 && rl.tr < o.rows && rl.tc >= 0 && rl.tc < o.cols) {
        computedMap.set(rl.tr + ',' + rl.tc, val);
        if (o.cells[rl.tr][rl.tc] !== formatted) {
          o.cells[rl.tr][rl.tc] = formatted;
          cellUpdated = true;
          passChanged = true;
        }
      }
    });
    if (!passChanged) break;
  }
  if (cellUpdated) fitTableToText(o);
  return cellUpdated;
}

function parseCellsSpec(str, maxR, maxC) {
  const out = [];
  const seen = new Set();
  const re = /L(\d+)\s*C(\d+)/gi;
  let m;
  while ((m = re.exec(str || '')) !== null) {
    const r = parseInt(m[1], 10) - 1, c = parseInt(m[2], 10) - 1;
    if (r >= 0 && r < maxR && c >= 0 && c < maxC) {
      const k = r + ',' + c;
      if (!seen.has(k)) { seen.add(k); out.push({ r, c }); }
    }
  }
  return out;
}

function describeTableRule(o, rl) {
  const opName = { sum: '➕ Soma', sub: '➖ Subtração', mul: '✖ Multipl.', div: '➗ Divisão' }[rl.op] || 'Cálculo';
  let srcLbl = '';
  if (rl.srcType === 'col') {
    const hdr = (o.cells[0] && o.cells[0][rl.col]) ? ` (${o.cells[0][rl.col]})` : '';
    srcLbl = `Coluna ${(rl.col || 0) + 1}${hdr}`;
  } else if (rl.srcType === 'row') {
    srcLbl = `Linha ${(rl.row || 0) + 1}`;
  } else {
    srcLbl = (rl.cells || []).map(x => `L${x.r + 1}C${x.c + 1}`).join(', ');
  }
  const dstLbl = rl.targetMode === 'panel' ? 'Apenas nesta aba' : `→ L${rl.tr + 1}C${rl.tc + 1}`;
  return `${opName}: ${srcLbl} ${dstLbl}`;
}

function openTableCalcPanel(o, anchorEl = null) {
  if (!o || o.type !== 'table') return;
  tcalcState.tableId = o.id;
  tcalcState.pickMode = null;
  const pnl = $('tableCalcPanel');
  pnl.classList.add('open');
  renderTableCalcPanel();

  const btn = anchorEl || $('ctxTableCalc');
  if (btn && btn.offsetWidth) {
    const r = btn.getBoundingClientRect();
    const pw = pnl.offsetWidth || 372;
    const ph = pnl.offsetHeight || 390;
    const lx = Math.max(10, Math.min(innerWidth - pw - 10, r.left + r.width / 2 - pw / 2));
    // Abre logo acima da barra da tabela se couber, ou logo ao lado/abaixo sem cobrir a tabela toda
    const ty = (r.top - ph - 8 >= 8) ? (r.top - ph - 8) : Math.min(innerHeight - ph - 10, r.bottom + 8);
    pnl.style.left = Math.round(lx) + 'px';
    pnl.style.top = Math.round(ty) + 'px';
  } else if (!pnl.style.left) {
    pnl.style.left = Math.max(14, Math.min(innerWidth - 390, innerWidth - 445)) + 'px';
    pnl.style.top = Math.max(66, Math.round(innerHeight / 2 - 220)) + 'px';
  }
  draw();
}

function closeTableCalcPanel() {
  tcalcState.pickMode = null;
  $('tableCalcPanel').classList.remove('open');
  draw();
}

function renderTableCalcPanel() {
  const o = get(tcalcState.tableId);
  if (!o || o.type !== 'table') { closeTableCalcPanel(); return; }
  ensureTableMetrics(o);
  recalcTableRules(o);

  document.querySelectorAll('[data-tcop]').forEach(b => b.classList.toggle('on', b.dataset.tcop === tcalcState.op));
  document.querySelectorAll('[data-tcsrc]').forEach(b => b.classList.toggle('on', b.dataset.tcsrc === tcalcState.srcType));
  $('tcalcSrcColBox').style.display = tcalcState.srcType === 'col' ? 'flex' : 'none';
  $('tcalcSrcRowBox').style.display = tcalcState.srcType === 'row' ? 'flex' : 'none';
  $('tcalcSrcCellsBox').style.display = tcalcState.srcType === 'cells' ? 'flex' : 'none';

  const prevCol = parseInt($('tcalcColSel').value, 10);
  $('tcalcColSel').innerHTML = Array.from({ length: o.cols }, (_, ci) => {
    const h = (o.cells[0] && o.cells[0][ci]) ? ` — ${o.cells[0][ci].slice(0, 18)}` : '';
    return `<option value="${ci}">Coluna ${ci + 1}${h}</option>`;
  }).join('');
  const rc = getActiveCellForTable(o);
  $('tcalcColSel').value = String((!isNaN(prevCol) && prevCol < o.cols) ? prevCol : rc.c);

  const prevRow = parseInt($('tcalcRowSel').value, 10);
  $('tcalcRowSel').innerHTML = Array.from({ length: o.rows }, (_, ri) => {
    const h = (o.cells[ri] && o.cells[ri][0]) ? ` — ${o.cells[ri][0].slice(0, 18)}` : '';
    return `<option value="${ri}">Linha ${ri + 1}${h}</option>`;
  }).join('');
  $('tcalcRowSel').value = String((!isNaN(prevRow) && prevRow < o.rows) ? prevRow : Math.max(1, rc.r));

  const prevTR = parseInt($('tcalcTargetRow').value, 10);
  const prevTC = parseInt($('tcalcTargetCol').value, 10);
  $('tcalcTargetRow').innerHTML = Array.from({ length: o.rows }, (_, ri) => `<option value="${ri}">Linha ${ri + 1}</option>`).join('');
  $('tcalcTargetCol').innerHTML = Array.from({ length: o.cols }, (_, ci) => `<option value="${ci}">Coluna ${ci + 1}</option>`).join('');
  $('tcalcTargetRow').value = String((!isNaN(prevTR) && prevTR < o.rows) ? prevTR : (o.rows - 1));
  $('tcalcTargetCol').value = String((!isNaN(prevTC) && prevTC < o.cols) ? prevTC : rc.c);

  const isCellTarget = $('tcalcTargetMode').value !== 'panel';
  $('tcalcTargetRow').style.display = isCellTarget ? '' : 'none';
  $('tcalcTargetCol').style.display = isCellTarget ? '' : 'none';
  $('tcalcTargetHelpers').style.display = isCellTarget ? 'flex' : 'none';

  $('tcalcPickCellsBtn').classList.toggle('on', tcalcState.pickMode === 'cells');
  $('tcalcPickTargetBtn').classList.toggle('on', tcalcState.pickMode === 'target');

  const list = $('tcalcRulesList');
  list.innerHTML = '';
  const rules = o.calcRules || [];
  $('tcalcSummaryBadge').textContent = rules.length ? `${rules.length} regra(s)` : '';

  if (!rules.length) {
    list.innerHTML = `<div style="font-size:11.5px;color:#71717a;padding:6px 4px">Nenhum cálculo configurado nesta tabela ainda. Escolha a operação acima e clique em "Adicionar Cálculo".</div>`;
    return;
  }

  rules.forEach((rl, idx) => {
    const row = document.createElement('div');
    row.className = 'tcalc-rule';
    const desc = document.createElement('div');
    desc.className = 'tcalc-rule-desc';
    desc.textContent = describeTableRule(o, rl);
    const valB = document.createElement('span');
    valB.className = 'tcalc-rule-val';
    valB.textContent = '= ' + (rl.lastResult ?? formatCalcNumber(evaluateTableRule(o, rl)));
    valB.title = 'Clique para copiar este resultado';
    valB.style.cursor = 'pointer';
    valB.onclick = () => {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(rl.lastResult || '').catch(() => {});
    };
    const delB = document.createElement('button');
    delB.className = 'tbe-mini';
    delB.style.color = '#fca5a5';
    delB.textContent = '🗑';
    delB.title = 'Remover regra de cálculo';
    delB.onclick = () => {
      o.calcRules.splice(idx, 1);
      commit();
      renderTableCalcPanel();
      draw();
    };
    row.append(desc, valB, delB);
    list.appendChild(row);
  });
}

function handleTableCalcCellClick(o, r, c) {
  if (tcalcState.pickMode === 'cells') {
    const idx = tcalcState.pickedCells.findIndex(x => x.r === r && x.c === c);
    if (idx >= 0) tcalcState.pickedCells.splice(idx, 1);
    else tcalcState.pickedCells.push({ r, c });
    $('tcalcCellsInp').value = tcalcState.pickedCells.map(x => `L${x.r + 1}C${x.c + 1}`).join(', ');
    renderTableCalcPanel();
  } else if (tcalcState.pickMode === 'target') {
    $('tcalcTargetMode').value = 'cell';
    renderTableCalcPanel();
    $('tcalcTargetRow').value = String(r);
    $('tcalcTargetCol').value = String(c);
    tcalcState.pickMode = null;
    $('tcalcPickTargetBtn').classList.remove('on');
  }
}

$('tcalcCloseBtn').onclick = closeTableCalcPanel;
document.querySelectorAll('[data-tcop]').forEach(btn => {
  btn.onclick = () => { tcalcState.op = btn.dataset.tcop; renderTableCalcPanel(); };
});
document.querySelectorAll('[data-tcsrc]').forEach(btn => {
  btn.onclick = () => {
    tcalcState.srcType = btn.dataset.tcsrc;
    if (tcalcState.srcType !== 'cells' && tcalcState.pickMode === 'cells') tcalcState.pickMode = null;
    renderTableCalcPanel();
    draw();
  };
});
$('tcalcTargetMode').onchange = () => renderTableCalcPanel();
$('tcalcPickCellsBtn').onclick = () => {
  tcalcState.pickMode = (tcalcState.pickMode === 'cells') ? null : 'cells';
  renderTableCalcPanel();
  draw();
};
$('tcalcClearCellsBtn').onclick = () => {
  tcalcState.pickedCells = [];
  $('tcalcCellsInp').value = '';
  renderTableCalcPanel();
  draw();
};
$('tcalcCellsInp').addEventListener('input', () => {
  const o = get(tcalcState.tableId);
  if (!o) return;
  tcalcState.pickedCells = parseCellsSpec($('tcalcCellsInp').value, o.rows, o.cols);
  draw();
});
$('tcalcPickTargetBtn').onclick = () => {
  tcalcState.pickMode = (tcalcState.pickMode === 'target') ? null : 'target';
  renderTableCalcPanel();
};
$('tcalcNewTotalRowBtn').onclick = () => {
  const o = get(tcalcState.tableId);
  if (!o || o.type !== 'table') return;
  tableAddRow(o);
  const newR = o.rows - 1;
  const colChosen = tcalcState.srcType === 'col' ? (parseInt($('tcalcColSel').value, 10) || 0) : (parseInt($('tcalcTargetCol').value, 10) || 0);
  if (colChosen > 0 && !o.cells[newR][0]) o.cells[newR][0] = 'Total';
  $('tcalcTargetMode').value = 'cell';
  commit();
  renderTableCalcPanel();
  $('tcalcTargetRow').value = String(newR);
  $('tcalcTargetCol').value = String(colChosen);
  draw();
};
$('tcalcAddRuleBtn').onclick = () => {
  const o = get(tcalcState.tableId);
  if (!o || o.type !== 'table') return;
  ensureTableMetrics(o);
  const rule = {
    id: ++uid,
    op: tcalcState.op,
    srcType: tcalcState.srcType,
    col: parseInt($('tcalcColSel').value, 10) || 0,
    skipHdr: !!$('tcalcSkipHdr').checked,
    row: parseInt($('tcalcRowSel').value, 10) || 0,
    skipCol0: !!$('tcalcSkipCol0').checked,
    cells: tcalcState.srcType === 'cells' ? parseCellsSpec($('tcalcCellsInp').value, o.rows, o.cols) : [],
    targetMode: $('tcalcTargetMode').value,
    tr: parseInt($('tcalcTargetRow').value, 10) || 0,
    tc: parseInt($('tcalcTargetCol').value, 10) || 0
  };
  if (rule.srcType === 'cells' && !rule.cells.length) {
    wbAlert('Selecione pelo menos uma célula (ex: L2C2, L3C2 ou usando o botão "🖱 Clicar").');
    return;
  }
  o.calcRules = o.calcRules || [];
  if (rule.targetMode !== 'panel') {
    // Substitui regra anterior que apontava para a mesma célula destino
    o.calcRules = o.calcRules.filter(x => !(x.targetMode !== 'panel' && x.tr === rule.tr && x.tc === rule.tc));
  }
  o.calcRules.push(rule);
  tcalcState.pickMode = null;
  recalcTableRules(o);
  ensureTableMetrics(o);
  commit();
  renderTableCalcPanel();
  draw();
};

$('tcalcHdr').addEventListener('pointerdown', e => {
  if (e.target.closest('button')) return;
  const pnl = $('tableCalcPanel');
  pnl.setPointerCapture(e.pointerId);
  const r0 = pnl.getBoundingClientRect();
  const ox = e.clientX - r0.left, oy = e.clientY - r0.top;
  const onMove = ev => {
    pnl.style.left = Math.max(8, Math.min(innerWidth - r0.width - 8, ev.clientX - ox)) + 'px';
    pnl.style.top = Math.max(8, Math.min(innerHeight - r0.height - 8, ev.clientY - oy)) + 'px';
  };
  const onUp = () => {
    pnl.removeEventListener('pointermove', onMove);
    pnl.removeEventListener('pointerup', onUp);
  };
  pnl.addEventListener('pointermove', onMove);
  pnl.addEventListener('pointerup', onUp);
});

