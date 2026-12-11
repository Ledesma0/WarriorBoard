// ---------- Motor Rich Text (Formatação por Trecho Selecionado) ----------
function isFormatUiElement(node) {
  if (!node || typeof node.closest !== 'function') return false;
  return !!node.closest('#ctxBar, .ctx-pop, #wbSubColorPop, #stylePopover, #wbFavSlotColorInput, #wbDialogBackdrop');
}

function hasRunProps(r) {
  return !!(r && (r.b !== undefined || r.i !== undefined || r.u !== undefined || r.c || r.fs || r.ff));
}

function sameRunProps(a, b) {
  return (a.b === b.b) && (a.i === b.i) && (a.u === b.u)
    && ((a.c || '') === (b.c || ''))
    && ((a.fs || 0) === (b.fs || 0))
    && ((a.ff || '') === (b.ff || ''));
}

function normalizeRuns(runs, textLen) {
  const len = Math.max(0, Number(textLen) || 0);
  if (!len || !Array.isArray(runs) || !runs.length) return undefined;
  const pts = new Set([0, len]);
  const clean = [];
  runs.forEach(r => {
    if (!r) return;
    const s = Math.max(0, Math.min(len, Math.round(Number(r.s) || 0)));
    const e = Math.max(0, Math.min(len, Math.round(Number(r.e) || 0)));
    if (e <= s) return;
    pts.add(s); pts.add(e);
    clean.push({ s, e, r });
  });
  if (!clean.length) return undefined;
  const sorted = [...pts].sort((a, b) => a - b);
  const segs = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const s = sorted[i], e = sorted[i + 1];
    if (e <= s) continue;
    const st = {};
    for (const item of clean) {
      if (item.s <= s && item.e >= e) {
        const src = item.r;
        if (src.b === null) delete st.b; else if (typeof src.b === 'boolean') st.b = src.b;
        if (src.i === null) delete st.i; else if (typeof src.i === 'boolean') st.i = src.i;
        if (src.u === null) delete st.u; else if (typeof src.u === 'boolean') st.u = src.u;
        if (src.c === null) delete st.c; else if (typeof src.c === 'string' && src.c) st.c = src.c;
        if (src.fs === null) delete st.fs; else if (src.fs) st.fs = Math.max(1, Math.min(999, Math.round(Number(src.fs) || 20)));
        if (src.ff === null) delete st.ff; else if (typeof src.ff === 'string' && src.ff) st.ff = src.ff;
      }
    }
    if (!hasRunProps(st)) continue;
    const prev = segs[segs.length - 1];
    if (prev && prev.e === s && sameRunProps(prev, st)) prev.e = e;
    else segs.push({ s, e, ...st });
  }
  return segs.length ? segs : undefined;
}

function applyStyleToRuns(text, runs, start, end, patch) {
  const len = (text || '').length;
  const s = Math.max(0, Math.min(len, Math.round(start)));
  const e = Math.max(0, Math.min(len, Math.round(end)));
  if (e <= s || !len) return normalizeRuns(runs, len);
  const list = Array.isArray(runs) ? runs.map(x => ({ ...x })) : [];
  list.push({ s, e, ...patch });
  return normalizeRuns(list, len);
}

function trimTextAndRuns(rawText, runs) {
  const str = String(rawText || '');
  const trimmed = str.trim();
  if (!trimmed) return { text: '', runs: undefined };
  if (!Array.isArray(runs) || !runs.length) return { text: trimmed, runs: undefined };
  const lead = str.length - str.trimStart().length;
  const shifted = runs.map(r => ({ ...r, s: (r.s || 0) - lead, e: (r.e || 0) - lead }));
  return { text: trimmed, runs: normalizeRuns(shifted, trimmed.length) };
}

