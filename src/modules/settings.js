// ---------- JANELA DE CONFIGURAÇÕES (⚙) & PAINEL RÁPIDO DE ATALHOS (? / F1) ----------
let activeSettingsTab = 'general';
let recordingShortcutToolId = null;
let recordingHeldModifier = '';

const SHORTCUT_BASE_TOOLS = [
  'select', 'hand', 'text', 'note', 'checklist', 'frame', 'table',
  'arrow', 'fixed_link', 'pen', 'highlighter', 'eraser', 'kanban'
];
function isToolbarFolderId(id) {
  return !!(id && typeof toolbarConfig !== 'undefined' && toolbarConfig && (toolbarConfig.entries || []).some(e => e.kind === 'group' && e.id === id));
}
function getShortcutSectionOf(id) {
  if (isToolbarFolderId(id)) return 'folders';
  if (TOOL_DEFS[id] && TOOL_DEFS[id].defaultGroup === 'grp_shapes') return 'shapes';
  return 'tools';
}
function getShortcutEditableIds() {
  const shapes = Object.keys(TOOL_DEFS).filter(id => TOOL_DEFS[id].isTool && TOOL_DEFS[id].defaultGroup === 'grp_shapes');
  const folders = ((typeof toolbarConfig !== 'undefined' && toolbarConfig && toolbarConfig.entries) || []).filter(e => e.kind === 'group').map(e => e.id);
  return [...SHORTCUT_BASE_TOOLS, ...shapes, ...folders];
}

function isSettingsModalOpen() {
  return !!$('settingsModalBackdrop')?.classList.contains('open');
}

function isShortcutsModalOpen() {
  return !!$('shortcutsModalBackdrop')?.classList.contains('open');
}

function setSettingsTab(tabId) {
  activeSettingsTab = tabId || 'general';
  recordingShortcutToolId = null;
  recordingHeldModifier = '';
  document.querySelectorAll('[data-cfg-tab]').forEach(btn => {
    const on = btn.dataset.cfgTab === activeSettingsTab;
    btn.classList.toggle('on', on);
    if (on && $('cfgActiveHeading')) {
      $('cfgActiveHeading').textContent = btn.textContent.replace(/^[^\s]+\s*/, '');
    }
  });
  document.querySelectorAll('[data-cfg-pane]').forEach(p => {
    p.classList.toggle('on', p.dataset.cfgPane === activeSettingsTab);
  });
  renderSettingsModal();
}

function openSettingsModal(initialTab = null) {
  if (editing) finishEdit();
  closePopovers();
  closeSearch();
  if (typeof closeKanbanModals === 'function') closeKanbanModals();
  if (initialTab) activeSettingsTab = initialTab;
  const bd = $('settingsModalBackdrop');
  if (!bd) return;
  setSettingsTab(activeSettingsTab || 'general');
  bd.classList.add('open');
}

function closeSettingsModal() {
  recordingShortcutToolId = null;
  recordingHeldModifier = '';
  const bd = $('settingsModalBackdrop');
  if (bd) bd.classList.remove('open');
}

function renderSettingsFavGrid() {
  const grid = $('cfgFavColorsGrid');
  if (!grid) return;
  grid.innerHTML = '';
  for (let i = 0; i < 25; i++) {
    const hx = normalizeHex6(wbColorPrefs.favs[i], DEFAULT_FAV_PALETTE[i]);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cfg-fav-slot' + (i < 5 ? ' is-top5' : '');
    btn.style.background = hx;
    btn.style.color = isColorVeryLight(hx) ? '#09090b' : '#ffffff';
    btn.title = `#${i + 1}: ${hx.toUpperCase()}`;
    btn.textContent = String(i + 1);
    btn.onclick = ev => {
      ev.preventDefault();
      ev.stopPropagation();
      openFavSlotPicker(i, ev);
    };
    grid.appendChild(btn);
  }
}

function renderSettingsThemesSection() {
  const allTh = getAllQuickThemes();
  const fillSel = (selEl, currentId) => {
    if (!selEl) return;
    selEl.innerHTML = '';
    const optDef = document.createElement('option');
    optDef.value = '';
    optDef.textContent = t('cfg.cmp.classic_default');
    selEl.appendChild(optDef);
    allTh.forEach(th => {
      const opt = document.createElement('option');
      opt.value = th.id;
      opt.textContent = th.name;
      selEl.appendChild(opt);
    });
    selEl.value = allTh.some(x => x.id === currentId) ? currentId : '';
  };
  fillSel($('cfgDefTableThemeSel'), wbColorPrefs.defaultTableThemeId || '');
  fillSel($('cfgDefChecklistThemeSel'), wbColorPrefs.defaultChecklistThemeId || '');

  const list = $('cfgQuickThemesList');
  if (!list) return;
  list.innerHTML = '';
  const customs = wbColorPrefs.quickThemes || [];
  if (!customs.length) {
    const emp = document.createElement('div');
    emp.className = 'cfg-hint';
    emp.textContent = t('cfg.cmp.no_custom_themes');
    list.appendChild(emp);
    return;
  }

  customs.forEach((qt, idx) => {
    const row = document.createElement('div');
    row.className = 'cfg-qt-item';

    const nmInp = document.createElement('input');
    nmInp.type = 'text';
    nmInp.className = 'cfg-qt-name';
    nmInp.value = qt.name;
    nmInp.placeholder = t('cfg.cmp.th_name');
    nmInp.onchange = () => {
      qt.name = nmInp.value.trim().slice(0, 28) || ('Tema ' + (idx + 1));
      nmInp.value = qt.name;
      saveWbColorPrefs();
      renderSettingsThemesSection();
    };

    const mkColorChip = (lblKey, prop) => {
      const lab = document.createElement('label');
      lab.className = 'cfg-col-chip';
      const sp = document.createElement('span');
      sp.textContent = t(lblKey);
      const ci = document.createElement('input');
      ci.type = 'color';
      ci.value = normalizeHex6(qt[prop], '#18181b');
      ci.oninput = () => { qt[prop] = normalizeHex6(ci.value, qt[prop]); };
      ci.onchange = () => {
        qt[prop] = normalizeHex6(ci.value, qt[prop]);
        saveWbColorPrefs();
      };
      lab.append(sp, ci);
      return lab;
    };

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'dash-icon-btn danger';
    delBtn.textContent = '🗑';
    delBtn.onclick = () => {
      const removedId = qt.id;
      wbColorPrefs.quickThemes.splice(idx, 1);
      if (wbColorPrefs.defaultTableThemeId === removedId) wbColorPrefs.defaultTableThemeId = '';
      if (wbColorPrefs.defaultChecklistThemeId === removedId) wbColorPrefs.defaultChecklistThemeId = '';
      saveWbColorPrefs();
      renderSettingsThemesSection();
    };

    row.append(
      nmInp,
      mkColorChip('cfg.cmp.th_bg', 'bgColor'),
      mkColorChip('cfg.cmp.th_bar', 'barColor'),
      mkColorChip('cfg.cmp.th_brd', 'borderColor'),
      delBtn
    );
    list.appendChild(row);
  });
}

