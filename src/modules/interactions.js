// ---------- Edição Inline (Texto, Post-it, Formas, Frame, Checklist, Tabela) ----------
function edit(o, cellRC = null) {
  if (!o || o.locked) return;
  if (editing) finishEdit();
  editing = o;
  if (!sel.has(o.id)) sel = new Set([o.id]);

  const clTarget = (o.type === 'checklist')
    ? ((cellRC && typeof cellRC === 'object' && cellRC.kind) ? { ...cellRC } : { kind: 'add' })
    : null;
  if (clTarget) {
    if (!Array.isArray(o.items)) o.items = [];
    if (clTarget.kind === 'item' && (clTarget.idx == null || !o.items[clTarget.idx])) {
      clTarget.kind = 'add';
      delete clTarget.idx;
    }
    o._clTarget = clTarget;
    if (clTarget.kind === 'item') {
      activeChecklistItem = { id: o.id, idx: clTarget.idx };
      checklistTaskSelection = String(clTarget.idx);
    }
  }

  const singleLine = (o.type === 'frame') || !!(clTarget && clTarget.kind !== 'item');
  const ta = document.createElement('div');
  ta.className = 'wb-editor wb-rich-editor';

  let initText = '';
  let initRuns = undefined;

  if (o.type === 'table') {
    ensureTableMetrics(o);
    const rc = cellRC || getActiveCellForTable(o);
    o._cell = { r: Math.max(0, Math.min(o.rows - 1, rc.r)), c: Math.max(0, Math.min(o.cols - 1, rc.c)) };
    activeTableCell = { id: o.id, r: o._cell.r, c: o._cell.c };
    ta.dataset.placeholder = 'Digite... (Tab = próx. célula · Enter = linha abaixo)';
    initText = o.cells[o._cell.r][o._cell.c] || '';
    initRuns = o.cellRuns && o.cellRuns[o._cell.r + ',' + o._cell.c];
  } else if (o.type === 'checklist') {
    if (clTarget.kind === 'title') {
      ta.dataset.placeholder = 'Título da checklist...';
      initText = o.title || '';
      initRuns = o.titleRuns;
    } else if (clTarget.kind === 'item') {
      ta.dataset.placeholder = 'Digite a tarefa...';
      const it = o.items[clTarget.idx];
      initText = (it && it.t) || '';
      initRuns = it && it.runs;
    } else {
      ta.dataset.placeholder = 'Nova tarefa... (Enter p/ adicionar)';
      initText = '';
      initRuns = undefined;
      o._clAddTxt = '';
      o._clAddRuns = undefined;
    }
  } else if (o.type === 'frame') {
    ta.dataset.placeholder = 'Nome da Seção / Frame...';
    initText = o.t || 'Seção';
    initRuns = o.runs;
  } else {
    ta.dataset.placeholder = o.type === 'text' ? 'Digite... (use "[ ] item" p/ tarefa)' : 'Digite dentro...';
    initText = o.t || '';
    initRuns = o.runs;
  }

  const getBaseStyleForEdit = () => {
    if (o.type === 'table' && o._cell) {
      return {
        fs: o.fs || 15,
        ff: o.ff || 'sans',
        bold: !!(o._cell.r === 0 || o.bold),
        italic: !!o.italic,
        underline: !!o.underline,
        color: getEffectiveCellTextColor(o, o._cell.r, o._cell.c)
      };
    }
    if (o.type === 'checklist' && o._clTarget) {
      const layFs = o.fs || 15;
      const cardBg = o.bg || '#181820';
      const hdrBg = o.hc || mixHexColors(cardBg, isColorVeryLight(cardBg) ? '#000000' : '#ffffff', 0.08);
      let txtCol = o.tc || (isColorVeryLight(cardBg) ? '#111827' : '#f4f4f5');
      if (o._clTarget.kind === 'title') {
        txtCol = o.tc || (isColorVeryLight(hdrBg) ? '#111827' : '#f4f4f5');
        return { fs: Math.max(13, Math.round(layFs * 0.96)), ff: o.ff || 'sans', bold: true, italic: !!o.italic, underline: !!o.underline, color: txtCol };
      }
      if (o._clTarget.kind === 'item') {
        const it = o.items && o.items[o._clTarget.idx];
        if (it) txtCol = it.tc || (it.bg ? (isColorVeryLight(it.bg) ? '#111827' : '#f4f4f5') : txtCol);
        return { fs: layFs, ff: o.ff || 'sans', bold: !!o.bold, italic: !!o.italic, underline: !!o.underline, color: txtCol };
      }
      txtCol = o.addBtnMode === 'white' ? '#09090b' : '#f4f4f5';
      return { fs: Math.max(12, Math.round(layFs * 0.86)), ff: o.ff || 'sans', bold: true, italic: false, underline: false, color: txtCol };
    }
    if (o.type === 'note') {
      return {
        fs: getFS(o), ff: o.ff || 'sans', bold: !!o.bold, italic: !!o.italic, underline: !!o.underline,
        color: o.tc || (isColorVeryLight(o.c || '#fef08a') ? '#111111' : '#ffffff')
      };
    }
    if (o.type === 'frame') {
      return {
        fs: o.fs || 15, ff: o.ff || 'sans', bold: o.bold !== false, italic: !!o.italic, underline: !!o.underline,
        color: o.tc || '#ffffff'
      };
    }
    if (isShape(o)) {
      return {
        fs: getFS(o), ff: o.ff || 'sans', bold: !!o.bold, italic: !!o.italic, underline: !!o.underline,
        color: o.tc || (((o.fillMode || 'soft') === 'solid' && isColorVeryLight(o.c || '#38bdf8')) ? '#111111' : '#f4f4f5')
      };
    }
    return {
      fs: getFS(o), ff: o.ff || 'sans', bold: !!o.bold, italic: !!o.italic, underline: !!o.underline,
      color: o.tc || o.c || '#ffffff'
    };
  };

  let lastZoom = cam.z;
  const syncLayout = () => {
    if (Math.abs(lastZoom - cam.z) > 1e-4) {
      lastZoom = cam.z;
      const cur = extractTextAndRunsFromEditor(ta);
      renderRunsToEditorDOM(ta, cur.text, cur.runs, cam.z, null);
    }
    ta.style.fontFamily = getFontCss(o.ff);
    ta.style.fontStyle = o.italic ? 'italic' : 'normal';
    ta.style.textDecoration = o.underline ? 'underline' : 'none';
    if (o.type === 'table' && o._cell) {
      const { colX, colW, rowY, rowH } = getTableLayout(o);
      const { r, c } = o._cell;
      const fs = (o.fs || 15) * cam.z;
      const lh = Math.round((o.fs || 15) * 1.38) * cam.z;
      const sp = w2s(colX[c], rowY[r]);
      ta.style.left = sp.x + 'px';
      ta.style.top = sp.y + 'px';
      ta.style.fontSize = Math.max(10, fs) + 'px';
      ta.style.lineHeight = Math.max(14, lh) + 'px';
      ta.style.fontWeight = (r === 0 || o.bold) ? '700' : '400';
      ta.style.background = 'transparent';
      ta.style.border = 'none';
      ta.style.boxShadow = 'none';
      ta.style.color = getEffectiveCellTextColor(o, r, c);
      ta.style.textAlign = getEffectiveCellAlign(o, r, c);
      ta.style.whiteSpace = 'pre-wrap';
      ta.style.padding = `${7 * cam.z}px ${8 * cam.z}px`;
      ta.style.width = Math.max(36, colW[c] * cam.z) + 'px';
      ta.style.height = Math.max(24, rowH[r] * cam.z) + 'px';
      if (ta.scrollHeight > ta.clientHeight + 2) ta.style.height = ta.scrollHeight + 'px';
      return;
    }

    if (o.type === 'checklist' && o._clTarget) {
      const lay = getChecklistLayout(o);
      const tgt = o._clTarget;
      const row = (tgt.kind === 'item') ? lay.rows[tgt.idx] : null;
      const rect = (tgt.kind === 'title') ? lay.titleRect : (row ? row.textRect : lay.addRect);
      const wc = toWorld(o, { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 });
      const spc = w2s(wc.x, wc.y);
      const cardBg = o.bg || '#181820';
      const hdrBg = o.hc || mixHexColors(cardBg, isColorVeryLight(cardBg) ? '#000000' : '#ffffff', 0.08);
      let txtCol = o.tc || (isColorVeryLight(cardBg) ? '#111827' : '#f4f4f5');
      if (tgt.kind === 'title') {
        txtCol = o.tc || (isColorVeryLight(hdrBg) ? '#111827' : '#f4f4f5');
      } else if (tgt.kind === 'item' && row && row.item) {
        const it = row.item;
        txtCol = it.tc || (it.bg ? (isColorVeryLight(it.bg) ? '#111827' : '#f4f4f5') : txtCol);
      } else if (tgt.kind === 'add') {
        txtCol = o.addBtnMode === 'white' ? '#09090b' : '#f4f4f5';
      }
      ta.style.left = spc.x + 'px';
      ta.style.top = spc.y + 'px';
      ta.style.transform = `translate(-50%, -50%)${o.rot ? ` rotate(${o.rot}rad)` : ''}`;
      ta.style.transformOrigin = 'center center';
      ta.style.width = Math.max(40, rect.w * cam.z) + 'px';
      ta.style.height = Math.max(20, rect.h * cam.z) + 'px';
      ta.style.background = 'transparent';
      ta.style.border = 'none';
      ta.style.boxShadow = 'none';
      ta.style.color = txtCol;
      ta.style.textAlign = 'left';
      if (tgt.kind === 'title') {
        ta.style.fontSize = Math.max(10, Math.round(lay.fs * 0.96) * cam.z) + 'px';
        ta.style.lineHeight = Math.max(14, rect.h * cam.z) + 'px';
        ta.style.fontWeight = '700';
        ta.style.whiteSpace = 'pre';
        ta.style.padding = '0';
      } else if (tgt.kind === 'item') {
        ta.style.fontSize = Math.max(10, lay.fs * cam.z) + 'px';
        ta.style.lineHeight = Math.max(14, lay.lh * cam.z) + 'px';
        ta.style.fontWeight = o.bold ? '700' : '400';
        ta.style.whiteSpace = 'pre-wrap';
        ta.style.padding = '0';
        if (ta.scrollHeight > ta.clientHeight + 2) ta.style.height = ta.scrollHeight + 'px';
      } else {
        ta.style.fontSize = Math.max(10, Math.round(lay.fs * 0.86) * cam.z) + 'px';
        ta.style.lineHeight = Math.max(14, rect.h * cam.z) + 'px';
        ta.style.fontWeight = '600';
        ta.style.whiteSpace = 'pre';
        ta.style.padding = `0 ${10 * cam.z}px`;
      }
      return;
    }

    ta.style.fontWeight = o.bold ? '700' : '400';
    const fs = getFS(o) * cam.z;
    const lh = getLH(o) * cam.z;
    const sp = w2s(o.x, o.type === 'frame' ? o.y - 34 : o.y);
    ta.style.fontSize = Math.max(10, fs) + 'px';
    ta.style.lineHeight = Math.max(14, lh) + 'px';
    ta.style.textAlign = o.align || 'left';

    if (o.type === 'note') {
      ta.style.background = 'transparent';
      ta.style.border = 'none';
      ta.style.boxShadow = 'none';
      ta.style.color = o.tc || (isColorVeryLight(o.c || '#fef08a') ? '#111111' : '#ffffff');
      ta.style.whiteSpace = 'pre-wrap';
      ta.style.overflowWrap = 'break-word';
      ta.style.wordBreak = 'break-word';
      ta.style.left = sp.x + 'px';
      ta.style.top = sp.y + 'px';
      ta.style.padding = `${14 * cam.z}px ${getNotePadX(o.w) * cam.z}px`;
      ta.style.width = Math.max(4, o.w * cam.z + 2) + 'px';
      ta.style.height = Math.max(36, o.h * cam.z + 4) + 'px';
      if (ta.scrollHeight > ta.clientHeight + 2) {
        ta.style.height = ta.scrollHeight + 'px';
        const needWorldH = Math.ceil(ta.scrollHeight / cam.z);
        if (needWorldH > o.h) o.h = needWorldH;
      }
    } else if (o.type === 'frame') {
      ta.style.background = 'rgba(20,20,26,.96)';
      ta.style.border = '1px solid #32323e';
      ta.style.boxShadow = '0 8px 24px rgba(0,0,0,.7)';
      ta.style.color = o.tc || '#ffffff';
      ta.style.whiteSpace = 'pre';
      ta.style.left = sp.x + 'px';
      ta.style.top = sp.y + 'px';
      ta.style.padding = '6px 8px';
      ta.style.width = '240px';
      ta.style.height = '38px';
    } else if (isShape(o)) {
      ta.style.background = 'transparent';
      ta.style.border = 'none';
      ta.style.boxShadow = 'none';
      ta.style.color = o.tc || (((o.fillMode || 'soft') === 'solid' && isColorVeryLight(o.c || '#38bdf8')) ? '#111111' : '#f4f4f5');
      ta.style.whiteSpace = 'pre-wrap';
      ta.style.left = sp.x + 'px';
      ta.style.top = sp.y + 'px';
      ta.style.padding = `${12 * cam.z}px`;
      ta.style.width = Math.max(48, o.w * cam.z) + 'px';
      ta.style.height = Math.max(36, o.h * cam.z) + 'px';
    } else {
      ta.style.background = 'transparent';
      ta.style.border = 'none';
      ta.style.boxShadow = 'none';
      ta.style.color = o.tc || o.c || '#ffffff';
      ta.style.whiteSpace = 'pre-wrap';
      ta.style.overflowWrap = 'break-word';
      ta.style.wordBreak = 'break-word';
      ta.style.left = sp.x + 'px';
      ta.style.top = sp.y + 'px';
      const limW = o.type === 'note' ? getNoteMaxW() : getTextMaxW();
      const hasTxt = !!(o.t && o.t.length);
      const editWorldW = o.customW
        ? o.w
        : ((o.align === 'center' || o.align === 'right') ? o.w : Math.min(limW, Math.max(hasTxt ? o.w + 8 : Math.min(limW, 160), o.w)));
      ta.style.padding = `${6 * cam.z}px ${getTextPadX(editWorldW) * cam.z}px`;
      ta.style.width = Math.max(4, editWorldW * cam.z + 4) + 'px';
      ta.style.height = Math.max(28, o.h * cam.z + 4) + 'px';
      if (ta.scrollHeight > ta.clientHeight + 2) {
        ta.style.height = ta.scrollHeight + 'px';
        const needWorldH = Math.ceil(ta.scrollHeight / cam.z);
        if (needWorldH > o.h) o.h = needWorldH;
      }
    }
  };

  const applyModelTextRuns = (txt, rns, persistNow = false) => {
    const cleanRuns = normalizeRuns(rns, (txt || '').length);
    if (o.type === 'table' && o._cell) {
      const ck = o._cell.r + ',' + o._cell.c;
      if (o.cells[o._cell.r]) o.cells[o._cell.r][o._cell.c] = txt;
      if (cleanRuns) {
        o.cellRuns = o.cellRuns || {};
        o.cellRuns[ck] = cleanRuns;
      } else if (o.cellRuns) {
        delete o.cellRuns[ck];
      }
      fitTableToText(o);
    } else if (o.type === 'checklist' && o._clTarget) {
      if (o._clTarget.kind === 'title') {
        o.title = txt;
        if (cleanRuns) o.titleRuns = cleanRuns; else delete o.titleRuns;
        fitChecklist(o, true);
      } else if (o._clTarget.kind === 'item' && o.items[o._clTarget.idx]) {
        const it = o.items[o._clTarget.idx];
        it.t = txt;
        if (cleanRuns) it.runs = cleanRuns; else delete it.runs;
        fitChecklist(o, true);
        enforceFixedLinks(o.id);
      } else if (o._clTarget.kind === 'add') {
        o._clAddTxt = txt;
        o._clAddRuns = cleanRuns;
      }
    } else {
      o.t = txt;
      if (cleanRuns) o.runs = cleanRuns; else delete o.runs;
      if (o.type === 'note') fitNote(o);
      else if (o.type === 'text') fitText(o);
    }
    syncLayout();
    if (persistNow) { syncCurrentBoard(); persist(); scheduleFileAutoSave(); }
    draw();
  };

  const openedAt = performance.now();
  const richTarget = {
    el: ta,
    kind: 'canvas',
    singleLine,
    zoomScale: () => cam.z,
    getBaseStyle: getBaseStyleForEdit,
    getTextAndRuns: () => {
      if (o.type === 'table' && o._cell) {
        const ck = o._cell.r + ',' + o._cell.c;
        return { text: (o.cells[o._cell.r] && o.cells[o._cell.r][o._cell.c]) || '', runs: o.cellRuns && o.cellRuns[ck] };
      }
      if (o.type === 'checklist' && o._clTarget) {
        if (o._clTarget.kind === 'title') return { text: o.title || '', runs: o.titleRuns };
        if (o._clTarget.kind === 'item' && o.items[o._clTarget.idx]) {
          return { text: o.items[o._clTarget.idx].t || '', runs: o.items[o._clTarget.idx].runs };
        }
        return { text: o._clAddTxt || '', runs: o._clAddRuns };
      }
      return { text: o.t || '', runs: o.runs };
    },
    setTextAndRuns: (txt, rns, shouldCommit) => applyModelTextRuns(txt, rns, shouldCommit),
    onAfterRender: () => syncLayout(),
    shouldSubmitOnEnter: ev => {
      if (o.type === 'checklist' && o._clTarget) {
        return o._clTarget.kind !== 'item' ? true : !ev.shiftKey;
      }
      if (o.type === 'table') return !ev.shiftKey;
      if (o.type === 'frame') return true;
      return !!(ev.ctrlKey || ev.metaKey);
    },
    onRealBlur: () => {
      if (!editing) return;
      if (performance.now() - openedAt < 180) { ta.focus({ preventScroll: true }); return; }
      finishEdit();
    },
    savedSel: { start: initText.length, end: initText.length }
  };

  bindRichEditableBehaviors(richTarget);
  renderRunsToEditorDOM(ta, initText, initRuns, cam.z, null);

  o._ta = ta;
  o._syncLayout = syncLayout;
  activeRichTarget = richTarget;
  document.body.appendChild(ta);
  syncLayout();
  draw();

  ta.addEventListener('input', () => {
    const { text: curTxt, runs: curRuns } = extractTextAndRunsFromEditor(ta);
    const off = getEditorSelectionOffsets(ta);
    if (off) richTarget.savedSel = off;
    applyModelTextRuns(curTxt, curRuns, false);
  });
  ta.addEventListener('pointerdown', e => e.stopPropagation());
  ta.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); finishEdit(); return; }
    if (o.type === 'checklist' && o._clTarget) {
      const tgt = o._clTarget;
      const curState = extractTextAndRunsFromEditor(ta);
      const curOff = getEditorSelectionOffsets(ta) || { start: 0, end: 0 };
      if (tgt.kind === 'add') {
        if (e.key === 'Enter') {
          e.preventDefault();
          const tr = trimTextAndRuns(curState.text, curState.runs);
          if (tr.text) {
            o.items.push({ t: tr.text, done: false, ...(tr.runs ? { runs: tr.runs } : {}) });
            o._clAddTxt = '';
            o._clAddRuns = undefined;
            fitChecklist(o, true);
            enforceFixedLinks(o.id);
            commit();
            ta.innerHTML = '';
            richTarget.savedSel = { start: 0, end: 0 };
            syncLayout();
            draw();
          } else {
            finishEdit();
          }
          return;
        }
        if (e.key === 'ArrowUp' && o.items.length) {
          e.preventDefault();
          finishEdit();
          edit(o, { kind: 'item', idx: o.items.length - 1 });
          return;
        }
      } else if (tgt.kind === 'title') {
        if (e.key === 'Enter') {
          e.preventDefault();
          finishEdit();
          if (!o.items.length) edit(o, { kind: 'add' });
          return;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          finishEdit();
          edit(o, o.items.length ? { kind: 'item', idx: 0 } : { kind: 'add' });
          return;
        }
      } else if (tgt.kind === 'item') {
        const idx = tgt.idx;
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          const curTxt = curState.text.trim();
          if (!curTxt) {
            finishEdit();
            edit(o, { kind: 'add' });
          } else {
            finishEdit();
            o.items.splice(idx + 1, 0, { t: '', done: false });
            fitChecklist(o, true);
            enforceFixedLinks(o.id);
            commit();
            edit(o, { kind: 'item', idx: idx + 1 });
          }
          return;
        }
        if (e.key === 'Backspace' && curState.text === '') {
          e.preventDefault();
          finishEdit();
          if (idx > 0 && o.items[idx - 1]) edit(o, { kind: 'item', idx: idx - 1 });
          return;
        }
        if (e.key === 'ArrowUp' && curOff.start === 0 && curOff.end === 0) {
          e.preventDefault();
          finishEdit();
          edit(o, idx > 0 ? { kind: 'item', idx: idx - 1 } : { kind: 'title' });
          return;
        }
        if (e.key === 'ArrowDown' && curOff.start === curState.text.length && curOff.end === curState.text.length) {
          e.preventDefault();
          finishEdit();
          edit(o, idx + 1 < o.items.length ? { kind: 'item', idx: idx + 1 } : { kind: 'add' });
          return;
        }
      }
      return;
    }
    if (o.type === 'table' && o._cell) {
      if (e.key === 'Tab') {
        e.preventDefault();
        const { r, c } = o._cell;
        let nr = r, nc = c + (e.shiftKey ? -1 : 1);
        if (nc >= o.cols) { nc = 0; nr += 1; }
        if (nc < 0) { nc = o.cols - 1; nr -= 1; }
        finishEdit();
        if (nr >= o.rows && !e.shiftKey) { tableAddRow(o); commit(); }
        if (nr >= 0 && nr < o.rows) edit(o, { r: nr, c: nc });
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        const { r, c } = o._cell;
        finishEdit();
        if (r + 1 < o.rows) edit(o, { r: r + 1, c });
        return;
      }
    }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || o.type === 'frame')) { e.preventDefault(); finishEdit(); }
  });

  requestAnimationFrame(() => {
    ta.focus({ preventScroll: true });
    setEditorSelectionOffsets(ta, initText.length, initText.length);
  });
}

