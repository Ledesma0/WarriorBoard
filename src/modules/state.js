// ---------- Cores (Interna & Borda), Grossura, Ponta da Seta e Curva ----------
function getActiveStyleHex() {
  const items = [...sel].map(get).filter(Boolean);
  const one = items.length === 1 ? items[0] : null;
  if (one && one.type === 'checklist') {
    if (checklistColorTarget === 'header') {
      const cardBg = one.bg || '#181820';
      return normalizeHex6(one.hc || mixHexColors(cardBg, isColorVeryLight(cardBg) ? '#000000' : '#ffffff', 0.08));
    }
    if (checklistColorTarget === 'border') return normalizeHex6(one.c || '#38bdf8');
    if (checklistColorTarget === 'task') {
      const arr = Array.isArray(one.items) ? one.items : [];
      const idx = checklistTaskSelection === 'all' ? 0 : Math.max(0, Math.min(arr.length - 1, parseInt(checklistTaskSelection, 10) || 0));
      const it = arr[idx];
      if (checklistTaskSubTarget === 'tc') {
        return normalizeHex6((it && it.tc) || one.tc || (isColorVeryLight((it && it.bg) || one.bg || '#181820') ? '#111827' : '#f4f4f5'));
      }
      return normalizeHex6((it && it.bg) || one.bg || '#181820');
    }
    return normalizeHex6(one.bg || '#181820');
  }
  if (one && styleColorTarget === 'border') {
    if (one.type === 'note') return normalizeHex6(one.bc || (isColorVeryLight(one.c || '#fef08a') ? '#eab308' : '#ffffff'));
    if (one.type === 'table') return normalizeHex6(one.c || '#38bdf8');
    if (one.type === 'arrow') return normalizeHex6(one.bc || ((one.fillMode === 'none' || one.fillMode === 'soft') ? (one.c || color) : '#000000'));
    return normalizeHex6(one.bc || one.c || color);
  }
  if (one && one.type === 'table') {
    const rc = getActiveCellForTable(one);
    if (tableColorScope === 'cell') return normalizeHex6(getEffectiveCellBg(one, rc.r, rc.c));
    if (tableColorScope === 'row') return normalizeHex6((one.rowColors && one.rowColors[rc.r]) || one.bg || '#141419');
    if (tableColorScope === 'col') return normalizeHex6((one.colColors && one.colColors[rc.c]) || one.bg || '#141419');
    return normalizeHex6(one.bg || '#141419');
  }
  return normalizeHex6(one ? (one.c || color) : color);
}

function renderColorButtons() {
  const curHex = getActiveStyleHex();
  renderWbPaletteGrid($('colsGrid'), {
    getCurrent: () => getActiveStyleHex(),
    onPick: (c, isFinal) => applyColor(c, isFinal, 'auto')
  });
  const items = [...sel].map(get).filter(Boolean);
  const canQuickTheme = items.length > 0 && items.every(o => o.type === 'table' || o.type === 'checklist');
  const qtWrap = $('styleQuickThemesWrap');
  if (qtWrap) {
    qtWrap.style.display = canQuickTheme ? 'flex' : 'none';
    if (canQuickTheme) {
      renderQuickThemesBar(qtWrap, {
        getCurrentTheme: () => extractQuickThemeFromCanvasObj(items[0]),
        onApply: th => {
          let changed = false;
          items.forEach(o => { if (applyQuickThemeToCanvasObj(o, th)) changed = true; });
          if (changed) { commit(); updateContextBar(); renderColorButtons(); draw(); }
        },
        onRefresh: () => { updateContextBar(); renderColorButtons(); }
      });
    }
  }
  if ($('styleDot')) $('styleDot').style.background = color;
  if ($('colorPicker')) $('colorPicker').value = curHex;
  if ($('pickerPreview')) $('pickerPreview').style.background = curHex;
}

function getEffectiveCellTextColor(o, r, c) {
  const ck = r + ',' + c;
  if (o.cellTextColors && o.cellTextColors[ck]) return o.cellTextColors[ck];
  if (o.rowTextColors && o.rowTextColors[r]) return o.rowTextColors[r];
  if (o.colTextColors && o.colTextColors[c]) return o.colTextColors[c];
  if (o.tc) return o.tc;
  const cellBg = getEffectiveCellBg(o, r, c);
  return isColorVeryLight(cellBg) ? '#111111' : '#f4f4f5';
}

function applyTableScopedTextColor(o, c) {
  const rc = getActiveCellForTable(o);
  if (tableColorScope === 'cell') {
    o.cellTextColors = o.cellTextColors || {};
    o.cellTextColors[rc.r + ',' + rc.c] = c;
  } else if (tableColorScope === 'row') {
    o.rowTextColors = o.rowTextColors || {};
    o.rowTextColors[rc.r] = c;
    if (o.cellTextColors) { for (let ci = 0; ci < o.cols; ci++) delete o.cellTextColors[rc.r + ',' + ci]; }
  } else if (tableColorScope === 'col') {
    o.colTextColors = o.colTextColors || {};
    o.colTextColors[rc.c] = c;
    if (o.cellTextColors) { for (let ri = 0; ri < o.rows; ri++) delete o.cellTextColors[ri + ',' + rc.c]; }
  } else {
    o.tc = c;
  }
}

function getEffectiveCellAlign(o, r, c) {
  const ck = r + ',' + c;
  if (o.cellAligns && o.cellAligns[ck]) return o.cellAligns[ck];
  if (o.rowAligns && o.rowAligns[r]) return o.rowAligns[r];
  if (o.colAligns && o.colAligns[c]) return o.colAligns[c];
  if (o.align) return o.align;
  return r === 0 ? 'center' : 'left';
}

function applyTableScopedAlign(o, al) {
  const rc = getActiveCellForTable(o);
  if (tableColorScope === 'cell') {
    o.cellAligns = o.cellAligns || {};
    o.cellAligns[rc.r + ',' + rc.c] = al;
  } else if (tableColorScope === 'row') {
    o.rowAligns = o.rowAligns || {};
    o.rowAligns[rc.r] = al;
    if (o.cellAligns) { for (let ci = 0; ci < o.cols; ci++) delete o.cellAligns[rc.r + ',' + ci]; }
  } else if (tableColorScope === 'col') {
    o.colAligns = o.colAligns || {};
    o.colAligns[rc.c] = al;
    if (o.cellAligns) { for (let ri = 0; ri < o.rows; ri++) delete o.cellAligns[ri + ',' + rc.c]; }
  } else {
    o.align = al;
    delete o.cellAligns;
    delete o.rowAligns;
    delete o.colAligns;
  }
}

function applyChecklistScopedColor(o, c, targetMode) {
  if (!o || o.type !== 'checklist') return false;
  if (targetMode === 'border') {
    o.c = c;
    if (o.s === 0) o.s = 1.8;
    return true;
  }
  if (targetMode === 'header') {
    o.hc = c;
    return true;
  }
  if (targetMode === 'task') {
    if (!Array.isArray(o.items) || !o.items.length) return false;
    const applyOne = it => {
      if (!it) return;
      if (checklistTaskSubTarget === 'tc') it.tc = c;
      else it.bg = c;
    };
    if (checklistTaskSelection === 'all') {
      o.items.forEach(applyOne);
    } else {
      const idx = Math.max(0, Math.min(o.items.length - 1, parseInt(checklistTaskSelection, 10) || 0));
      applyOne(o.items[idx]);
    }
    return true;
  }
  o.bg = c;
  return true;
}

function applyColor(c, saveCustom = false, mode = 'auto') {
  const items = [...sel].map(get).filter(Boolean);
  const onlyChecklist = items.length > 0 && items.every(o => o.type === 'checklist');
  const effectiveMode = mode === 'auto'
    ? (onlyChecklist ? checklistColorTarget : styleColorTarget)
    : mode;
  if (!['border','header','task'].includes(effectiveMode)) color = c;

  if (saveCustom) {
    pushRecentColor(c);
    if (!PRESET_COLORS.includes(c.toLowerCase()) && !customColors.includes(c.toLowerCase())) {
      customColors.unshift(c.toLowerCase());
      if (customColors.length > 8) customColors.pop();
      persist();
    }
  }
  if (sel.size) {
    let changed = false;
    sel.forEach(id => {
      const o = get(id);
      if (!o || o.locked || o.type === 'image') return;
      if (o.type === 'checklist') {
        const clTgt = ['bg','header','task','border'].includes(effectiveMode)
          ? effectiveMode
          : (effectiveMode === 'fill' ? 'bg' : 'border');
        if (applyChecklistScopedColor(o, c, clTgt)) changed = true;
      } else if (effectiveMode === 'border' && (['note','frame'].includes(o.type) || isShape(o))) {
        o.bc = c;
        if (!o.s) o.s = 3;
        changed = true;
      } else if (effectiveMode === 'border' && o.type === 'arrow') {
        o.bc = c;
        if (!o.bw && o.fillMode !== 'none' && o.fillMode !== 'soft') o.bw = 2;
        changed = true;
      } else if (effectiveMode === 'border' && o.type === 'table') {
        o.c = c;
        changed = true;
      } else if (effectiveMode === 'fill' && o.type === 'table') {
        applyTableScopedColor(o, c);
        changed = true;
      } else {
        o.c = c;
        if (o.type === 'text') o.tc = c;
        changed = true;
      }
    });
    if (changed && saveCustom) commit();
    else if (changed) { syncCurrentBoard(); persist(); }
  }
  if (editing && editing._ta && !['border','header'].includes(effectiveMode)) {
    if (editing.type === 'table') applyTableScopedColor(editing, c);
    else if (editing.type === 'checklist') {
      applyChecklistScopedColor(editing, c, effectiveMode === 'task' ? 'task' : 'bg');
    } else {
      editing.c = c;
      if (editing.type === 'text') editing.tc = c;
      editing._ta.style.color = editing.tc || (editing.type === 'note' ? (isColorVeryLight(c) ? '#111111' : '#ffffff') : c);
    }
  }
  updateContextBar();
  renderColorButtons();
  draw();
}

