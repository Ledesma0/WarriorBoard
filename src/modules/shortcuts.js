// ---------- Teclado & Atalhos de Mouse (Mouse 4 / Mouse 5 / Shift / Segurar) ----------
let activeHoldShortcut = null;
let _restoreToolAfterDrag = null;
let _pendingModifierTap = null;

function canUseBoardShortcuts(target) {
  if (isDashboardOpen) return false;
  if (isShortcutsModalOpen() || isSettingsModalOpen()) return false;
  if (typeof isExportModalOpen === 'function' && isExportModalOpen()) return false;
  if ($('wbDialogBackdrop')?.classList.contains('open')) return false;
  if ($('dashModalBackdrop')?.classList.contains('open')) return false;
  if ($('connectBoardBackdrop')?.classList.contains('open')) return false;
  if ($('kbCardModal')?.classList.contains('open') || $('kbExportModal')?.classList.contains('open')) return false;
  const tag = target && target.tagName ? target.tagName : '';
  if (editing || ['INPUT', 'SELECT', 'TEXTAREA'].includes(tag) || (target && target.isContentEditable)) return false;
  return true;
}

function findShortcutMatch(exactToken, fallbackToken = '') {
  const scMap = (wbColorPrefs && wbColorPrefs.toolShortcuts) ? wbColorPrefs.toolShortcuts : WB_DEFAULT_SHORTCUTS;
  if (exactToken) {
    for (const [tid, tok] of Object.entries(scMap)) {
      if (tok && tok === exactToken) return { tid, token: tok };
    }
  }
  if (fallbackToken && fallbackToken !== exactToken) {
    for (const [tid, tok] of Object.entries(scMap)) {
      if (tok && tok === fallbackToken) return { tid, token: tok };
    }
  }
  return null;
}

function activateToolShortcut(tid, triggerInfo = null) {
  const mode = typeof getToolShortcutMode === 'function' ? getToolShortcutMode(tid) : 'toggle';
  if (typeof isToolbarFolderId === 'function' && isToolbarFolderId(tid)) {
    const cbtn = $('catBtn_' + tid);
    if (!cbtn) return;
    if (editing) finishEdit();
    if (mode === 'hold' && triggerInfo) {
      activeHoldShortcut = { toolId: tid, folder: true, prevTool: tool, ...triggerInfo };
      if (!$('flyout_' + tid)?.classList.contains('open')) openAnchoredPanel('flyout_' + tid, cbtn, true);
    } else {
      openAnchoredPanel('flyout_' + tid, cbtn, true);
    }
    return;
  }
  if (tid === 'kanban') {
    const btn = $('kanbanPopBtn');
    if (!btn) return;
    if (mode === 'hold' && triggerInfo) {
      activeHoldShortcut = { toolId: 'kanban', prevTool: tool, ...triggerInfo };
      if (!$('kanbanPopover')?.classList.contains('open')) {
        renderKanbanPopover();
        openAnchoredPanel('kanbanPopover', btn, false);
      }
    } else {
      renderKanbanPopover();
      openAnchoredPanel('kanbanPopover', btn, false);
    }
    return;
  }

  if (mode === 'hold' && triggerInfo) {
    const prev = activeHoldShortcut ? activeHoldShortcut.prevTool : tool;
    activeHoldShortcut = { toolId: tid, prevTool: prev, ...triggerInfo };
    _restoreToolAfterDrag = null;
    if (tool !== tid) setTool(tid);
    if (tid === 'hand' && triggerInfo.triggerType === 'mouse' && triggerInfo.target === cv && !drag) {
      try { cv.setPointerCapture(triggerInfo.pointerId); } catch (_) {}
      drag = {
        mode: 'pan',
        sx: triggerInfo.clientX,
        sy: triggerInfo.clientY,
        cx: cam.x,
        cy: cam.y,
        viaMouseHoldBtn: triggerInfo.button
      };
      cv.style.cursor = 'grabbing';
    }
    return;
  }

  activeHoldShortcut = null;
  _restoreToolAfterDrag = null;
  setTool(tid);
}