function renderSettingsKanbanBuilder() {
  const def = wbColorPrefs.kanbanDefault = normalizeKanbanDefaultPref(wbColorPrefs.kanbanDefault);
  if ($('cfgKbBgCol')) $('cfgKbBgCol').value = def.bgColor;
  if ($('cfgKbBarCol')) $('cfgKbBarCol').value = def.barColor;
  if ($('cfgKbBrdCol')) $('cfgKbBrdCol').value = def.borderColor;
  if ($('cfgKbColsCountLbl')) $('cfgKbColsCountLbl').textContent = t('cfg.cmp.kb_cols_lbl', { n: def.cols.length });

  const presetsRow = $('cfgKbPresetsRow');
  if (presetsRow) {
    presetsRow.innerHTML = '';
    const presets = (typeof KB_BOARD_PRESETS !== 'undefined' ? KB_BOARD_PRESETS : []);
    presets.forEach(pr => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'wb-qt-btn';
      b.style.background = pr.bgColor;
      b.style.color = isColorVeryLight(pr.bgColor) ? '#0f172a' : '#f4f4f5';
      b.style.border = `1.5px solid ${pr.borderColor}`;
      b.textContent = pr.name;
      b.onclick = () => {
        def.bgColor = pr.bgColor;
        def.barColor = pr.barColor;
        def.borderColor = pr.borderColor;
        def.cols.forEach(c => {
          c.headerColor = pr.head;
          c.bodyColor = pr.body;
        });
        saveWbColorPrefs();
        renderSettingsKanbanBuilder();
      };
      presetsRow.appendChild(b);
    });
  }

  const colsList = $('cfgKbColsList');
  if (!colsList) return;
  colsList.innerHTML = '';

  def.cols.forEach((col, idx) => {
    const wrap = document.createElement('div');
    wrap.className = 'cfg-kb-col-item';

    const numBadge = document.createElement('span');
    numBadge.style.cssText = 'font-size:11.5px;font-weight:700;color:#a78bfa;min-width:20px';
    numBadge.textContent = '#' + (idx + 1);

    const titleInp = document.createElement('input');
    titleInp.type = 'text';
    titleInp.className = 'cfg-kb-col-name';
    titleInp.value = col.title;
    titleInp.placeholder = t('cfg.cmp.kb_col_name_ph');
    titleInp.onchange = () => {
      col.title = titleInp.value.trim().slice(0, 48) || ('Coluna ' + (idx + 1));
      titleInp.value = col.title;
      saveWbColorPrefs();
    };

    const headChip = document.createElement('label');
    headChip.className = 'cfg-col-chip';
    headChip.title = t('cfg.cmp.kb_col_head_tip');
    headChip.innerHTML = `<span>H</span><input type="color" value="${normalizeHex6(col.headerColor, '#3f3f46')}">`;
    headChip.querySelector('input').onchange = ev => {
      col.headerColor = normalizeHex6(ev.target.value, col.headerColor);
      saveWbColorPrefs();
    };

    const bodyChip = document.createElement('label');
    bodyChip.className = 'cfg-col-chip';
    bodyChip.title = t('cfg.cmp.kb_col_body_tip');
    bodyChip.innerHTML = `<span>B</span><input type="color" value="${normalizeHex6(col.bodyColor, '#323238')}">`;
    bodyChip.querySelector('input').onchange = ev => {
      col.bodyColor = normalizeHex6(ev.target.value, col.bodyColor);
      saveWbColorPrefs();
    };

    const upB = document.createElement('button');
    upB.type = 'button';
    upB.className = 'tbe-mini';
    upB.textContent = '↑';
    upB.disabled = idx === 0;
    upB.onclick = () => {
      [def.cols[idx - 1], def.cols[idx]] = [def.cols[idx], def.cols[idx - 1]];
      saveWbColorPrefs();
      renderSettingsKanbanBuilder();
    };

    const dnB = document.createElement('button');
    dnB.type = 'button';
    dnB.className = 'tbe-mini';
    dnB.textContent = '↓';
    dnB.disabled = idx === def.cols.length - 1;
    dnB.onclick = () => {
      [def.cols[idx + 1], def.cols[idx]] = [def.cols[idx], def.cols[idx + 1]];
      saveWbColorPrefs();
      renderSettingsKanbanBuilder();
    };

    const delB = document.createElement('button');
    delB.type = 'button';
    delB.className = 'dash-icon-btn danger';
    delB.textContent = '🗑';
    delB.disabled = def.cols.length <= 1;
    delB.onclick = () => {
      if (def.cols.length <= 1) return;
      def.cols.splice(idx, 1);
      saveWbColorPrefs();
      renderSettingsKanbanBuilder();
    };

    const cardsTa = document.createElement('textarea');
    cardsTa.className = 'cfg-kb-col-cards';
    cardsTa.placeholder = t('cfg.cmp.kb_col_cards_ph');
    cardsTa.value = (col.cards || []).join('\n');
    cardsTa.onchange = () => {
      col.cards = cardsTa.value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 30);
      saveWbColorPrefs();
    };

    wrap.append(numBadge, titleInp, headChip, bodyChip, upB, dnB, delB, cardsTa);
    colsList.appendChild(wrap);
  });
}

function renderSettingsHomeOrderList(mountId, prefKey) {
  const list = $(mountId);
  if (!list) return;
  list.innerHTML = '';
  const order = typeof normalizeHomeOrder === 'function'
    ? normalizeHomeOrder(wbColorPrefs[prefKey])
    : ['whiteboard', 'pixel', 'draw', 'editor'];
  wbColorPrefs[prefKey] = order;

  const icons = (typeof HOME_MODULE_ICONS !== 'undefined')
    ? HOME_MODULE_ICONS
    : { whiteboard: '🗂', pixel: '👾', draw: '🖌', editor: '🖼' };

  order.forEach((modId, idx) => {
    const row = document.createElement('div');
    row.className = 'cfg-home-order-row';

    const ico = document.createElement('span');
    ico.textContent = icons[modId] || '•';

    const lbl = document.createElement('span');
    lbl.className = 'cfg-ho-lbl';
    lbl.textContent = t('dash.mod.' + modId);

    const upB = document.createElement('button');
    upB.type = 'button';
    upB.className = 'tbe-mini';
    upB.textContent = '↑';
    upB.disabled = idx === 0;
    upB.onclick = () => {
      [order[idx - 1], order[idx]] = [order[idx], order[idx - 1]];
      wbColorPrefs[prefKey] = order;
      saveWbColorPrefs();
      renderSettingsHomeOrder();
      if (typeof renderDashboard === 'function') renderDashboard();
    };

    const dnB = document.createElement('button');
    dnB.type = 'button';
    dnB.className = 'tbe-mini';
    dnB.textContent = '↓';
    dnB.disabled = idx === order.length - 1;
    dnB.onclick = () => {
      [order[idx + 1], order[idx]] = [order[idx], order[idx + 1]];
      wbColorPrefs[prefKey] = order;
      saveWbColorPrefs();
      renderSettingsHomeOrder();
      if (typeof renderDashboard === 'function') renderDashboard();
    };

    row.append(ico, lbl, upB, dnB);
    list.appendChild(row);
  });
}

function renderSettingsHomeOrder() {
  renderSettingsHomeOrderList('cfgHomeSidebarOrderList', 'homeSidebarOrder');
  renderSettingsHomeOrderList('cfgHomeSectionOrderList', 'homeSectionOrder');
}

function renderSettingsToolbarTab() {
  const mount = $('cfgToolbarItemsMount');
  if (!mount || !isSettingsModalOpen()) return;
  document.querySelectorAll('[data-cfg-tb-dock]').forEach(b => {
    b.classList.toggle('on', b.dataset.cfgTbDock === toolbarConfig.dock);
  });
  document.querySelectorAll('[data-cfg-tb-orient]').forEach(b => {
    b.classList.toggle('on', b.dataset.cfgTbOrient === toolbarConfig.orient);
  });
  renderToolbarEditor(mount);
}

function renderSettingsShortcutsGrid() {
  const grid = $('cfgShortcutsGrid');
  if (!grid) return;
  grid.innerHTML = '';
  const sc = wbColorPrefs.toolShortcuts || (wbColorPrefs.toolShortcuts = { ...WB_DEFAULT_SHORTCUTS });
  const modes = wbColorPrefs.toolShortcutModes || (wbColorPrefs.toolShortcutModes = {});

  let lastSec = '';
  getShortcutEditableIds().forEach(tid => {
    const sec = getShortcutSectionOf(tid);
    if (sec !== lastSec) {
      lastSec = sec;
      const h = document.createElement('div');
      h.style.cssText = 'grid-column:1/-1;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#a1a1aa;margin:10px 0 2px';
      h.textContent = t('cfg.sc.group_' + sec);
      grid.appendChild(h);
    }
    const item = document.createElement('div');
    item.className = 'cfg-key-item';

    const lbl = document.createElement('span');
    lbl.textContent = getLocalizedToolLabel(tid, false);

    const ctrls = document.createElement('div');
    ctrls.className = 'cfg-key-controls';

    const isHold = modes[tid] === 'hold';
    const modeBtn = document.createElement('button');
    modeBtn.type = 'button';
    modeBtn.className = 'cfg-key-mode-btn' + (isHold ? ' is-hold' : '');
    modeBtn.textContent = isHold ? t('cfg.sc.mode_hold') : t('cfg.sc.mode_toggle');
    modeBtn.title = isHold ? t('cfg.sc.mode_hold_tip') : t('cfg.sc.mode_toggle_tip');
    modeBtn.onclick = ev => {
      ev.stopPropagation();
      recordingShortcutToolId = null;
      recordingHeldModifier = '';
      modes[tid] = isHold ? 'toggle' : 'hold';
      saveWbColorPrefs();
      renderSettingsShortcutsGrid();
      if (isShortcutsModalOpen()) renderShortcutsModal();
    };

    const badge = document.createElement('button');
    badge.type = 'button';
    const isRec = recordingShortcutToolId === tid;
    badge.className = 'cfg-key-badge' + (isRec ? ' recording' : '');
    if (isRec) {
      badge.textContent = recordingHeldModifier ? (recordingHeldModifier + '+...') : t('cfg.sc.press_key');
    } else {
      badge.textContent = getToolKeyDisplay(tid) || '—';
    }
    badge.title = t('cfg.sc.clear_tip');
    badge.onclick = ev => {
      ev.stopPropagation();
      recordingHeldModifier = '';
      recordingShortcutToolId = (recordingShortcutToolId === tid) ? null : tid;
      renderSettingsShortcutsGrid();
    };
    badge.oncontextmenu = ev => {
      ev.preventDefault();
      ev.stopPropagation();
      recordingShortcutToolId = null;
      recordingHeldModifier = '';
      sc[tid] = '';
      saveWbColorPrefs();
      renderToolbar();
      renderSettingsShortcutsGrid();
    };

    ctrls.append(modeBtn, badge);
    item.append(lbl, ctrls);
    grid.appendChild(item);
  });
}

function renderSettingsAutoReturnGrid() {
  const grid = $('cfgAutoReturnGrid');
  if (!grid) return;
  grid.innerHTML = '';
  const m = wbColorPrefs.autoReturnTools || (wbColorPrefs.autoReturnTools = {});
  AUTO_RETURN_KEYS.forEach(k => {
    const item = document.createElement('label');
    item.className = 'cfg-key-item';
    item.style.cursor = 'pointer';
    const lbl = document.createElement('span');
    lbl.textContent = ['shapes', 'line', 'image'].includes(k) ? t('cfg.ar.' + k) : getLocalizedToolLabel(k, false);
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'cfg-switch';
    cb.checked = m[k] !== false;
    cb.onchange = () => { m[k] = !!cb.checked; saveWbColorPrefs(); };
    item.append(lbl, cb);
    grid.appendChild(item);
  });
}