function finishEdit() {
  if (!editing) return;
  const o = editing, ta = o._ta, cell = o._cell, clTarget = o._clTarget;
  editing = null;
  if (activeRichTarget && activeRichTarget.el === ta) activeRichTarget = null;
  delete o._ta;
  delete o._syncLayout;
  delete o._cell;
  delete o._clTarget;
  delete o._clAddTxt;
  delete o._clAddRuns;
  const { text: val, runs: rawRuns } = extractTextAndRunsFromEditor(ta);
  ta.remove();

  if (o.type === 'table' && cell) {
    ensureTableMetrics(o);
    const ck = cell.r + ',' + cell.c;
    if (o.cells[cell.r]) o.cells[cell.r][cell.c] = val;
    const norm = normalizeRuns(rawRuns, val.length);
    if (norm) {
      o.cellRuns = o.cellRuns || {};
      o.cellRuns[ck] = norm;
    } else if (o.cellRuns) {
      delete o.cellRuns[ck];
    }
    recalcTableRules(o);
    fitTableToText(o);
    if (tcalcState.tableId === o.id && $('tableCalcPanel').classList.contains('open')) renderTableCalcPanel();
  } else if (o.type === 'checklist') {
    if (!Array.isArray(o.items)) o.items = [];
    const tr = trimTextAndRuns(val, rawRuns);
    if (clTarget && clTarget.kind === 'title') {
      o.title = tr.text || 'Checklist';
      if (tr.text && tr.runs) o.titleRuns = tr.runs; else delete o.titleRuns;
    } else if (clTarget && clTarget.kind === 'add') {
      if (tr.text) o.items.push({ t: tr.text, done: false, ...(tr.runs ? { runs: tr.runs } : {}) });
    } else if (clTarget && clTarget.kind === 'item') {
      if (o.items[clTarget.idx]) {
        if (!tr.text) o.items.splice(clTarget.idx, 1);
        else {
          o.items[clTarget.idx].t = tr.text;
          if (tr.runs) o.items[clTarget.idx].runs = tr.runs;
          else delete o.items[clTarget.idx].runs;
        }
      }
    }
    fitChecklist(o, true);
  } else if (o.type === 'frame') {
    const tr = trimTextAndRuns(val, rawRuns);
    o.t = tr.text || 'Seção';
    if (tr.text && tr.runs) o.runs = tr.runs; else delete o.runs;
  } else {
    o.t = val;
    const norm = normalizeRuns(rawRuns, val.length);
    if (norm) o.runs = norm; else delete o.runs;
    if (o.type === 'text') {
      if (!o.t.trim()) {
        objs = objs.filter(x => x !== o);
        sel.delete(o.id);
      } else fitText(o);
    } else if (o.type === 'note') {
      fitNote(o);
    }
  }
  enforceFixedLinks(o.id);
  commit();
  draw();
}