function releaseActiveHoldShortcut(forceImmediate = false) {
  if (!activeHoldShortcut) return;
  const hs = activeHoldShortcut;
  activeHoldShortcut = null;
  if (hs.folder) {
    if (typeof closePopovers === 'function') closePopovers();
    return;
  }
  if (hs.toolId === 'kanban') {
    $('kanbanPopover')?.classList.remove('open');
    return;
  }
  if (drag && drag.mode === 'pan' && drag.viaMouseHoldBtn !== undefined) {
    finalizePointerUp();
  }
  if (!forceImmediate && drag && drag.mode !== 'pan') {
    _restoreToolAfterDrag = hs.prevTool || 'select';
    return;
  }
  _restoreToolAfterDrag = null;
  if (hs.prevTool && tool !== hs.prevTool) {
    setTool(hs.prevTool);
  }
}

// Bloqueia navegação Voltar/Avançar padrão do Chromium/WebView2 nos botões laterais Mouse 4 / Mouse 5
['mousedown', 'mouseup', 'auxclick'].forEach(evName => {
  window.addEventListener(evName, e => {
    if (e.button === 3 || e.button === 4) {
      e.preventDefault();
    }
  }, true);
});

window.addEventListener('pointerdown', e => {
  if (_pendingModifierTap) _pendingModifierTap.cancelled = true;
  if (e.button !== 3 && e.button !== 4) return;
  if (typeof recordingShortcutToolId !== 'undefined' && recordingShortcutToolId && isSettingsModalOpen()) return;
  if (!canUseBoardShortcuts(e.target)) return;
  const exact = typeof buildShortcutTokenFromMouseEvent === 'function'
    ? buildShortcutTokenFromMouseEvent(e)
    : (e.button === 3 ? 'mouse4' : 'mouse5');
  const plain = e.button === 3 ? 'mouse4' : 'mouse5';
  const match = findShortcutMatch(exact, plain);
  if (!match) return;
  e.preventDefault();
  e.stopPropagation();
  closePopovers();
  activateToolShortcut(match.tid, {
    triggerType: 'mouse',
    button: e.button,
    pointerId: e.pointerId,
    clientX: e.clientX,
    clientY: e.clientY,
    target: e.target,
    token: match.token
  });
}, true);

window.addEventListener('pointerup', e => {
  if (!activeHoldShortcut || activeHoldShortcut.triggerType !== 'mouse') return;
  if (e.button === activeHoldShortcut.button) {
    e.preventDefault();
    releaseActiveHoldShortcut(false);
  }
}, true);

window.addEventListener('wheel', () => {
  if (_pendingModifierTap) _pendingModifierTap.cancelled = true;
}, { capture: true, passive: true });

window.addEventListener('blur', () => {
  _pendingModifierTap = null;
  if (spaceDown) { spaceDown = false; setTool(tool); }
  if (activeHoldShortcut) releaseActiveHoldShortcut(true);
});