function renderSettingsModal() {
  applyStaticI18n();
  const lang = getWbLang();
  document.querySelectorAll('[data-cfg-lang]').forEach(b => {
    b.classList.toggle('on', b.dataset.cfgLang === lang);
  });
  document.querySelectorAll('[data-cfg-tab]').forEach(btn => {
    if (btn.dataset.cfgTab === activeSettingsTab && $('cfgActiveHeading')) {
      $('cfgActiveHeading').textContent = btn.textContent.replace(/^[^\s]+\s*/, '');
    }
  });

  if ($('cfgFolderCard')) {
    $('cfgFolderCard').style.display = isDesktopApp ? 'flex' : 'none';
  }
  if ($('dashFolderPath')) $('dashFolderPath').textContent = desktopSaveDir || '—';
  if ($('cfgAboutSaveDir')) $('cfgAboutSaveDir').textContent = desktopSaveDir || '—';
  if ($('cfgAboutVersion')) $('cfgAboutVersion').textContent = 'v' + WB_APP_VERSION;

  document.querySelectorAll('[data-cfg-defbg]').forEach(b => {
    b.classList.toggle('on', b.dataset.cfgDefbg === (wbColorPrefs.defaultBoardBgMode || 'dots'));
  });
  const defBgCol = normalizeHex6(wbColorPrefs.defaultBoardBgColor, '#000000');
  if ($('cfgDefBgColorInput')) $('cfgDefBgColorInput').value = defBgCol;
  if ($('cfgDefBgHexLabel')) $('cfgDefBgHexLabel').textContent = defBgCol.toUpperCase();

  syncBoxMaxWidthUI();
  renderSettingsFavGrid();
  renderSettingsThemesSection();
  renderSettingsKanbanBuilder();
  renderSettingsToolbarTab();
  renderSettingsHomeOrder();

  if ($('cfgTrackpadToggle')) $('cfgTrackpadToggle').checked = !!wbColorPrefs.trackpadMode;
  renderSettingsAutoReturnGrid();
  const showBarKeys = wbColorPrefs.showToolbarShortcuts !== false;
  if ($('cfgToolbarShowKeysToggle')) $('cfgToolbarShowKeysToggle').checked = showBarKeys;
  if ($('cfgScShowKeysToggle')) $('cfgScShowKeysToggle').checked = showBarKeys;
  const zs = Number(wbColorPrefs.zoomSpeed) || 1;
  if ($('cfgZoomSpeedRange')) $('cfgZoomSpeedRange').value = String(zs);
  if ($('cfgZoomSpeedVal')) $('cfgZoomSpeedVal').textContent = zs.toFixed(1) + '×';
  if ($('cfgMouseBounceInput')) {
    $('cfgMouseBounceInput').value = String(typeof wbColorPrefs.mouseBounceMs === 'number' ? wbColorPrefs.mouseBounceMs : 55);
  }
  if ($('cfgUndoLimitSel')) {
    $('cfgUndoLimitSel').value = String(wbColorPrefs.undoLimit || 80);
  }
  renderSettingsShortcutsGrid();
  if (typeof window.pxRenderSettingsModal === 'function') window.pxRenderSettingsModal();
}

function renderShortcutsModal() {
  const body = $('f1ModalBody');
  if (!body) return;
  applyStaticI18n();
  body.innerHTML = '';

  const mkSec = (titleTxt, rows) => {
    const sec = document.createElement('div');
    sec.className = 'f1-sec';
    const h = document.createElement('div');
    h.className = 'f1-sec-title';
    h.textContent = titleTxt;
    sec.appendChild(h);
    rows.forEach(([label, kbd]) => {
      const r = document.createElement('div');
      r.className = 'f1-row';
      const s1 = document.createElement('span');
      s1.textContent = label;
      const s2 = document.createElement('span');
      s2.className = 'f1-kbd';
      s2.textContent = kbd;
      r.append(s1, s2);
      sec.appendChild(r);
    });
    return sec;
  };

  const toolRows = getShortcutEditableIds().filter(tid => getShortcutSectionOf(tid) === 'tools' || getToolKeyDisplay(tid)).map(tid => {
    const disp = getToolKeyDisplay(tid);
    const isHold = typeof getToolShortcutMode === 'function' && getToolShortcutMode(tid) === 'hold';
    const suffix = (disp && isHold) ? ` (${getWbLang() === 'en' ? 'Hold' : 'Segurar'})` : '';
    return [getLocalizedToolLabel(tid, false), (disp || '—') + suffix];
  });
  const editRows = [
    [t('top.undo').replace(/\s*\(.*\)/, ''), 'Ctrl + Z'],
    [t('top.redo').replace(/\s*\(.*\)/, ''), 'Ctrl + Y'],
    [t('f1.dup'), 'Ctrl + D'],
    [t('f1.edit_item'), 'Enter / 2× Click'],
    [t('f1.group'), 'Ctrl + G'],
    [t('f1.lock'), 'Ctrl + L'],
    [t('f1.front_back'), ']  /  ['],
    ['Delete', 'Del / Backspace']
  ];
  const navRows = [
    [t('f1.pan_mouse'), t('f1.pan_mouse_val')],
    [t('f1.zoom'), t('f1.zoom_val')],
    [t('f1.search'), 'Ctrl + F'],
    [t('f1.save'), 'Ctrl + S'],
    [t('f1.export'), 'Ctrl + E'],
    [t('f1.settings'), 'Ctrl + ,'],
    [t('f1.fullscreen'), 'F11'],
    [t('f1.help'), 'F1 / ?']
  ];

  body.append(
    mkSec(t('f1.sec_tools'), toolRows),
    mkSec(t('f1.sec_edit') + ' & ' + t('f1.sec_nav'), [...editRows, ...navRows])
  );
}

function openShortcutsModal() {
  if (editing) finishEdit();
  closePopovers();
  renderShortcutsModal();
  $('shortcutsModalBackdrop')?.classList.add('open');
}

function closeShortcutsModal() {
  $('shortcutsModalBackdrop')?.classList.remove('open');
}

function toggleShortcutsModal() {
  if (isShortcutsModalOpen()) closeShortcutsModal();
  else openShortcutsModal();
}

function setWbLang(newLang) {
  wbColorPrefs.lang = newLang === 'en' ? 'en' : 'pt';
  saveWbColorPrefs();
  applyStaticI18n();
  renderToolbar();
  renderTopRightBar();
  refreshAllVisiblePalettes();
  if (typeof renderDashboard === 'function') renderDashboard();
  if (isSettingsModalOpen()) renderSettingsModal();
  if (isShortcutsModalOpen()) renderShortcutsModal();
  draw();
}