// ---------- Guias Magnéticas de Alinhamento (Smart Guides) ----------
function computeSmartSnap(movingIds, dx, dy, origList) {
  smartGuides = [];
  if (!origList.length) return { dx, dy };
  // Calcula bbox combinada original dos itens sendo movidos
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  origList.forEach(og => {
    if (og.type === 'arrow' || og.type === 'pen' || og.type === 'highlighter') return;
    x0 = Math.min(x0, og.x); y0 = Math.min(y0, og.y);
    x1 = Math.max(x1, og.x + og.w); y1 = Math.max(y1, og.y + og.h);
  });
  if (!isFinite(x0)) return { dx, dy };

  const bx = x0 + dx, by = y0 + dy, bw = x1 - x0, bh = y1 - y0;
  const mx = [bx, bx + bw / 2, bx + bw];
  const my = [by, by + bh / 2, by + bh];
  const tol = 5 / cam.z;
  let bestDx = 0, bestDy = 0, minAx = tol, minAy = tol;
  let gx = null, gy = null;

  for (const o of objs) {
    if (movingIds.has(o.id) || o.type === 'arrow' || o.type === 'pen' || o.type === 'highlighter' || o.kbClosed || o.calcClosed) continue;
    const ob = bbox(o);
    const ox = [ob.x, ob.x + ob.w / 2, ob.x + ob.w];
    const oy = [ob.y, ob.y + ob.h / 2, ob.y + ob.h];

    for (const a of mx) {
      for (const b of ox) {
        const diff = b - a;
        if (Math.abs(diff) < minAx) {
          minAx = Math.abs(diff);
          bestDx = diff;
          gx = { x1: b, y1: Math.min(by, ob.y) - 20, x2: b, y2: Math.max(by + bh, ob.y + ob.h) + 20 };
        }
      }
    }
    for (const a of my) {
      for (const b of oy) {
        const diff = b - a;
        if (Math.abs(diff) < minAy) {
          minAy = Math.abs(diff);
          bestDy = diff;
          gy = { x1: Math.min(bx, ob.x) - 20, y1: b, x2: Math.max(bx + bw, ob.x + ob.w) + 20, y2: b };
        }
      }
    }
  }
  if (gx) smartGuides.push(gx);
  if (gy) smartGuides.push(gy);
  return { dx: dx + bestDx, dy: dy + bestDy };
}

// ---------- Borracha (Apaga só Caneta & Marca-texto) ----------
function eraseStrokesAt(p) {
  const r = 12 / cam.z;
  let removed = false;
  objs = objs.filter(o => {
    if (o.locked || (o.type !== 'pen' && o.type !== 'highlighter')) return true;
    if (o.p.length === 1) {
      if (Math.hypot(p.x - o.p[0][0], p.y - o.p[0][1]) <= r) { removed = true; return false; }
      return true;
    }
    for (let i = 1; i < o.p.length; i++) {
      if (distSeg(p, { x: o.p[i - 1][0], y: o.p[i - 1][1] }, { x: o.p[i][0], y: o.p[i][1] }) <= r + (o.s || 3)) {
        removed = true;
        return false;
      }
    }
    return true;
  });
  return removed;
}

// ---------- Eventos de Mouse / Ponteiro ----------
function contrastColorForBoard(c) {
  const hex = (c || '#ffffff').toLowerCase();
  const lightBoard = isColorVeryLight(bgColor || '#000000');
  if (lightBoard && hex === '#ffffff') return '#111827';
  if (!lightBoard && hex === '#000000') return '#ffffff';
  return c;
}

let _bounceUpTimer = null;
let _lastCreateFinishTs = 0;
const BOUNCE_GUARD_MODES = new Set(['arrowNew', 'newshape', 'pen', 'eraser']);

function flushPendingPointerUp() {
  if (_bounceUpTimer) {
    clearTimeout(_bounceUpTimer);
    _bounceUpTimer = null;
  }
  if (drag && drag._awaitingBounce) {
    drag._awaitingBounce = false;
    finalizePointerUp();
  }
}
window.addEventListener('keydown', () => { if (_bounceUpTimer) flushPendingPointerUp(); }, true);