function applyTextColor(c, shouldCommit = false) {
  if (shouldCommit) pushRecentColor(c);
  if (activeRichTarget && hasActiveRichRangeSelection()) {
    const keepFocus = shouldCommit;
    applyPatchToActiveSelection({ c }, shouldCommit, keepFocus);
    if ($('ctxTextColor')) $('ctxTextColor').value = normalizeHex6(c, '#ffffff');
    if ($('ctxTextColorDot')) {
      $('ctxTextColorDot').style.background = c;
      $('ctxTextColorDot').style.color = isColorVeryLight(c) ? '#111111' : '#ffffff';
    }
    return;
  }
  let changed = false;
  sel.forEach(id => {
    const o = get(id);
    if (!o || o.locked) return;
    if (o.type === 'table') {
      applyTableScopedTextColor(o, c);
      changed = true;
    } else if (o.type === 'checklist') {
      if (checklistColorTarget === 'task' && Array.isArray(o.items) && o.items.length) {
        if (checklistTaskSelection === 'all') o.items.forEach(it => { it.tc = c; });
        else {
          const idx = Math.max(0, Math.min(o.items.length - 1, parseInt(checklistTaskSelection, 10) || 0));
          if (o.items[idx]) o.items[idx].tc = c;
        }
      } else {
        o.tc = c;
      }
      changed = true;
    } else if (o.type === 'text') {
      o.tc = c;
      o.c = c;
      changed = true;
    } else if (['note','frame'].includes(o.type) || isShape(o)) {
      o.tc = c;
      changed = true;
    }
  });
  if (editing && editing._ta) {
    if (editing.type === 'table') applyTableScopedTextColor(editing, c);
    else if (editing.type === 'checklist' && editing._clTarget && editing._clTarget.kind === 'item') {
      const it = editing.items && editing.items[editing._clTarget.idx];
      if (it) it.tc = c;
    } else {
      editing.tc = c;
      if (editing.type === 'text') editing.c = c;
    }
    if (editing._syncLayout) editing._syncLayout();
    changed = true;
  }
  if (changed && shouldCommit) commit();
  updateContextBar();
  draw();
}

$('ctxTextColor').addEventListener('input', e => applyTextColor(e.target.value, false));
$('ctxTextColor').addEventListener('change', e => applyTextColor(e.target.value, true));
$('ctxClearTextColor').onclick = () => {
  if (activeRichTarget && hasActiveRichRangeSelection()) {
    applyPatchToActiveSelection({ c: null }, true, true);
    return;
  }
  let changed = false;
  sel.forEach(id => {
    const o = get(id);
    if (!o || o.locked) return;
    if (o.type === 'table') {
      const rc = getActiveCellForTable(o);
      if (tableColorScope === 'cell' && o.cellTextColors) { delete o.cellTextColors[rc.r + ',' + rc.c]; changed = true; }
      else if (tableColorScope === 'row') {
        if (o.rowTextColors) delete o.rowTextColors[rc.r];
        if (o.cellTextColors) { for (let ci = 0; ci < o.cols; ci++) delete o.cellTextColors[rc.r + ',' + ci]; }
        changed = true;
      } else if (tableColorScope === 'col') {
        if (o.colTextColors) delete o.colTextColors[rc.c];
        if (o.cellTextColors) { for (let ri = 0; ri < o.rows; ri++) delete o.cellTextColors[ri + ',' + rc.c]; }
        changed = true;
      } else {
        delete o.tc; delete o.cellTextColors; delete o.rowTextColors; delete o.colTextColors;
        changed = true;
      }
    } else if (o.tc) {
      delete o.tc;
      changed = true;
    }
  });
  if (editing && editing._syncLayout) editing._syncLayout();
  if (changed) { commit(); draw(); }
};

$('colorPicker').addEventListener('input', e => applyColor(e.target.value, false, 'auto'));
$('colorPicker').addEventListener('change', e => applyColor(e.target.value, true, 'auto'));
$('ctxColor').addEventListener('input', e => applyColor(e.target.value, false, 'auto'));
$('ctxColor').addEventListener('change', e => applyColor(e.target.value, true, 'auto'));
$('ctxBorderColor').addEventListener('input', e => applyColor(e.target.value, false, 'border'));
$('ctxBorderColor').addEventListener('change', e => applyColor(e.target.value, true, 'border'));

bindSubColorInput($('ctxTextColor'), 'Cor da Escrita');
bindSubColorInput($('ctxArrowBorderCol'), 'Borda da Seta');
bindSubColorInput($('calcBgColInp'), 'Fundo da Calculadora');
bindSubColorInput($('calcBtnColInp'), 'Botões da Calculadora');
bindSubColorInput($('calcNumColInp'), 'Números da Calculadora');

function getArrowHeadSize(o) {
  return o.hs !== undefined ? o.hs : Math.round(Math.max(7, (o.s || 3) * 1.6 + 5));
}

function applyHeadSize(val, shouldCommit = false) {
  const num = Math.max(6, Math.min(48, Number(val) || 14));
  defaultHeadSize = num;
  $('defHeadSizeRange').value = num;
  $('defHeadSizeVal').textContent = num + 'px';
  $('ctxHeadSize').value = num;
  $('ctxHeadSizeVal').textContent = num + 'px';
  if (sel.size) {
    let changed = false;
    sel.forEach(id => {
      const o = get(id);
      if (o && !o.locked && o.type === 'arrow') {
        o.hs = num;
        changed = true;
      }
    });
    if (changed && shouldCommit) commit();
    else if (shouldCommit) { persist(); scheduleFileAutoSave(); }
    draw();
  } else if (shouldCommit) {
    persist();
    scheduleFileAutoSave();
  }
}
$('defHeadSizeRange').addEventListener('input', e => applyHeadSize(e.target.value, false));
$('defHeadSizeRange').addEventListener('change', e => applyHeadSize(e.target.value, true));
$('ctxHeadSize').addEventListener('input', e => applyHeadSize(e.target.value, false));
$('ctxHeadSize').addEventListener('change', e => applyHeadSize(e.target.value, true));

function setCurvedState(curved) {
  defaultCurved = curved;
  $('defStraightBtn').classList.toggle('on', !curved);
  $('defCurvedBtn').classList.toggle('on', curved);
  let changed = false;
  sel.forEach(id => {
    const o = get(id);
    if (o && !o.locked && o.type === 'arrow') {
      o.curved = curved;
      if (!curved) delete o.cOff;
      changed = true;
    }
  });
  if (changed) commit();
  draw();
}
$('defStraightBtn').onclick = () => setCurvedState(false);
$('defCurvedBtn').onclick = () => setCurvedState(true);
$('ctxStraight').onclick = () => setCurvedState(false);
$('ctxCurved').onclick = () => setCurvedState(true);
$('ctxResetBend').onclick = () => {
  sel.forEach(id => { const o = get(id); if (o && o.type === 'arrow') delete o.cOff; });
  commit(); draw();
};

document.querySelectorAll('[data-heads]').forEach(btn => btn.onclick = () => {
  const h = btn.dataset.heads;
  let changed = false;
  sel.forEach(id => { const o = get(id); if (o && !o.locked && o.type === 'arrow') { o.heads = h; changed = true; } });
  if (changed) { commit(); draw(); }
});

document.querySelectorAll('[data-lstyle]').forEach(btn => btn.onclick = () => {
  const ls = btn.dataset.lstyle;
  let changed = false;
  sel.forEach(id => { const o = get(id); if (o && !o.locked && o.type === 'arrow') { o.lineStyle = ls; changed = true; } });
  if (changed) { commit(); draw(); }
});

$('ctxArrowBorderCol').addEventListener('input', e => applyColor(e.target.value, false, 'border'));
$('ctxArrowBorderCol').addEventListener('change', e => applyColor(e.target.value, true, 'border'));

function applyArrowBorderWidth(val, shouldCommit = false) {
  const bw = Math.max(0, Math.min(10, Number(val) || 0));
  $('ctxArrowBorderW').value = bw;
  $('ctxArrowBorderWVal').textContent = bw + 'px';
  let changed = false;
  sel.forEach(id => {
    const o = get(id);
    if (o && !o.locked && o.type === 'arrow') {
      o.bw = bw;
      if (bw > 0 && !o.bc) o.bc = $('ctxArrowBorderCol').value || '#000000';
      changed = true;
    }
  });
  if (changed && shouldCommit) commit();
  draw();
}
$('ctxArrowBorderW').addEventListener('input', e => applyArrowBorderWidth(e.target.value, false));
$('ctxArrowBorderW').addEventListener('change', e => applyArrowBorderWidth(e.target.value, true));