// ---------- Eventos da Janela de Configurações ----------
(function initSettingsAndShortcutsUI() {
  if ($('dashSettingsBtn')) $('dashSettingsBtn').onclick = () => openSettingsModal('general');
  if ($('openSettingsMenuBtn')) $('openSettingsMenuBtn').onclick = () => openSettingsModal('general');
  if ($('openShortcutsMenuBtn')) $('openShortcutsMenuBtn').onclick = () => openShortcutsModal();
  if ($('cfgOpenF1Btn')) $('cfgOpenF1Btn').onclick = () => openShortcutsModal();
  if ($('cfgCloseBtn')) $('cfgCloseBtn').onclick = closeSettingsModal;
  if ($('f1CloseBtn')) $('f1CloseBtn').onclick = closeShortcutsModal;

  ['settingsModalBackdrop', 'shortcutsModalBackdrop'].forEach(id => {
    const bd = $(id);
    if (!bd) return;
    bd.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    bd.addEventListener('pointerdown', e => e.stopPropagation());
    bd.addEventListener('click', e => {
      if (e.target === bd) {
        if (id === 'settingsModalBackdrop') closeSettingsModal();
        else closeShortcutsModal();
      }
    });
  });

  document.querySelectorAll('[data-cfg-tab]').forEach(btn => {
    btn.onclick = () => setSettingsTab(btn.dataset.cfgTab);
  });

  document.querySelectorAll('[data-cfg-lang]').forEach(btn => {
    btn.onclick = () => setWbLang(btn.dataset.cfgLang);
  });

  // Exportar / Importar Preferências
  if ($('cfgExportPrefsBtn')) {
    $('cfgExportPrefsBtn').onclick = async () => {
      const payload = JSON.stringify({ warriorboard_prefs_v1: wbColorPrefs, toolbarConfig }, null, 2);
      if (isDesktopApp && window.pywebview?.api?.export_prefs_dialog) {
        const res = await window.pywebview.api.export_prefs_dialog(payload);
        if (res && res.ok) showKbToast(t('cfg.gen.prefs_exported'));
        else if (res && res.error) showKbToast(res.error);
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
      a.download = 'warriorboard_preferencias.json';
      a.click();
      showKbToast(t('cfg.gen.prefs_exported'));
    };
  }

  const applyImportedPrefsObj = raw => {
    const prefsPart = raw && raw.warriorboard_prefs_v1 ? raw.warriorboard_prefs_v1 : raw;
    wbColorPrefs = normalizeWbColorPrefs(prefsPart);
    saveWbColorPrefs();
    if (raw && raw.toolbarConfig) {
      toolbarConfig = normalizeToolbarConfig(raw.toolbarConfig);
      saveToolbarChanges();
    }
    applyStaticI18n();
    syncBoxMaxWidthUI();
    renderToolbar();
    renderTopRightBar();
    renderColorButtons();
    renderBgColorUI();
    refreshAllVisiblePalettes();
    if (typeof renderDashboard === 'function') renderDashboard();
    renderSettingsModal();
    showKbToast(t('cfg.gen.prefs_imported'));
  };

  if ($('cfgImportPrefsBtn')) {
    $('cfgImportPrefsBtn').onclick = async () => {
      if (isDesktopApp && window.pywebview?.api?.import_prefs_dialog) {
        const res = await window.pywebview.api.import_prefs_dialog();
        if (res && res.ok && res.prefs) applyImportedPrefsObj(res.prefs);
        else if (res && res.error) showKbToast(res.error);
        return;
      }
      $('prefsImportFileInput')?.click();
    };
  }
  if ($('cfgResetHomeOrderBtn')) {
    $('cfgResetHomeOrderBtn').onclick = () => {
      const def = (typeof HOME_MODULE_IDS !== 'undefined') ? [...HOME_MODULE_IDS] : ['whiteboard', 'pixel', 'draw', 'editor'];
      wbColorPrefs.homeSidebarOrder = [...def];
      wbColorPrefs.homeSectionOrder = [...def];
      saveWbColorPrefs();
      renderSettingsHomeOrder();
      if (typeof renderDashboard === 'function') renderDashboard();
    };
  }
  if ($('cfgRecreateWelcomeBtn')) {
    $('cfgRecreateWelcomeBtn').onclick = () => {
      if (typeof recreateWelcomeBoardFlow === 'function') recreateWelcomeBoardFlow();
    };
  }
  if ($('prefsImportFileInput')) {
    $('prefsImportFileInput').onchange = e => {
      const f = e.target.files[0];
      if (!f) return;
      f.text().then(txt => {
        try { applyImportedPrefsObj(JSON.parse(txt)); } catch (_) {}
      });
      e.target.value = '';
    };
  }

  // Fundo padrão da Board
  document.querySelectorAll('[data-cfg-defbg]').forEach(btn => {
    btn.onclick = () => {
      wbColorPrefs.defaultBoardBgMode = btn.dataset.cfgDefbg;
      saveWbColorPrefs();
      renderSettingsModal();
    };
  });
  if ($('cfgDefBgColorInput')) {
    const onDefCol = ev => {
      const hx = normalizeHex6(ev.target.value, '#000000');
      wbColorPrefs.defaultBoardBgColor = hx;
      if ($('cfgDefBgHexLabel')) $('cfgDefBgHexLabel').textContent = hx.toUpperCase();
      saveWbColorPrefs();
    };
    $('cfgDefBgColorInput').addEventListener('input', onDefCol);
    $('cfgDefBgColorInput').addEventListener('change', onDefCol);
  }
  if ($('cfgApplyBgToCurrentBtn')) {
    $('cfgApplyBgToCurrentBtn').onclick = () => {
      bgMode = wbColorPrefs.defaultBoardBgMode || 'dots';
      updateBgButtons();
      setBoardBgColor(wbColorPrefs.defaultBoardBgColor || '#000000', true);
      showKbToast(t('cfg.brd.applied_cur'));
    };
  }

  // Larguras máximas na janela de Configurações
  bindMaxWidthNumberInput('cfgNoteMaxWInput', getNoteMaxW, applyNoteMaxWidth);
  bindMaxWidthNumberInput('cfgTextMaxWInput', getTextMaxW, applyTextMaxWidth);

  if ($('cfgResetFavsBtn')) {
    $('cfgResetFavsBtn').onclick = () => {
      wbColorPrefs.favs = [...DEFAULT_FAV_PALETTE];
      saveWbColorPrefs();
      refreshAllVisiblePalettes();
      renderSettingsFavGrid();
    };
  }

  // Temas padrão Tabela / Checklist + Criador de Temas
  if ($('cfgDefTableThemeSel')) {
    $('cfgDefTableThemeSel').onchange = e => {
      wbColorPrefs.defaultTableThemeId = e.target.value || '';
      saveWbColorPrefs();
    };
  }
  if ($('cfgDefChecklistThemeSel')) {
    $('cfgDefChecklistThemeSel').onchange = e => {
      wbColorPrefs.defaultChecklistThemeId = e.target.value || '';
      saveWbColorPrefs();
    };
  }
  if ($('cfgAddQuickThemeBtn')) {
    $('cfgAddQuickThemeBtn').onclick = () => {
      wbColorPrefs.quickThemes = wbColorPrefs.quickThemes || [];
      const n = wbColorPrefs.quickThemes.length + 1;
      wbColorPrefs.quickThemes.push({
        id: 'qt_' + Date.now(),
        name: (getWbLang() === 'en' ? 'Theme ' : 'Tema ') + n,
        bgColor: '#1e293b',
        barColor: '#0f172a',
        borderColor: '#38bdf8'
      });
      saveWbColorPrefs();
      renderSettingsThemesSection();
    };
  }

  // Kanban Padrão Personalizado
  ['cfgKbBgCol', 'cfgKbBarCol', 'cfgKbBrdCol'].forEach(id => {
    const el = $(id);
    if (!el) return;
    el.onchange = () => {
      const def = wbColorPrefs.kanbanDefault = normalizeKanbanDefaultPref(wbColorPrefs.kanbanDefault);
      if (id === 'cfgKbBgCol') def.bgColor = normalizeHex6(el.value, def.bgColor);
      if (id === 'cfgKbBarCol') def.barColor = normalizeHex6(el.value, def.barColor);
      if (id === 'cfgKbBrdCol') def.borderColor = normalizeHex6(el.value, def.borderColor);
      saveWbColorPrefs();
    };
  });
  if ($('cfgKbAddColBtn')) {
    $('cfgKbAddColBtn').onclick = () => {
      const def = wbColorPrefs.kanbanDefault = normalizeKanbanDefaultPref(wbColorPrefs.kanbanDefault);
      if (def.cols.length >= 16) return;
      const last = def.cols[def.cols.length - 1] || { headerColor: '#3f3f46', bodyColor: '#323238' };
      def.cols.push({
        title: (getWbLang() === 'en' ? 'Column ' : 'Coluna ') + (def.cols.length + 1),
        headerColor: last.headerColor || '#3f3f46',
        bodyColor: last.bodyColor || '#323238',
        cards: []
      });
      saveWbColorPrefs();
      renderSettingsKanbanBuilder();
    };
  }
  if ($('cfgResetKanbanDefBtn')) {
    $('cfgResetKanbanDefBtn').onclick = () => {
      wbColorPrefs.kanbanDefault = makeFactoryKanbanDefault();
      saveWbColorPrefs();
      renderSettingsKanbanBuilder();
    };
  }

  // Aba Barra de Ferramentas & Pastas
  document.querySelectorAll('[data-cfg-tb-dock]').forEach(btn => {
    btn.onclick = () => {
      const d = btn.dataset.cfgTbDock;
      toolbarConfig.dock = d;
      toolbarConfig.orient = (d === 'top' || d === 'bottom') ? 'h' : 'v';
      saveToolbarChanges();
    };
  });
  document.querySelectorAll('[data-cfg-tb-orient]').forEach(btn => {
    btn.onclick = () => setToolbarOrientation(btn.dataset.cfgTbOrient);
  });
  if ($('cfgTbAddFolderBtn')) {
    $('cfgTbAddFolderBtn').onclick = () => {
      const n = toolbarConfig.entries.filter(e => e.kind === 'group').length + 1;
      toolbarConfig.entries.splice(Math.max(0, toolbarConfig.entries.length - 2), 0, {
        kind: 'group', id: 'grp_' + (++uid), name: (getWbLang() === 'en' ? 'Folder ' : 'Pasta ') + n, items: [], hiddenItems: [], lastTool: ''
      });
      saveToolbarChanges();
    };
  }
  if ($('cfgTbAddSepBtn')) {
    $('cfgTbAddSepBtn').onclick = () => {
      toolbarConfig.entries.splice(Math.max(0, toolbarConfig.entries.length - 2), 0, {
        kind: 'sep', id: 'sep_' + (++uid)
      });
      saveToolbarChanges();
    };
  }
  if ($('cfgTbResetBtn')) {
    $('cfgTbResetBtn').onclick = () => {
      const prevTr = toolbarConfig.topRight;
      toolbarConfig = defaultToolbarConfig();
      if (prevTr) toolbarConfig.topRight = prevTr;
      saveToolbarChanges();
    };
  }
  if ($('cfgOpenLiveBarEditorBtn')) {
    $('cfgOpenLiveBarEditorBtn').onclick = () => {
      closeSettingsModal();
      if (!isDashboardOpen) toggleBarEditor(true);
    };
  }
  if ($('cfgOpenLiveTopEditorBtn')) {
    $('cfgOpenLiveTopEditorBtn').onclick = () => {
      closeSettingsModal();
      if (!isDashboardOpen) toggleTopBarEditor(true);
    };
  }

  // Aba Atalhos & Comportamento
  const onToggleShowBarKeys = checked => {
    wbColorPrefs.showToolbarShortcuts = !!checked;
    if ($('cfgToolbarShowKeysToggle')) $('cfgToolbarShowKeysToggle').checked = !!checked;
    if ($('cfgScShowKeysToggle')) $('cfgScShowKeysToggle').checked = !!checked;
    saveWbColorPrefs();
    renderToolbar();
  };
  if ($('cfgToolbarShowKeysToggle')) {
    $('cfgToolbarShowKeysToggle').onchange = e => onToggleShowBarKeys(e.target.checked);
  }
  if ($('cfgScShowKeysToggle')) {
    $('cfgScShowKeysToggle').onchange = e => onToggleShowBarKeys(e.target.checked);
  }
  if ($('cfgTrackpadToggle')) {
    $('cfgTrackpadToggle').onchange = e => {
      wbColorPrefs.trackpadMode = !!e.target.checked;
      saveWbColorPrefs();
    };
  }
  if ($('cfgZoomSpeedRange')) {
    $('cfgZoomSpeedRange').oninput = e => {
      const v = Math.max(0.4, Math.min(2.5, Number(e.target.value) || 1));
      wbColorPrefs.zoomSpeed = v;
      if ($('cfgZoomSpeedVal')) $('cfgZoomSpeedVal').textContent = v.toFixed(1) + '×';
      saveWbColorPrefs();
    };
  }
  if ($('cfgMouseBounceInput')) {
    $('cfgMouseBounceInput').onchange = e => {
      const v = Math.max(0, Math.min(200, Math.round(Number(e.target.value) || 0)));
      e.target.value = String(v);
      wbColorPrefs.mouseBounceMs = v;
      saveWbColorPrefs();
    };
  }
  if ($('cfgUndoLimitSel')) {
    $('cfgUndoLimitSel').onchange = e => {
      wbColorPrefs.undoLimit = Math.max(20, Math.min(300, Number(e.target.value) || 80));
      saveWbColorPrefs();
    };
  }
  if ($('cfgResetKeysBtn')) {
    $('cfgResetKeysBtn').onclick = () => {
      recordingShortcutToolId = null;
      recordingHeldModifier = '';
      wbColorPrefs.toolShortcuts = { ...WB_DEFAULT_SHORTCUTS };
      wbColorPrefs.toolShortcutModes = {};
      saveWbColorPrefs();
      renderToolbar();
      renderSettingsShortcutsGrid();
    };
  }

  function commitRecordedShortcutToken(tok) {
    if (!recordingShortcutToolId || !tok) return;
    const sc = wbColorPrefs.toolShortcuts || (wbColorPrefs.toolShortcuts = { ...WB_DEFAULT_SHORTCUTS });
    Object.keys(sc).forEach(otherId => {
      if (otherId !== recordingShortcutToolId && sc[otherId] === tok) sc[otherId] = '';
    });
    sc[recordingShortcutToolId] = tok;
    recordingShortcutToolId = null;
    recordingHeldModifier = '';
    saveWbColorPrefs();
    renderToolbar();
    renderSettingsShortcutsGrid();
    if (isShortcutsModalOpen()) renderShortcutsModal();
  }

  // Captura de botões laterais do mouse (Mouse 4 / Mouse 5) durante a gravação de atalho
  window.addEventListener('pointerdown', e => {
    if (!recordingShortcutToolId || !isSettingsModalOpen()) return;
    if (e.button === 3 || e.button === 4) {
      e.preventDefault();
      e.stopPropagation();
      const tok = typeof buildShortcutTokenFromMouseEvent === 'function'
        ? buildShortcutTokenFromMouseEvent(e)
        : (e.button === 3 ? 'mouse4' : 'mouse5');
      commitRecordedShortcutToken(tok);
      return;
    }
    if (e.button === 0 && (!e.target || !e.target.closest('.cfg-key-badge'))) {
      recordingShortcutToolId = null;
      recordingHeldModifier = '';
      renderSettingsShortcutsGrid();
    }
  }, true);

  // Captura de nova tecla (letras, números, Shift/Alt sozinho ou combinado, F2–F12, Tab, CapsLock...)
  window.addEventListener('keydown', e => {
    if (!recordingShortcutToolId || !isSettingsModalOpen()) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') {
      recordingShortcutToolId = null;
      recordingHeldModifier = '';
      renderSettingsShortcutsGrid();
      return;
    }
    const sc = wbColorPrefs.toolShortcuts || (wbColorPrefs.toolShortcuts = { ...WB_DEFAULT_SHORTCUTS });
    if (e.key === 'Backspace' || e.key === 'Delete') {
      sc[recordingShortcutToolId] = '';
      recordingShortcutToolId = null;
      recordingHeldModifier = '';
      saveWbColorPrefs();
      renderToolbar();
      renderSettingsShortcutsGrid();
      if (isShortcutsModalOpen()) renderShortcutsModal();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.key === 'Control' || e.key === 'Meta') return;
    if (e.key === 'Shift' || e.key === 'Alt' || e.key === 'AltGraph') {
      const mods = [];
      if (e.shiftKey || e.key === 'Shift') mods.push('Shift');
      if (e.altKey || e.key === 'Alt' || e.key === 'AltGraph') mods.push('Alt');
      const nextMod = mods.join('+');
      if (recordingHeldModifier !== nextMod) {
        recordingHeldModifier = nextMod;
        renderSettingsShortcutsGrid();
      }
      return;
    }
    const tok = typeof buildShortcutTokenFromKeyEvent === 'function' ? buildShortcutTokenFromKeyEvent(e) : '';
    if (tok) {
      commitRecordedShortcutToken(tok);
    }
  }, true);

  window.addEventListener('keyup', e => {
    if (!recordingShortcutToolId || !isSettingsModalOpen()) return;
    if ((e.key === 'Shift' || e.key === 'Alt' || e.key === 'AltGraph') && recordingHeldModifier) {
      e.preventDefault();
      e.stopPropagation();
      const standaloneTok = e.key === 'Shift' ? 'shift' : 'alt';
      commitRecordedShortcutToken(standaloneTok);
    }
  }, true);

  // Backups automáticos / associação .wboard (Lote 5.1)
  async function refreshStorageInfo() {
    const api = window.pywebview?.api;
    if (!isDesktopApp || !api?.get_storage_info) return;
    try {
      const info = await api.get_storage_info();
      if (!info || !info.ok) return;
      const hint = $('cfgStorageModeHint');
      const assocBtn = $('cfgAssocBtn');
      const parts = [info.portable ? t('cfg.bk.mode_portable') : t('cfg.bk.mode_installed', { root: info.data_root })];
      if (!info.assoc_supported) {
        parts.push(t('cfg.bk.assoc_dev'));
        if (assocBtn) assocBtn.disabled = true;
      } else {
        parts.push(info.assoc_registered ? t('cfg.bk.assoc_ok') : t('cfg.bk.assoc_none'));
        if (assocBtn) {
          assocBtn.disabled = false;
          assocBtn.dataset.registered = info.assoc_registered ? '1' : '0';
          assocBtn.textContent = info.assoc_registered ? t('cfg.bk.assoc_off') : t('cfg.bk.assoc_on');
        }
      }
      if (hint) hint.textContent = parts.join(' ');
    } catch (e) { /* ignore */ }
  }
  window.addEventListener('pywebviewready', refreshStorageInfo);
  setTimeout(refreshStorageInfo, 1500);
  if ($('cfgAssocBtn')) {
    $('cfgAssocBtn').onclick = async () => {
      const api = window.pywebview?.api;
      if (!api?.set_file_association) return;
      const want = $('cfgAssocBtn').dataset.registered !== '1';
      const res = await api.set_file_association(want);
      if (res && res.error) showKbToast(res.error);
      refreshStorageInfo();
    };
  }
  if ($('cfgOpenBackupsBtn')) {
    $('cfgOpenBackupsBtn').onclick = async () => {
      if (isDesktopApp && window.pywebview?.api?.open_backups_folder) {
        const res = await window.pywebview.api.open_backups_folder();
        if (res && res.error) showKbToast(res.error);
      }
    };
  }
  async function openBackupRestoreDialog() {
    const api = window.pywebview?.api;
    if (!isDesktopApp || !api?.list_backups || !activeFileName) return;
    const res = await api.list_backups(activeFileName);
    if (!res || !res.ok) { if (res && res.error) showKbToast(res.error); return; }
    const old = document.getElementById('wbBackupOverlay');
    if (old) old.remove();
    const ov = document.createElement('div');
    ov.id = 'wbBackupOverlay';
    ov.style.cssText = 'position:fixed;inset:0;z-index:99990;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;';
    const box = document.createElement('div');
    box.style.cssText = 'width:min(520px,92vw);max-height:80vh;display:flex;flex-direction:column;background:#18181b;border:1px solid #3f3f46;border-radius:14px;padding:16px;color:#e4e4e7;font:13px system-ui,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.6);';
    const title = document.createElement('div');
    title.style.cssText = 'font-weight:700;font-size:15px;margin-bottom:10px;';
    title.textContent = t('cfg.bk.title_dlg', { name: stemName(activeFileName) });
    const list = document.createElement('div');
    list.style.cssText = 'overflow:auto;display:flex;flex-direction:column;gap:6px;margin-bottom:12px;';
    const close = () => ov.remove();
    const tagLabel = tg => tg === 'legado' ? t('cfg.bk.tag_legacy') : tg === 'excluido' ? t('cfg.bk.tag_deleted') : tg === 'antes-de-restaurar' ? t('cfg.bk.tag_restore') : '';
    if (!res.backups.length) {
      const em = document.createElement('div');
      em.style.cssText = 'color:#a1a1aa;padding:8px 0;';
      em.textContent = t('cfg.bk.empty');
      list.appendChild(em);
    }
    res.backups.forEach(b => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;background:#0f0f12;border:1px solid #27272a;border-radius:10px;';
      const when = new Date(b.mtime * 1000).toLocaleString();
      const info = document.createElement('div');
      const tg = tagLabel(b.tag);
      info.textContent = when + '  ·  ' + Math.max(1, Math.round(b.size / 1024)) + ' KB' + (tg ? '  ·  ' + tg : '');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dash-btn primary';
      btn.textContent = t('cfg.bk.restore');
      btn.onclick = async () => {
        close();
        const ok = await wbConfirm(t('cfg.bk.confirm', { when }), { confirmText: t('cfg.bk.restore'), danger: true });
        if (!ok) { openBackupRestoreDialog(); return; }
        const r = await api.restore_backup(activeFileName, b.name);
        if (!r || !r.ok) { showKbToast((r && r.error) || 'Erro'); return; }
        if (typeof closeSettingsModal === 'function') closeSettingsModal();
        await openBoardFromDashboard(r.active_file);
        showKbToast(t('cfg.bk.done'));
      };
      row.appendChild(info);
      row.appendChild(btn);
      list.appendChild(row);
    });
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'dash-btn';
    closeBtn.textContent = t('cfg.bk.close');
    closeBtn.style.alignSelf = 'flex-end';
    closeBtn.onclick = close;
    box.appendChild(title);
    box.appendChild(list);
    box.appendChild(closeBtn);
    ov.appendChild(box);
    ov.addEventListener('pointerdown', e => e.stopPropagation());
    ov.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    document.body.appendChild(ov);
  }
  if ($('cfgRestoreBackupBtn')) $('cfgRestoreBackupBtn').onclick = openBackupRestoreDialog;

  // Aba Sobre / Logs
  if ($('cfgOpenLogBtn')) {
    $('cfgOpenLogBtn').onclick = async () => {
      if (isDesktopApp && window.pywebview?.api?.open_app_log) {
        const res = await window.pywebview.api.open_app_log();
        if (res && res.error) showKbToast(res.error);
      }
    };
  }
  if ($('cfgOpenLogDirBtn')) {
    $('cfgOpenLogDirBtn').onclick = async () => {
      if (isDesktopApp && window.pywebview?.api?.open_logs_folder) {
        const res = await window.pywebview.api.open_logs_folder();
        if (res && res.error) showKbToast(res.error);
      }
    };
  }
})();