cv.addEventListener('pointerdown', e => {
  if (e.button === 0 && drag && drag._awaitingBounce && BOUNCE_GUARD_MODES.has(drag.mode)) {
    clearTimeout(_bounceUpTimer);
    _bounceUpTimer = null;
    drag._awaitingBounce = false;
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    return;
  }
  if (_bounceUpTimer) flushPendingPointerUp();
  const _bMsDown = (wbColorPrefs && typeof wbColorPrefs.mouseBounceMs === 'number') ? wbColorPrefs.mouseBounceMs : 55;
  if (e.button === 0 && _bMsDown > 0 && (performance.now() - _lastCreateFinishTs) < Math.min(50, _bMsDown)) return;

  setCalcFocus(false);
  if (typeof setKanbanFocus === 'function') setKanbanFocus(0);
  closePopovers();
  if (editing) {
    finishEdit();
    if (tool === 'select') return;
  }
  const sp = { x: e.clientX, y: e.clientY }, p = s2w(sp.x, sp.y);
  lastMouseWorld = p;

  if (e.button === 1 || tool === 'hand' || spaceDown) {
    cv.setPointerCapture(e.pointerId);
    drag = { mode: 'pan', sx: sp.x, sy: sp.y, cx: cam.x, cy: cam.y };
    return;
  }
  if (e.button !== 0) return;

  // Criação imediata: Texto, Post-it, Checklist
  if (tool === 'text') {
    e.preventDefault();
    const textCol = contrastColorForBoard(color);
    const o = { id: ++uid, type: 'text', x: p.x, y: p.y - 12, w: Math.min(getTextMaxW(), 140), h: 36, c: textCol, fs: fontSize, ff: fontFamily, t: '' };
    objs.push(o); sel = new Set([o.id]); finishToolToSelect(); edit(o);
    return;
  }
  if (tool === 'note') {
    e.preventDefault();
    const noteCol = color.toLowerCase() === '#ffffff' ? '#fef08a' : color;
    const defBorder = isColorVeryLight(noteCol) ? '#eab308' : '#ffffff';
    const initW = Math.min(getNoteMaxW(), 195);
    const o = { id: ++uid, type: 'note', x: p.x - initW / 2, y: p.y - 80, w: initW, h: 165, c: noteCol, bc: defBorder, s: 3, fs: 18, ff: fontFamily, t: '' };
    objs.push(o); sel = new Set([o.id]); finishToolToSelect(); edit(o);
    return;
  }
  if (tool === 'checklist') {
    e.preventDefault();
    const ckCol = color.toLowerCase() === '#ffffff' || color.toLowerCase() === '#000000' ? '#38bdf8' : color;
    const o = {
      id: ++uid, type: 'checklist', x: p.x - 140, y: p.y - 60, w: 280, h: 120,
      c: ckCol, bg: '#181820', hc: '#24242c', addBtnMode: 'black', s: 1.8, fs: 15, ff: fontFamily,
      title: getWbLang() === 'en' ? 'Tasks' : 'Tarefas', items: []
    };
    const defClTh = typeof getDefaultComponentTheme === 'function' ? getDefaultComponentTheme('checklist') : null;
    if (defClTh) applyQuickThemeToCanvasObj(o, defClTh);
    fitChecklist(o, true);
    objs.push(o); sel = new Set([o.id]); finishToolToSelect(); commit(); edit(o, { kind: 'add' });
    return;
  }

  cv.setPointerCapture(e.pointerId);

  if (tool === 'eraser') {
    const rem = eraseStrokesAt(p);
    drag = { mode: 'eraser', changed: rem };
    draw();
    return;
  }

  if (tool === 'select') {
    // 1) Se há 1 item selecionado: checa alça de rotação ↻, 4 cantos de resize, canto SE do texto, divisória de tabela ou alças de seta
    if (sel.size === 1) {
      const o = get([...sel][0]);
      if (o && !o.locked) {
        if (pickRotHandle(o, p)) {
          const c = objCenter(o);
          drag = {
            mode: 'rotate', o, cx: c.x, cy: c.y,
            startAng: Math.atan2(p.y - c.y, p.x - c.x),
            rot0: o.rot || 0
          };
          return;
        }
        if (o.type === 'text') {
          const tc = pickResizeCorner(o, p);
          if (tc) {
            const b = objBox(o), c = objCenter(o);
            if (tc === 'e' || tc === 'w') {
              drag = {
                mode: 'resize', o, corner: tc,
                cx0: c.x, cy0: c.y, rot: o.rot || 0,
                x0: b.x, y0: b.y, ax: tc === 'w' ? b.x + b.w : b.x, ay: b.y,
                w0: b.w, h0: b.h, lockAspect: false
              };
            } else {
              const ax = tc.includes('w') ? b.x + b.w : b.x;
              const ay = tc.includes('n') ? b.y + b.h : b.y;
              drag = {
                mode: 'textScale', o, corner: tc,
                cx0: c.x, cy0: c.y, rot: o.rot || 0,
                ax, ay, w0: b.w, h0: b.h, fs0: getFS(o),
                runs0: Array.isArray(o.runs) ? o.runs.map(r => ({ ...r })) : null,
                customW0: o.customW || 0,
                worldAnchor: toWorld(o, { x: ax, y: ay })
              };
            }
            return;
          }
        }
        if (isResizable(o)) {
          const corner = pickResizeCorner(o, p);
          if (corner) {
            const c = objCenter(o);
            const oppX = corner.includes('w') ? o.x + o.w : o.x;
            const oppY = corner.includes('n') ? o.y + o.h : o.y;
            const isCorner = CORNERS.includes(corner);
            drag = {
              mode: 'resize', o, corner,
              cx0: c.x, cy0: c.y, rot: o.rot || 0,
              x0: o.x, y0: o.y, ax: oppX, ay: oppY, w0: o.w, h0: o.h,
              noteHuggingH: o.type === 'note' ? (o.h <= getNoteMinHeight(o, o.w) + 6) : false,
              lockAspect: isCorner && (o.type === 'image' || ((o.type === 'square' || o.type === 'circle') && Math.abs(o.w - o.h) < 2))
            };
            return;
          }
        }
        if (o.type === 'table') {
          const divCol = pickTableColDivider(o, p);
          if (divCol !== null) {
            const c = objCenter(o);
            drag = {
              mode: 'colResize', o, colIdx: divCol,
              cx0: c.x, cy0: c.y, rot: o.rot || 0,
              lp0: toLocal(o, p),
              ratios0: [...o.colRatios]
            };
            return;
          }
        }
        if (o.type === 'arrow') {
          const g = arrowGeom(o);
          for (const k of ['a', 'b']) {
            const q = k === 'a' ? g.a : g.b;
            if (Math.hypot(p.x - q.x, p.y - q.y) < 10 / cam.z) {
              drag = { mode: 'arrowEnd', o, k };
              return;
            }
          }
          if (Math.hypot(p.x - g.mid.x, p.y - g.mid.y) < 10 / cam.z) {
            drag = { mode: 'arrowBend', o };
            return;
          }
        }
      }
    }

    // 2) Bolinhas laterais de conexão -> puxa seta
    const ch = pickConnectorHandle(p);
    if (ch) {
      const arrowCol = contrastColorForBoard(color);
      const o = {
        id: ++uid, type: 'arrow', c: arrowCol, s: strokeW, hs: defaultHeadSize, curved: defaultCurved, heads: 'end',
        a: { x: ch.pt.x, y: ch.pt.y, id: ch.o.id, side: ch.side },
        b: { x: p.x, y: p.y, id: 0, side: null }
      };
      objs.push(o); sel = new Set([o.id]);
      drag = { mode: 'arrowNew', o };
      draw();
      return;
    }

    // 2.5) Borda de imagem selecionada (sem bolinha) -> Cortar imagem!
    if (sel.size === 1) {
      const so = get([...sel][0]);
      const cropSide = pickCropEdge(so, p);
      if (cropSide) {
        const c = objCenter(so);
        const c0 = getCrop(so);
        const visW0 = Math.max(0.02, 1 - c0.l - c0.r), visH0 = Math.max(0.02, 1 - c0.t - c0.b);
        const fullW = so.w / visW0, fullH = so.h / visH0;
        const fullX = so.x - c0.l * fullW, fullY = so.y - c0.t * fullH;
        drag = {
          mode: 'crop', o: so, side: cropSide,
          cx0: c.x, cy0: c.y, rot: so.rot || 0,
          x0: so.x, y0: so.y, w0: so.w, h0: so.h,
          c0, fullX, fullY, fullW, fullH
        };
        draw();
        return;
      }
    }

    // 3) Selecionar objeto, clicar link, marcar checkbox ou mover
    const o = pick(p);
    if (o) {
      // Badge de link ou Ctrl+Clique em objeto com URL
      const badgeUrl = hitLinkBadge(o, p);
      const ctrlUrl = (e.ctrlKey || e.metaKey) ? extractUrl(o) : null;
      if (badgeUrl || ctrlUrl) {
        openExternalUrl(badgeUrl || ctrlUrl);
        return;
      }
      // Clique direto em caixinha de tarefa [ ] / ☑️
      if (tryToggleCheckboxAt(o, p)) {
        sel = expandSelectionWithGroups([o.id]);
        draw();
        return;
      }

      const wasSelected = sel.has(o.id) && sel.size === 1;
      let clClickTarget = null;
      if (o.type === 'checklist' && !o.locked) {
        const clHit = pickChecklistPart(o, p);
        if (clHit) {
          if (clHit.kind === 'del') {
            o.items.splice(clHit.idx, 1);
            fitChecklist(o, true);
            enforceFixedLinks(o.id);
            sel = expandSelectionWithGroups([o.id]);
            commit(); draw();
            return;
          }
          if (clHit.kind === 'clear') {
            o.items = (o.items || []).filter(x => !x.done);
            fitChecklist(o, true);
            enforceFixedLinks(o.id);
            sel = expandSelectionWithGroups([o.id]);
            commit(); draw();
            return;
          }
          if (clHit.kind === 'add') {
            sel = expandSelectionWithGroups([o.id]);
            draw();
            edit(o, { kind: 'add' });
            return;
          }
          if (clHit.kind === 'grip') {
            activeChecklistItem = { id: o.id, idx: clHit.idx };
            checklistTaskSelection = String(clHit.idx);
            sel = expandSelectionWithGroups([o.id]);
            drag = { mode: 'clReorder', o, fromIdx: clHit.idx, toIdx: clHit.idx };
            draw();
            return;
          }
          if (clHit.kind === 'title') clClickTarget = { kind: 'title' };
          else if (clHit.kind === 'text') {
            activeChecklistItem = { id: o.id, idx: clHit.idx };
            checklistTaskSelection = String(clHit.idx);
            clClickTarget = { kind: 'item', idx: clHit.idx };
          }
        }
      }
      if (o.type === 'table') {
        const tc = pickTableCell(o, p);
        if (tc) {
          activeTableCell = { id: o.id, r: tc.r, c: tc.c };
          if ($('tableCalcPanel').classList.contains('open') && tcalcState.tableId === o.id && tcalcState.pickMode) {
            handleTableCalcCellClick(o, tc.r, tc.c);
            sel = new Set([o.id]);
            draw();
            return;
          }
        }
      }
      if (e.shiftKey) {
        const grp = expandSelectionWithGroups([o.id]);
        if (sel.has(o.id)) grp.forEach(id => sel.delete(id));
        else grp.forEach(id => sel.add(id));
      } else if (!sel.has(o.id)) {
        sel = expandSelectionWithGroups([o.id]);
      }

      // Se o item está bloqueado, seleciona para permitir desbloquear, mas arrastar cria seleção marquee sem mover o bloqueado!
      const unlockedIds = [...sel].filter(id => { const x = get(id); return x && !x.locked; });
      if (!unlockedIds.length) {
        drag = { mode: 'marquee', p0: p, m: { x: p.x, y: p.y, w: 0, h: 0 }, keepLockedSel: o.id, moved: false };
        draw();
        return;
      }

      // Se um Frame está sendo movido (sem Alt), leva junto os filhos não-bloqueados (incluindo linhas/setas) dentro dele
      const movingSet = new Set(unlockedIds);
      if (!e.altKey) {
        const movedFrames = [];
        unlockedIds.forEach(id => {
          const fo = get(id);
          if (fo && fo.type === 'frame') {
            movedFrames.push(fo);
            objs.forEach(chObj => {
              if (chObj.id === fo.id || chObj.locked || chObj.type === 'arrow') return;
              const cb = bbox(chObj);
              const ccx = cb.x + cb.w / 2, ccy = cb.y + cb.h / 2;
              if (ccx >= fo.x && ccx <= fo.x + fo.w && ccy >= fo.y && ccy <= fo.y + fo.h) movingSet.add(chObj.id);
            });
          }
        });
        if (movedFrames.length) {
          getFixedClusterIds(movingSet).forEach(cid => {
            const co = get(cid);
            if (co && !co.locked) movingSet.add(cid);
          });
          const ptInMovedFrame = pt => movedFrames.some(fo => pt.x >= fo.x && pt.x <= fo.x + fo.w && pt.y >= fo.y && pt.y <= fo.y + fo.h);
          let addedArrow = true;
          while (addedArrow) {
            addedArrow = false;
            objs.forEach(chObj => {
              if (chObj.type !== 'arrow' || chObj.locked || movingSet.has(chObj.id)) return;
              const g = arrowGeom(chObj);
              if (!chObj.a.id && !chObj.b.id) {
                if (ptInMovedFrame(g.mid) || (ptInMovedFrame(g.a) && ptInMovedFrame(g.b))) {
                  movingSet.add(chObj.id);
                  addedArrow = true;
                }
              } else {
                const aMoves = chObj.a.id ? movingSet.has(chObj.a.id) : ptInMovedFrame(g.a);
                const bMoves = chObj.b.id ? movingSet.has(chObj.b.id) : ptInMovedFrame(g.b);
                if (aMoves && bMoves) {
                  movingSet.add(chObj.id);
                  addedArrow = true;
                }
              }
            });
          }
        }
      }

      // Inclui itens grudados por Seta Fixa no mesmo bloco de movimento
      getFixedClusterIds(movingSet).forEach(cid => {
        const co = get(cid);
        if (co && !co.locked) movingSet.add(cid);
      });

      const origSnaps = [...movingSet].map(i => {
        const cur = get(i);
        const snap = JSON.parse(JSON.stringify(cur));
        if (cur && cur.type === 'arrow') {
          const g = arrowGeom(cur);
          snap._ra = { x: g.a.x, y: g.a.y };
          snap._rb = { x: g.b.x, y: g.b.y };
        }
        return snap;
      });

      drag = {
        mode: 'move', p0: p, moved: false,
        clickEditCandidate: null,
        movingIds: movingSet,
        orig: origSnaps
      };
    } else {
      if (!e.shiftKey) sel = new Set();
      drag = { mode: 'marquee', p0: p, m: { x: p.x, y: p.y, w: 0, h: 0 } };
    }
    draw();
    return;
  }

  if (SHAPE_TOOLS.includes(tool) || tool === 'frame' || tool === 'table') {
    drag = { mode: 'newshape', p0: p, m: { x: p.x, y: p.y, w: 0, h: 0 } };
    return;
  }
  if (tool === 'pen' || tool === 'highlighter') {
    const strokeCol = (tool === 'highlighter' && color.toLowerCase() === '#ffffff') ? '#fef08a' : contrastColorForBoard(color);
    const o = { id: ++uid, type: tool, c: strokeCol, s: strokeW, p: [[p.x, p.y]] };
    objs.push(o);
    drag = { mode: 'pen', o };
    return;
  }
  if (LINE_TOOLS.includes(tool)) {
    const isLine = tool === 'line' || tool === 'line_curve';
    const isFixedTool = tool === 'fixed_link';
    const snap = snapTargetForArrow(p, 0, 0, isFixedTool);
    const arrowCol = contrastColorForBoard(color);
    const initFm = isLine ? defaultShapeFill : 'solid';
    const initSw = (isLine && initFm !== 'solid') ? Math.max(3, strokeW) : strokeW;
    const o = {
      id: ++uid, type: 'arrow', c: arrowCol, s: initSw, hs: defaultHeadSize,
      fillMode: initFm,
      curved: isFixedTool ? false : (tool === 'line_curve' ? true : (tool === 'line' ? false : defaultCurved)),
      heads: (isLine || isFixedTool) ? 'none' : 'end',
      lineStyle: 'solid',
      fixed: isFixedTool ? true : undefined,
      fixedGap: isFixedTool ? 14 : undefined,
      a: snap ? { x: p.x, y: p.y, id: snap.o.id, side: snap.side } : { x: p.x, y: p.y, id: 0, side: null },
      b: { x: p.x, y: p.y, id: 0, side: null }
    };
    objs.push(o); sel = new Set([o.id]);
    drag = { mode: 'arrowNew', o, p0: p };
    return;
  }
});