addEventListener('keydown', e => {
  if (e.key === 'F11') {
    e.preventDefault();
    if (isDesktopApp && window.pywebview?.api?.toggle_fullscreen) {
      window.pywebview.api.toggle_fullscreen();
    }
    return;
  }
  const inTypingField = editing || ['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName) || e.target.isContentEditable;
  if ((e.ctrlKey || e.metaKey) && e.key === ',') {
    e.preventDefault();
    if (isSettingsModalOpen()) closeSettingsModal();
    else openSettingsModal('general');
    return;
  }
  if (e.key === 'F1' || (!inTypingField && !e.ctrlKey && !e.metaKey && e.key === '?')) {
    e.preventDefault();
    toggleShortcutsModal();
    return;
  }
  if (isShortcutsModalOpen()) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeShortcutsModal(); }
    return;
  }
  if (typeof isExportModalOpen === 'function' && isExportModalOpen()) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeExportModal(); }
    return;
  }
  if (isSettingsModalOpen()) {
    if (e.key === 'Escape' && !inTypingField) { e.preventDefault(); e.stopPropagation(); closeSettingsModal(); }
    return;
  }
  if ($('wbDialogBackdrop')?.classList.contains('open')) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeWbDialog(false); }
    return;
  }
  if ($('dashModalBackdrop')?.classList.contains('open')) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeDashModal(); }
    return;
  }
  if ($('connectBoardBackdrop')?.classList.contains('open')) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeConnectBoardModal(); }
    return;
  }
  if (isDashboardOpen) {
    return;
  }
  if (inTypingField) return;
  const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;

  // Teclado numérico / atalhos quando a calculadora está aberta e em foco
  if (calcState.open && calcState.focused && !ctrl) {
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); handleCalcInput(e.key); return; }
    if (['+','-','*','/','%','(',')'].includes(e.key)) { e.preventDefault(); handleCalcInput(e.key); return; }
    if (e.key === ',' || e.key === '.') { e.preventDefault(); handleCalcInput(','); return; }
    if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); handleCalcInput('='); return; }
    if (e.key === 'Backspace') { e.preventDefault(); handleCalcInput('BACK'); return; }
    if (k === 'c' || e.key === 'Delete') { e.preventDefault(); handleCalcInput('C'); return; }
    if (e.key === 'Escape') { e.preventDefault(); toggleCalculator(false); return; }
  }
  if (k === ' ') { spaceDown = true; cv.style.cursor = 'grab'; if (typeof updateKanbanPassthrough === 'function') updateKanbanPassthrough(); e.preventDefault(); return; }
  if (ctrl && k === 'f') { e.preventDefault(); openSearch(); return; }
  if (ctrl && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (ctrl && k === 'y') { e.preventDefault(); redo(); return; }
  if (ctrl && k === 's') {
    e.preventDefault();
    if (isDesktopApp) {
      saveToDesktopNow(generateBoardThumbnail()).then(() => showKbToast(t('dash.toast.saved')));
    } else if (fileHandle) {
      writeToFileHandle();
    } else {
      downloadJson();
    }
    return;
  }
  if (ctrl && k === 'e') {
    e.preventDefault();
    if (typeof openExportModal === 'function') openExportModal();
    return;
  }
  if (ctrl && k === 'a') { e.preventDefault(); sel = new Set(objs.filter(o => o.type !== 'kanban' && o.type !== 'calc').map(o => o.id)); draw(); return; }
  if (ctrl && k === 'd') { e.preventDefault(); dup(); return; }
  if (ctrl && k === 'c') { e.preventDefault(); copySelected(); return; }
  if (ctrl && k === 'x') { e.preventDefault(); copySelected(); deleteSelected(); return; }
  if (ctrl && k === 'g') { e.preventDefault(); toggleGroupSelected(); return; }
  if (ctrl && k === 'l') { e.preventDefault(); toggleLockSelected(); return; }
  if (e.key === ']') { e.preventDefault(); bringToFront(); return; }
  if (e.key === '[') { e.preventDefault(); sendToBack(); return; }
  if (k === 'delete' || k === 'backspace') { e.preventDefault(); deleteSelected(); return; }
  if (k === 'enter' && sel.size === 1) {
    const o = get([...sel][0]);
    if (o && !o.locked && (['text','note','checklist','frame','table'].includes(o.type) || isShape(o))) { e.preventDefault(); edit(o); return; }
  }
  if (k === 'escape') {
    if ($('wbSubColorPop')?.classList.contains('open')) { $('wbSubColorPop').classList.remove('open'); return; }
    if ($('kbCardModal')?.classList.contains('open') || $('kbExportModal')?.classList.contains('open')) { closeKanbanModals(); return; }
    if ($('kbColorPop')?.classList.contains('open')) { $('kbColorPop').classList.remove('open'); return; }
    if (typeof setKanbanFocus === 'function') setKanbanFocus(0);
    closePopovers(); closeSearch();
    sel = new Set(); setTool('select'); draw();
    return;
  }
  if (_pendingModifierTap && e.key !== 'Shift' && e.key !== 'Alt' && e.key !== 'AltGraph') {
    _pendingModifierTap.cancelled = true;
  }
  if ((e.ctrlKey || e.metaKey) && activeHoldShortcut && (activeHoldShortcut.token === 'shift' || activeHoldShortcut.token === 'alt')) {
    releaseActiveHoldShortcut(true);
  }
  if (ctrl) return;
  if (k.startsWith('arrow') && sel.size) {
    if (activeHoldShortcut && activeHoldShortcut.token === 'shift') releaseActiveHoldShortcut(true);
    const s = e.shiftKey ? 10 : 1;
    const dx = k === 'arrowleft' ? -s : k === 'arrowright' ? s : 0;
    const dy = k === 'arrowup' ? -s : k === 'arrowdown' ? s : 0;
    e.preventDefault();
    const moveIds = getFixedClusterIds([...sel]);
    moveIds.forEach(i => {
      const o = get(i);
      if (!o || o.locked) return;
      if (o.type === 'pen' || o.type === 'highlighter') o.p = o.p.map(q => [q[0] + dx, q[1] + dy]);
      else if (o.type !== 'arrow') { o.x += dx; o.y += dy; }
    });
    commit(); draw();
    return;
  }

  const scMap = (wbColorPrefs && wbColorPrefs.toolShortcuts) ? wbColorPrefs.toolShortcuts : WB_DEFAULT_SHORTCUTS;
  const keyTok = typeof buildShortcutTokenFromKeyEvent === 'function' ? buildShortcutTokenFromKeyEvent(e) : k;
  const baseKey = typeof extractBaseKeyFromKeyboardEvent === 'function' ? extractBaseKeyFromKeyboardEvent(e) : k;

  if (keyTok === 'shift' || keyTok === 'alt') {
    if (e.repeat || drag) return;
    const modMatch = findShortcutMatch(keyTok);
    if (!modMatch) return;
    if (keyTok === 'alt') e.preventDefault();
    const mode = typeof getToolShortcutMode === 'function' ? getToolShortcutMode(modMatch.tid) : 'toggle';
    if (mode === 'hold') {
      activateToolShortcut(modMatch.tid, { triggerType: 'key', baseKey, token: keyTok });
    } else {
      _pendingModifierTap = { tid: modMatch.tid, baseKey, ts: performance.now(), cancelled: false };
    }
    return;
  }

  if (keyTok) {
    let match = findShortcutMatch(keyTok);
    if (!match && keyTok === 'b' && !Object.values(scMap).includes('b')) {
      match = { tid: 'eraser', token: 'b' };
    }
    if (match) {
      if (keyTok === 'tab' || e.altKey || /^f[0-9]+$/.test(baseKey)) e.preventDefault();
      if (e.repeat) return;
      if (activeHoldShortcut && (activeHoldShortcut.token === 'shift' || activeHoldShortcut.token === 'alt')) {
        const prevBeforeMod = activeHoldShortcut.prevTool;
        activeHoldShortcut = null;
        if (prevBeforeMod) tool = prevBeforeMod;
      }
      const mode = typeof getToolShortcutMode === 'function' ? getToolShortcutMode(match.tid) : 'toggle';
      activateToolShortcut(match.tid, mode === 'hold' ? { triggerType: 'key', baseKey, token: match.token } : null);
    }
  }
});