// ---------- EXPORTAÇÃO LIMPA EM ALTA RESOLUÇÃO (PNG / PDF / JSON — Ctrl+E) ----------
const wbExportState = {
  scope: 'board', // 'board' | 'selection' | 'frame'
  frameId: 0,
  includeFrameBox: true,
  format: 'png', // 'png' | 'pdf' | 'json'
  scale: 2,      // 1 | 2 | 4
  bg: 'solid',   // 'solid' | 'transparent'
  includeGrid: false,
  padding: 32,   // 0 | 32 | 64
  busy: false
};

function isExportModalOpen() {
  return !!$('exportModalBackdrop')?.classList.contains('open');
}

function getExportVisibleObjs() {
  return objs.filter(o => !(o.type === 'kanban' && o.kbClosed) && !(o.type === 'calc' && o.calcClosed));
}

function getExportBoardFrames() {
  return getExportVisibleObjs().filter(o => o.type === 'frame');
}

function getExportSelectionSeedIds() {
  const ids = new Set(sel);
  if (!ids.size && typeof kbSelectedId !== 'undefined' && kbSelectedId) {
    const kb = get(kbSelectedId);
    if (kb && !kb.kbClosed) ids.add(kb.id);
  }
  return ids;
}

function collectExportTarget(scope, frameId, includeFrameBox) {
  const vis = getExportVisibleObjs();
  if (!vis.length) return { items: [], bounds: null, targetFrame: null };

  const expandFrameTitleY = (o, curY0) => {
    if (o.type === 'frame') {
      return Math.min(curY0, o.y - (o.fs || 15) - 10);
    }
    return curY0;
  };

  if (scope === 'frame') {
    const frames = vis.filter(o => o.type === 'frame');
    const F = frames.find(f => String(f.id) === String(frameId)) || frames[0];
    if (!F) return { items: [], bounds: null, targetFrame: null };

    const incIds = new Set();
    if (includeFrameBox) incIds.add(F.id);

    vis.forEach(o => {
      if (o.id === F.id || o.type === 'arrow') return;
      const b = bbox(o);
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      if (cx >= F.x && cx <= F.x + F.w && cy >= F.y && cy <= F.y + F.h) {
        incIds.add(o.id);
      }
    });
    vis.forEach(o => {
      if (o.type !== 'arrow') return;
      if (o.a?.id && o.b?.id && incIds.has(o.a.id) && incIds.has(o.b.id)) {
        incIds.add(o.id);
      } else {
        const b = bbox(o);
        const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
        if (cx >= F.x && cx <= F.x + F.w && cy >= F.y && cy <= F.y + F.h) incIds.add(o.id);
      }
    });

    const items = vis.filter(o => incIds.has(o.id));
    if (!includeFrameBox) {
      return {
        items,
        bounds: { x: F.x, y: F.y, w: Math.max(1, F.w), h: Math.max(1, F.h) },
        targetFrame: F,
        clipStrictFrame: true
      };
    }
    let x0 = F.x, y0 = expandFrameTitleY(F, F.y), x1 = F.x + F.w, y1 = F.y + F.h;
    items.forEach(o => {
      const b = bbox(o);
      x0 = Math.min(x0, b.x);
      y0 = expandFrameTitleY(o, Math.min(y0, b.y));
      x1 = Math.max(x1, b.x + b.w);
      y1 = Math.max(y1, b.y + b.h);
    });
    return { items, bounds: { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) }, targetFrame: F };
  }

  if (scope === 'selection') {
    const incIds = getExportSelectionSeedIds();
    if (!incIds.size) return { items: [], bounds: null, targetFrame: null };

    // Se algum Frame estiver selecionado, inclui também os itens dentro dele
    const selFrames = vis.filter(o => o.type === 'frame' && incIds.has(o.id));
    if (selFrames.length) {
      vis.forEach(o => {
        if (incIds.has(o.id) || o.type === 'arrow') return;
        const b = bbox(o);
        const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
        if (selFrames.some(F => cx >= F.x && cx <= F.x + F.w && cy >= F.y && cy <= F.y + F.h)) {
          incIds.add(o.id);
        }
      });
    }
    // Inclui setas que conectam dois itens selecionados
    vis.forEach(o => {
      if (o.type === 'arrow' && o.a?.id && o.b?.id && incIds.has(o.a.id) && incIds.has(o.b.id)) {
        incIds.add(o.id);
      }
    });

    const items = vis.filter(o => incIds.has(o.id));
    if (!items.length) return { items: [], bounds: null, targetFrame: null };
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    items.forEach(o => {
      const b = bbox(o);
      x0 = Math.min(x0, b.x);
      y0 = expandFrameTitleY(o, Math.min(y0, b.y));
      x1 = Math.max(x1, b.x + b.w);
      y1 = Math.max(y1, b.y + b.h);
    });
    return { items, bounds: { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) }, targetFrame: null };
  }

  // Escopo 'board' (Quadro Inteiro)
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  vis.forEach(o => {
    const b = bbox(o);
    x0 = Math.min(x0, b.x);
    y0 = expandFrameTitleY(o, Math.min(y0, b.y));
    x1 = Math.max(x1, b.x + b.w);
    y1 = Math.max(y1, b.y + b.h);
  });
  return { items: vis, bounds: { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) }, targetFrame: null };
}