cv.addEventListener('pointermove', e => {
  const p = s2w(e.clientX, e.clientY);
  lastMouseWorld = p;
  if (drag && drag._awaitingBounce) return;

  if (!drag) {
    if (tool === 'eraser') { draw(); return; }
    if (tool === 'select') {
      hoverCorner = null; hoverRot = null; hoverCrop = null; hoverColDiv = null; hoverChecklist = null;
      let arrowMidHover = false;
      if (sel.size === 1) {
        const so = get([...sel][0]);
        if (so && !so.locked) {
          if (pickRotHandle(so, p)) hoverRot = so;
          else if (isResizable(so) || so.type === 'text') {
            const c = pickResizeCorner(so, p);
            if (c) hoverCorner = { o: so, corner: c };
            else if (so.type === 'table') {
              const cd = pickTableColDivider(so, p);
              if (cd !== null) hoverColDiv = { o: so, colIdx: cd };
            }
          } else if (so.type === 'arrow') {
            const g = arrowGeom(so);
            if (Math.hypot(p.x - g.mid.x, p.y - g.mid.y) < 10 / cam.z ||
                Math.hypot(p.x - g.a.x, p.y - g.a.y) < 10 / cam.z ||
                Math.hypot(p.x - g.b.x, p.y - g.b.y) < 10 / cam.z) arrowMidHover = true;
          }
        }
      }
      const ch = (hoverCorner || hoverRot || hoverColDiv || arrowMidHover) ? null : pickConnectorHandle(p);
      hoverHandle = ch;
      if (!hoverCorner && !hoverRot && !hoverColDiv && !ch && sel.size === 1) {
        const so = get([...sel][0]);
        const cs = pickCropEdge(so, p);
        if (cs) hoverCrop = { o: so, side: cs };
      }
      const picked = pick(p);
      if (!hoverCorner && !hoverRot && !hoverColDiv && !ch && !hoverCrop && picked && picked.type === 'checklist' && !picked.locked) {
        const clHit = pickChecklistPart(picked, p);
        if (clHit) hoverChecklist = { id: picked.id, kind: clHit.kind, idx: clHit.idx };
      }
      hoverObj = hoverCorner ? hoverCorner.o : (hoverRot ? hoverRot : (hoverColDiv ? hoverColDiv.o : (ch ? ch.o : (hoverCrop ? hoverCrop.o : (picked && isConnectable(picked) ? picked : null)))));

      if (hoverRot) cv.style.cursor = 'grab';
      else if (hoverCorner) cv.style.cursor = getResizeCursor(hoverCorner.corner, hoverCorner.o.rot || 0);
      else if (hoverColDiv) cv.style.cursor = 'col-resize';
      else if (arrowMidHover) cv.style.cursor = 'grab';
      else if (ch) cv.style.cursor = 'crosshair';
      else if (hoverCrop) cv.style.cursor = (hoverCrop.side === 'left' || hoverCrop.side === 'right') ? 'ew-resize' : 'ns-resize';
      else if (picked && hitLinkBadge(picked, p)) cv.style.cursor = 'pointer';
      else if (hoverChecklist && ['chk','del','clear','add'].includes(hoverChecklist.kind)) cv.style.cursor = 'pointer';
      else if (hoverChecklist && hoverChecklist.kind === 'grip') cv.style.cursor = 'grab';
      else if (hoverChecklist && ['title','text'].includes(hoverChecklist.kind) && sel.has(picked.id)) cv.style.cursor = 'text';
      else if (picked) cv.style.cursor = picked.locked ? 'default' : 'move';
      else cv.style.cursor = 'default';
      draw();
    } else if (LINE_TOOLS.includes(tool)) {
      const snap = snapTargetForArrow(p, 0, 0, tool === 'fixed_link');
      hoverObj = snap ? snap.o : null;
      hoverHandle = snap ? { o: snap.o, side: snap.side } : null;
      draw();
    }
    return;
  }

  switch (drag.mode) {
    case 'pan':
      cam.x = drag.cx + e.clientX - drag.sx;
      cam.y = drag.cy + e.clientY - drag.sy;
      break;
    case 'eraser':
      if (eraseStrokesAt(p)) drag.changed = true;
      break;
    case 'rotate': {
      const ang = Math.atan2(p.y - drag.cy, p.x - drag.cx);
      let nr = drag.rot0 + (ang - drag.startAng);
      if (e.shiftKey) {
        const step = Math.PI / 12; // 15 graus
        nr = Math.round(nr / step) * step;
      }
      drag.o.rot = nr;
      break;
    }
    case 'move': {
      let dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
      if (Math.hypot(dx, dy) * cam.z > 3) drag.moved = true;
      if (!drag.moved) break;
      if (!e.altKey) {
        const snapped = computeSmartSnap(drag.movingIds, dx, dy, drag.orig);
        dx = snapped.dx; dy = snapped.dy;
      } else smartGuides = [];

      const singleArrowMove = drag.movingIds.size === 1;
      drag.orig.forEach(og => {
        const o = get(og.id);
        if (!o) return;
        if (o.type === 'pen' || o.type === 'highlighter') o.p = og.p.map(q => [q[0] + dx, q[1] + dy]);
        else if (o.type === 'arrow') {
          ['a', 'b'].forEach(k => {
            if (!og[k].id) {
              o[k].x = og[k].x + dx;
              o[k].y = og[k].y + dy;
            } else if (singleArrowMove && !drag.movingIds.has(og[k].id)) {
              const refPt = (k === 'a' ? og._ra : og._rb) || og[k];
              o[k].id = 0;
              o[k].side = null;
              o[k].x = refPt.x + dx;
              o[k].y = refPt.y + dy;
              o.fixed = false;
            }
          });
        } else {
          o.x = og.x + dx; o.y = og.y + dy;
        }
      });
      break;
    }
    case 'textScale': {
      const { o, corner, cx0, cy0, rot, ax, ay, w0, h0, fs0, runs0, customW0, worldAnchor } = drag;
      const lp = rotPt(p, cx0, cy0, -rot);
      const rawW = corner.includes('w') ? (ax - lp.x) : (lp.x - ax);
      const rawH = corner.includes('n') ? (ay - lp.y) : (lp.y - ay);
      const scale = (rawW * w0 + rawH * h0) / Math.max(1, w0 * w0 + h0 * h0);
      const newFs = Math.round(Math.max(1, Math.min(999, fs0 * Math.max(0.05, scale))));
      const ratio = newFs / Math.max(1, fs0);
      o.fs = newFs;
      fontSize = newFs;
      if ($('defFontSizeInput')) $('defFontSizeInput').value = newFs;
      if (runs0 && runs0.length) {
        o.runs = runs0.map(r => r.fs ? { ...r, fs: Math.round(Math.max(1, Math.min(999, r.fs * ratio))) } : { ...r });
      }
      if (customW0) {
        o.customW = Math.max(1, Math.round(customW0 * ratio));
      }
      fitText(o);
      const offX = corner.includes('w') ? -o.w / 2 : o.w / 2;
      const offY = corner.includes('n') ? -o.h / 2 : o.h / 2;
      const c = Math.cos(rot), s = Math.sin(rot);
      const wcx = worldAnchor.x + offX * c - offY * s;
      const wcy = worldAnchor.y + offX * s + offY * c;
      o.x = wcx - o.w / 2;
      o.y = wcy - o.h / 2;
      enforceFixedLinks(o.id);
      break;
    }
    case 'colResize': {
      const { o, colIdx, cx0, cy0, rot, lp0, ratios0 } = drag;
      const lp = rotPt(p, cx0, cy0, -rot);
      const deltaRatio = (lp.x - lp0.x) / Math.max(1, o.w);
      const minR = Math.min(0.45, 52 / Math.max(120, o.w));
      const pairSum = ratios0[colIdx - 1] + ratios0[colIdx];
      const leftR = Math.max(minR, Math.min(pairSum - minR, ratios0[colIdx - 1] + deltaRatio));
      o.colRatios[colIdx - 1] = leftR;
      o.colRatios[colIdx] = pairSum - leftR;
      ensureTableMetrics(o);
      break;
    }
    case 'resize': {
      const { o, corner, cx0, cy0, rot, x0, y0, ax, ay, w0, h0, noteHuggingH, lockAspect } = drag;
      const lp = rotPt(p, cx0, cy0, -rot);
      const maxW = Infinity;
      const minW = o.type === 'table' ? o.cols * 56
        : (o.type === 'checklist' ? 220
        : ((o.type === 'note' || o.type === 'text') ? 2
        : ((o.type === 'brace_left' || o.type === 'brace_right') ? 16 : 36)));
      let minH = o.type === 'table' ? getTableMinRowsH(o).reduce((a, b) => a + b, 0) : 32;
      let nx, ny, nw, nh;

      if (corner === 'e' || corner === 'w') {
        nw = Math.min(maxW, Math.max(minW, corner === 'e' ? (lp.x - x0) : ((x0 + w0) - lp.x)));
        nx = corner === 'e' ? x0 : ((x0 + w0) - nw);
        if (o.type === 'text') {
          o.customW = Math.round(nw);
          nh = getTextMinHeight(o, nw);
        } else if (o.type === 'note') {
          o.customW = Math.round(nw);
          minH = getNoteMinHeight(o, nw);
          nh = noteHuggingH ? minH : Math.max(minH, h0);
        } else {
          if (o.type === 'checklist') minH = getChecklistLayout({ ...o, w: nw }).minH;
          nh = Math.max(minH, h0);
        }
        ny = y0;
        if (o.type === 'square') o.type = 'rect';
        else if (o.type === 'circle') o.type = 'ellipse';
      } else if (corner === 's' || corner === 'n') {
        nx = x0; nw = Math.min(maxW, w0);
        if (o.type === 'checklist') minH = getChecklistLayout({ ...o, w: nw }).minH;
        else if (o.type === 'note') minH = getNoteMinHeight(o, nw);
        if (corner === 's') {
          nh = Math.max(minH, lp.y - y0);
          ny = y0;
        } else {
          nh = Math.max(minH, (y0 + h0) - lp.y);
          ny = (y0 + h0) - nh;
        }
        if (o.type === 'square') o.type = 'rect';
        else if (o.type === 'circle') o.type = 'ellipse';
      } else {
        const rawW = corner.includes('w') ? (ax - lp.x) : (lp.x - ax);
        const rawH = corner.includes('n') ? (ay - lp.y) : (lp.y - ay);
        if ((lockAspect && !e.altKey) || e.shiftKey) {
          const clampedRawW = Math.min(maxW, Math.max(minW, rawW));
          if (o.type === 'checklist') minH = getChecklistLayout({ ...o, w: clampedRawW }).minH;
          else if (o.type === 'note') minH = getNoteMinHeight(o, clampedRawW);
          const minScale = Math.max(minW / w0, minH / h0);
          const maxScale = maxW < Infinity ? (maxW / w0) : Infinity;
          const s = Math.min(maxScale, Math.max(minScale, (rawW * w0 + rawH * h0) / (w0 * w0 + h0 * h0)));
          nw = w0 * s; nh = Math.max(minH, h0 * s);
          if (o.type === 'note') o.customW = Math.round(nw);
        } else {
          nw = Math.min(maxW, Math.max(minW, rawW));
          if (o.type === 'checklist') minH = getChecklistLayout({ ...o, w: nw }).minH;
          else if (o.type === 'note') {
            o.customW = Math.round(nw);
            minH = getNoteMinHeight(o, nw);
          }
          nh = Math.max(minH, rawH);
        }
        nx = corner.includes('w') ? ax - nw : ax;
        ny = corner.includes('n') ? ay - nh : ay;
      }

      const wc = rotPt({ x: nx + nw / 2, y: ny + nh / 2 }, cx0, cy0, rot);
      o.w = nw; o.h = nh;
      o.x = wc.x - nw / 2; o.y = wc.y - nh / 2;
      if (o.type === 'note' || o.type === 'text') {
        _textNoteBoundCache.set(o, `${o.w}|${o.fs}|${o.ff}|${o.bold ? 1 : 0}|${o.italic ? 1 : 0}|${runsCacheKey(o.runs)}|${o.t || ''}`);
      }
      if (o.type === 'table') ensureTableMetrics(o);
      if (o.type === 'checklist') fitChecklist(o, false);
      enforceFixedLinks(o.id);
      break;
    }
    case 'crop': {
      const { o, side, cx0, cy0, rot, x0, y0, w0, h0, c0, fullX, fullY, fullW, fullH } = drag;
      const lp = rotPt(p, cx0, cy0, -rot);
      const minW = Math.min(20, fullW * 0.06), minH = Math.min(20, fullH * 0.06);
      let l = c0.l, t = c0.t, r = c0.r, b = c0.b;
      let nx = x0, ny = y0, nw = w0, nh = h0;

      if (side === 'right') {
        const rightX = Math.max(x0 + minW, Math.min(fullX + fullW, lp.x));
        nw = rightX - x0;
        r = Math.max(0, 1 - l - (nw / fullW));
      } else if (side === 'left') {
        const fixedRight = x0 + w0;
        const leftX = Math.min(fixedRight - minW, Math.max(fullX, lp.x));
        nx = leftX; nw = fixedRight - leftX;
        l = Math.max(0, 1 - r - (nw / fullW));
      } else if (side === 'bottom') {
        const bottomY = Math.max(y0 + minH, Math.min(fullY + fullH, lp.y));
        nh = bottomY - y0;
        b = Math.max(0, 1 - t - (nh / fullH));
      } else if (side === 'top') {
        const fixedBottom = y0 + h0;
        const topY = Math.min(fixedBottom - minH, Math.max(fullY, lp.y));
        ny = topY; nh = fixedBottom - topY;
        t = Math.max(0, 1 - b - (nh / fullH));
      }

      const wc = rotPt({ x: nx + nw / 2, y: ny + nh / 2 }, cx0, cy0, rot);
      o.w = nw; o.h = nh;
      o.x = wc.x - nw / 2; o.y = wc.y - nh / 2;
      if (l < 1e-4 && t < 1e-4 && r < 1e-4 && b < 1e-4) delete o.crop;
      else o.crop = { l, t, r, b };
      break;
    }
    case 'arrowBend': {
      const o = drag.o;
      o.curved = true;
      delete o.cOff;
      const base = arrowGeom(o).mid;
      o.cOff = { x: p.x - base.x, y: p.y - base.y };
      break;
    }
    case 'marquee': {
      const a = drag.p0;
      if (Math.hypot(p.x - a.x, p.y - a.y) * cam.z > 4) drag.moved = true;
      drag.m = { x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.abs(p.x - a.x), h: Math.abs(p.y - a.y) };
      break;
    }
    case 'newshape': {
      const a = drag.p0;
      if (isSquareLikeTool(tool) || (e.shiftKey && SHAPE_TOOLS.includes(tool))) {
        const side = Math.max(Math.abs(p.x - a.x), Math.abs(p.y - a.y));
        drag.m = {
          x: p.x < a.x ? a.x - side : a.x,
          y: p.y < a.y ? a.y - side : a.y,
          w: side, h: side
        };
      } else {
        drag.m = { x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.abs(p.x - a.x), h: Math.abs(p.y - a.y) };
      }
      break;
    }
    case 'pen':
      drag.o.p.push([p.x, p.y]);
      break;
    case 'arrowNew': {
      let targetP = p;
      const snap = snapTargetForArrow(p, drag.o.a.id, drag.o.id, !!drag.o.fixed);
      if (snap) {
        drag.o.b.x = p.x; drag.o.b.y = p.y;
        drag.o.b.id = snap.o.id; drag.o.b.side = snap.side;
        hoverObj = snap.o; drag.snapSide = snap.side;
      } else {
        if (e.shiftKey) {
          const ref = drag.o.a.id ? arrowGeom(drag.o).a : drag.o.a;
          const dx = p.x - ref.x, dy = p.y - ref.y, dist = Math.hypot(dx, dy);
          if (dist > 0) {
            const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
            targetP = { x: ref.x + Math.cos(ang) * dist, y: ref.y + Math.sin(ang) * dist };
          }
        }
        drag.o.b.x = targetP.x; drag.o.b.y = targetP.y;
        drag.o.b.id = 0; drag.o.b.side = null; hoverObj = null; drag.snapSide = null;
      }
      break;
    }
    case 'arrowEnd': {
      const o = drag.o, k = drag.k, other = k === 'a' ? 'b' : 'a';
      const snap = snapTargetForArrow(p, o[other].id, o.id, !!o.fixed);
      if (snap) {
        o[k].x = p.x; o[k].y = p.y;
        o[k].id = snap.o.id; o[k].side = snap.side;
        hoverObj = snap.o; drag.snapSide = snap.side;
      } else {
        let targetP = p;
        if (e.shiftKey) {
          const g = arrowGeom(o);
          const ref = other === 'a' ? g.a : g.b;
          const dx = p.x - ref.x, dy = p.y - ref.y, dist = Math.hypot(dx, dy);
          if (dist > 0) {
            const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
            targetP = { x: ref.x + Math.cos(ang) * dist, y: ref.y + Math.sin(ang) * dist };
          }
        }
        o[k].x = targetP.x; o[k].y = targetP.y;
        o[k].id = 0; o[k].side = null; hoverObj = null; drag.snapSide = null;
      }
      break;
    }
    case 'clReorder': {
      const lp = toLocal(drag.o, p);
      const lay = getChecklistLayout(drag.o);
      let toIdx = lay.rows.length;
      for (let i = 0; i < lay.rows.length; i++) {
        if (lp.y < lay.rows[i].y + lay.rows[i].h / 2) { toIdx = i; break; }
      }
      drag.toIdx = toIdx;
      break;
    }
  }
  draw();
});