$('ctxFixedToggle').onclick = () => {
  let changed = false;
  sel.forEach(id => {
    const o = get(id);
    if (!o || o.locked || o.type !== 'arrow') return;
    if (o.fixed) {
      o.fixed = false;
      changed = true;
    } else if (o.a.id && o.b.id && o.a.id !== o.b.id) {
      const objA = get(o.a.id), objB = get(o.b.id);
      if (!objA || !objB || objA.type === 'arrow' || objB.type === 'arrow') return;
      o.fixed = true;
      o.curved = false;
      delete o.cOff;
      o.fixedGap = o.fixedGap || 14;
      o.a.side = o.a.side || bestSide(objA, objCenter(objB));
      o.b.side = oppositeSide(o.a.side);
      enforceFixedLinks(o.a.id);
      changed = true;
    }
  });
  if (changed) { commit(); draw(); }
};

function applyFixedGap(val, shouldCommit = false) {
  const gap = Math.max(6, Math.min(40, Number(val) || 14));
  $('ctxFixedGap').value = gap;
  $('ctxFixedGapVal').textContent = gap + 'px';
  let changed = false;
  sel.forEach(id => {
    const o = get(id);
    if (o && !o.locked && o.type === 'arrow' && o.fixed && o.a.id && o.b.id) {
      o.fixedGap = gap;
      enforceFixedLinks(o.a.id);
      changed = true;
    }
  });
  if (changed && shouldCommit) commit();
  draw();
}
$('ctxFixedGap').addEventListener('input', e => applyFixedGap(e.target.value, false));
$('ctxFixedGap').addEventListener('change', e => applyFixedGap(e.target.value, true));

document.querySelectorAll('[data-fill]').forEach(btn => btn.onclick = () => {
  const fm = btn.dataset.fill;
  let changed = false;
  sel.forEach(id => {
    const o = get(id);
    if (o && !o.locked && (o.type === 'frame' || isShape(o) || (o.type === 'arrow' && !o.fixed))) {
      o.fillMode = fm;
      if (fm === 'none' && (!o.s || o.s < 1)) o.s = 3;
      changed = true;
    }
  });
  if (changed) { commit(); updateContextBar(); draw(); }
});

function applyStroke(val, shouldCommit = false) {
  const num = Number(val);
  strokeW = Math.max(1, num);
  $('strokeRange').value = strokeW;
  $('strokeVal').textContent = strokeW + 'px';
  $('ctxStroke').value = num;
  $('ctxStrokeVal').textContent = num + 'px';
  if (sel.size) {
    let changed = false;
    sel.forEach(id => {
      const o = get(id);
      if (!o || o.locked) return;
      if (['note','table','checklist'].includes(o.type) || isShape(o)) {
        o.s = (isShape(o) && o.fillMode === 'none') ? Math.max(1, num) : num;
        changed = true;
      } else if (['arrow','pen','highlighter','frame'].includes(o.type)) {
        o.s = Math.max(1, num);
        changed = true;
      }
    });
    if (changed && shouldCommit) commit();
    draw();
  }
}
$('strokeRange').addEventListener('input', e => applyStroke(e.target.value, false));
$('strokeRange').addEventListener('change', e => applyStroke(e.target.value, true));
$('ctxStroke').addEventListener('input', e => applyStroke(e.target.value, false));
$('ctxStroke').addEventListener('change', e => applyStroke(e.target.value, true));

function _clearRunsFs(runs, len) {
  if (!Array.isArray(runs) || !runs.length) return undefined;
  return normalizeRuns(runs.map(r => {
    const copy = { ...r };
    delete copy.fs;
    return copy;
  }), len);
}

function applyFontSize(val, shouldCommit = false, fromNumberInput = false) {
  const parsed = Number(val);
  if (!Number.isFinite(parsed) || parsed <= 0) return;
  const num = Math.max(1, Math.min(999, Math.round(parsed)));
  if ($('ctxFont')) $('ctxFont').value = Math.min(200, num);
  if ($('ctxFontInput') && (!fromNumberInput || shouldCommit)) $('ctxFontInput').value = num;
  if ($('ctxFontVal')) $('ctxFontVal').textContent = num + 'px';
  if ($('defFontSizeInput') && document.activeElement !== $('defFontSizeInput')) $('defFontSizeInput').value = num;
  if (activeRichTarget && hasActiveRichRangeSelection()) {
    applyPatchToActiveSelection({ fs: num }, shouldCommit, shouldCommit);
    return;
  }
  fontSize = num;
  if (sel.size) {
    let changed = false;
    sel.forEach(id => {
      const o = get(id);
      if (o && !o.locked && (['text','note','checklist','frame','table'].includes(o.type) || isShape(o))) {
        o.fs = fontSize;
        if (o.runs) o.runs = _clearRunsFs(o.runs, (o.t || '').length);
        if (o.type === 'checklist') {
          if (o.titleRuns) o.titleRuns = _clearRunsFs(o.titleRuns, (o.title || '').length);
          if (Array.isArray(o.items)) {
            o.items.forEach(it => {
              if (it && it.runs) it.runs = _clearRunsFs(it.runs, (it.t || '').length);
            });
          }
          fitChecklist(o, true);
        } else if (o.type === 'table') {
          if (o.cellRuns && typeof o.cellRuns === 'object') {
            Object.keys(o.cellRuns).forEach(k => {
              const [r, c] = k.split(',').map(Number);
              const txt = (o.cells && o.cells[r] && o.cells[r][c]) || '';
              const nextR = _clearRunsFs(o.cellRuns[k], txt.length);
              if (nextR) o.cellRuns[k] = nextR;
              else delete o.cellRuns[k];
            });
          }
          fitTableToText(o);
        } else if (o.type === 'text') {
          fitText(o);
        } else if (o.type === 'note') {
          fitNote(o);
        }
        enforceFixedLinks(o.id);
        changed = true;
      }
    });
    if (editing && editing._syncLayout) {
      editing._syncLayout();
      if (activeRichTarget && activeRichTarget.el === editing._ta) {
        const { text, runs } = activeRichTarget.getTextAndRuns();
        renderRunsToEditorDOM(editing._ta, text, runs, activeRichTarget.zoomScale(), shouldCommit ? null : activeRichTarget.savedSel);
        if (shouldCommit) restoreActiveRichSelection();
      }
    }
    if (changed && shouldCommit) commit();
    draw();
  } else if (shouldCommit) {
    persist();
    scheduleFileAutoSave();
  }
}
$('ctxFont').addEventListener('input', e => applyFontSize(e.target.value, false, false));
$('ctxFont').addEventListener('change', e => applyFontSize(e.target.value, true, false));
if ($('ctxFontInput')) {
  $('ctxFontInput').addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); applyFontSize(e.target.value, true, true); $('ctxFontInput').blur(); }
  });
  $('ctxFontInput').addEventListener('input', e => {
    if (e.target.value !== '') applyFontSize(e.target.value, false, true);
  });
  $('ctxFontInput').addEventListener('change', e => applyFontSize(e.target.value || fontSize, true, false));
}
if ($('defFontSizeInput')) {
  $('defFontSizeInput').addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); applyFontSize(e.target.value, true, false); $('defFontSizeInput').blur(); }
  });
  $('defFontSizeInput').addEventListener('input', e => {
    if (e.target.value !== '') applyFontSize(e.target.value, false, true);
  });
  $('defFontSizeInput').addEventListener('change', e => applyFontSize(e.target.value || fontSize, true, false));
}

function populateFontSelects() {
  const html = FONT_FAMILIES.map(f => `<option value="${f.id}" style="font-family:${f.css.replace(/"/g, "'")}">${f.label}</option>`).join('');
  if ($('ctxFontFamily')) $('ctxFontFamily').innerHTML = html;
  if ($('defFontFamily')) {
    $('defFontFamily').innerHTML = html;
    $('defFontFamily').value = fontFamily;
  }
}
populateFontSelects();

function applyFontFamily(ff, fromDef = false) {
  if (!FONT_FAMILIES.some(x => x.id === ff)) ff = 'sans';
  if ($('ctxFontFamily')) $('ctxFontFamily').value = ff;
  if (!fromDef && activeRichTarget && hasActiveRichRangeSelection()) {
    applyPatchToActiveSelection({ ff }, true, true);
    return;
  }
  fontFamily = ff;
  if ($('defFontFamily')) $('defFontFamily').value = ff;
  if (sel.size) {
    let changed = false;
    sel.forEach(id => {
      const o = get(id);
      if (o && !o.locked && (['text','note','checklist','frame','table'].includes(o.type) || isShape(o))) {
        o.ff = ff;
        if (o.type === 'text') fitText(o);
        if (o.type === 'note') fitNote(o);
        if (o.type === 'checklist') fitChecklist(o);
        if (o.type === 'table') fitTableToText(o);
        changed = true;
      }
    });
    if (editing && editing._syncLayout) {
      editing._syncLayout();
      if (activeRichTarget && activeRichTarget.el === editing._ta) restoreActiveRichSelection();
    }
    if (changed) { commit(); draw(); return; }
  }
  persist();
  scheduleFileAutoSave();
}
$('ctxFontFamily').addEventListener('change', e => applyFontFamily(e.target.value, false));
$('defFontFamily').addEventListener('change', e => applyFontFamily(e.target.value, true));