addEventListener('keyup', e => {
  if (e.key === ' ') {
    spaceDown = false;
    setTool(tool);
  }
  const upBase = typeof extractBaseKeyFromKeyboardEvent === 'function' ? extractBaseKeyFromKeyboardEvent(e) : e.key.toLowerCase();
  if (_pendingModifierTap && upBase === _pendingModifierTap.baseKey) {
    const tap = _pendingModifierTap;
    _pendingModifierTap = null;
    if (!tap.cancelled && (performance.now() - tap.ts) < 650 && !drag && canUseBoardShortcuts(e.target)) {
      activateToolShortcut(tap.tid, null);
    }
  }
  if (activeHoldShortcut && activeHoldShortcut.triggerType === 'key' && upBase === activeHoldShortcut.baseKey) {
    releaseActiveHoldShortcut(false);
  }
});

// ---------- Imagens, Clipboard e Arquivos ----------
function addImage(src, at) {
  const im = new Image();
  im.onload = () => {
    let w = im.naturalWidth, h = im.naturalHeight;
    const k = Math.min(1, 440 / Math.max(w, 1));
    w *= k; h *= k;
    const o = { id: ++uid, type: 'image', x: at.x - w / 2, y: at.y - h / 2, w, h, src };
    objs.push(o);
    sel = new Set([o.id]);
    finishToolToSelect('image');
    commit(); draw();
  };
  im.src = src;
}
function readImgFile(f, at) { const r = new FileReader(); r.onload = () => addImage(r.result, at); r.readAsDataURL(f); }
const midWorld = () => s2w(innerWidth / 2, innerHeight / 2);