cv.addEventListener('pointerup', e => {
  if (!drag) return;
  if (drag.viaMouseHoldBtn !== undefined && e.button !== drag.viaMouseHoldBtn) return;
  const bounceMs = (wbColorPrefs && typeof wbColorPrefs.mouseBounceMs === 'number') ? wbColorPrefs.mouseBounceMs : 55;
  if (bounceMs > 0 && BOUNCE_GUARD_MODES.has(drag.mode)) {
    drag._awaitingBounce = true;
    clearTimeout(_bounceUpTimer);
    _bounceUpTimer = setTimeout(() => {
      _bounceUpTimer = null;
      if (drag && drag._awaitingBounce) {
        drag._awaitingBounce = false;
        finalizePointerUp();
      }
    }, bounceMs);
    return;
  }
  finalizePointerUp();
});

cv.addEventListener('pointercancel', () => {
  if (_bounceUpTimer) flushPendingPointerUp();
  else if (drag) finalizePointerUp();
});

function finalizePointerUp() {
  if (!drag) return;
  const d = drag;
  drag = null;
  smartGuides = [];
  if (BOUNCE_GUARD_MODES.has(d.mode)) _lastCreateFinishTs = performance.now();

  if (d.mode === 'marquee') {
    if (d.keepLockedSel && !d.moved) {
      sel = expandSelectionWithGroups([d.keepLockedSel]);
    } else if (d.m.w > 2 || d.m.h > 2) {
      if (d.keepLockedSel) sel = new Set();
      const hitIds = [];
      objs.forEach(o => {
        if (o.type === 'kanban' || o.type === 'calc') return;
        if (o.type === 'frame' && o.locked) return;
        const b = bbox(o), m = d.m;
        if (b.x < m.x + m.w && b.x + b.w > m.x && b.y < m.y + m.h && b.y + b.h > m.y) hitIds.push(o.id);
      });
      expandSelectionWithGroups(hitIds).forEach(id => sel.add(id));
    }
  } else if (d.mode === 'newshape') {
    const m = d.m;
    if (tool === 'table') {
      const tCol = (color === '#ffffff' || color === '#000000') ? '#38bdf8' : color;
      const w = m.w < 18 ? 420 : m.w;
      const h = m.h < 18 ? 164 : m.h;
      const x = m.w < 18 ? d.p0.x - w / 2 : m.x;
      const y = m.h < 18 ? d.p0.y - h / 2 : m.y;
      const tb = createDefaultTable(x, y, w, h, tCol);
      tb.ff = fontFamily;
      const defTbTh = typeof getDefaultComponentTheme === 'function' ? getDefaultComponentTheme('table') : null;
      if (defTbTh) applyQuickThemeToCanvasObj(tb, defTbTh);
      objs.push(tb);
      sel = new Set([tb.id]);
      finishToolToSelect();
      commit();
    } else {
      const isFrame = tool === 'frame';
      const objType = tool;
      const fm = isFrame ? 'soft' : defaultShapeFill;
      const [defW, defH] = isFrame ? [420, 280] : (SHAPE_DEFAULTS[tool] || [150, 100]);
      const shapeCol = isFrame ? (color === '#ffffff' ? '#71717a' : color) : (color === '#000000' ? '#38bdf8' : color);
      const clickCreate = m.w < 14 && m.h < 14;
      const w = clickCreate ? defW : m.w;
      const h = clickCreate ? defH : (isSquareLikeTool(tool) ? w : m.h);
      const x = clickCreate ? d.p0.x - w / 2 : m.x;
      const y = clickCreate ? d.p0.y - h / 2 : m.y;
      const sw = isFrame ? 2 : (fm === 'solid' ? 0 : (fm === 'none' ? Math.max(3, strokeW) : strokeW));
      const o = {
        id: ++uid, type: objType, x, y,
        w, h,
        c: shapeCol, s: sw, fillMode: fm,
        fs: isFrame ? 15 : 18, ff: fontFamily, t: isFrame ? (getWbLang() === 'en' ? 'Section' : 'Seção') : ''
      };
      if (isFrame) objs.unshift(o); else objs.push(o);
      sel = new Set([o.id]);
      finishToolToSelect();
      commit();
    }
  } else if (d.mode === 'pen') {
    if (d.o.p.length > 2) d.o.p = simplify(d.o.p);
    finishToolToSelect();
    commit();
  } else if (d.mode === 'eraser') {
    finishToolToSelect();
    if (d.changed) commit();
  } else if (d.mode === 'arrowNew') {
    const o = d.o;
    const g = arrowGeom(o);
    const screenDist = Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y) * cam.z;
    if (o.fixed) {
      if (o.a.id && o.b.id && o.a.id !== o.b.id) {
        const objA = get(o.a.id), objB = get(o.b.id);
        if (objA && objB) {
          o.a.side = o.a.side || bestSide(objA, objCenter(objB));
          o.b.side = oppositeSide(o.a.side);
          enforceFixedLinks(o.a.id);
        }
        sel = new Set([o.id]);
        finishToolToSelect();
        commit();
      } else {
        objs = objs.filter(x => x !== o);
        sel.delete(o.id);
        if (screenDist >= 12) {
          finishToolToSelect();
          showKbToast('Arraste de um item até outro para grudar com a Seta Fixa');
        }
      }
    } else if (screenDist < 12 && !o.b.id) {
      objs = objs.filter(x => x !== o);
      sel.delete(o.id);
    } else {
      sel = new Set([o.id]);
      finishToolToSelect();
      commit();
    }
  } else if (['arrowEnd','arrowBend','resize','textScale','colResize','crop','rotate'].includes(d.mode)) {
    if (d.mode === 'arrowEnd' && d.o && d.o.fixed) {
      if (d.o.a.id && d.o.b.id && d.o.a.id !== d.o.b.id) {
        const fixedKey = d.k === 'b' ? 'a' : 'b';
        const movedKey = d.k;
        const fixedObj = get(d.o[fixedKey].id), movedObj = get(d.o[movedKey].id);
        if (fixedObj && movedObj) {
          d.o[fixedKey].side = d.o[fixedKey].side || bestSide(fixedObj, objCenter(movedObj));
          d.o[movedKey].side = oppositeSide(d.o[fixedKey].side);
          enforceFixedLinks(fixedObj.id);
        }
      } else {
        d.o.fixed = false;
      }
    }
    commit();
  } else if (d.mode === 'clReorder') {
    const items = d.o && d.o.items;
    if (Array.isArray(items) && d.toIdx !== d.fromIdx && d.toIdx !== d.fromIdx + 1) {
      const [moved] = items.splice(d.fromIdx, 1);
      const ins = d.toIdx > d.fromIdx ? d.toIdx - 1 : d.toIdx;
      items.splice(ins, 0, moved);
      fitChecklist(d.o, true);
      commit();
    }
  } else if (d.mode === 'move') {
    if (d.moved) commit();
    else if (d.clickEditCandidate) {
      if (d.clickEditCandidate.clTarget) edit(d.clickEditCandidate.o, d.clickEditCandidate.clTarget);
      else edit(d.clickEditCandidate);
      return;
    }
  } else if (d.mode === 'pan') {
    syncCurrentBoard(); persist(); scheduleFileAutoSave();
  }
  if (typeof _restoreToolAfterDrag !== 'undefined' && _restoreToolAfterDrag) {
    const rt = _restoreToolAfterDrag;
    _restoreToolAfterDrag = null;
    if (tool !== rt) setTool(rt);
    return;
  }
  draw();
}