// Formatação de texto
function toggleTextProp(prop, val = null) {
  if ((prop === 'bold' || prop === 'italic' || prop === 'underline') && activeRichTarget && hasActiveRichRangeSelection()) {
    const key = prop === 'bold' ? 'b' : (prop === 'italic' ? 'i' : 'u');
    const cur = getActiveRichResolvedStyle();
    const nextVal = val !== null ? !!val : !cur[prop];
    applyPatchToActiveSelection({ [key]: nextVal }, true, true);
    return;
  }
  let changed = false;
  sel.forEach(id => {
    const o = get(id);
    if (!o || o.locked) return;
    if (['text','note','checklist','frame','table'].includes(o.type) || isShape(o)) {
      if (prop === 'align' && o.type === 'table') applyTableScopedAlign(o, val || 'left');
      else o[prop] = val !== null ? val : !o[prop];
      if (o.type === 'text') fitText(o);
      if (o.type === 'note') fitNote(o);
      if (o.type === 'checklist') fitChecklist(o);
      if (o.type === 'table') {
        if (prop === 'bold' || prop === 'italic') fitTableToText(o);
        else ensureTableMetrics(o);
      }
      changed = true;
    }
  });
  if (editing && editing._syncLayout) {
    editing._syncLayout();
    if (activeRichTarget && activeRichTarget.el === editing._ta) restoreActiveRichSelection();
  }
  if (changed) { commit(); draw(); }
}
$('ctxBold').onclick = () => toggleTextProp('bold');
$('ctxItalic').onclick = () => toggleTextProp('italic');
$('ctxUnderline').onclick = () => toggleTextProp('underline');
$('ctxAlignL').onclick = () => toggleTextProp('align', 'left');
$('ctxAlignC').onclick = () => toggleTextProp('align', 'center');
$('ctxAlignR').onclick = () => toggleTextProp('align', 'right');
$('ctxTextBg').onclick = () => toggleTextProp('textBg');

$('ctxBtnColors').onclick = e => { e.stopPropagation(); toggleCtxPop('colors'); };
$('ctxBtnExpand').onclick = e => { e.stopPropagation(); toggleCtxPop('expand'); };
$('ctxBtnSort').onclick   = e => { e.stopPropagation(); toggleCtxPop('sort'); };
$('ctxBtnFont').onclick   = e => { e.stopPropagation(); toggleCtxPop('font'); };
$('ctxBtnArrow').onclick  = e => { e.stopPropagation(); toggleCtxPop('arrow'); };

function modifySelectedTables(fn) {
  let changed = false;
  sel.forEach(id => {
    const o = get(id);
    if (o && !o.locked && o.type === 'table') { fn(o); changed = true; }
  });
  if (changed) { commit(); draw(); }
}
$('ctxAddRow').onclick = () => modifySelectedTables(o => { tableAddRow(o); recalcTableRules(o); if (tcalcState.tableId === o.id) renderTableCalcPanel(); });
$('ctxDelRow').onclick = () => modifySelectedTables(o => { tableDelRow(o); recalcTableRules(o); if (tcalcState.tableId === o.id) renderTableCalcPanel(); });
$('ctxAddCol').onclick = () => modifySelectedTables(o => { tableAddCol(o); recalcTableRules(o); if (tcalcState.tableId === o.id) renderTableCalcPanel(); });
$('ctxDelCol').onclick = () => modifySelectedTables(o => { tableDelCol(o); recalcTableRules(o); if (tcalcState.tableId === o.id) renderTableCalcPanel(); });
$('ctxTableCalc').onclick = e => {
  e.stopPropagation();
  const tb = [...sel].map(get).find(o => o && o.type === 'table');
  if (!tb) return;
  closeCtxPops();
  if ($('tableCalcPanel').classList.contains('open') && tcalcState.tableId === tb.id) {
    closeTableCalcPanel();
  } else {
    openTableCalcPanel(tb, $('ctxTableCalc'));
  }
};
$('ctxSortAZ').onclick = () => { if (editing) finishEdit(); sortSelectedItems('az'); };
$('ctxSortZA').onclick = () => { if (editing) finishEdit(); sortSelectedItems('za'); };
$('ctxSort19').onclick = () => { if (editing) finishEdit(); sortSelectedItems('19'); };
$('ctxSort91').onclick = () => { if (editing) finishEdit(); sortSelectedItems('91'); };

// Botões de ação da barra contextual
$('ctxEdit').onclick = () => {
  if (editing) { finishEdit(); return; }
  if (sel.size === 1) { const o = get([...sel][0]); if (o && !o.locked) edit(o); }
};
$('ctxCropMode').onclick = () => {
  if (sel.size === 1) {
    const o = get([...sel][0]);
    if (o && o.type === 'image' && !o.locked) {
      cropModeId = (cropModeId === o.id) ? 0 : o.id;
      draw();
    }
  }
};
$('ctxResetCrop').onclick = () => resetCropSelected();
$('ctxResetRot').onclick = () => {
  if (editing) finishEdit();
  sel.forEach(id => { const o = get(id); if (o && !o.locked) delete o.rot; });
  commit(); draw();
};
$('ctxGroup').onclick = () => { if (editing) finishEdit(); toggleGroupSelected(); };
$('ctxLink').onclick = () => promptLinkForSelected();
$('ctxFront').onclick = () => bringToFront();
$('ctxBack').onclick = () => sendToBack();
$('ctxLock').onclick = () => { if (editing) finishEdit(); toggleLockSelected(); };
$('ctxDup').onclick = () => { if (editing) finishEdit(); dup(); };
$('ctxDel').onclick = () => { if (editing) finishEdit(); deleteSelected(); };

function resetCropSelected() {
  let changed = false;
  sel.forEach(id => {
    const o = get(id);
    if (o && !o.locked && o.type === 'image' && hasCrop(o)) {
      const c = getCrop(o);
      const visW = Math.max(0.02, 1 - c.l - c.r), visH = Math.max(0.02, 1 - c.t - c.b);
      const fullW = o.w / visW, fullH = o.h / visH;
      const cx0 = o.x + o.w / 2, cy0 = o.y + o.h / 2;
      const nx = o.x - c.l * fullW, ny = o.y - c.t * fullH;
      const wc = rotPt({ x: nx + fullW / 2, y: ny + fullH / 2 }, cx0, cy0, o.rot || 0);
      o.w = fullW; o.h = fullH;
      o.x = wc.x - fullW / 2; o.y = wc.y - fullH / 2;
      delete o.crop;
      changed = true;
    }
  });
  if (changed) { commit(); draw(); }
}

function toggleLockSelected() {
  const items = [...sel].map(get).filter(Boolean);
  if (!items.length) return;
  const anyUnlocked = items.some(o => !o.locked);
  items.forEach(o => { o.locked = anyUnlocked; });
  commit(); draw();
}

function toggleGroupSelected() {
  const items = [...sel].map(get).filter(Boolean);
  if (!items.length) return;
  const firstG = items[0].groupId;
  const allSameGroup = firstG && items.every(o => o.groupId === firstG);
  if (allSameGroup) {
    objs.forEach(o => { if (o.groupId === firstG) delete o.groupId; });
  } else if (items.length >= 2) {
    const gid = ++uid;
    items.forEach(o => { o.groupId = gid; });
  }
  commit(); draw();
}

function expandSelectionWithGroups(baseIds) {
  const out = new Set(baseIds);
  const gids = new Set();
  out.forEach(id => { const o = get(id); if (o && o.groupId) gids.add(o.groupId); });
  if (gids.size) {
    objs.forEach(o => { if (o.groupId && gids.has(o.groupId)) out.add(o.id); });
  }
  return out;
}

async function promptLinkForSelected() {
  const items = [...sel].map(get).filter(Boolean);
  if (!items.length) return;
  const cur = items[0].link || '';
  const v = await wbPrompt('URL do link (deixe vazio para remover):', cur || 'https://', { confirmText: 'Salvar', cancelText: 'Cancelar' });
  if (v === null) return;
  const clean = v.trim();
  items.forEach(o => {
    if (!clean || clean === 'https://') delete o.link;
    else o.link = /^https?:\/\//i.test(clean) ? clean : 'https://' + clean;
  });
  commit(); draw();
}

function openExternalUrl(url) {
  if (!url) return;
  if (isDesktopApp && window.pywebview && window.pywebview.api) {
    window.pywebview.api.open_external_url(url);
  } else {
    window.open(url, '_blank', 'noopener');
  }
}

function extractUrl(o) {
  if (o.link) return o.link;
  if (o.t) {
    const m = o.t.match(/https?:\/\/[^\s)]+/i);
    if (m) return m[0];
  }
  return null;
}

function bringToFront() {
  if (!sel.size) return;
  const s = objs.filter(o => sel.has(o.id)), r = objs.filter(o => !sel.has(o.id));
  objs = [...r, ...s];
  commit(); draw();
}

function sendToBack() {
  if (!sel.size) return;
  const s = objs.filter(o => sel.has(o.id)), r = objs.filter(o => !sel.has(o.id));
  objs = [...s, ...r];
  commit(); draw();
}

// ---------- Ferramentas ----------
function setTool(t) {
  tool = t;
  document.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
  toolbarConfig.entries.forEach(entry => {
    if (entry.kind !== 'group') return;
    const vis = entry.items.filter(tid => !(entry.hiddenItems || []).includes(tid) && TOOL_DEFS[tid]);
    const activeInGrp = vis.includes(t);
    const catBtn = $('catBtn_' + entry.id);
    if (catBtn) {
      catBtn.classList.toggle('on', activeInGrp);
      if (activeInGrp) {
        entry.lastTool = t;
        const ico = catBtn.querySelector('.cat-icon');
        if (ico && TOOL_DEFS[t]) ico.innerHTML = TOOL_DEFS[t].html;
        const oldBadge = catBtn.querySelector('.tool-key-badge');
        if (oldBadge) oldBadge.remove();
        if (typeof appendToolKeyBadge === 'function') appendToolKeyBadge(catBtn, (typeof getFolderBadgeId === 'function' ? getFolderBadgeId(entry.id, t) : t));
        if (typeof getLocalizedToolLabel === 'function') catBtn.title = entry.name + ' — ' + getLocalizedToolLabel(t, true);
      }
    }
  });
  cv.style.cursor = t === 'select' ? 'default' : t === 'hand' ? 'grab' : t === 'text' ? 'text' : 'crosshair';
  if (typeof updateKanbanPassthrough === 'function') updateKanbanPassthrough();
  draw();
}