function buildFullSegments(text, runs) {
  const str = String(text || '');
  if (!str.length) return [];
  const norm = normalizeRuns(runs, str.length);
  if (!norm) return [{ s: 0, e: str.length, text: str }];
  const out = [];
  let pos = 0;
  for (const r of norm) {
    if (r.s > pos) out.push({ s: pos, e: r.s, text: str.slice(pos, r.s) });
    const { s, e, ...rest } = r;
    out.push({ s, e, text: str.slice(s, e), ...rest });
    pos = e;
  }
  if (pos < str.length) out.push({ s: pos, e: str.length, text: str.slice(pos) });
  return out;
}

function escapeHtmlSafe(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function runsToSafeHtml(text, runs, zoomScale = 1) {
  const str = String(text || '');
  if (!str) return '';
  const segs = buildFullSegments(str, runs);
  return segs.map(seg => {
    const styles = [];
    if (seg.b !== undefined) styles.push(`font-weight:${seg.b ? '700' : '400'}`);
    if (seg.i !== undefined) styles.push(`font-style:${seg.i ? 'italic' : 'normal'}`);
    if (seg.u !== undefined) styles.push(`text-decoration:${seg.u ? 'underline' : 'none'}`);
    if (seg.c) styles.push(`color:${seg.c}`);
    if (seg.fs) {
      const px = Math.max(1, Math.round(seg.fs * zoomScale * 10) / 10);
      styles.push(`font-size:${px}px;line-height:${Math.max(1, Math.round(px * 1.35))}px`);
    }
    if (seg.ff) styles.push(`font-family:${getFontCss(seg.ff).replace(/"/g, "'")}`);
    const safe = escapeHtmlSafe(seg.text);
    return styles.length ? `<span style="${styles.join(';')}">${safe}</span>` : safe;
  }).join('');
}

function renderRunsToEditorDOM(el, text, runs, zoomScale = 1, markSel = null) {
  if (!el) return;
  const str = String(text || '');
  el.innerHTML = '';
  if (!str.length) return;
  let segs = buildFullSegments(str, runs);
  if (markSel && markSel.end > markSel.start) {
    const ms = Math.max(0, Math.min(str.length, markSel.start));
    const me = Math.max(0, Math.min(str.length, markSel.end));
    if (me > ms) {
      const splitSegs = [];
      for (const sg of segs) {
        const pts = [sg.s];
        if (ms > sg.s && ms < sg.e) pts.push(ms);
        if (me > sg.s && me < sg.e) pts.push(me);
        pts.push(sg.e);
        for (let k = 0; k < pts.length - 1; k++) {
          const a = pts[k], b = pts[k + 1];
          if (b > a) {
            splitSegs.push({ ...sg, s: a, e: b, text: str.slice(a, b), _mark: (a >= ms && b <= me) });
          }
        }
      }
      segs = splitSegs;
    }
  }
  const frag = document.createDocumentFragment();
  for (const seg of segs) {
    const sp = document.createElement('span');
    if (seg._mark) sp.className = 'wb-sel-mark';
    if (seg.b !== undefined) { sp.style.fontWeight = seg.b ? '700' : '400'; sp.dataset.b = seg.b ? '1' : '0'; }
    if (seg.i !== undefined) { sp.style.fontStyle = seg.i ? 'italic' : 'normal'; sp.dataset.i = seg.i ? '1' : '0'; }
    if (seg.u !== undefined) { sp.style.textDecoration = seg.u ? 'underline' : 'none'; sp.dataset.u = seg.u ? '1' : '0'; }
    if (seg.c) { sp.style.color = seg.c; sp.dataset.c = seg.c; }
    if (seg.fs) {
      const px = Math.max(8, seg.fs * zoomScale);
      sp.style.fontSize = px + 'px';
      sp.style.lineHeight = Math.max(10, Math.round(seg.fs * 1.38) * zoomScale) + 'px';
      sp.dataset.fs = String(seg.fs);
    }
    if (seg.ff) { sp.style.fontFamily = getFontCss(seg.ff); sp.dataset.ff = seg.ff; }
    sp.textContent = seg.text;
    frag.appendChild(sp);
  }
  if (str.endsWith('\n')) {
    const br = document.createElement('br');
    br.dataset.wbSentinel = '1';
    frag.appendChild(br);
  }
  el.appendChild(frag);
}

function extractTextAndRunsFromEditor(el) {
  if (!el) return { text: '', runs: undefined };
  let outText = '';
  const rawRuns = [];
  const walk = (node, inherited) => {
    if (!node) return;
    if (node.nodeType === Node.TEXT_NODE) {
      const val = (node.nodeValue || '').replace(/\r/g, '').replace(/\u200B/g, '');
      if (!val) return;
      const s = outText.length;
      outText += val;
      const e = outText.length;
      if (hasRunProps(inherited)) rawRuns.push({ s, e, ...inherited });
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const tag = node.tagName;
    if (tag === 'BR') {
      if (node.dataset && node.dataset.wbSentinel === '1') return;
      // Ignora <br> solitário criado pelo navegador quando a caixa fica vazia
      if (outText.length === 0 && !node.nextSibling && el.textContent === '') return;
      const s = outText.length;
      outText += '\n';
      if (hasRunProps(inherited)) rawRuns.push({ s, e: s + 1, ...inherited });
      return;
    }
    const next = { ...inherited };
    const ds = node.dataset || {};
    if (tag === 'B' || tag === 'STRONG') next.b = true;
    if (tag === 'I' || tag === 'EM') next.i = true;
    if (tag === 'U') next.u = true;
    if (ds.b === '1') next.b = true; else if (ds.b === '0') next.b = false;
    if (ds.i === '1') next.i = true; else if (ds.i === '0') next.i = false;
    if (ds.u === '1') next.u = true; else if (ds.u === '0') next.u = false;
    if (ds.c) next.c = ds.c;
    if (ds.fs) next.fs = Math.max(8, Math.min(240, Math.round(Number(ds.fs) || 20)));
    if (ds.ff) next.ff = ds.ff;
    const isBlock = (tag === 'DIV' || tag === 'P') && node !== el;
    if (isBlock && outText.length > 0 && !outText.endsWith('\n')) outText += '\n';
    for (let ch = node.firstChild; ch; ch = ch.nextSibling) walk(ch, next);
  };
  walk(el, {});
  return { text: outText, runs: normalizeRuns(rawRuns, outText.length) };
}

function getEditorSelectionOffsets(el) {
  const selObj = window.getSelection ? window.getSelection() : null;
  if (!el || !selObj || !selObj.rangeCount) return null;
  const rng = selObj.getRangeAt(0);
  if (!el.contains(rng.startContainer) || !el.contains(rng.endContainer)) return null;

  const textNodes = [];
  const collect = n => {
    if (n.nodeType === Node.TEXT_NODE) textNodes.push(n);
    else if (n.nodeType === Node.ELEMENT_NODE) {
      if (n.tagName === 'BR' && !(n.dataset && n.dataset.wbSentinel === '1')) {
        if (!(textNodes.length === 0 && !n.nextSibling && el.textContent === '')) textNodes.push(n);
      } else {
        for (let c = n.firstChild; c; c = c.nextSibling) collect(c);
      }
    }
  };
  collect(el);

  const nodeLen = n => n.nodeType === Node.TEXT_NODE
    ? (n.nodeValue || '').replace(/\r/g, '').replace(/\u200B/g, '').length
    : 1;

  const resolvePos = (container, offset) => {
    if (container.nodeType === Node.TEXT_NODE) {
      let acc = 0;
      for (const tn of textNodes) {
        if (tn === container) {
          const cleanPrefix = (container.nodeValue || '').slice(0, offset).replace(/\r/g, '').replace(/\u200B/g, '');
          return acc + cleanPrefix.length;
        }
        acc += nodeLen(tn);
      }
      return acc;
    }
    const childCount = container.childNodes.length;
    const clampedOff = Math.max(0, Math.min(childCount, offset));
    if (clampedOff < childCount) {
      const targetNode = container.childNodes[clampedOff];
      let acc = 0;
      for (const tn of textNodes) {
        if (tn === targetNode || (targetNode.contains && targetNode.contains(tn))) return acc;
        acc += nodeLen(tn);
      }
      return acc;
    }
    let acc = 0;
    for (const tn of textNodes) {
      acc += nodeLen(tn);
    }
    if (container === el) return acc;
    let sub = 0;
    for (const tn of textNodes) {
      sub += nodeLen(tn);
      if (container.contains && container.contains(tn)) {
        // continua somando até sair de container
      }
    }
    let countBeforeAndInside = 0;
    let passedContainer = false;
    for (const tn of textNodes) {
      const inside = container.contains && container.contains(tn);
      if (inside) passedContainer = true;
      else if (passedContainer) break;
      countBeforeAndInside += nodeLen(tn);
    }
    return passedContainer ? countBeforeAndInside : acc;
  };

  const a = resolvePos(rng.startContainer, rng.startOffset);
  const b = resolvePos(rng.endContainer, rng.endOffset);
  return { start: Math.min(a, b), end: Math.max(a, b) };
}

function setEditorSelectionOffsets(el, start, end) {
  if (!el || !window.getSelection) return;
  const textNodes = [];
  const walk = n => {
    if (n.nodeType === Node.TEXT_NODE) textNodes.push(n);
    else if (n.nodeType === Node.ELEMENT_NODE) {
      for (let c = n.firstChild; c; c = c.nextSibling) walk(c);
    }
  };
  walk(el);
  const rng = document.createRange();
  if (!textNodes.length) {
    rng.setStart(el, 0);
    rng.setEnd(el, 0);
  } else {
    const findDomPt = target => {
      let acc = 0;
      for (let i = 0; i < textNodes.length; i++) {
        const tn = textNodes[i];
        const len = (tn.nodeValue || '').length;
        if (target <= acc + len || i === textNodes.length - 1) {
          return { node: tn, off: Math.max(0, Math.min(len, target - acc)) };
        }
        acc += len;
      }
      const last = textNodes[textNodes.length - 1];
      return { node: last, off: (last.nodeValue || '').length };
    };
    const p1 = findDomPt(Math.max(0, start));
    const p2 = findDomPt(Math.max(0, end));
    rng.setStart(p1.node, p1.off);
    rng.setEnd(p2.node, p2.off);
  }
  const selObj = window.getSelection();
  selObj.removeAllRanges();
  selObj.addRange(rng);
}

function saveActiveRichSelection() {
  if (!activeRichTarget || !document.body.contains(activeRichTarget.el)) return;
  if (document.activeElement === activeRichTarget.el) {
    const off = getEditorSelectionOffsets(activeRichTarget.el);
    if (off) activeRichTarget.savedSel = off;
  }
}

function restoreActiveRichSelection() {
  if (!activeRichTarget || !document.body.contains(activeRichTarget.el)) return;
  const { el, savedSel, getTextAndRuns, zoomScale } = activeRichTarget;
  const { text, runs } = getTextAndRuns();
  renderRunsToEditorDOM(el, text, runs, zoomScale ? zoomScale() : 1, null);
  el.focus({ preventScroll: true });
  if (savedSel) setEditorSelectionOffsets(el, savedSel.start, savedSel.end);
}

function hasActiveRichRangeSelection() {
  if (!activeRichTarget || !document.body.contains(activeRichTarget.el)) {
    activeRichTarget = null;
    return false;
  }
  saveActiveRichSelection();
  const s = activeRichTarget.savedSel;
  if (s && s.end > s.start) return true;
  if (activeRichTarget.kind === 'kanban') {
    const { text } = activeRichTarget.getTextAndRuns();
    return (text || '').length > 0;
  }
  return false;
}

function getStyleInRunsAt(runs, start, end, baseStyle, textLen) {
  const base = {
    bold: !!(baseStyle && baseStyle.bold),
    italic: !!(baseStyle && baseStyle.italic),
    underline: !!(baseStyle && baseStyle.underline),
    color: (baseStyle && baseStyle.color) || '#ffffff',
    fs: Math.max(1, Number(baseStyle && baseStyle.fs) || 20),
    ff: (baseStyle && baseStyle.ff) || 'sans'
  };
  const norm = normalizeRuns(runs, textLen);
  if (!norm || !textLen) return { ...base, hasCustomColor: false };
  const s = (end > start) ? start : Math.max(0, Math.min(textLen - 1, start - 1));
  const e = (end > start) ? end : (s + 1);
  let allB = true, allI = true, allU = true;
  let firstCol = null, customCol = false, firstFs = null, firstFf = null;
  const segs = buildFullSegments(' '.repeat(textLen), norm);
  for (const sg of segs) {
    if (sg.e <= s || sg.s >= e) continue;
    const effB = sg.b !== undefined ? sg.b : base.bold;
    const effI = sg.i !== undefined ? sg.i : base.italic;
    const effU = sg.u !== undefined ? sg.u : base.underline;
    const effC = sg.c || base.color;
    const effFs = sg.fs || base.fs;
    const effFf = sg.ff || base.ff;
    if (!effB) allB = false;
    if (!effI) allI = false;
    if (!effU) allU = false;
    if (sg.c) customCol = true;
    if (firstCol === null) firstCol = effC;
    if (firstFs === null) firstFs = effFs;
    if (firstFf === null) firstFf = effFf;
  }
  return {
    bold: allB,
    italic: allI,
    underline: allU,
    color: firstCol || base.color,
    fs: firstFs || base.fs,
    ff: firstFf || base.ff,
    hasCustomColor: customCol
  };
}

function getActiveRichResolvedStyle() {
  if (!activeRichTarget || !document.body.contains(activeRichTarget.el)) {
    return { bold: false, italic: false, underline: false, color: '#ffffff', fs: fontSize || 20, ff: fontFamily || 'sans', hasCustomColor: false };
  }
  saveActiveRichSelection();
  const { text, runs } = activeRichTarget.getTextAndRuns();
  const base = activeRichTarget.getBaseStyle();
  const selRange = activeRichTarget.savedSel || { start: 0, end: 0 };
  const s = selRange.end > selRange.start ? selRange.start : (activeRichTarget.kind === 'kanban' ? 0 : selRange.start);
  const e = selRange.end > selRange.start ? selRange.end : (activeRichTarget.kind === 'kanban' ? text.length : selRange.end);
  return getStyleInRunsAt(runs, s, e, base, text.length);
}

function syncFontPopControlsFromRichTarget() {
  if (!$('ctxPopFont')) return;
  const isStandalone = !!standaloneFontAnchor;
  if (isStandalone) {
    if ($('ctxFontTableScopeWrap')) $('ctxFontTableScopeWrap').style.display = 'none';
    if ($('ctxAlignRow')) $('ctxAlignRow').style.display = 'none';
    if ($('ctxTextBg')) $('ctxTextBg').style.display = 'none';
  }
  if (!activeRichTarget || (!isStandalone && !(activeRichTarget.savedSel && activeRichTarget.savedSel.end > activeRichTarget.savedSel.start))) return;
  const st = getActiveRichResolvedStyle();
  if ($('ctxFont')) $('ctxFont').value = Math.min(200, st.fs);
  if ($('ctxFontInput') && document.activeElement !== $('ctxFontInput')) $('ctxFontInput').value = st.fs;
  if ($('ctxFontVal')) $('ctxFontVal').textContent = st.fs + 'px';
  if ($('ctxFontFamily')) $('ctxFontFamily').value = st.ff || 'sans';
  $('ctxBold')?.classList.toggle('on', !!st.bold);
  $('ctxItalic')?.classList.toggle('on', !!st.italic);
  $('ctxUnderline')?.classList.toggle('on', !!st.underline);
  const hx = normalizeHex6(st.color, '#ffffff');
  if ($('ctxTextColor')) $('ctxTextColor').value = hx;
  if ($('ctxTextColorDot')) {
    $('ctxTextColorDot').style.background = hx;
    $('ctxTextColorDot').style.color = isColorVeryLight(hx) ? '#111111' : '#ffffff';
  }
  if ($('ctxClearTextColor')) $('ctxClearTextColor').style.display = st.hasCustomColor ? 'inline-flex' : 'none';
}

function applyPatchToActiveSelection(patch, shouldCommit = true, keepNativeFocus = true) {
  if (!activeRichTarget || !document.body.contains(activeRichTarget.el)) return false;
  saveActiveRichSelection();
  const { el, kind, getTextAndRuns, setTextAndRuns, zoomScale } = activeRichTarget;
  const { text, runs } = getTextAndRuns();
  if (!text || !text.length) return false;
  const sr = activeRichTarget.savedSel || { start: 0, end: 0 };
  const s = sr.end > sr.start ? sr.start : (kind === 'kanban' ? 0 : -1);
  const e = sr.end > sr.start ? sr.end : (kind === 'kanban' ? text.length : -1);
  if (s < 0 || e <= s) return false;
  const nextRuns = applyStyleToRuns(text, runs, s, e, patch);
  activeRichTarget.savedSel = { start: s, end: e };
  setTextAndRuns(text, nextRuns, shouldCommit);
  const z = zoomScale ? zoomScale() : 1;
  renderRunsToEditorDOM(el, text, nextRuns, z, keepNativeFocus ? null : { start: s, end: e });
  if (activeRichTarget.onAfterRender) activeRichTarget.onAfterRender();
  if (keepNativeFocus) {
    el.focus({ preventScroll: true });
    setEditorSelectionOffsets(el, s, e);
  }
  syncFontPopControlsFromRichTarget();
  return true;
}

function insertPlainTextInRichEditor(target, insertStr) {
  if (!target || !target.el) return;
  const el = target.el;
  const curOff = getEditorSelectionOffsets(el) || target.savedSel || { start: 0, end: 0 };
  const { text, runs } = target.getTextAndRuns();
  const s = Math.max(0, Math.min(text.length, curOff.start));
  const e = Math.max(0, Math.min(text.length, curOff.end));
  const cleanIns = target.singleLine ? String(insertStr || '').replace(/[\r\n]+/g, ' ') : String(insertStr || '').replace(/\r\n?/g, '\n');

  // Descobre o estilo no ponto de inserção para herdar ao digitar/colar
  let inheritRun = null;
  const norm = normalizeRuns(runs, text.length);
  if (norm && text.length > 0) {
    const refPos = s > 0 ? (s - 1) : s;
    for (const r of norm) {
      if (r.s <= refPos && r.e > refPos) {
        const { s: _s, e: _e, ...props } = r;
        inheritRun = props;
        break;
      }
    }
  }

  const nextText = text.slice(0, s) + cleanIns + text.slice(e);
  const delta = cleanIns.length - (e - s);
  const nextRunsRaw = [];
  if (norm) {
    for (const r of norm) {
      if (r.e <= s) nextRunsRaw.push({ ...r });
      else if (r.s >= e) nextRunsRaw.push({ ...r, s: r.s + delta, e: r.e + delta });
      else {
        if (r.s < s) nextRunsRaw.push({ ...r, s: r.s, e: s });
        if (r.e > e) nextRunsRaw.push({ ...r, s: s + cleanIns.length, e: r.e + delta });
      }
    }
  }
  if (inheritRun && cleanIns.length > 0) {
    nextRunsRaw.push({ s, e: s + cleanIns.length, ...inheritRun });
  }
  const nextRuns = normalizeRuns(nextRunsRaw, nextText.length);
  const caret = s + cleanIns.length;
  target.savedSel = { start: caret, end: caret };
  target.setTextAndRuns(nextText, nextRuns, false);
  renderRunsToEditorDOM(el, nextText, nextRuns, target.zoomScale ? target.zoomScale() : 1, null);
  if (target.onAfterRender) target.onAfterRender();
  el.focus({ preventScroll: true });
  setEditorSelectionOffsets(el, caret, caret);
}

function bindRichEditableBehaviors(target) {
  const { el } = target;
  el.contentEditable = 'true';
  el.spellcheck = false;

  const activateTarget = () => {
    if (activeRichTarget && activeRichTarget.el !== el && document.body.contains(activeRichTarget.el)) {
      const prev = activeRichTarget;
      const { text: pt, runs: pr } = prev.getTextAndRuns();
      renderRunsToEditorDOM(prev.el, pt, pr, prev.zoomScale ? prev.zoomScale() : 1, null);
    }
    activeRichTarget = target;
    const off = getEditorSelectionOffsets(el);
    if (off) target.savedSel = off;
    syncFontPopControlsFromRichTarget();
  };

  el.addEventListener('focus', activateTarget);
  el.addEventListener('pointerdown', activateTarget);
  el.addEventListener('selectstart', () => { activeRichTarget = target; });
  el.addEventListener('mouseup', () => {
    activeRichTarget = target;
    const off = getEditorSelectionOffsets(el);
    if (off) target.savedSel = off;
    syncFontPopControlsFromRichTarget();
  });

  el.addEventListener('paste', ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const clipTxt = ev.clipboardData ? ev.clipboardData.getData('text/plain') : '';
    if (clipTxt) insertPlainTextInRichEditor(target, clipTxt);
  });

  el.addEventListener('keydown', ev => {
    const ctrl = ev.ctrlKey || ev.metaKey;
    const k = ev.key.toLowerCase();
    if (ctrl && (k === 'b' || k === 'i' || k === 'u')) {
      ev.preventDefault();
      ev.stopPropagation();
      activeRichTarget = target;
      saveActiveRichSelection();
      const prop = k === 'b' ? 'bold' : (k === 'i' ? 'italic' : 'underline');
      toggleTextProp(prop);
      return;
    }
    if (ev.key === 'Enter' && !ev.isComposing && !target.singleLine && (!target.shouldSubmitOnEnter || !target.shouldSubmitOnEnter(ev))) {
      ev.preventDefault();
      ev.stopPropagation();
      insertPlainTextInRichEditor(target, '\n');
    }
  });

  el.addEventListener('blur', ev => {
    if (isFormatUiElement(ev.relatedTarget) || performance.now() - lastFormatUiInteractAt < 350) {
      if (target.savedSel && target.savedSel.end > target.savedSel.start) {
        const { text, runs } = target.getTextAndRuns();
        renderRunsToEditorDOM(el, text, runs, target.zoomScale ? target.zoomScale() : 1, target.savedSel);
      }
      return;
    }
    if (target.onRealBlur) target.onRealBlur(ev);
  });
}

document.addEventListener('selectionchange', () => {
  if (!activeRichTarget || !document.body.contains(activeRichTarget.el)) return;
  if (document.activeElement === activeRichTarget.el) {
    const off = getEditorSelectionOffsets(activeRichTarget.el);
    if (off) {
      activeRichTarget.savedSel = off;
      if (activeCtxPop === 'font') syncFontPopControlsFromRichTarget();
      else if (activeRichTarget.kind === 'canvas') updateContextBar();
    }
  }
});