function simplify(pts) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const l = out[out.length - 1];
    if (Math.hypot(pts[i][0] - l[0], pts[i][1] - l[1]) > 1.5) out.push(pts[i]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// Duplo clique: nunca edita em Mover (H), e em Selecionar (V) só edita item existente (sem criar texto no vazio)
cv.addEventListener('dblclick', e => {
  if (tool === 'hand' || spaceDown) return;
  const p = s2w(e.clientX, e.clientY);
  const o = pick(p);
  if (o && !o.locked && (tool === 'select' || tool === 'text')) {
    if (o.type === 'table') {
      sel = new Set([o.id]);
      edit(o, pickTableCell(o, p) || { r: 0, c: 0 });
    } else if (o.type === 'checklist') {
      const clHit = pickChecklistPart(o, p);
      const target = clHit && clHit.kind === 'title' ? { kind: 'title' }
        : (clHit && clHit.kind === 'text' ? { kind: 'item', idx: clHit.idx } : { kind: 'add' });
      sel = new Set([o.id]);
      edit(o, target);
    } else if (['note','text','frame'].includes(o.type) || isShape(o)) {
      sel = new Set([o.id]);
      edit(o);
    }
  } else if (!o && tool === 'text') {
    const textCol = contrastColorForBoard(color);
    const t = { id: ++uid, type: 'text', x: p.x, y: p.y - 12, w: Math.min(getBoxTextMaxW(), 140), h: 36, c: textCol, fs: fontSize, t: '' };
    objs.push(t); sel = new Set([t.id]); setTool('select'); edit(t);
  }
});

// Menu de Botão Direito (Context Menu)
cv.addEventListener('contextmenu', e => {
  e.preventDefault();
  closePopovers();
  const p = s2w(e.clientX, e.clientY);
  const o = pick(p);
  if (o && !sel.has(o.id)) {
    sel = expandSelectionWithGroups([o.id]);
    draw();
  }
  const menu = $('ctxMenu');
  menu.innerHTML = '';
  const addItem = (label, kbd, fn, danger = false) => {
    const b = document.createElement('button');
    if (danger) b.style.color = '#f87171';
    b.innerHTML = `<span>${label}</span>${kbd ? `<span class="kbd">${kbd}</span>` : ''}`;
    b.onclick = () => { menu.style.display = 'none'; fn(); };
    menu.appendChild(b);
  };
  const addSep = () => { const d = document.createElement('div'); d.className = 'm-sep'; menu.appendChild(d); };

  if (sel.size > 0) {
    const items = [...sel].map(get).filter(Boolean);
    const one = items.length === 1 ? items[0] : null;
    if (one && !one.locked && one.type === 'table') {
      const cell = pickTableCell(one, p) || getActiveCellForTable(one);
      activeTableCell = { id: one.id, r: cell.r, c: cell.c };
      draw();
      addItem('✏️ Editar célula', 'Enter', () => edit(one, cell));
      addItem('🧮 Configurar Cálculos da Tabela...', '', () => openTableCalcPanel(one));
      addItem('🎨 Pintar esta Célula c/ cor atual', '', () => { setTableColorScope('cell'); applyColor(color, false, 'fill'); });
      addItem('🎨 Pintar esta Linha c/ cor atual', '', () => { setTableColorScope('row'); applyColor(color, false, 'fill'); });
      addItem('🎨 Pintar esta Coluna c/ cor atual', '', () => { setTableColorScope('col'); applyColor(color, false, 'fill'); });
      addSep();
      addItem('➕ Adicionar Linha', '', () => modifySelectedTables(o => { tableAddRow(o); recalcTableRules(o); }));
      addItem('➕ Adicionar Coluna', '', () => modifySelectedTables(o => { tableAddCol(o); recalcTableRules(o); }));
      if (one.rows > 1) addItem('➖ Remover Última Linha', '', () => modifySelectedTables(o => { tableDelRow(o); recalcTableRules(o); }));
      if (one.cols > 1) addItem('➖ Remover Última Coluna', '', () => modifySelectedTables(o => { tableDelCol(o); recalcTableRules(o); }));
      addSep();
    } else if (one && !one.locked && one.type === 'checklist') {
      addItem('➕ Adicionar tarefa', '', () => edit(one, { kind: 'add' }));
      addItem('✏️ Renomear título', '', () => edit(one, { kind: 'title' }));
      const doneCnt = (one.items || []).filter(x => x.done).length;
      if (doneCnt > 0) {
        addItem(`🧹 Limpar concluídas (${doneCnt})`, '', () => {
          one.items = (one.items || []).filter(x => !x.done);
          fitChecklist(one, true);
          enforceFixedLinks(one.id);
          commit(); draw();
        });
      }
      addSep();
    } else if (one && !one.locked && (['text','note','frame'].includes(one.type) || isShape(one))) {
      addItem('✏️ Editar texto / itens', 'Enter', () => edit(one));
    }
    if (items.some(o => !o.locked && ['note','text','checklist','table'].includes(o.type))) {
      addItem('🔤 Ordenar Lista A → Z', '', () => sortSelectedItems('az'));
      addItem('🔤 Ordenar Lista Z → A', '', () => sortSelectedItems('za'));
      addItem('🔢 Ordenar Lista 1 → 9 (Menor→Maior)', '', () => sortSelectedItems('19'));
      addItem('🔢 Ordenar Lista 9 → 1 (Maior→Menor)', '', () => sortSelectedItems('91'));
      addSep();
    }
    if (one && !one.locked && one.type === 'image') {
      addItem(cropModeId === one.id ? '✅ Concluir Corte da Imagem' : '✂️ Cortar Bordas da Imagem', '', () => {
        cropModeId = (cropModeId === one.id) ? 0 : one.id;
        draw();
      });
    }
    addItem('📋 Copiar', 'Ctrl+C', () => copySelected());
    addItem('✂️ Recortar', 'Ctrl+X', () => { copySelected(); deleteSelected(); });
    addItem('⧉ Duplicar', 'Ctrl+D', () => dup());
    addSep();
    if (items.length >= 2 || (items[0].groupId && items.every(x => x.groupId === items[0].groupId))) {
      const grouped = items[0].groupId && items.every(x => x.groupId === items[0].groupId);
      addItem(grouped ? '🔓 Desagrupar' : '🔗 Agrupar itens', 'Ctrl+G', () => toggleGroupSelected());
    }
    addItem('🔗 Adicionar / Editar Link', '', () => promptLinkForSelected());
    if (one && extractUrl(one)) {
      addItem('🌐 Abrir Link em Nova Aba', 'Ctrl+Click', () => openExternalUrl(extractUrl(one)));
    }
    if (items.some(x => x.type === 'image' && hasCrop(x) && !x.locked)) {
      addItem('✂️ Resetar Corte da Imagem', '', () => resetCropSelected());
    }
    addItem('⬆ Trazer para Frente', ']', () => bringToFront());
    addItem('⬇ Enviar para Trás', '[', () => sendToBack());
    addItem(items.every(x => x.locked) ? '🔓 Desbloquear' : '🔒 Bloquear posição', 'Ctrl+L', () => toggleLockSelected());
    addSep();
    if (!items.every(x => x.locked)) addItem('🗑 Excluir', 'Del', () => deleteSelected(), true);
  } else {
    if (clipObjs.length) addItem('📋 Colar aqui', 'Ctrl+V', () => pasteInternalAt(p));
    addItem('T Novo Texto aqui', 'T', () => {
      const t = { id: ++uid, type: 'text', x: p.x, y: p.y - 12, w: Math.min(getBoxTextMaxW(), 140), h: 36, c: '#ffffff', fs: fontSize, t: '' };
      objs.push(t); sel = new Set([t.id]); edit(t);
    });
    addItem('🗒 Novo Post-it aqui', 'N', () => {
      const initW = Math.min(getNoteMaxW(), 195);
      const n = { id: ++uid, type: 'note', x: p.x - initW / 2, y: p.y - 80, w: initW, h: 165, c: '#fef08a', bc: '#eab308', s: 3, fs: 18, t: '' };
      objs.push(n); sel = new Set([n.id]); edit(n);
    });
    addItem('☑ Novo Checklist aqui', 'L', () => {
      const ck = { id: ++uid, type: 'checklist', x: p.x - 140, y: p.y - 60, w: 280, h: 120, c: '#38bdf8', bg: '#181820', s: 1.8, fs: 15, ff: fontFamily, title: 'Tarefas', items: [] };
      fitChecklist(ck, true); objs.push(ck); sel = new Set([ck.id]); commit(); edit(ck, { kind: 'add' });
    });
    addItem('▦ Nova Tabela aqui', 'G', () => {
      const tb = createDefaultTable(p.x - 210, p.y - 82, 420, 164, '#38bdf8');
      objs.push(tb); sel = new Set([tb.id]); commit(); draw();
    });
    addItem('⊞ Novo Frame / Seção aqui', 'F', () => {
      const fr = { id: ++uid, type: 'frame', x: p.x - 200, y: p.y - 140, w: 400, h: 280, c: '#71717a', s: 2, fillMode: 'soft', fs: 15, t: 'Nova Seção' };
      objs.unshift(fr); sel = new Set([fr.id]); commit(); draw();
    });
    addItem('📋 Novo Kanban aqui', 'K', () => createKanbanAt(p.x - 480, p.y - 270));
    addItem('🖼 Subir Imagem do PC...', '', () => $('imgFileInput').click());
    addSep();
    addItem('🎯 Centralizar Conteúdo', '', () => fitAll());
  }

  menu.style.display = 'flex';
  const mw = menu.offsetWidth || 220, mh = menu.offsetHeight || 220;
  menu.style.left = Math.min(innerWidth - mw - 12, e.clientX) + 'px';
  menu.style.top = Math.min(innerHeight - mh - 12, e.clientY) + 'px';
});

// Zoom & Modo Trackpad
cv.addEventListener('wheel', e => {
  e.preventDefault();
  if (editing) finishEdit();
  const isTrackpad = !!(wbColorPrefs && wbColorPrefs.trackpadMode);
  const zSpd = (wbColorPrefs && Number(wbColorPrefs.zoomSpeed)) || 1;
  if (isTrackpad && !e.ctrlKey && !e.metaKey) {
    cam.x -= e.deltaX;
    cam.y -= e.deltaY;
    syncCurrentBoard();
    persist();
    draw();
    return;
  }
  const baseRate = (e.ctrlKey || e.metaKey) ? 0.01 : 0.0015;
  const f = Math.exp(-e.deltaY * baseRate * zSpd);
  const nz = Math.min(8, Math.max(0.08, cam.z * f));
  cam.x = e.clientX - (e.clientX - cam.x) * nz / cam.z;
  cam.y = e.clientY - (e.clientY - cam.y) * nz / cam.z;
  cam.z = nz;
  syncCurrentBoard();
  persist();
  draw();
}, { passive: false });

$('zoomVal').onclick = () => {
  const c = s2w(innerWidth / 2, innerHeight / 2);
  cam.z = 1;
  cam.x = innerWidth / 2 - c.x;
  cam.y = innerHeight / 2 - c.y;
  syncCurrentBoard(); persist(); draw();
};

// ---------- Copiar, Colar, Duplicar e Excluir ----------
function cloneSet(ids, dx, dy) {
  const n = [], map = {}, grpMap = {};
  ids.forEach(i => {
    const src = typeof i === 'object' ? i : get(i);
    if (!src) return;
    const resolvedArrow = src.type === 'arrow' ? arrowGeom(src) : null;
    const o = JSON.parse(JSON.stringify(src));
    const oldId = o.id;
    o.id = ++uid;
    o.locked = false;
    map[oldId] = o.id;
    if (o.groupId) {
      if (!grpMap[o.groupId]) grpMap[o.groupId] = ++uid;
      o.groupId = grpMap[o.groupId];
    }
    if (o.type === 'pen' || o.type === 'highlighter') o.p = o.p.map(q => [q[0] + dx, q[1] + dy]);
    else if (o.type === 'arrow') {
      if (resolvedArrow) {
        o.a.x = resolvedArrow.a.x + dx; o.a.y = resolvedArrow.a.y + dy;
        o.b.x = resolvedArrow.b.x + dx; o.b.y = resolvedArrow.b.y + dy;
      } else {
        ['a', 'b'].forEach(k => { o[k].x += dx; o[k].y += dy; });
      }
    }
    else { o.x += dx; o.y += dy; }
    n.push(o);
  });
  n.forEach(o => {
    if (o.type === 'arrow') ['a', 'b'].forEach(k => {
      if (o[k].id) {
        o[k].id = map[o[k].id] || 0;
        if (!o[k].id) { o[k].side = null; o.fixed = false; }
      }
    });
  });
  return n;
}

function copySelected() {
  if (!sel.size) return;
  clipObjs = [...sel].map(get).filter(Boolean).map(o => JSON.parse(JSON.stringify(o)));
  clipToken = '__WB_CLIP__:' + Date.now() + '_' + (++uid);
  if (isDesktopApp && window.pywebview && window.pywebview.api && window.pywebview.api.mark_internal_copy) {
    window.pywebview.api.mark_internal_copy(clipToken);
  } else if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(clipToken).catch(() => {});
  }
}