// ---------- Undo / Redo / Persistência & Auto-Save Local ----------
function updateHistoryButtons() {
  $('undoBtn').disabled = undoS.length <= 1;
  $('redoBtn').disabled = redoS.length === 0;
}
function snapshot() { return JSON.stringify(objs); }
function commit() {
  const s = snapshot();
  if (undoS[undoS.length - 1] !== s) undoS.push(s);
  const maxUndo = (typeof wbColorPrefs !== 'undefined' && wbColorPrefs && Number(wbColorPrefs.undoLimit)) || 80;
  while (undoS.length > maxUndo) undoS.shift();
  redoS = [];
  updateHistoryButtons();
  syncCurrentBoard();
  if (typeof updateKanbanToolbarUI === 'function') updateKanbanToolbarUI();
  persist();
  scheduleFileAutoSave();
}

function getFullData() {
  syncCurrentBoard();
  const calcPrefs = {
    open: !!calcState.open, locked: !!calcState.locked, x: calcState.x, y: calcState.y,
    w: calcState.w, h: calcState.h,
    bgCol: calcState.bgCol, btnCol: calcState.btnCol, numCol: calcState.numCol
  };
  return { version: 3, activeBoardId, boards, customColors, defaultCurved, defaultHeadSize, defaultShapeFill, fontFamily, toolbarConfig, calcPrefs, darkMigrated: true };
}

function persist() {
  try { localStorage.setItem('wb', JSON.stringify(getFullData())); } catch (e) {}
}

function restore(s) {
  objs = JSON.parse(s);
  sel = new Set([...sel].filter(i => get(i)));
  updateHistoryButtons();
  syncCurrentBoard();
  if (typeof applyCalcVisuals === 'function') applyCalcVisuals();
  if (typeof renderKanbanLayer === 'function') { renderKanbanLayer(); updateKanbanToolbarUI(); }
  persist();
  scheduleFileAutoSave();
  draw();
}
$('undoBtn').onclick = undo;
$('redoBtn').onclick = redo;
function undo() { if (undoS.length > 1) { redoS.push(undoS.pop()); restore(undoS[undoS.length - 1]); } }
function redo() { if (redoS.length) { const s = redoS.pop(); undoS.push(s); restore(s); } }

// IndexedDB leve para lembrar o fileHandle entre sessões
function idbStoreHandle(handle) {
  try {
    const req = indexedDB.open('wb_fs', 1);
    req.onupgradeneeded = e => e.target.result.createObjectStore('h');
    req.onsuccess = e => {
      const tx = e.target.result.transaction('h', 'readwrite');
      tx.objectStore('h').put(handle, 'main');
    };
  } catch (e) {}
}
function idbLoadHandle(cb) {
  try {
    const req = indexedDB.open('wb_fs', 1);
    req.onupgradeneeded = e => e.target.result.createObjectStore('h');
    req.onsuccess = e => {
      const tx = e.target.result.transaction('h', 'readonly');
      const g = tx.objectStore('h').get('main');
      g.onsuccess = () => cb(g.result || null);
    };
  } catch (e) { cb(null); }
}

let isDashboardOpen = false;
let boardLoadedInSession = false;
let lastThumbSaveTs = 0;
let dashModalState = null;
let desktopOpenTabs = [];
let desktopConnectedFiles = [];

function syncDesktopConnMeta(res) {
  if (!res || typeof res !== 'object') return;
  if (Array.isArray(res.open_tabs)) desktopOpenTabs = res.open_tabs;
  if (Array.isArray(res.connected_files)) desktopConnectedFiles = res.connected_files;
}

function stemName(fn) {
  return (fn || '').replace(/\.(json|wboard)$/i, '');
}

function setSaveBadge(state, name = '') {
  const el = $('saveStatus');
  if (!el) return;
  const label = isDesktopApp ? stemName(name || activeFileName) : name;
  if (state === 'saved') {
    el.textContent = isDesktopApp ? ('🟢 ' + label + ' ▾') : ('🟢 Salvo: ' + label);
    el.style.borderColor = '#22c55e66';
  } else if (state === 'saving') {
    el.textContent = '🟡 Salvando...';
    el.style.borderColor = '#eab30888';
  } else if (state === 'reconnect') {
    el.textContent = '🔄 Reconectar: ' + label;
    el.style.borderColor = '#3b82f688';
  } else {
    el.textContent = '⚪ Vincular PC';
    el.style.borderColor = '#2f2f3a';
  }
}

function generateBoardThumbnail() {
  try {
    const W = 360, H = 225;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = bgColor || '#09090d';
    g.fillRect(0, 0, W, H);

    const light = isColorVeryLight(bgColor || '#09090d');
    if (bgMode === 'dots') {
      g.fillStyle = light ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.12)';
      for (let x = 14; x < W; x += 20) {
        for (let y = 14; y < H; y += 20) {
          g.fillRect(x, y, 1.5, 1.5);
        }
      }
    } else if (bgMode === 'grid') {
      g.strokeStyle = light ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)';
      g.lineWidth = 1;
      for (let x = 0; x < W; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for (let y = 0; y < H; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    }

    const b = bounds();
    if (b) {
      const pad = 16;
      const s = Math.min((W - pad * 2) / Math.max(b.w, 1), (H - pad * 2) / Math.max(b.h, 1), 1.4);
      const ox = (W - b.w * s) / 2 - b.x * s;
      const oy = (H - b.h * s) / 2 - b.y * s;
      g.save();
      g.setTransform(s, 0, 0, s, ox, oy);
      objs.filter(o => o.type === 'frame').forEach(o => { try { drawObj(g, o); } catch (_) {} });
      objs.filter(o => o.type !== 'frame').forEach(o => { try { drawObj(g, o); } catch (_) {} });
      g.restore();
    }
    return c.toDataURL('image/jpeg', 0.78);
  } catch (e) {
    return '';
  }
}

async function saveToDesktopNow(explicitThumb = '') {
  if (!isDesktopApp || !boardLoadedInSession || !activeFileName || !window.pywebview || !window.pywebview.api) return;
  clearTimeout(autoSaveTimer);
  autoSaveTimer = null;
  try {
    setSaveBadge('saving');
    let thumb = explicitThumb || '';
    if (thumb) {
      lastThumbSaveTs = Date.now();
    } else if (Date.now() - lastThumbSaveTs > 10000) {
      thumb = generateBoardThumbnail();
      lastThumbSaveTs = Date.now();
    }
    const payload = JSON.stringify(getFullData(), null, 2);
    const res = await window.pywebview.api.save_file(activeFileName, payload, thumb);
    if (res && res.ok) {
      activeFileName = res.active_file;
      desktopFiles = res.files || desktopFiles;
      syncDesktopConnMeta(res);
      desktopSaveDir = res.save_dir || desktopSaveDir;
      setSaveBadge('saved', activeFileName);
    }
  } catch (e) {}
}