$('uploadImgBtn').onclick = () => { closePopovers(); $('imgFileInput').click(); };
$('imgFileInput').onchange = e => {
  const files = [...e.target.files];
  const base = midWorld();
  files.forEach((f, idx) => {
    if (f.type.startsWith('image/')) readImgFile(f, { x: base.x + idx * 36, y: base.y + idx * 36 });
  });
  e.target.value = '';
};

addEventListener('paste', e => {
  if (editing || ['INPUT','TEXTAREA'].includes(e.target.tagName) || e.target.isContentEditable) return;
  const pastePos = getPasteWorldPos();
  const txt = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
  if (txt && txt.startsWith('__WB_CLIP__:') && clipObjs.length) {
    e.preventDefault();
    pasteInternalAt(pastePos);
    return;
  }
  const items = e.clipboardData ? [...e.clipboardData.items] : [];
  const imgItem = items.find(it => it.type.startsWith('image/'));
  if (imgItem) {
    e.preventDefault();
    readImgFile(imgItem.getAsFile(), pastePos);
    return;
  }
  if (clipObjs.length && (!txt || txt.startsWith('__WB_CLIP__:'))) {
    e.preventDefault();
    pasteInternalAt(pastePos);
    return;
  }
  if (txt && txt.trim()) {
    e.preventDefault();
    const at = pastePos;
    const isUrl = /^https?:\/\/\S+$/i.test(txt.trim());
    const o = {
      id: ++uid, type: 'text', x: at.x, y: at.y, w: 160, h: 36,
      c: isUrl ? '#38bdf8' : '#ffffff', fs: fontSize, t: txt.trim(),
      ...(isUrl ? { link: txt.trim(), textBg: true } : {})
    };
    fitText(o);
    o.x = Math.round(at.x - o.w / 2);
    o.y = Math.round(at.y - o.h / 2);
    objs.push(o); sel = new Set([o.id]);
    commit(); draw();
  }
});

addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => {
  e.preventDefault();
  const files = [...e.dataTransfer.files];
  const base = s2w(e.clientX, e.clientY);
  files.forEach((f, idx) => {
    if (f.type.startsWith('image/')) readImgFile(f, { x: base.x + idx * 30, y: base.y + idx * 30 });
  });
});