function computeSafeExportDims(b, pad, reqScale) {
  if (!b) return { worldW: 0, worldH: 0, pxW: 0, pxH: 0, effScale: reqScale, clamped: false };
  const worldW = Math.max(1, Math.ceil(b.w + pad * 2));
  const worldH = Math.max(1, Math.ceil(b.h + pad * 2));
  const MAX_SIDE = 12288;
  const MAX_PIXELS = 67108864; // 8192 x 8192 (~268 MB RGBA buffer seguro no WebView2)
  let effScale = Number(reqScale) || 2;
  if (worldW * effScale > MAX_SIDE || worldH * effScale > MAX_SIDE) {
    effScale = Math.min(effScale, MAX_SIDE / Math.max(worldW, worldH));
  }
  if ((worldW * effScale) * (worldH * effScale) > MAX_PIXELS) {
    effScale = Math.min(effScale, Math.sqrt(MAX_PIXELS / (worldW * worldH)));
  }
  effScale = Math.max(0.1, effScale);
  const clamped = effScale < (reqScale - 0.02);
  return {
    worldW,
    worldH,
    pxW: Math.max(1, Math.round(worldW * effScale)),
    pxH: Math.max(1, Math.round(worldH * effScale)),
    effScale,
    clamped
  };
}

function renderExportModal() {
  applyStaticI18n();
  const seedSel = getExportSelectionSeedIds();
  const frames = getExportBoardFrames();

  if (wbExportState.scope === 'selection' && !seedSel.size) wbExportState.scope = 'board';
  if (wbExportState.scope === 'frame' && !frames.length) wbExportState.scope = 'board';

  const selBtn = $('expScopeSelBtn');
  if (selBtn) {
    selBtn.textContent = t('exp.scope_sel', { n: seedSel.size });
    selBtn.disabled = seedSel.size === 0;
  }
  const frmBtn = $('expScopeFrameBtn');
  if (frmBtn) {
    frmBtn.disabled = frames.length === 0;
  }

  document.querySelectorAll('[data-exp-scope]').forEach(b => {
    b.classList.toggle('on', b.dataset.expScope === wbExportState.scope);
  });

  const frmRow = $('expFrameRow');
  if (frmRow) {
    frmRow.style.display = wbExportState.scope === 'frame' ? 'flex' : 'none';
    const selEl = $('expFrameSelect');
    if (selEl && frames.length) {
      selEl.innerHTML = '';
      frames.forEach((f, idx) => {
        const opt = document.createElement('option');
        opt.value = String(f.id);
        const nm = (f.t || ('Frame ' + (idx + 1))).trim();
        opt.textContent = `⊞ ${nm} (${Math.round(f.w)}×${Math.round(f.h)})`;
        selEl.appendChild(opt);
      });
      if (!frames.some(f => String(f.id) === String(wbExportState.frameId))) {
        wbExportState.frameId = frames[0].id;
      }
      selEl.value = String(wbExportState.frameId);
    }
    if ($('expIncludeFrameBoxChk')) $('expIncludeFrameBoxChk').checked = !!wbExportState.includeFrameBox;
  }

  document.querySelectorAll('[data-exp-fmt]').forEach(b => {
    b.classList.toggle('on', b.dataset.expFmt === wbExportState.format);
  });
  document.querySelectorAll('[data-exp-scale]').forEach(b => {
    b.classList.toggle('on', Number(b.dataset.expScale) === wbExportState.scale);
  });
  document.querySelectorAll('[data-exp-bg]').forEach(b => {
    b.classList.toggle('on', b.dataset.expBg === wbExportState.bg);
  });
  document.querySelectorAll('[data-exp-pad]').forEach(b => {
    b.classList.toggle('on', Number(b.dataset.expPad) === wbExportState.padding);
  });

  const isVisual = wbExportState.format !== 'json';
  if ($('expVisualOptionsWrap')) $('expVisualOptionsWrap').style.display = isVisual ? 'flex' : 'none';
  if ($('expIncludeGridWrap')) $('expIncludeGridWrap').style.display = wbExportState.bg === 'solid' ? 'inline-flex' : 'none';
  if ($('expIncludeGridChk')) $('expIncludeGridChk').checked = !!wbExportState.includeGrid;

  const target = collectExportTarget(wbExportState.scope, wbExportState.frameId, wbExportState.includeFrameBox);
  const infoBar = $('expInfoBar');
  const infoTxt = $('expInfoText');
  const clampEl = $('expClampedNote');
  const confirmBtn = $('expConfirmBtn');

  const isEmpty = !target.bounds || (target.items.length === 0 && !(wbExportState.scope === 'frame' && target.targetFrame));
  if (isEmpty && wbExportState.format !== 'json') {
    infoBar?.classList.add('warn');
    if (infoTxt) infoTxt.textContent = t('exp.empty_warn');
    if (clampEl) clampEl.style.display = 'none';
    if (confirmBtn) confirmBtn.disabled = true;
    return;
  }

  infoBar?.classList.remove('warn');
  if (confirmBtn) {
    confirmBtn.disabled = wbExportState.busy;
    confirmBtn.textContent = wbExportState.busy ? t('exp.exporting_btn') : t('exp.confirm_btn');
  }

  if (!isVisual) {
    if (infoTxt) infoTxt.textContent = t('exp.json_preview', { n: target.items.length });
    if (clampEl) clampEl.style.display = 'none';
  } else {
    const dims = computeSafeExportDims(target.bounds, wbExportState.padding, wbExportState.scale);
    if (infoTxt) infoTxt.textContent = t('exp.res_preview', { w: dims.pxW, h: dims.pxH, n: target.items.length });
    if (clampEl) {
      if (dims.clamped) {
        clampEl.textContent = t('exp.clamped_note', { s: dims.effScale.toFixed(2) });
        clampEl.style.display = 'inline-block';
      } else {
        clampEl.style.display = 'none';
      }
    }
  }
}