function formatDashDate(mtimeSec) {
  if (!mtimeSec) return '';
  const d = new Date(mtimeSec * 1000);
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  if (sameDay) return `${t('dash.today')}, ${hh}:${mm}`;
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  if (d.getFullYear() === yest.getFullYear() && d.getMonth() === yest.getMonth() && d.getDate() === yest.getDate()) {
    return `${t('dash.yesterday')}, ${hh}:${mm}`;
  }
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mo}/${d.getFullYear()} • ${hh}:${mm}`;
}

function closeDashModal() {
  dashModalState = null;
  const bd = $('dashModalBackdrop');
  if (bd) bd.classList.remove('open');
}

function openDashModal(mode, fileObj = null, connectToActive = false) {
  dashModalState = { mode, fileObj, connectToActive };
  const bd = $('dashModalBackdrop');
  const box = $('dashModalBox');
  const tplSec = $('dashTemplateSection');
  const titleEl = $('dashModalTitle');
  const descEl = $('dashModalDesc');
  const inp = $('dashModalInput');
  const okBtn = $('dashModalConfirmBtn');
  const cancelBtn = $('dashModalCancelBtn');
  if (!bd || !titleEl || !descEl || !inp || !okBtn) return;
  if (cancelBtn) cancelBtn.textContent = t('dash.modal.cancel_btn');
  if (box) box.classList.toggle('is-create', mode === 'create');
  if (tplSec) tplSec.style.display = mode === 'create' ? 'flex' : 'none';

  okBtn.className = 'dash-btn primary';
  if (mode === 'create') {
    titleEl.textContent = t('dash.modal.create_title');
    descEl.textContent = t('dash.modal.create_desc');
    inp.style.display = 'block';
    inp.value = t('dash.modal.default_name', { n: desktopFiles.length + 1 });
    okBtn.textContent = t('dash.modal.create_btn');
    if (typeof wbSelectedTpl !== 'undefined') {
      wbSelectedTpl = { kind: 'builtin', id: 'blank', filename: '', name: '' };
      wbDashInputAutoManaged = true;
    }
    applyStaticI18n();
    if (typeof renderDashTemplatePicker === 'function') renderDashTemplatePicker();
  } else if (mode === 'rename' && fileObj) {
    titleEl.textContent = t('dash.modal.rename_title');
    descEl.textContent = t('dash.modal.rename_desc', { name: fileObj.stem });
    inp.style.display = 'block';
    inp.value = fileObj.stem || stemName(fileObj.name);
    okBtn.textContent = t('dash.modal.save_btn');
  } else if (mode === 'delete' && fileObj) {
    titleEl.textContent = t('dash.modal.del_title');
    descEl.textContent = t('dash.modal.del_desc', { name: fileObj.stem });
    inp.style.display = 'none';
    inp.value = '';
    okBtn.className = 'dash-btn danger';
    okBtn.textContent = t('dash.modal.del_btn');
  }
  bd.classList.add('open');
  if (inp.style.display !== 'none') {
    requestAnimationFrame(() => { inp.focus(); inp.select(); });
  } else {
    requestAnimationFrame(() => okBtn.focus());
  }
}

async function confirmDashModal() {
  if (!dashModalState || !isDesktopApp || !window.pywebview || !window.pywebview.api) return;
  const { mode, fileObj, connectToActive } = dashModalState;
  const inp = $('dashModalInput');
  if (mode === 'create') {
    const name = (inp ? inp.value.trim() : '') || ('Board ' + (desktopFiles.length + 1));
    const shouldConnect = !!connectToActive && !isDashboardOpen;
    const chosenTpl = (typeof wbSelectedTpl !== 'undefined' && wbSelectedTpl) ? { ...wbSelectedTpl } : { kind: 'builtin', id: 'blank' };
    closeDashModal();
    if (!isDashboardOpen && boardLoadedInSession && activeFileName) {
      await saveToDesktopNow(generateBoardThumbnail());
    }
    let initialJsonStr = '';
    let initialThumb = '';
    if (typeof materializeSelectedTemplateData === 'function' && (chosenTpl.kind === 'custom' || chosenTpl.id !== 'blank')) {
      let customRaw = null;
      if (chosenTpl.kind === 'custom' && typeof loadCustomTemplatePayload === 'function') {
        const found = (wbCustomTemplatesCache || []).find(x => x.filename === chosenTpl.filename);
        customRaw = await loadCustomTemplatePayload(found || { filename: chosenTpl.filename });
      }
      wbSelectedTpl = chosenTpl;
      const builtData = materializeSelectedTemplateData(name, customRaw);
      if (builtData) {
        initialJsonStr = JSON.stringify(builtData, null, 2);
        if (typeof generateThumbnailForBoardData === 'function') {
          initialThumb = generateThumbnailForBoardData(builtData);
        }
      }
    }
    const res = await window.pywebview.api.create_file(name, shouldConnect, initialJsonStr, initialThumb);
    if (res && res.ok) {
      activeFileName = res.active_file;
      desktopFiles = res.files || [];
      syncDesktopConnMeta(res);
      boardLoadedInSession = true;
      lastThumbSaveTs = 0;
      if (res.data) loadDataObject(res.data);
      $('dashboardOverlay').classList.remove('open');
      isDashboardOpen = false;
      resize();
      draw();
      setTimeout(() => {
        if (!isDashboardOpen && boardLoadedInSession && activeFileName === res.active_file) {
          const thumb = generateBoardThumbnail();
          if (thumb) window.pywebview.api.save_thumbnail(activeFileName, thumb);
        }
      }, 350);
    } else if (res && res.error) {
      showKbToast(res.error);
    }
  } else if (mode === 'rename' && fileObj) {
    const nv = inp ? inp.value.trim() : '';
    closeDashModal();
    if (!nv || nv === fileObj.stem) return;
    const res = await window.pywebview.api.rename_file(fileObj.name, nv);
    if (res && res.ok) {
      activeFileName = res.active_file || activeFileName;
      desktopFiles = res.files || [];
      syncDesktopConnMeta(res);
      renderDashboard();
      showKbToast(t('dash.toast.renamed'));
    } else if (res && res.error) {
      showKbToast(res.error);
    }
  } else if (mode === 'delete' && fileObj) {
    closeDashModal();
    const res = await window.pywebview.api.delete_file(fileObj.name);
    if (res && res.ok) {
      activeFileName = res.active_file || '';
      desktopFiles = res.files || [];
      syncDesktopConnMeta(res);
      if (fileObj.name === activeFileName || !activeFileName) boardLoadedInSession = false;
      renderDashboard();
      showKbToast(t('dash.toast.deleted'));
    } else if (res && res.error) {
      showKbToast(res.error);
    }
  }
}

$('dashModalCancelBtn').onclick = closeDashModal;
$('dashModalConfirmBtn').onclick = confirmDashModal;
$('dashModalBackdrop').addEventListener('click', e => {
  if (e.target === $('dashModalBackdrop')) closeDashModal();
});
$('dashModalBackdrop').addEventListener('wheel', e => e.stopPropagation(), { passive: true });
$('dashModalBackdrop').addEventListener('pointerdown', e => e.stopPropagation());
$('dashModalInput').addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Enter') { e.preventDefault(); confirmDashModal(); }
  if (e.key === 'Escape') { e.preventDefault(); closeDashModal(); }
});

async function openBoardFromDashboard(filename, asConnect = false) {
  if (!isDesktopApp || !window.pywebview || !window.pywebview.api) return;
  const res = asConnect
    ? await window.pywebview.api.connect_tab(filename, true)
    : await window.pywebview.api.load_file(filename);
  if (!res || !res.ok) {
    if (res && res.error) showKbToast(res.error);
    return;
  }
  activeFileName = res.active_file;
  desktopFiles = res.files || [];
  syncDesktopConnMeta(res);
  desktopSaveDir = res.save_dir || desktopSaveDir;
  boardLoadedInSession = true;
  lastThumbSaveTs = Date.now();
  if (res.data) loadDataObject(res.data);
  $('dashboardOverlay').classList.remove('open');
  isDashboardOpen = false;
  resize();
  draw();

  const openedMeta = desktopFiles.find(x => x.name === activeFileName);
  if (!openedMeta || !openedMeta.thumb) {
    const targetName = activeFileName;
    setTimeout(() => {
      if (!isDashboardOpen && boardLoadedInSession && activeFileName === targetName) {
        const thumb = generateBoardThumbnail();
        if (thumb) window.pywebview.api.save_thumbnail(targetName, thumb);
      }
    }, 350);
  }
}

function closeConnectBoardModal() {
  const bd = $('connectBoardBackdrop');
  if (bd) bd.classList.remove('open');
}

function renderConnectBoardList() {
  const listEl = $('connectBoardList');
  if (!listEl) return;
  const q = (($('connectSearchInput') && $('connectSearchInput').value) || '').trim().toLowerCase();
  const connected = new Set(desktopOpenTabs || []);
  const available = (desktopFiles || []).filter(f => !connected.has(f.name));
  const filtered = q
    ? available.filter(f => (f.stem || stemName(f.name)).toLowerCase().includes(q))
    : available;

  listEl.innerHTML = '';
  if (!available.length) {
    const empty = document.createElement('div');
    empty.className = 'connect-empty';
    empty.textContent = 'All saved boards are already connected in the titlebar. Create a new board below to open another tab.';
    listEl.appendChild(empty);
    return;
  }
  if (!filtered.length) {
    const empty = document.createElement('div');
    empty.className = 'connect-empty';
    empty.textContent = `No boards found for "${$('connectSearchInput').value.trim()}".`;
    listEl.appendChild(empty);
    return;
  }

  filtered.forEach(f => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'connect-item';
    btn.dataset.filename = f.name;

    const left = document.createElement('div');
    left.className = 'connect-item-left';

    const thumb = document.createElement('div');
    thumb.className = 'connect-mini-thumb';
    if (f.thumb) {
      const im = document.createElement('img');
      im.src = f.thumb;
      im.alt = f.stem || f.name;
      thumb.appendChild(im);
    } else {
      thumb.textContent = '🗂';
    }

    const meta = document.createElement('div');
    meta.className = 'connect-item-meta';
    const nm = document.createElement('div');
    nm.className = 'connect-item-name';
    nm.textContent = f.stem || stemName(f.name);
    const dt = document.createElement('div');
    dt.className = 'connect-item-date';
    dt.textContent = formatDashDate(f.mtime) || 'Saved in folder';
    meta.append(nm, dt);
    left.append(thumb, meta);

    const cta = document.createElement('span');
    cta.className = 'connect-item-cta';
    cta.textContent = 'Connect →';

    btn.append(left, cta);
    btn.onclick = async () => {
      closeConnectBoardModal();
      if (editing) finishEdit();
      closePopovers();
      closeSearch();
      if (typeof closeKanbanModals === 'function') closeKanbanModals();
      if (boardLoadedInSession && activeFileName) {
        await saveToDesktopNow(generateBoardThumbnail());
      }
      await openBoardFromDashboard(f.name, true);
    };
    listEl.appendChild(btn);
  });
}

window.wbOpenConnectBoardModal = async function() {
  if (!isDesktopApp || !window.pywebview || !window.pywebview.api) return;
  if (editing) finishEdit();
  closePopovers();
  closeSearch();
  if (typeof closeKanbanModals === 'function') closeKanbanModals();
  const st = await window.pywebview.api.get_state();
  if (st && st.ok) {
    desktopFiles = st.files || desktopFiles;
    syncDesktopConnMeta(st);
    activeFileName = st.active_file || activeFileName;
  }
  const inp = $('connectSearchInput');
  if (inp) inp.value = '';
  renderConnectBoardList();
  const bd = $('connectBoardBackdrop');
  if (bd) {
    bd.classList.add('open');
    requestAnimationFrame(() => inp && inp.focus());
  }
};

window.wbSwitchTab = async function(filename) {
  if (!isDesktopApp || !filename || filename === activeFileName || !window.pywebview || !window.pywebview.api) return;
  closeConnectBoardModal();
  if (editing) finishEdit();
  closePopovers();
  closeSearch();
  if (typeof closeKanbanModals === 'function') closeKanbanModals();
  if (boardLoadedInSession && activeFileName) {
    await saveToDesktopNow(generateBoardThumbnail());
  }
  await openBoardFromDashboard(filename, false);
};

window.wbCloseTab = async function(filename) {
  if (!isDesktopApp || !filename || !window.pywebview || !window.pywebview.api) return;
  const closingActive = filename === activeFileName;
  if (closingActive) {
    closeConnectBoardModal();
    if (editing) finishEdit();
    closePopovers();
    closeSearch();
    if (typeof closeKanbanModals === 'function') closeKanbanModals();
    if (boardLoadedInSession && activeFileName) {
      await saveToDesktopNow(generateBoardThumbnail());
    }
  }
  const res = await window.pywebview.api.disconnect_tab(filename);
  if (res && res.ok) {
    syncDesktopConnMeta(res);
    desktopFiles = res.files || desktopFiles;
    if (isDashboardOpen) {
      renderDashboard();
    } else if (res.switched) {
      activeFileName = res.active_file;
      boardLoadedInSession = true;
      lastThumbSaveTs = Date.now();
      if (res.data) loadDataObject(res.data);
      resize();
      draw();
    }
  }
};

$('connectCloseBtn').onclick = closeConnectBoardModal;
$('connectCancelBtn').onclick = closeConnectBoardModal;
$('connectNewBoardBtn').onclick = () => {
  closeConnectBoardModal();
  openDashModal('create', null, true);
};
$('connectSearchInput').addEventListener('input', () => renderConnectBoardList());
$('connectSearchInput').addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Escape') { e.preventDefault(); closeConnectBoardModal(); }
  if (e.key === 'Enter') {
    const first = $('connectBoardList')?.querySelector('.connect-item');
    if (first) { e.preventDefault(); first.click(); }
  }
});
$('connectBoardBackdrop').addEventListener('click', e => {
  if (e.target === $('connectBoardBackdrop')) closeConnectBoardModal();
});
$('connectBoardBackdrop').addEventListener('wheel', e => e.stopPropagation(), { passive: true });
$('connectBoardBackdrop').addEventListener('pointerdown', e => e.stopPropagation());

window.wbOpenDashboard = async function() {
  if (!isDesktopApp || isDashboardOpen || !window.pywebview || !window.pywebview.api) return;
  closeConnectBoardModal();
  if (editing) finishEdit();
  closePopovers();
  closeSearch();
  if (typeof closeKanbanModals === 'function') closeKanbanModals();
  if (boardLoadedInSession && activeFileName) {
    const thumb = generateBoardThumbnail();
    await saveToDesktopNow(thumb);
  }
  await window.pywebview.api.set_dashboard_mode(true);
  const st = await window.pywebview.api.get_state();
  if (st && st.ok) {
    desktopSaveDir = st.save_dir || desktopSaveDir;
    desktopFiles = st.files || desktopFiles;
    syncDesktopConnMeta(st);
    activeFileName = st.active_file || '';
  }
  if ($('dashSearchInput')) $('dashSearchInput').value = '';
  if (typeof window.pxRefreshList === 'function') {
    desktopPixelFiles = await window.pxRefreshList();
  }
  isDashboardOpen = true;
  renderDashboard();
  $('dashboardOverlay').classList.add('open');
};

let desktopPixelFiles = [];
const dashExpandedSections = new Set();
const HOME_MODULE_ICONS = {
  whiteboard: '🗂',
  pixel: '👾',
  draw: '🖌',
  editor: '🖼'
};
const HOME_MODULE_READY = {
  whiteboard: true,
  pixel: true,
  draw: false,
  editor: false
};

function buildDashBoardCard(f, connectedSet) {
  const card = document.createElement('div');
  card.className = 'dash-card';
  card.title = (f.stem || stemName(f.name));

  const thumbWrap = document.createElement('div');
  thumbWrap.className = 'dash-thumb';
  if (f.thumb) {
    const img = document.createElement('img');
    img.src = f.thumb;
    img.alt = f.stem || f.name;
    thumbWrap.appendChild(img);
  } else {
    const empty = document.createElement('div');
    empty.className = 'dash-thumb-empty';
    empty.innerHTML = `<span style="font-size:20px;opacity:.45">🗂</span><span>${t('dash.open_preview')}</span>`;
    thumbWrap.appendChild(empty);
  }

  if (connectedSet.has(f.name)) {
    const badge = document.createElement('button');
    badge.type = 'button';
    badge.className = 'dash-connected-badge';
    badge.innerHTML = `<span>${t('dash.connected')}</span><span style="font-size:11px;line-height:1;opacity:.9">✕</span>`;
    badge.title = t('dash.disconnect_tip');
    badge.onclick = async ev => {
      ev.stopPropagation();
      if (!window.pywebview?.api?.disconnect_tab) return;
      const res = await window.pywebview.api.disconnect_tab(f.name);
      if (res && res.ok) {
        syncDesktopConnMeta(res);
        desktopFiles = res.files || desktopFiles;
        renderDashboard();
        showKbToast(t('dash.disconnected_toast'));
      }
    };
    thumbWrap.appendChild(badge);
  }

  const actions = document.createElement('div');
  actions.className = 'dash-card-actions';

  const renBtn = document.createElement('button');
  renBtn.className = 'dash-icon-btn';
  renBtn.textContent = '✏️';
  renBtn.title = t('dash.rename_tip');
  renBtn.onclick = ev => { ev.stopPropagation(); openDashModal('rename', f); };
  actions.appendChild(renBtn);

  const dupBtn = document.createElement('button');
  dupBtn.className = 'dash-icon-btn';
  dupBtn.textContent = '⧉';
  dupBtn.title = t('dash.dup_tip');
  dupBtn.onclick = async ev => {
    ev.stopPropagation();
    if (!window.pywebview?.api?.duplicate_file) return;
    const res = await window.pywebview.api.duplicate_file(f.name);
    if (res && res.ok) {
      desktopFiles = res.files || desktopFiles;
      renderDashboard();
      showKbToast(t('dash.toast.duplicated'));
    } else if (res && res.error) {
      showKbToast(res.error);
    }
  };
  actions.appendChild(dupBtn);

  const delBtn = document.createElement('button');
  delBtn.className = 'dash-icon-btn danger';
  delBtn.textContent = '🗑';
  delBtn.title = t('dash.del_tip');
  delBtn.onclick = ev => { ev.stopPropagation(); openDashModal('delete', f); };
  actions.appendChild(delBtn);

  thumbWrap.appendChild(actions);
  card.appendChild(thumbWrap);

  const meta = document.createElement('div');
  meta.className = 'dash-card-meta';
  const titleEl = document.createElement('div');
  titleEl.className = 'dash-card-title';
  titleEl.textContent = f.stem || stemName(f.name);
  const dateEl = document.createElement('div');
  dateEl.className = 'dash-card-date';
  dateEl.textContent = formatDashDate(f.mtime) || t('dash.saved_in_folder');
  meta.appendChild(titleEl);
  meta.appendChild(dateEl);
  card.appendChild(meta);

  card.onclick = () => openBoardFromDashboard(f.name);
  return card;
}

function renderDashboard() {
  const pathEl = $('dashFolderPath');
  const pillEl = $('dashFolderPill');
  const abtDirEl = $('cfgAboutSaveDir');
  const sidebar = $('dashSidebar');
  const sectionsWrap = $('dashSections');
  if (pathEl) pathEl.textContent = desktopSaveDir || '';
  if (pillEl) pillEl.title = desktopSaveDir || '';
  if (abtDirEl) abtDirEl.textContent = desktopSaveDir || '—';

  const sideOrder = typeof normalizeHomeOrder === 'function'
    ? normalizeHomeOrder(wbColorPrefs && wbColorPrefs.homeSidebarOrder)
    : ['whiteboard', 'pixel', 'draw', 'editor'];
  const secOrder = typeof normalizeHomeOrder === 'function'
    ? normalizeHomeOrder(wbColorPrefs && wbColorPrefs.homeSectionOrder)
    : ['whiteboard', 'pixel', 'draw', 'editor'];

  if (sidebar) {
    sidebar.innerHTML = '';
    const hdr = document.createElement('div');
    hdr.className = 'dash-side-title';
    hdr.textContent = t('dash.sidebar_title');
    sidebar.appendChild(hdr);

    sideOrder.forEach(modId => {
      const ready = !!HOME_MODULE_READY[modId];
      const name = t('dash.mod.' + modId);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dash-side-btn' + (modId === 'whiteboard' ? ' is-primary' : '') + (ready ? '' : ' is-soon');
      btn.title = ready ? t('dash.new_board_tip') : t('dash.coming_soon_toast', { name });
      const ico = document.createElement('span');
      ico.className = 'dash-side-ico';
      ico.textContent = HOME_MODULE_ICONS[modId] || '•';
      const lbl = document.createElement('span');
      lbl.className = 'dash-side-lbl';
      lbl.textContent = name;
      btn.append(ico, lbl);
      if (!ready) {
        const badge = document.createElement('span');
        badge.className = 'dash-side-badge';
        badge.textContent = t('dash.coming_soon');
        btn.appendChild(badge);
      }
      btn.onclick = () => {
        if (modId === 'whiteboard') openDashModal('create');
        else if (modId === 'pixel' && typeof window.openPixelNewModal === 'function') window.openPixelNewModal();
        else showKbToast(t('dash.coming_soon_toast', { name }));
      };
      sidebar.appendChild(btn);
    });
  }

  if (!sectionsWrap) return;
  sectionsWrap.innerHTML = '';

  const qRaw = ($('dashSearchInput') && $('dashSearchInput').value) || '';
  const q = qRaw.trim().toLowerCase();
  const wbList = q
    ? desktopFiles.filter(f => (f.stem || stemName(f.name)).toLowerCase().includes(q))
    : desktopFiles;
  const connectedSet = new Set(desktopConnectedFiles || []);

  secOrder.forEach(modId => {
    const ready = !!HOME_MODULE_READY[modId];
    const name = t('dash.mod.' + modId);
    if (q && !ready) return;

    const sec = document.createElement('section');
    sec.className = 'dash-sec';
    sec.dataset.homeSection = modId;

    const header = document.createElement('div');
    header.className = 'dash-sec-header';
    const title = document.createElement('span');
    title.className = 'dash-sec-title';
    title.textContent = `${HOME_MODULE_ICONS[modId] || ''} ${name}`.trim();
    const line = document.createElement('div');
    line.className = 'dash-sec-line';
    header.append(title, line);

    if (modId === 'whiteboard' || modId === 'pixel') {
      const cnt = document.createElement('span');
      cnt.className = 'dash-sec-count';
      const secList = modId === 'whiteboard'
        ? wbList
        : (q ? desktopPixelFiles.filter(f => (f.stem || f.name).toLowerCase().includes(q)) : desktopPixelFiles);
      cnt.textContent = String(secList.length);
      header.appendChild(cnt);
    }
    sec.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'dash-sec-grid';

    if (modId === 'whiteboard') {
      const expanded = !!q || dashExpandedSections.has(modId);
      const visible = (!expanded && wbList.length > 6) ? wbList.slice(0, 6) : wbList;
      visible.forEach(f => grid.appendChild(buildDashBoardCard(f, connectedSet)));

      if (desktopFiles.length === 0) {
        const note = document.createElement('div');
        note.className = 'dash-empty-note';
        note.textContent = t('dash.empty_folder');
        grid.appendChild(note);
      } else if (wbList.length === 0) {
        const note = document.createElement('div');
        note.className = 'dash-empty-note';
        note.textContent = t('dash.empty_search', { q: qRaw.trim() });
        grid.appendChild(note);
      }
      sec.appendChild(grid);

      if (!q && wbList.length > 6) {
        const tWrap = document.createElement('div');
        tWrap.className = 'dash-sec-toggle-wrap';
        const tBtn = document.createElement('button');
        tBtn.type = 'button';
        tBtn.className = 'dash-sec-toggle';
        const extra = wbList.length - 6;
        tBtn.title = expanded ? t('dash.collapse_less') : t('dash.expand_more', { n: extra });
        tBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
        tBtn.textContent = expanded ? '⌃' : '⌄';
        tBtn.onclick = () => {
          if (dashExpandedSections.has(modId)) dashExpandedSections.delete(modId);
          else dashExpandedSections.add(modId);
          renderDashboard();
        };
        tWrap.appendChild(tBtn);
        sec.appendChild(tWrap);
      }
    } else if (modId === 'pixel') {
      const pxList = q
        ? desktopPixelFiles.filter(f => (f.stem || f.name).toLowerCase().includes(q))
        : desktopPixelFiles;
      const expanded = !!q || dashExpandedSections.has(modId);
      const visible = (!expanded && pxList.length > 6) ? pxList.slice(0, 6) : pxList;
      if (typeof window.buildDashPixelCard === 'function') {
        visible.forEach(f => grid.appendChild(window.buildDashPixelCard(f)));
      }
      if (desktopPixelFiles.length === 0) {
        const note = document.createElement('div');
        note.className = 'dash-empty-note';
        note.textContent = t('px.empty_section');
        grid.appendChild(note);
      } else if (pxList.length === 0) {
        const note = document.createElement('div');
        note.className = 'dash-empty-note';
        note.textContent = t('dash.empty_search', { q: qRaw.trim() });
        grid.appendChild(note);
      }
      sec.appendChild(grid);

      if (!q && pxList.length > 6) {
        const tWrap = document.createElement('div');
        tWrap.className = 'dash-sec-toggle-wrap';
        const tBtn = document.createElement('button');
        tBtn.type = 'button';
        tBtn.className = 'dash-sec-toggle';
        const extra = pxList.length - 6;
        tBtn.title = expanded ? t('dash.collapse_less') : t('dash.expand_more', { n: extra });
        tBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
        tBtn.textContent = expanded ? '⌃' : '⌄';
        tBtn.onclick = () => {
          if (dashExpandedSections.has(modId)) dashExpandedSections.delete(modId);
          else dashExpandedSections.add(modId);
          renderDashboard();
        };
        tWrap.appendChild(tBtn);
        sec.appendChild(tWrap);
      }
    } else {
      const soon = document.createElement('div');
      soon.className = 'dash-sec-coming';
      soon.innerHTML = `<span class="dash-side-badge">${t('dash.coming_soon')}</span><span>${t('dash.coming_soon_sec', { name })}</span>`;
      grid.appendChild(soon);
      sec.appendChild(grid);
    }

    sectionsWrap.appendChild(sec);
  });
}

$('dashChooseFolderBtn').onclick = async () => {
  if (!isDesktopApp || !window.pywebview || !window.pywebview.api) return;
  const res = await window.pywebview.api.choose_folder('');
  if (res && res.ok) {
    desktopSaveDir = res.save_dir;
    activeFileName = res.active_file || '';
    desktopFiles = res.files || [];
    syncDesktopConnMeta(res);
    if (typeof window.pxRefreshList === 'function') {
      desktopPixelFiles = await window.pxRefreshList();
    }
    boardLoadedInSession = false;
    renderDashboard();
    showKbToast(t('dash.toast.folder_updated'));
  } else if (res && res.error) {
    showKbToast(res.error);
  }
};

$('dashOpenFolderBtn').onclick = () => {
  if (isDesktopApp && window.pywebview && window.pywebview.api) {
    window.pywebview.api.open_folder_in_explorer();
  }
};

$('dashImportBtn').onclick = async () => {
  if (!isDesktopApp || !window.pywebview || !window.pywebview.api) return;
  const res = await window.pywebview.api.import_json_dialog();
  if (res && res.ok) {
    desktopFiles = res.files || desktopFiles;
    renderDashboard();
    showKbToast(res.already_in_folder ? t('dash.toast.already_in_folder') : t('dash.toast.imported'));
  } else if (res && res.error) {
    showKbToast(res.error);
  }
};

$('dashSearchInput').addEventListener('input', () => renderDashboard());
$('dashboardOverlay').addEventListener('wheel', e => e.stopPropagation(), { passive: true });
$('dashboardOverlay').addEventListener('pointerdown', e => e.stopPropagation());

async function linkLocalFile(e) {
  if (isDesktopApp) {
    window.wbOpenDashboard();
    return;
  }
  closePopovers();
  if (fileHandle && (await fileHandle.queryPermission({ mode: 'readwrite' })) !== 'granted') {
    const perm = await fileHandle.requestPermission({ mode: 'readwrite' });
    if (perm === 'granted') { await writeToFileHandle(); return; }
  }
  if (!window.showSaveFilePicker) {
    await wbAlert('Seu navegador não suporta salvamento direto em pasta (use Chrome ou Edge), mas o botão Salvar JSON continua disponível!');
    return;
  }
  try {
    fileHandle = await window.showSaveFilePicker({
      suggestedName: 'warriorboard.json',
      types: [{ description: 'WarriorBoard JSON', accept: { 'application/json': ['.json'] } }]
    });
    idbStoreHandle(fileHandle);
    await writeToFileHandle();
  } catch (err) {}
}

async function writeToFileHandle() {
  if (!fileHandle) return;
  try {
    setSaveBadge('saving');
    const perm = await fileHandle.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted') { setSaveBadge('reconnect', fileHandle.name); return; }
    const w = await fileHandle.createWritable();
    await w.write(JSON.stringify(getFullData(), null, 2));
    await w.close();
    setSaveBadge('saved', fileHandle.name);
  } catch (e) {
    setSaveBadge('reconnect', fileHandle ? fileHandle.name : '');
  }
}

function scheduleFileAutoSave() {
  if (isDesktopApp) {
    if (!boardLoadedInSession) return;
    setSaveBadge('saving');
    clearTimeout(autoSaveTimer);
    autoSaveTimer = setTimeout(() => saveToDesktopNow(), 450);
    return;
  }
  if (!fileHandle) return;
  setSaveBadge('saving');
  clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(writeToFileHandle, 650);
}

$('linkFileBtn').onclick = e => linkLocalFile(e);