function loadDataObject(d) {
  if (!d) return;
  if (Array.isArray(d.boards) && d.boards.length) {
    boards = d.boards.map(b => ({ ...b, bgColor: b.bgColor || '#000000', bgMode: b.bgMode || 'dots' }));
    activeBoardId = d.activeBoardId || boards[0].id;
  } else {
    const migratedObjs = d.objs || [];
    if (!d.darkMigrated) {
      migratedObjs.forEach(o => { if (['text','arrow','pen'].includes(o.type) && o.c === '#222222') o.c = '#ffffff'; });
    }
    boards = [{ id: 1, name: 'Quadro 1', objs: migratedObjs, cam: d.cam || { x: 0, y: 0, z: 1 }, bgMode: 'dots', bgColor: '#000000' }];
    activeBoardId = 1;
  }
  if (Array.isArray(d.customColors)) customColors = d.customColors;
  if (typeof d.defaultCurved === 'boolean') defaultCurved = d.defaultCurved;
  if (typeof d.defaultHeadSize === 'number') defaultHeadSize = Math.max(6, Math.min(48, d.defaultHeadSize));
  if (['none','soft','solid'].includes(d.defaultShapeFill)) defaultShapeFill = d.defaultShapeFill;
  if (d.fontFamily && FONT_FAMILIES.some(x => x.id === d.fontFamily)) {
    fontFamily = d.fontFamily;
    if ($('defFontFamily')) $('defFontFamily').value = fontFamily;
  }
  if (d.calcPrefs && typeof d.calcPrefs === 'object') {
    Object.assign(calcState, {
      open: !!d.calcPrefs.open,
      locked: !!d.calcPrefs.locked,
      x: typeof d.calcPrefs.x === 'number' ? d.calcPrefs.x : calcState.x,
      y: typeof d.calcPrefs.y === 'number' ? d.calcPrefs.y : calcState.y,
      w: typeof d.calcPrefs.w === 'number' ? d.calcPrefs.w : calcState.w,
      h: typeof d.calcPrefs.h === 'number' ? d.calcPrefs.h : calcState.h,
      bgCol: d.calcPrefs.bgCol || calcState.bgCol,
      btnCol: d.calcPrefs.btnCol || calcState.btnCol,
      numCol: d.calcPrefs.numCol || calcState.numCol
    });
  }
  try {
    const savedTb = localStorage.getItem('wb_toolbar');
    if (savedTb) toolbarConfig = normalizeToolbarConfig(JSON.parse(savedTb));
    else if (d.toolbarConfig) toolbarConfig = normalizeToolbarConfig(d.toolbarConfig);
  } catch (e) {
    if (d.toolbarConfig) toolbarConfig = normalizeToolbarConfig(d.toolbarConfig);
  }

  const cur = boards.find(x => x.id === activeBoardId) || boards[0];
  const shouldAutoFit = !!cur.autoFitOnLoad;
  if (cur.autoFitOnLoad) delete cur.autoFitOnLoad;
  activeBoardId = cur.id;
  let tablesHealedOnLoad = false;
  if (typeof recalcTableRules === 'function') {
    boards.forEach(b => (b.objs || []).forEach(o => {
      if (o && o.type === 'table' && o.calcRules && o.calcRules.length) {
        if (recalcTableRules(o)) tablesHealedOnLoad = true;
      }
    }));
  }
  objs = cur.objs || [];
  cam = cur.cam || { x: 0, y: 0, z: 1 };
  if (d.calcPrefs && d.calcPrefs.open && !getCalcObj()) {
    const w = Math.max(214, Math.min(560, d.calcPrefs.w || 276));
    const h = Math.max(296, Math.min(720, d.calcPrefs.h || 386));
    const wp = (typeof d.calcPrefs.x === 'number' && typeof d.calcPrefs.y === 'number')
      ? s2w(d.calcPrefs.x, d.calcPrefs.y)
      : { x: midWorld().x - w / 2, y: midWorld().y - h / 2 };
    objs.push(createCalcObj(wp.x, wp.y));
  }
  bgMode = cur.bgMode || 'dots';
  bgColor = cur.bgColor || '#000000';
  document.body.style.background = bgColor;
  cv.style.background = bgColor;
  sel = new Set();
  undoS = [snapshot()];
  redoS = [];
  updateHistoryButtons();
  $('defStraightBtn').classList.toggle('on', !defaultCurved);
  $('defCurvedBtn').classList.toggle('on', defaultCurved);
  $('defHeadSizeRange').value = defaultHeadSize;
  $('defHeadSizeVal').textContent = defaultHeadSize + 'px';
  applyStaticI18n();
renderToolbar();
  renderTopRightBar();
  applyDockLayout();
  applyCalcVisuals();
  updateCalcDisplay();
  updateBgButtons();
  renderBgColorUI();
  renderColorButtons();
  if (typeof applyCalcVisuals === 'function') applyCalcVisuals();
  if (typeof renderKanbanLayer === 'function') { closeKanbanModals(); renderKanbanLayer(); updateKanbanToolbarUI(); }
  persist();
  if (tablesHealedOnLoad) scheduleFileAutoSave();
  draw();
  if (shouldAutoFit && objs.length) {
    requestAnimationFrame(() => {
      if (!isDashboardOpen && objs.length) fitAll();
    });
  }
}