function openExportModal(preferredScope = null, preferredFrameId = null) {
  if (editing) finishEdit();
  closePopovers();
  closeSearch();
  if (typeof closeKanbanModals === 'function') closeKanbanModals();

  const seedSel = getExportSelectionSeedIds();
  const frames = getExportBoardFrames();
  if (preferredFrameId) wbExportState.frameId = preferredFrameId;
  else if (seedSel.size === 1) {
    const one = get([...seedSel][0]);
    if (one && one.type === 'frame') wbExportState.frameId = one.id;
  }

  if (preferredScope === 'frame' && frames.length) {
    wbExportState.scope = 'frame';
  } else if (preferredScope === 'selection' && seedSel.size) {
    wbExportState.scope = 'selection';
  } else if (!preferredScope) {
    if (seedSel.size === 1 && get([...seedSel][0])?.type === 'frame') wbExportState.scope = 'frame';
    else if (seedSel.size > 0) wbExportState.scope = 'selection';
    else wbExportState.scope = 'board';
  } else {
    wbExportState.scope = 'board';
  }

  wbExportState.busy = false;
  renderExportModal();
  $('exportModalBackdrop')?.classList.add('open');
}

function closeExportModal() {
  if (wbExportState.busy) return;
  $('exportModalBackdrop')?.classList.remove('open');
}

async function ensureExportImagesLoaded(items) {
  const promises = [];
  (items || []).forEach(o => {
    if (o.type !== 'image' || !o.src) return;
    let im = imgCache[o.id];
    if (!im || im._wbSrc !== o.src) {
      im = new Image();
      im._wbSrc = o.src;
      im.src = o.src;
      imgCache[o.id] = im;
    }
    if (!im.complete) {
      promises.push(new Promise(resolve => {
        const done = () => resolve();
        im.addEventListener('load', done, { once: true });
        im.addEventListener('error', done, { once: true });
        setTimeout(done, 2500);
      }));
    }
  });
  if (promises.length) await Promise.all(promises);
}

async function renderExportCanvas(target) {
  await ensureExportImagesLoaded(target.items);
  const pad = wbExportState.padding;
  const dims = computeSafeExportDims(target.bounds, pad, wbExportState.scale);
  const c = document.createElement('canvas');
  c.width = dims.pxW;
  c.height = dims.pxH;
  const g = c.getContext('2d');
  const S = dims.effScale;
  const wx0 = target.bounds.x - pad;
  const wy0 = target.bounds.y - pad;

  if (wbExportState.bg === 'solid') {
    const curBg = bgColor || '#000000';
    g.fillStyle = curBg;
    g.fillRect(0, 0, c.width, c.height);

    if (wbExportState.includeGrid && bgMode !== 'none') {
      g.save();
      g.setTransform(S, 0, 0, S, -wx0 * S, -wy0 * S);
      const gs = 40;
      const gx0 = Math.floor(wx0 / gs) * gs, gx1 = wx0 + dims.worldW;
      const gy0 = Math.floor(wy0 / gs) * gs, gy1 = wy0 + dims.worldH;
      const lightBoard = isColorVeryLight(curBg);
      if (bgMode === 'dots') {
        g.fillStyle = lightBoard ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.12)';
        for (let x = gx0; x <= gx1; x += gs) {
          for (let y = gy0; y <= gy1; y += gs) {
            g.fillRect(x, y, 1.5, 1.5);
          }
        }
      } else if (bgMode === 'grid') {
        g.strokeStyle = lightBoard ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.065)';
        g.lineWidth = 1;
        g.beginPath();
        for (let x = gx0; x <= gx1; x += gs) { g.moveTo(x, gy0); g.lineTo(x, gy1); }
        for (let y = gy0; y <= gy1; y += gs) { g.moveTo(gx0, y); g.lineTo(gx1, y); }
        g.stroke();
      }
      g.restore();
    }
  }

  g.save();
  g.setTransform(S, 0, 0, S, -wx0 * S, -wy0 * S);
  if (target.clipStrictFrame && target.targetFrame) {
    g.beginPath();
    g.rect(target.targetFrame.x, target.targetFrame.y, target.targetFrame.w, target.targetFrame.h);
    g.clip();
  }
  target.items.filter(o => o.type === 'frame').forEach(o => drawObj(g, o));
  target.items.filter(o => o.type !== 'frame').forEach(o => drawObj(g, o));
  g.restore();

  return { canvas: c, dims };
}

async function deflateRawZlib(uint8Arr) {
  const cs = new CompressionStream('deflate');
  const writer = cs.writable.getWriter();
  writer.write(uint8Arr);
  writer.close();
  const chunks = [];
  let total = 0;
  const reader = cs.readable.getReader();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const ch of chunks) {
    out.set(ch, off);
    off += ch.byteLength;
  }
  return out;
}

function uint8ToBase64Fast(bytes) {
  const CHUNK = 0x8000;
  const parts = [];
  for (let i = 0; i < bytes.length; i += CHUNK) {
    parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK)));
  }
  return btoa(parts.join(''));
}