function pasteInternalAt(targetWorld = null) {
  if (!clipObjs.length) return false;
  let dx = 32, dy = 32;
  if (targetWorld) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    clipObjs.forEach(o => {
      const b = bbox(o);
      x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
    });
    if (isFinite(x0)) {
      dx = targetWorld.x - (x0 + x1) / 2;
      dy = targetWorld.y - (y0 + y1) / 2;
    }
  }
  const created = cloneSet(clipObjs, dx, dy);
  objs.push(...created);
  sel = new Set(created.map(o => o.id));
  // Atualiza offset p/ próximas colagens em cascata
  if (!targetWorld) clipObjs = created.map(o => JSON.parse(JSON.stringify(o)));
  commit(); draw();
  return true;
}

function dup() {
  if (!sel.size) return;
  const created = cloneSet([...sel], 30, 30);
  objs.push(...created);
  sel = new Set(created.map(o => o.id));
  commit(); draw();
}

function deleteSelected() {
  const toDel = new Set([...sel].filter(id => { const o = get(id); return o && !o.locked; }));
  if (!toDel.size) return;
  objs = objs.filter(o => !toDel.has(o.id));
  objs.forEach(o => {
    if (o.type === 'arrow') ['a', 'b'].forEach(q => {
      if (o[q].id && !get(o[q].id)) { o[q].id = 0; o[q].side = null; o.fixed = false; }
    });
  });
  sel = new Set([...sel].filter(id => !toDel.has(id)));
  commit(); draw();
}

// ---------- Busca Rápida (Ctrl+F) ----------
function openSearch() {
  const box = $('searchBox');
  box.style.display = 'flex';
  const sbBtn = $('searchBtn');
  const r = sbBtn ? sbBtn.getBoundingClientRect() : null;
  if (r && r.width > 0 && r.height > 0) {
    const bw = box.offsetWidth || 320;
    const bh = box.offsetHeight || 40;
    const openUp = (r.top + r.height / 2) > innerHeight / 2;
    const left = Math.max(8, Math.min(innerWidth - bw - 8, r.left + r.width / 2 - bw / 2));
    const top = openUp ? Math.max(8, r.top - bh - 10) : Math.min(innerHeight - bh - 8, r.bottom + 10);
    box.style.left = Math.round(left) + 'px';
    box.style.top = Math.round(top) + 'px';
    box.style.right = 'auto';
  } else {
    box.style.top = '58px';
    box.style.right = '12px';
    box.style.left = 'auto';
  }
  $('searchInput').focus();
  $('searchInput').select();
  runSearch($('searchInput').value);
}
function closeSearch() {
  $('searchBox').style.display = 'none';
  searchMatches = []; searchIdx = -1;
}
function runSearch(q) {
  syncCurrentBoard();
  searchMatches = [];
  const term = (q || '').trim().toLowerCase();
  if (!term) { $('searchCount').textContent = '0/0'; return; }

  boards.forEach(b => {
    (b.objs || []).forEach(o => {
      if (o.type === 'kanban') {
        const kbHay = [
          o.name || '',
          ...(o.cols || []).flatMap(col => [
            col.title || '',
            ...(col.cards || []).flatMap(cd => [
              cd.title || '', cd.desc || '',
              ...(cd.tags || []).map(tg => tg.text || ''),
              ...(cd.checklist || []).map(ck => ck.text || '')
            ])
          ])
        ].join(' ').toLowerCase();
        if (kbHay.includes(term)) searchMatches.push({ boardId: b.id, objId: o.id });
        return;
      }
      const tableTxt = Array.isArray(o.cells) ? o.cells.flat().join(' ') : '';
      const hay = [o.t || '', o.title || '', o.link || '', tableTxt, ...(o.items || []).map(it => it.t || '')].join(' ').toLowerCase();
      if (hay.includes(term)) searchMatches.push({ boardId: b.id, objId: o.id });
    });
  });
  if (searchMatches.length) {
    searchIdx = 0;
    focusSearchMatch(0);
  } else {
    searchIdx = -1;
    $('searchCount').textContent = '0/0';
  }
}
function focusSearchMatch(idx) {
  if (!searchMatches.length) return;
  searchIdx = (idx + searchMatches.length) % searchMatches.length;
  const m = searchMatches[searchIdx];
  $('searchCount').textContent = `${searchIdx + 1}/${searchMatches.length}`;
  if (m.boardId !== activeBoardId) switchBoard(m.boardId);
  const o = get(m.objId);
  if (!o) return;
  if (o.type === 'kanban') {
    focusKanban(o, false);
    return;
  }
  sel = new Set([o.id]);
  const b = bbox(o);
  const z = Math.min(1.6, Math.max(0.7, cam.z));
  cam.z = z;
  cam.x = innerWidth / 2 - (b.x + b.w / 2) * z;
  cam.y = innerHeight / 2 - (b.y + b.h / 2) * z;
  draw();
}

$('searchBtn').onclick = openSearch;
$('searchClose').onclick = closeSearch;
$('searchInput').addEventListener('input', e => runSearch(e.target.value));
$('searchInput').addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Escape') closeSearch();
  if (e.key === 'Enter') focusSearchMatch(searchIdx + (e.shiftKey ? -1 : 1));
});
$('searchNext').onclick = () => focusSearchMatch(searchIdx + 1);
$('searchPrev').onclick = () => focusSearchMatch(searchIdx - 1);