async function downloadJson() {
  closePopovers();
  const payload = JSON.stringify(getFullData(), null, 2);
  if (isDesktopApp && window.pywebview && window.pywebview.api) {
    const res = await window.pywebview.api.export_json_copy(payload, activeFileName || 'warriorboard.json');
    if (res && res.ok) showKbToast('Cópia JSON exportada!');
    else if (res && res.error) showKbToast('Erro ao exportar JSON: ' + res.error);
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
  a.download = 'warriorboard.json';
  a.click();
}
$('downloadJsonBtn').onclick = downloadJson;

$('jsonFileInput').onchange = e => {
  const f = e.target.files[0];
  if (!f) return;
  f.text().then(t => { loadDataObject(JSON.parse(t)); scheduleFileAutoSave(); });
  e.target.value = '';
};

$('clearBoardBtn').onclick = async () => {
  closePopovers();
  if (await wbConfirm(t('menu.clear_confirm'), { confirmText: t('menu.clear_btn'), cancelText: t('dash.modal.cancel_btn'), danger: true })) {
    objs = []; sel = new Set();
    if (typeof applyCalcVisuals === 'function') applyCalcVisuals();
    if (typeof renderKanbanLayer === 'function') { closeKanbanModals(); renderKanbanLayer(); updateKanbanToolbarUI(); }
    commit(); draw();
  }
};

function bounds() {
  const vis = objs.filter(o => !(o.type === 'kanban' && o.kbClosed) && !(o.type === 'calc' && o.calcClosed));
  if (!vis.length) return null;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  vis.forEach(o => {
    const b = bbox(o);
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
  });
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function fitAll() {
  const b = bounds();
  if (!b) { cam = { x: 0, y: 0, z: 1 }; draw(); return; }
  const z = Math.min(2, Math.min((innerWidth - 160) / Math.max(b.w, 1), (innerHeight - 160) / Math.max(b.h, 1)));
  cam.z = z;
  cam.x = (innerWidth - 52) / 2 - (b.x + b.w / 2) * z;
  cam.y = innerHeight / 2 - (b.y + b.h / 2) * z + 16;
  syncCurrentBoard(); persist(); draw();
}
$('fitBtn').onclick = fitAll;

if ($('popoutBtn')) {
  $('popoutBtn').onclick = async () => {
    closePopovers();
    if (!(window.pywebview && window.pywebview.api && window.pywebview.api.open_popout)) return;
    try {
      if (typeof persist === 'function') persist();
      const r = await window.pywebview.api.open_popout('');
      if (!r || !r.ok) { if (typeof showKbToast === 'function') showKbToast(t('menu.popout_err')); }
    } catch (e) { if (typeof showKbToast === 'function') showKbToast(t('menu.popout_err')); }
  };
}
$('exportPngBtn').onclick = () => {
  closePopovers();
  if (typeof openExportModal === 'function') openExportModal('board');
};
if ($('ctxExport')) {
  $('ctxExport').onclick = () => {
    const one = sel.size === 1 ? get([...sel][0]) : null;
    if (typeof openExportModal === 'function') {
      openExportModal(one && one.type === 'frame' ? 'frame' : 'selection', one && one.type === 'frame' ? one.id : null);
    }
  };
}

async function showPopoutNotice() {
  try {
    const api = window.pywebview && window.pywebview.api;
    if (!api || !api.popout_notice) return;
    const r = await api.popout_notice();
    if (!r || !r.popout || r.hide) return;
    const ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:99999;display:flex;align-items:center;justify-content:center;font-family:inherit';
    const box = document.createElement('div');
    box.style.cssText = 'background:#1b1d23;color:#e8e8ee;border:1px solid #3a3d48;border-radius:10px;padding:20px 22px;max-width:460px;width:90%;box-shadow:0 10px 40px rgba(0,0,0,.6);font-size:14px;line-height:1.5';
    const h = document.createElement('div');
    h.style.cssText = 'font-size:16px;font-weight:700;margin-bottom:10px';
    h.textContent = '\u26A0 ' + t('popout.title');
    const p1 = document.createElement('p'); p1.style.margin = '0 0 8px'; p1.textContent = t('popout.msg1');
    const p2 = document.createElement('p'); p2.style.margin = '0 0 14px'; p2.textContent = t('popout.msg2');
    const lb = document.createElement('label');
    lb.style.cssText = 'display:flex;align-items:center;gap:8px;cursor:pointer;margin-bottom:14px;font-size:13px;opacity:.9';
    const cb = document.createElement('input'); cb.type = 'checkbox';
    lb.appendChild(cb); lb.appendChild(document.createTextNode(t('popout.dontshow')));
    const btn = document.createElement('button');
    btn.textContent = t('popout.ok');
    btn.style.cssText = 'background:#4f7cff;color:#fff;border:0;border-radius:6px;padding:8px 18px;font-size:14px;cursor:pointer;float:right';
    btn.onclick = async () => {
      if (cb.checked) { try { await api.popout_notice_hide(); } catch (e) {} }
      ov.remove();
    };
    box.append(h, p1, p2, lb, btn);
    const clr = document.createElement('div'); clr.style.clear = 'both'; box.appendChild(clr);
    ov.appendChild(box);
    document.body.appendChild(ov);
  } catch (e) {}
}

// ---------- Inicialização ----------
try {
  const raw = localStorage.getItem('wb');
  if (raw) loadDataObject(JSON.parse(raw));
  else loadDataObject({ boards: [{ id: 1, name: 'Quadro 1', objs: [], cam: { x: 0, y: 0, z: 1 }, bgMode: 'dots', bgColor: '#000000' }] });
} catch (e) {
  boards = [{ id: 1, name: 'Quadro 1', objs: [], cam: { x: 0, y: 0, z: 1 }, bgMode: 'dots', bgColor: '#000000' }];
  objs = boards[0].objs;
}

async function initDesktopApp() {
  if (desktopInitDone || !window.pywebview || !window.pywebview.api) return;
  desktopInitDone = true;
  try {
    const st = await window.pywebview.api.get_state();
    if (!st || !st.ok) return;
    isDesktopApp = true;
    if (st.color_prefs && typeof st.color_prefs === 'object') {
      loadWbColorPrefsFromStorage(st.color_prefs);
      applyStaticI18n();
      renderToolbar();
      renderTopRightBar();
      renderColorButtons();
      renderBgColorUI();
      syncBoxMaxWidthUI();
    } else {
      applyStaticI18n();
      syncBoxMaxWidthUI();
      saveWbColorPrefs();
    }
    desktopSaveDir = st.save_dir || '';
    const effSt = (typeof ensureFirstLaunchWelcomeBoard === 'function') ? await ensureFirstLaunchWelcomeBoard(st) : st;
    activeFileName = effSt.active_file || '';
    desktopFiles = effSt.files || [];
    syncDesktopConnMeta(effSt);
    if (typeof window.pxRefreshList === 'function') {
      desktopPixelFiles = await window.pxRefreshList();
    }
    boardLoadedInSession = false;
    $('linkFileBtn').style.display = 'none';
    $('downloadJsonBtn').textContent = t('menu.export_json');
    if (st.last_in_board && desktopOpenTabs.length > 0 && activeFileName) {
      await openBoardFromDashboard(activeFileName);
      showPopoutNotice();
    } else {
      isDashboardOpen = true;
      renderDashboard();
      $('dashboardOverlay').classList.add('open');
      await window.pywebview.api.set_dashboard_mode(true);
    }
  } catch (e) {}
}

window.addEventListener('pywebviewready', initDesktopApp);
if (window.pywebview && window.pywebview.api) initDesktopApp();

idbLoadHandle(async h => {
  if (!h || isDesktopApp) return;
  fileHandle = h;
  try {
    const p = await h.queryPermission({ mode: 'readwrite' });
    if (!isDesktopApp) setSaveBadge(p === 'granted' ? 'saved' : 'reconnect', h.name);
  } catch (e) {}
});

applyStaticI18n();
renderToolbar();
renderTopRightBar();
applyDockLayout();
applyCalcVisuals();
updateCalcDisplay();
renderColorButtons();
renderBgColorUI();
renderKanbanLayer();
updateKanbanToolbarUI();
updateBgButtons();
setTool('select');
undoS = [snapshot()];
updateHistoryButtons();
resize();