async function buildLosslessPdfBytes(canvas, effScale, isTransparent) {
  const W = canvas.width, H = canvas.height;
  const g = canvas.getContext('2d');
  const rgba = g.getImageData(0, 0, W, H).data;
  const pxCount = W * H;
  const rgb = new Uint8Array(pxCount * 3);
  const alpha = isTransparent ? new Uint8Array(pxCount) : null;

  for (let i = 0, j = 0, p = 0; p < pxCount; p++, i += 4, j += 3) {
    rgb[j] = rgba[i];
    rgb[j + 1] = rgba[i + 1];
    rgb[j + 2] = rgba[i + 2];
    if (alpha) alpha[p] = rgba[i + 3];
  }

  const rgbZ = await deflateRawZlib(rgb);
  const alphaZ = alpha ? await deflateRawZlib(alpha) : null;

  let pageW = Math.max(18, (W / Math.max(0.1, effScale)) * 0.75);
  let pageH = Math.max(18, (H / Math.max(0.1, effScale)) * 0.75);
  const MAX_PT = 14400; // Limite padrão PDF 1.4 MediaBox
  if (pageW > MAX_PT || pageH > MAX_PT) {
    const k = MAX_PT / Math.max(pageW, pageH);
    pageW *= k;
    pageH *= k;
  }

  const enc = new TextEncoder();
  const chunks = [];
  let pos = 0;
  const pushBytes = b => { chunks.push(b); pos += b.byteLength; };
  const pushStr = s => pushBytes(enc.encode(s));

  pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2D, 0x31, 0x2E, 0x34, 0x0A, 0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));
  const offsets = [0];

  // 1: Catalog
  offsets[1] = pos;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  offsets[2] = pos;
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // 3: Page
  offsets[3] = pos;
  pushStr(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);

  // 4: Image XObject (RGB)
  offsets[4] = pos;
  const smaskRef = alphaZ ? ' /SMask 6 0 R' : '';
  pushStr(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode${smaskRef} /Length ${rgbZ.byteLength} >>\nstream\n`);
  pushBytes(rgbZ);
  pushStr('\nendstream\nendobj\n');

  // 5: Page Contents
  offsets[5] = pos;
  const contentStream = enc.encode(`q\n${pageW.toFixed(2)} 0 0 ${pageH.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`);
  pushStr(`5 0 obj\n<< /Length ${contentStream.byteLength} >>\nstream\n`);
  pushBytes(contentStream);
  pushStr('\nendstream\nendobj\n');

  // 6: Optional Soft-Mask Alpha Channel
  if (alphaZ) {
    offsets[6] = pos;
    pushStr(`6 0 obj\n<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${alphaZ.byteLength} >>\nstream\n`);
    pushBytes(alphaZ);
    pushStr('\nendstream\nendobj\n');
  }

  const objCount = offsets.length;
  const xrefPos = pos;
  let xref = `xref\n0 ${objCount}\n0000000000 65535 f \n`;
  for (let i = 1; i < objCount; i++) {
    xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  xref += `trailer\n<< /Size ${objCount} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  pushStr(xref);

  const pdfBytes = new Uint8Array(pos);
  let cursor = 0;
  for (const ch of chunks) {
    pdfBytes.set(ch, cursor);
    cursor += ch.byteLength;
  }
  return pdfBytes;
}

function getSuggestedExportBaseName(target) {
  let raw = '';
  if (wbExportState.scope === 'frame' && target.targetFrame) {
    raw = target.targetFrame.t || 'frame';
  } else if (isDesktopApp && activeFileName) {
    raw = activeFileName.replace(/\.(json|wboard)$/i, '');
  } else {
    raw = boards.find(x => x.id === activeBoardId)?.name || 'warriorboard';
  }
  if (wbExportState.scope === 'selection') raw += '_selecao';
  const clean = raw.trim().replace(/[<>:"/\\|?*\x00-\x1f]+/g, '_').replace(/\s+/g, '_');
  return clean || 'warriorboard';
}

async function executeCleanExport() {
  if (wbExportState.busy) return;
  const target = collectExportTarget(wbExportState.scope, wbExportState.frameId, wbExportState.includeFrameBox);
  if (wbExportState.format !== 'json' && (!target.bounds || (!target.items.length && !(wbExportState.scope === 'frame' && target.targetFrame)))) {
    renderExportModal();
    return;
  }

  wbExportState.busy = true;
  renderExportModal();

  try {
    const baseName = getSuggestedExportBaseName(target);

    if (wbExportState.format === 'json') {
      let jsonObj;
      if (wbExportState.scope === 'board') {
        jsonObj = getFullData();
      } else {
        syncCurrentBoard();
        const clonedItems = JSON.parse(JSON.stringify(target.items));
        jsonObj = {
          version: 2,
          activeBoardId: 1,
          boards: [{
            id: 1,
            name: baseName.replace(/_/g, ' '),
            objs: clonedItems,
            cam: { x: 0, y: 0, z: 1 },
            bgMode: bgMode || 'dots',
            bgColor: bgColor || '#000000'
          }],
          customColors: [...customColors],
          defaultCurved,
          darkMigrated: true
        };
      }
      const payload = JSON.stringify(jsonObj, null, 2);
      if (isDesktopApp && window.pywebview?.api?.export_json_copy) {
        const res = await window.pywebview.api.export_json_copy(payload, baseName + '.json');
        if (res && res.ok) {
          wbExportState.busy = false;
          closeExportModal();
          showKbToast(t('exp.toast_json'));
          return;
        }
        if (res && res.error) showKbToast(t('exp.err_prefix') + res.error);
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
        a.download = baseName + '.json';
        a.click();
        wbExportState.busy = false;
        closeExportModal();
        showKbToast(t('exp.toast_json'));
        return;
      }
      wbExportState.busy = false;
      renderExportModal();
      return;
    }

    const { canvas, dims } = await renderExportCanvas(target);

    if (wbExportState.format === 'png') {
      const dataUrl = canvas.toDataURL('image/png');
      if (isDesktopApp && window.pywebview?.api?.export_png_dialog) {
        const res = await window.pywebview.api.export_png_dialog(dataUrl, baseName + '.png');
        if (res && res.ok) {
          wbExportState.busy = false;
          closeExportModal();
          showKbToast(t('exp.toast_png'));
          return;
        }
        if (res && res.error) showKbToast(t('exp.err_prefix') + res.error);
      } else {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = baseName + '.png';
        a.click();
        wbExportState.busy = false;
        closeExportModal();
        showKbToast(t('exp.toast_png'));
        return;
      }
      wbExportState.busy = false;
      renderExportModal();
      return;
    }

    if (wbExportState.format === 'pdf') {
      const pdfBytes = await buildLosslessPdfBytes(canvas, dims.effScale, wbExportState.bg === 'transparent');
      if (isDesktopApp && window.pywebview?.api?.export_pdf_dialog) {
        const pdfB64 = uint8ToBase64Fast(pdfBytes);
        const res = await window.pywebview.api.export_pdf_dialog(pdfB64, baseName + '.pdf');
        if (res && res.ok) {
          wbExportState.busy = false;
          closeExportModal();
          showKbToast(t('exp.toast_pdf'));
          return;
        }
        if (res && res.error) showKbToast(t('exp.err_prefix') + res.error);
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([pdfBytes], { type: 'application/pdf' }));
        a.download = baseName + '.pdf';
        a.click();
        wbExportState.busy = false;
        closeExportModal();
        showKbToast(t('exp.toast_pdf'));
        return;
      }
      wbExportState.busy = false;
      renderExportModal();
    }
  } catch (err) {
    wbExportState.busy = false;
    renderExportModal();
    showKbToast(t('exp.err_prefix') + (err && err.message ? err.message : String(err)));
  }
}

(function initExportModalUI() {
  const bd = $('exportModalBackdrop');
  if (!bd) return;
  bd.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
  bd.addEventListener('pointerdown', e => e.stopPropagation());
  bd.addEventListener('click', e => { if (e.target === bd) closeExportModal(); });
  if ($('expCloseBtn')) $('expCloseBtn').onclick = closeExportModal;
  if ($('expCancelBtn')) $('expCancelBtn').onclick = closeExportModal;
  if ($('expConfirmBtn')) $('expConfirmBtn').onclick = executeCleanExport;

  document.querySelectorAll('[data-exp-scope]').forEach(btn => {
    btn.onclick = () => {
      wbExportState.scope = btn.dataset.expScope;
      renderExportModal();
    };
  });
  if ($('expFrameSelect')) {
    $('expFrameSelect').onchange = e => {
      wbExportState.frameId = Number(e.target.value) || e.target.value;
      renderExportModal();
    };
  }
  if ($('expIncludeFrameBoxChk')) {
    $('expIncludeFrameBoxChk').onchange = e => {
      wbExportState.includeFrameBox = !!e.target.checked;
      renderExportModal();
    };
  }
  document.querySelectorAll('[data-exp-fmt]').forEach(btn => {
    btn.onclick = () => {
      wbExportState.format = btn.dataset.expFmt;
      renderExportModal();
    };
  });
  document.querySelectorAll('[data-exp-scale]').forEach(btn => {
    btn.onclick = () => {
      wbExportState.scale = Number(btn.dataset.expScale) || 2;
      renderExportModal();
    };
  });
  document.querySelectorAll('[data-exp-bg]').forEach(btn => {
    btn.onclick = () => {
      wbExportState.bg = btn.dataset.expBg;
      renderExportModal();
    };
  });
  if ($('expIncludeGridChk')) {
    $('expIncludeGridChk').onchange = e => {
      wbExportState.includeGrid = !!e.target.checked;
    };
  }
  document.querySelectorAll('[data-exp-pad]').forEach(btn => {
    btn.onclick = () => {
      wbExportState.padding = Number(btn.dataset.expPad);
      renderExportModal();
    };
  });
})();
