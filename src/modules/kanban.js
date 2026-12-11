// ---------- KANBAN EDITÁVEL NO CANVAS ----------
const KB_BOARD_PRESETS = [
  { name: 'Escuro Clássico', bgColor: '#27272a', barColor: '#1f1f23', borderColor: '#52525b', head: '#3f3f46', body: '#323238', card: '#1e1e24' },
  { name: 'Trello Roxo',     bgColor: '#58336e', barColor: '#3f2252', borderColor: '#a855f7', head: '#2b1b3a', body: '#231730', card: '#1a1523' },
  { name: 'Oceano Profundo', bgColor: '#0f2942', barColor: '#091c2e', borderColor: '#38bdf8', head: '#163859', body: '#122c47', card: '#0d1f33' },
  { name: 'Floresta',        bgColor: '#143326', barColor: '#0d2219', borderColor: '#4ade80', head: '#1a4231', body: '#143627', card: '#0e241b' },
  { name: 'Claro Limpo',     bgColor: '#e2e8f0', barColor: '#cbd5e1', borderColor: '#64748b', head: '#f8fafc', body: '#f1f5f9', card: '#ffffff' }
];
const KB_SWATCHES = ['#18181b','#27272a','#3f3f46','#52525b','#1e293b','#0f3460','#14532d','#78350f','#7f1d1d','#581c87','#38bdf8','#4ade80','#facc15','#fb923c','#f87171','#c084fc','#f472b6','#ffffff'];
const KB_TAG_COLORS = ['#3b82f6','#22c55e','#eab308','#f97316','#ef4444','#a855f7','#ec4899','#14b8a6'];

let kbDragState = null;
let kbToastTimer = null;
let kbEditingColCard = null; // { kbId, colId }
let kbHighlightId = 0;
let kbSelectedId = 0;

function setKanbanFocus(id) {
  const nid = id ? Number(id) : 0;
  kbSelectedId = nid;
  const layer = $('kanbanLayer');
  if (layer) {
    layer.querySelectorAll('.kb-world').forEach(el => {
      const active = !el.classList.contains('kb-minimized') && Number(el.dataset.kbId) === nid;
      el.classList.toggle('wb-selected', active);
    });
  }
  if (nid) {
    if (typeof setCalcFocus === 'function' && calcState && calcState.focused) setCalcFocus(false);
    if (sel.size > 0) {
      sel = new Set();
      updateContextBar();
      draw();
    }
  }
}

function kbNextId() { return 'k' + (++uid).toString(36) + Math.random().toString(36).slice(2, 5); }
function kbTextCol(hex) { return isColorVeryLight(hex || '#27272a') ? '#18181b' : '#f4f4f5'; }
function showKbToast(msg) {
  const el = $('kbToast');
  if (!el) return;
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(kbToastTimer);
  kbToastTimer = setTimeout(() => { el.style.display = 'none'; }, 2600);
}

function createDefaultKanban(x, y, name = '') {
  const count = objs.filter(o => o.type === 'kanban').length + 1;
  const def = (typeof wbColorPrefs !== 'undefined' && wbColorPrefs && wbColorPrefs.kanbanDefault)
    ? normalizeKanbanDefaultPref(wbColorPrefs.kanbanDefault)
    : makeFactoryKanbanDefault();
  const lightBg = isColorVeryLight(def.bgColor);
  const defaultCardCol = lightBg ? '#ffffff' : mixHexColors(def.bgColor, '#09090b', 0.36);
  const cols = def.cols.map(c => ({
    id: kbNextId(),
    title: c.title || 'Coluna',
    headerColor: c.headerColor || '#3f3f46',
    bodyColor: c.bodyColor || '#323238',
    cards: (Array.isArray(c.cards) ? c.cards : []).map(cardTitle => ({
      id: kbNextId(),
      title: String(cardTitle),
      desc: '',
      color: defaultCardCol,
      done: false,
      tags: [],
      checklist: []
    }))
  }));
  const wCalc = Math.max(560, Math.min(1380, cols.length * 240 + 40));
  return {
    id: ++uid,
    type: 'kanban',
    x: Math.round(x),
    y: Math.round(y),
    w: wCalc,
    h: 540,
    name: name || ('Kanban ' + count),
    kbMinimized: false,
    kbClosed: false,
    locked: false,
    bgColor: def.bgColor,
    barColor: def.barColor,
    borderColor: def.borderColor,
    cols
  };
}

function normalizeKanbanObj(o) {
  if (!o || o.type !== 'kanban') return o;
  o.w = Math.max(480, Number(o.w) || 960);
  o.h = Math.max(300, Number(o.h) || 540);
  o.name = (o.name || 'Kanban').slice(0, 60);
  o.bgColor = o.bgColor || '#27272a';
  o.barColor = o.barColor || '#1f1f23';
  o.borderColor = o.borderColor || '#71717a';
  o.kbMinimized = !!o.kbMinimized;
  o.kbClosed = !!o.kbClosed;
  if (!Array.isArray(o.cols)) o.cols = [];
  o.cols.forEach(col => {
    col.id = col.id || kbNextId();
    col.title = col.title ?? 'Coluna';
    col.headerColor = col.headerColor || '#3f3f46';
    col.bodyColor = col.bodyColor || '#323238';
    if (!Array.isArray(col.cards)) col.cards = [];
    col.cards.forEach(cd => {
      cd.id = cd.id || kbNextId();
      cd.title = cd.title ?? 'Cartão';
      cd.desc = cd.desc || '';
      cd.color = cd.color || '#1e1e24';
      cd.done = !!cd.done;
      if (!Array.isArray(cd.tags)) cd.tags = [];
      if (!Array.isArray(cd.checklist)) cd.checklist = [];
    });
  });
  return o;
}

function reassignKanbanIds(kb) {
  const copy = normalizeKanbanObj(JSON.parse(JSON.stringify(kb)));
  copy.id = ++uid;
  copy.kbClosed = false;
  copy.kbMinimized = false;
  copy.cols.forEach(col => {
    col.id = kbNextId();
    col.cards.forEach(cd => { cd.id = kbNextId(); });
  });
  return copy;
}

function updateKanbanPassthrough() {
  const layer = $('kanbanLayer');
  const pass = !!spaceDown || tool !== 'select';
  if (layer) layer.classList.toggle('kb-passthrough', pass);
  const calcWin = $('calcWindow');
  if (calcWin) calcWin.classList.toggle('kb-passthrough', pass);
}

function closeKanbanModals() {
  if ($('kbCardModal')) $('kbCardModal').classList.remove('open');
  if ($('kbExportModal')) $('kbExportModal').classList.remove('open');
  if ($('kbColorPop')) $('kbColorPop').classList.remove('open');
}

function syncKanbanTransforms() {
  const layer = $('kanbanLayer');
  if (!layer) return;
  const invZ = (1 / Math.max(0.08, cam.z)).toFixed(4);
  layer.querySelectorAll('.kb-world').forEach(el => {
    const o = get(Number(el.dataset.kbId));
    if (!o || o.kbClosed) return;
    const sx = o.x * cam.z + cam.x;
    const sy = o.y * cam.z + cam.y;
    el.style.transform = `translate3d(${sx}px, ${sy}px, 0) scale(${cam.z})`;
    el.style.setProperty('--wb-inv-z', invZ);
    if (!o.kbMinimized) {
      el.style.width = (o.w || 960) + 'px';
      el.style.height = (o.h || 540) + 'px';
    }
  });
}

function updateKanbanToolbarUI() {
  const kbs = objs.filter(o => o.type === 'kanban');
  const btn = $('kanbanPopBtn');
  const badge = $('kbToolBadge');
  if (btn) btn.classList.toggle('on', kbs.some(k => !k.kbClosed));
  if (badge) {
    badge.style.display = kbs.length ? 'inline-block' : 'none';
    badge.textContent = String(kbs.length);
  }
  if ($('kanbanPopover')?.classList.contains('open')) renderKanbanPopover();
}

function createKanbanAt(wx = null, wy = null) {
  closePopovers();
  const c = midWorld();
  const count = objs.filter(o => o.type === 'kanban').length;
  const x = typeof wx === 'number' ? wx : (c.x - 480 + (count % 4) * 36);
  const y = typeof wy === 'number' ? wy : (c.y - 270 + (count % 4) * 36);
  const kb = createDefaultKanban(x, y);
  objs.push(kb);
  finishToolToSelect('kanban');
  setKanbanFocus(kb.id);
  commit();
  renderKanbanLayer();
  draw();
  showKbToast(`${kb.name} criado!`);
  return kb;
}

function focusKanban(kb, shouldCommit = true) {
  if (!kb) return;
  normalizeKanbanObj(kb);
  const wasHidden = kb.kbClosed || kb.kbMinimized;
  kb.kbClosed = false;
  kb.kbMinimized = false;
  const z = Math.min(1.15, Math.max(0.45, Math.min((innerWidth - 180) / kb.w, (innerHeight - 160) / kb.h)));
  cam.z = z;
  cam.x = innerWidth / 2 - (kb.x + kb.w / 2) * z;
  cam.y = innerHeight / 2 - (kb.y + kb.h / 2) * z;
  kbHighlightId = kb.id;
  setKanbanFocus(kb.id);
  setTimeout(() => { if (kbHighlightId === kb.id) { kbHighlightId = 0; renderKanbanLayer(); } }, 900);
  if (wasHidden && shouldCommit) commit();
  else { syncCurrentBoard(); persist(); }
  renderKanbanLayer();
  updateKanbanToolbarUI();
  draw();
}

function renderKanbanPopover() {
  const wrap = $('kbTrayBubbles');
  const lbl = $('kbTrayHoverLabel');
  const cnt = $('kbTrayCount');
  if (!wrap) return;
  const kbs = objs.filter(o => o.type === 'kanban');
  if (cnt) cnt.textContent = `${kbs.length} neste quadro`;
  wrap.innerHTML = '';
  if (!kbs.length) {
    wrap.innerHTML = '<span style="font-size:11.5px;color:#71717a">Nenhum Kanban neste quadro ainda.</span>';
    if (lbl) lbl.textContent = 'Clique em "+ Novo Kanban" para começar';
    return;
  }
  kbs.forEach(kb => {
    normalizeKanbanObj(kb);
    const b = document.createElement('button');
    b.className = 'kb-tray-bubble' + (kb.kbClosed ? ' is-closed' : '');
    b.style.background = kb.bgColor;
    b.style.color = kbTextCol(kb.bgColor);
    const statusTxt = kb.kbClosed ? 'Fechado (salvo)' : (kb.kbMinimized ? 'Minimizado no quadro' : 'Aberto');
    b.title = `Kanban (${kb.name}) — ${statusTxt}`;
    b.innerHTML = `K<span class="kb-dot" style="background:${kb.kbClosed ? '#71717a' : (kb.kbMinimized ? '#facc15' : '#22c55e')}"></span>`;
    b.onmouseenter = () => { if (lbl) lbl.textContent = `Kanban (${kb.name}) · ${statusTxt}`; };
    b.onmouseleave = () => { if (lbl) lbl.textContent = 'Passe o mouse ou clique direito numa bolinha K'; };
    b.onclick = ev => {
      ev.stopPropagation();
      closePopovers();
      focusKanban(kb, true);
    };
    b.oncontextmenu = ev => {
      ev.preventDefault();
      ev.stopPropagation();
      openKanbanContextMenu(kb, ev.clientX, ev.clientY);
    };
    wrap.appendChild(b);
  });
}

function openKanbanContextMenu(kb, cx, cy) {
  const menu = $('ctxMenu');
  if (!menu || !kb) return;
  menu.innerHTML = '';
  const addItem = (label, fn, danger = false) => {
    const b = document.createElement('button');
    if (danger) b.style.color = '#f87171';
    b.innerHTML = `<span>${label}</span>`;
    b.onclick = () => { menu.style.display = 'none'; fn(); };
    menu.appendChild(b);
  };
  const addSep = () => { const d = document.createElement('div'); d.className = 'm-sep'; menu.appendChild(d); };

  addItem('📂 Abrir / Focar no quadro', () => { closePopovers(); focusKanban(kb, true); });
  if (!kb.kbClosed) {
    addItem(kb.kbMinimized ? '🗖 Restaurar Kanban' : '🗕 Minimizar para bolinha K', () => {
      kb.kbMinimized = !kb.kbMinimized;
      commit(); renderKanbanLayer(); updateKanbanToolbarUI(); draw();
    });
    addItem('✕ Fechar (manter salvo na barra)', () => {
      kb.kbClosed = true;
      commit(); renderKanbanLayer(); updateKanbanToolbarUI(); draw();
    });
  }
  addSep();
  addItem('✏️ Renomear Kanban', async () => {
    const nv = await wbPrompt('Nome do Kanban:', kb.name || 'Kanban', { confirmText: 'Salvar', cancelText: 'Cancelar' });
    if (nv && nv.trim()) {
      kb.name = nv.trim().slice(0, 60);
      commit(); renderKanbanLayer(); updateKanbanToolbarUI();
    }
  });
  addItem('📤 Exportar Kanban...', () => { closePopovers(); openKanbanExportModal(kb); });
  addItem('⧉ Duplicar Kanban', () => {
    const copy = reassignKanbanIds(kb);
    copy.name = kb.name + ' (Cópia)';
    copy.x += 40; copy.y += 40;
    objs.push(copy);
    commit(); renderKanbanLayer(); updateKanbanToolbarUI(); draw();
  });
  addSep();
  addItem('🗑 Excluir Kanban', async () => {
    if (!(await wbConfirm(`Excluir permanentemente o Kanban "${kb.name}"?`, { confirmText: 'Excluir', cancelText: 'Cancelar', danger: true }))) return;
    objs = objs.filter(o => o.id !== kb.id);
    objs.forEach(o => {
      if (o.type === 'arrow') ['a', 'b'].forEach(q => {
        if (o[q].id === kb.id) { o[q].id = 0; o[q].side = null; o.fixed = false; }
      });
    });
    commit(); renderKanbanLayer(); updateKanbanToolbarUI(); draw();
  }, true);

  menu.style.display = 'flex';
  const mw = menu.offsetWidth || 220, mh = menu.offsetHeight || 220;
  menu.style.left = Math.min(innerWidth - mw - 12, Math.max(8, cx)) + 'px';
  menu.style.top = Math.min(innerHeight - mh - 12, Math.max(8, cy)) + 'px';
}

let kbColorActiveTab = 'bg'; // 'bg' | 'bar' | 'border' | 'colHead' | 'colBody'

function openKanbanColorPop(anchorEl, target) {
  const pop = $('kbColorPop');
  if (!pop || !anchorEl) return;
  const kb = get(target.kbId);
  if (!kb) return;
  pop.innerHTML = '';

  const hdr = document.createElement('div');
  hdr.style.cssText = 'display:flex;align-items:center;justify-content:space-between;font-weight:700';
  const titleTxt = target.kind === 'board' ? 'Cores do Kanban' : (target.kind === 'col' ? 'Cores da Coluna' : 'Cor do Cartão');
  hdr.innerHTML = `<span>🎨 ${titleTxt}</span><button id="kbColPopClose" style="padding:1px 6px;font-size:11px">✕</button>`;
  pop.appendChild(hdr);
  hdr.querySelector('#kbColPopClose').onclick = () => { pop.classList.remove('open'); commit(); };

  let dirty = false;
  const markDirty = () => { dirty = true; renderKanbanLayer(); updateKanbanToolbarUI(); syncCurrentBoard(); persist(); };

  if (target.kind === 'board') {
    if (!['bg','bar','border'].includes(kbColorActiveTab)) kbColorActiveTab = 'bg';
    const qtWrap = document.createElement('div');
    qtWrap.className = 'wb-qthemes-wrap';
    renderQuickThemesBar(qtWrap, {
      getCurrentTheme: () => ({
        bgColor: normalizeHex6(kb.bgColor || '#27272a'),
        barColor: normalizeHex6(kb.barColor || '#1f1f23'),
        borderColor: normalizeHex6(kb.borderColor || '#71717a')
      }),
      onApply: th => {
        applyQuickThemeToKanban(kb, th);
        commit(); renderKanbanLayer(); updateKanbanToolbarUI();
        openKanbanColorPop(anchorEl, target);
      },
      onRefresh: () => openKanbanColorPop(anchorEl, target)
    });
    pop.appendChild(qtWrap);

    const defs = [
      { id: 'bg',     short: 'Fundo',      full: 'Fundo do Kanban (+ bolinha K)', get: () => kb.bgColor,     set: v => { kb.bgColor = v; } },
      { id: 'bar',    short: 'Barra Sup.', full: 'Barra Superior',                get: () => kb.barColor,    set: v => { kb.barColor = v; } },
      { id: 'border', short: 'Borda',      full: 'Contorno / Borda',              get: () => kb.borderColor, set: v => { kb.borderColor = v; } }
    ];
    const tabsRow = document.createElement('div');
    tabsRow.className = 'wb-target-tabs';
    defs.forEach(d => {
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = 'wb-target-tab' + (kbColorActiveTab === d.id ? ' on' : '');
      tb.innerHTML = `<span class="wb-target-dot" style="background:${d.get()}"></span><span>${d.short}</span>`;
      tb.onclick = () => { kbColorActiveTab = d.id; openKanbanColorPop(anchorEl, target); };
      tabsRow.appendChild(tb);
    });
    pop.appendChild(tabsRow);

    const curDef = defs.find(d => d.id === kbColorActiveTab) || defs[0];
    const row = document.createElement('div');
    row.className = 'kb-color-row';
    row.innerHTML = `<span style="font-size:11.5px;color:#d4d4d8">${curDef.full}</span>`;
    const inp = document.createElement('input');
    inp.type = 'color';
    inp.value = normalizeHex6(curDef.get(), '#27272a');
    inp.oninput = () => { curDef.set(inp.value); markDirty(); };
    inp.onchange = () => { pushRecentColor(inp.value); commit(); openKanbanColorPop(anchorEl, target); };
    row.appendChild(inp);

    const palMount = document.createElement('div');
    palMount.className = 'wb-pal-wrap';
    renderWbPaletteGrid(palMount, {
      getCurrent: curDef.get,
      onPick: c => {
        curDef.set(c);
        inp.value = c;
        commit(); renderKanbanLayer(); updateKanbanToolbarUI();
        openKanbanColorPop(anchorEl, target);
      }
    });
    pop.append(row, palMount);
  } else if (target.kind === 'col') {
    const col = kb.cols.find(c => c.id === target.colId);
    if (!col) return;
    if (!['colHead','colBody'].includes(kbColorActiveTab)) kbColorActiveTab = 'colHead';
    const defs = [
      { id: 'colHead', short: 'Topo',  full: 'Caixa do Título (Topo)',   get: () => col.headerColor, set: v => { col.headerColor = v; } },
      { id: 'colBody', short: 'Corpo', full: 'Caixa dos Cartões (Corpo)', get: () => col.bodyColor,   set: v => { col.bodyColor = v; } }
    ];
    const tabsRow = document.createElement('div');
    tabsRow.className = 'wb-target-tabs';
    defs.forEach(d => {
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = 'wb-target-tab' + (kbColorActiveTab === d.id ? ' on' : '');
      tb.innerHTML = `<span class="wb-target-dot" style="background:${d.get()}"></span><span>${d.short}</span>`;
      tb.onclick = () => { kbColorActiveTab = d.id; openKanbanColorPop(anchorEl, target); };
      tabsRow.appendChild(tb);
    });
    pop.appendChild(tabsRow);

    const curDef = defs.find(d => d.id === kbColorActiveTab) || defs[0];
    const row = document.createElement('div');
    row.className = 'kb-color-row';
    row.innerHTML = `<span style="font-size:11.5px;color:#d4d4d8">${curDef.full}</span>`;
    const inp = document.createElement('input');
    inp.type = 'color';
    inp.value = normalizeHex6(curDef.get(), '#3f3f46');
    inp.oninput = () => { curDef.set(inp.value); markDirty(); };
    inp.onchange = () => { pushRecentColor(inp.value); commit(); openKanbanColorPop(anchorEl, target); };
    row.appendChild(inp);

    const palMount = document.createElement('div');
    palMount.className = 'wb-pal-wrap';
    renderWbPaletteGrid(palMount, {
      getCurrent: curDef.get,
      onPick: c => {
        curDef.set(c);
        inp.value = c;
        commit(); renderKanbanLayer();
        openKanbanColorPop(anchorEl, target);
      }
    });
    pop.append(row, palMount);
  } else if (target.kind === 'card') {
    const col = kb.cols.find(c => c.id === target.colId);
    const cd = col?.cards.find(x => x.id === target.cardId);
    if (!cd) return;
    const row = document.createElement('div');
    row.className = 'kb-color-row';
    row.innerHTML = `<span style="font-size:11.5px;color:#d4d4d8">Fundo do Cartão</span>`;
    const inp = document.createElement('input');
    inp.type = 'color';
    inp.value = normalizeHex6(cd.color, '#1e1e24');
    inp.oninput = () => { cd.color = inp.value; markDirty(); };
    inp.onchange = () => { pushRecentColor(inp.value); commit(); };
    row.appendChild(inp);

    const palMount = document.createElement('div');
    palMount.className = 'wb-pal-wrap';
    renderWbPaletteGrid(palMount, {
      getCurrent: () => cd.color,
      onPick: c => {
        cd.color = c;
        inp.value = c;
        commit(); renderKanbanLayer();
      }
    });
    pop.append(row, palMount);
  }

  pop.classList.add('open');
  const ar = anchorEl.getBoundingClientRect();
  const pw = pop.offsetWidth || 246, ph = pop.offsetHeight || 290;
  pop.style.left = Math.min(innerWidth - pw - 10, Math.max(8, ar.left)) + 'px';
  pop.style.top = (ar.bottom + ph + 8 < innerHeight ? ar.bottom + 6 : Math.max(8, ar.top - ph - 6)) + 'px';
  if (dirty) commit();
}

function createKanbanRichField(opts) {
  const el = document.createElement('div');
  el.className = opts.className || 'kb-inp kb-rich-inp';
  if (opts.placeholder) el.dataset.placeholder = opts.placeholder;
  if (opts.title) el.title = opts.title;
  if (opts.style) el.style.cssText = opts.style;
  const singleLine = !!opts.singleLine;
  let dirty = false;

  const target = {
    el,
    kind: 'kanban',
    singleLine,
    zoomScale: () => 1,
    getBaseStyle: () => ({
      fs: opts.baseFs || 13,
      ff: 'sans',
      bold: !!opts.baseBold,
      italic: false,
      underline: false,
      color: (opts.getBaseColor ? opts.getBaseColor() : '#f4f4f5')
    }),
    getTextAndRuns: () => ({ text: opts.getText() || '', runs: opts.getRuns ? opts.getRuns() : undefined }),
    setTextAndRuns: (txt, rns, shouldCommit) => {
      dirty = true;
      opts.setTextAndRuns(txt, normalizeRuns(rns, (txt || '').length));
      if (shouldCommit) {
        dirty = false;
        commit();
        if (opts.onCommit) opts.onCommit();
      } else {
        syncCurrentBoard();
        persist();
      }
    },
    shouldSubmitOnEnter: ev => singleLine ? true : !!(opts.submitOnPlainEnter && !ev.shiftKey),
    onRealBlur: () => {
      if (dirty) {
        dirty = false;
        commit();
        if (opts.onCommit) opts.onCommit();
      }
    },
    savedSel: { start: 0, end: 0 }
  };

  bindRichEditableBehaviors(target);
  renderRunsToEditorDOM(el, opts.getText() || '', opts.getRuns ? opts.getRuns() : undefined, 1, null);

  el.addEventListener('pointerdown', ev => ev.stopPropagation());
  el.addEventListener('input', () => {
    const { text: curTxt, runs: curRuns } = extractTextAndRunsFromEditor(el);
    const off = getEditorSelectionOffsets(el);
    if (off) target.savedSel = off;
    dirty = true;
    opts.setTextAndRuns(curTxt, curRuns);
    syncCurrentBoard();
    persist();
  });
  el.addEventListener('keydown', ev => {
    ev.stopPropagation();
    if (ev.key === 'Escape') { ev.preventDefault(); el.blur(); return; }
    if (ev.key === 'Enter' && (singleLine || (opts.submitOnPlainEnter && !ev.shiftKey))) {
      ev.preventDefault();
      if (opts.onEnter) opts.onEnter();
      else el.blur();
    }
  });

  return { el, target };
}

function openKanbanCardModal(kbId, colId, cardId) {
  const modal = $('kbCardModal');
  const kb = get(kbId);
  const col = kb?.cols.find(c => c.id === colId);
  const cd = col?.cards.find(x => x.id === cardId);
  if (!modal || !cd) return;

  const box = document.createElement('div');
  box.className = 'kb-modal';
  const renderInner = () => {
    box.innerHTML = '';
    const hdr = document.createElement('div');
    hdr.className = 'kb-modal-hdr';
    const hdrTitle = document.createElement('span');
    hdrTitle.style.cssText = 'font-weight:700;font-size:13.5px;flex:1';
    hdrTitle.textContent = `🗂 Cartão em "${col.title}"`;
    const hdrActs = document.createElement('div');
    hdrActs.style.cssText = 'display:flex;align-items:center;gap:6px';
    const fontBtn = document.createElement('button');
    fontBtn.type = 'button';
    fontBtn.className = 'kb-top-btn';
    fontBtn.innerHTML = '🔤 Fonte';
    fontBtn.title = 'Formatar texto selecionado (Negrito, Itálico, Cor, Tamanho ou Estilo de fonte)';
    fontBtn.onclick = ev => { ev.stopPropagation(); openStandaloneFontPop(fontBtn); };
    const closeX = document.createElement('button');
    closeX.id = 'kbCardCloseX';
    closeX.style.padding = '2px 8px';
    closeX.textContent = '✕';
    closeX.onclick = () => { closeCtxPops(); modal.classList.remove('open'); commit(); renderKanbanLayer(); };
    hdrActs.append(fontBtn, closeX);
    hdr.append(hdrTitle, hdrActs);
    box.appendChild(hdr);

    const tLbl = document.createElement('div'); tLbl.className = 'kb-sec-lbl'; tLbl.textContent = 'Título (selecione palavras p/ formatar em 🔤 Fonte)';
    const { el: tInp } = createKanbanRichField({
      className: 'kb-inp kb-rich-inp',
      placeholder: 'Título do cartão...',
      singleLine: false,
      baseFs: 13,
      baseBold: true,
      getBaseColor: () => '#f4f4f5',
      getText: () => cd.title || '',
      getRuns: () => cd.titleRuns,
      setTextAndRuns: (txt, rns) => {
        const tr = trimTextAndRuns(txt, rns);
        cd.title = tr.text || 'Cartão';
        if (tr.text && tr.runs) cd.titleRuns = tr.runs; else delete cd.titleRuns;
      },
      onCommit: () => renderKanbanLayer()
    });
    box.append(tLbl, tInp);

    const colRow = document.createElement('div');
    colRow.style.cssText = 'display:flex;align-items:center;gap:10px;flex-wrap:wrap';
    const doneBtn = document.createElement('button');
    doneBtn.className = cd.done ? 'on' : '';
    doneBtn.textContent = cd.done ? '✓ Concluído' : '○ Marcar concluído';
    doneBtn.onclick = () => { cd.done = !cd.done; commit(); renderKanbanLayer(); renderInner(); };
    const colorWrap = document.createElement('div');
    colorWrap.style.cssText = 'display:flex;align-items:center;gap:6px;margin-left:auto';
    colorWrap.innerHTML = '<span style="font-size:11.5px;color:#a1a1aa">Cor:</span>';
    const cInp = document.createElement('input'); cInp.type = 'color'; cInp.value = normalizeHex6(cd.color, '#1e1e24');
    cInp.oninput = () => { cd.color = cInp.value; renderKanbanLayer(); };
    cInp.onchange = () => { pushRecentColor(cInp.value); commit(); renderInner(); };
    colorWrap.appendChild(cInp);
    colRow.append(doneBtn, colorWrap);
    const swRow = document.createElement('div');
    swRow.className = 'wb-pal-wrap';
    swRow.style.maxWidth = '240px';
    renderWbPaletteGrid(swRow, {
      getCurrent: () => cd.color || '#1e1e24',
      onPick: c => { cd.color = c; cInp.value = c; commit(); renderKanbanLayer(); }
    });
    box.append(colRow, swRow);

    const dLbl = document.createElement('div'); dLbl.className = 'kb-sec-lbl'; dLbl.textContent = 'Descrição / Notas';
    const { el: dTa } = createKanbanRichField({
      className: 'kb-ta kb-rich-ta',
      placeholder: 'Detalhes do cartão...',
      singleLine: false,
      baseFs: 12.5,
      baseBold: false,
      getBaseColor: () => '#f4f4f5',
      getText: () => cd.desc || '',
      getRuns: () => cd.descRuns,
      setTextAndRuns: (txt, rns) => {
        cd.desc = txt;
        if (txt && rns) cd.descRuns = rns; else delete cd.descRuns;
      },
      onCommit: () => renderKanbanLayer()
    });
    box.append(dLbl, dTa);

    const tagLbl = document.createElement('div'); tagLbl.className = 'kb-sec-lbl'; tagLbl.textContent = 'Etiquetas';
    const tagsWrap = document.createElement('div'); tagsWrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:5px;align-items:center';
    cd.tags.forEach((tg, ti) => {
      const p = document.createElement('span');
      p.className = 'kb-tag';
      p.style.cssText = `background:${tg.color};color:${kbTextCol(tg.color)};display:inline-flex;align-items:center;gap:5px;padding:3px 8px;font-size:11px`;
      p.innerHTML = `${escapeHtmlSafe(tg.text)} <span style="cursor:pointer;font-weight:900">×</span>`;
      p.querySelector('span').onclick = () => { cd.tags.splice(ti, 1); commit(); renderKanbanLayer(); renderInner(); };
      tagsWrap.appendChild(p);
    });
    const addTagRow = document.createElement('div');
    addTagRow.style.cssText = 'display:flex;gap:5px;align-items:center';
    const tgInp = document.createElement('input'); tgInp.className = 'kb-inp'; tgInp.placeholder = 'Nova etiqueta...'; tgInp.style.flex = '1';
    let chosenTagCol = KB_TAG_COLORS[cd.tags.length % KB_TAG_COLORS.length];
    const tgCol = document.createElement('input'); tgCol.type = 'color'; tgCol.value = chosenTagCol;
    tgCol.style.cssText = 'width:28px;height:28px;border:none;background:none;cursor:pointer';
    tgCol.oninput = () => { chosenTagCol = tgCol.value; };
    bindSubColorInput(tgCol, 'Cor da Etiqueta');
    const tgAdd = document.createElement('button'); tgAdd.textContent = '+ Etiqueta';
    tgAdd.onclick = () => {
      const txt = tgInp.value.trim();
      if (!txt) return;
      cd.tags.push({ text: txt.slice(0, 24), color: chosenTagCol });
      commit(); renderKanbanLayer(); renderInner();
    };
    tgInp.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); tgAdd.click(); } };
    addTagRow.append(tgInp, tgCol, tgAdd);
    box.append(tagLbl, tagsWrap, addTagRow);

    const chkDone = cd.checklist.filter(x => x.done).length;
    const chkLbl = document.createElement('div'); chkLbl.className = 'kb-sec-lbl';
    chkLbl.textContent = `Checklist (${chkDone}/${cd.checklist.length})`;
    const chkList = document.createElement('div'); chkList.style.cssText = 'display:flex;flex-direction:column;gap:4px';
    cd.checklist.forEach((it, ci) => {
      const row = document.createElement('div');
      row.className = 'kb-chk-row' + (it.done ? ' is-done' : '');
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!it.done;
      cb.onchange = () => { it.done = cb.checked; commit(); renderKanbanLayer(); renderInner(); };
      const { el: sp } = createKanbanRichField({
        className: 'kb-rich-chk',
        placeholder: 'Subtarefa...',
        singleLine: true,
        baseFs: 12,
        baseBold: false,
        getBaseColor: () => '#e4e4e7',
        getText: () => it.text || '',
        getRuns: () => it.runs,
        setTextAndRuns: (txt, rns) => {
          const tr = trimTextAndRuns(txt, rns);
          it.text = tr.text;
          if (tr.text && tr.runs) it.runs = tr.runs; else delete it.runs;
        },
        onCommit: () => renderKanbanLayer()
      });
      const rm = document.createElement('button'); rm.style.cssText = 'padding:1px 6px;font-size:11px'; rm.textContent = '×';
      rm.onclick = () => { cd.checklist.splice(ci, 1); commit(); renderKanbanLayer(); renderInner(); };
      row.append(cb, sp, rm);
      chkList.appendChild(row);
    });
    const addChkRow = document.createElement('div'); addChkRow.style.cssText = 'display:flex;gap:5px;align-items:center';
    let newChkTxt = '', newChkRuns = undefined;
    const ckAdd = document.createElement('button'); ckAdd.textContent = '+ Item';
    const { el: ckInp } = createKanbanRichField({
      className: 'kb-inp kb-rich-inp',
      placeholder: 'Nova subtarefa...',
      style: 'flex:1',
      singleLine: true,
      baseFs: 12.5,
      baseBold: false,
      getBaseColor: () => '#f4f4f5',
      getText: () => newChkTxt,
      getRuns: () => newChkRuns,
      setTextAndRuns: (txt, rns) => { newChkTxt = txt; newChkRuns = rns; },
      onEnter: () => ckAdd.click()
    });
    ckAdd.onclick = () => {
      const tr = trimTextAndRuns(newChkTxt, newChkRuns);
      if (!tr.text) return;
      cd.checklist.push({ text: tr.text, done: false, ...(tr.runs ? { runs: tr.runs } : {}) });
      commit(); renderKanbanLayer(); renderInner();
    };
    addChkRow.append(ckInp, ckAdd);
    box.append(chkLbl, chkList, addChkRow);

    const ftr = document.createElement('div');
    ftr.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding-top:6px;border-top:1px solid #272734';
    const delBtn = document.createElement('button');
    delBtn.style.color = '#f87171'; delBtn.textContent = '🗑 Excluir Cartão';
    delBtn.onclick = () => {
      closeCtxPops();
      col.cards = col.cards.filter(x => x.id !== cd.id);
      modal.classList.remove('open');
      commit(); renderKanbanLayer();
    };
    const okBtn = document.createElement('button');
    okBtn.className = 'on'; okBtn.style.padding = '6px 14px'; okBtn.textContent = 'Salvar e Fechar';
    okBtn.onclick = () => { closeCtxPops(); modal.classList.remove('open'); commit(); renderKanbanLayer(); };
    ftr.append(delBtn, okBtn);
    box.appendChild(ftr);
  };

  modal.innerHTML = '';
  modal.appendChild(box);
  modal.classList.add('open');
  renderInner();
  modal.onclick = ev => { if (ev.target === modal) { closeCtxPops(); modal.classList.remove('open'); commit(); renderKanbanLayer(); } };
}

function exportKanbanToBoard(kb, targetBoardId) {
  syncCurrentBoard();
  const target = boards.find(b => b.id === targetBoardId);
  if (!target || !kb) return false;
  const copy = reassignKanbanIds(kb);
  if (!Array.isArray(target.objs)) target.objs = [];
  while (target.objs.some(o => o.type === 'kanban' && Math.abs(o.x - copy.x) < 16 && Math.abs(o.y - copy.y) < 16)) {
    copy.x += 40; copy.y += 40;
  }
  target.objs.push(copy);
  persist();
  scheduleFileAutoSave();
  showKbToast(`Kanban copiado para "${target.name}"!`);
  return true;
}

function openKanbanExportModal(kb) {
  const modal = $('kbExportModal');
  if (!modal || !kb) return;
  syncCurrentBoard();

  const box = document.createElement('div');
  box.className = 'kb-modal';
  box.innerHTML = `
    <div class="kb-modal-hdr">
      <span style="font-weight:700;font-size:13.5px">📤 Exportar "${kb.name}"</span>
      <button id="kbExpClose" style="padding:2px 8px">✕</button>
    </div>
    <div style="font-size:11.5px;color:#a1a1aa">Envie uma cópia independente deste Kanban para outro Board salvo ou salve como arquivo .json.</div>
  `;
  box.querySelector('#kbExpClose').onclick = () => modal.classList.remove('open');

  if (isDesktopApp) {
    const otherFiles = (desktopFiles || []).filter(f => f.name !== activeFileName);
    const fLbl = document.createElement('div'); fLbl.className = 'kb-sec-lbl';
    fLbl.textContent = 'Para outro Board salvo';
    const fList = document.createElement('div'); fList.className = 'kb-export-list';
    if (!otherFiles.length) {
      fList.innerHTML = '<div style="font-size:11.5px;color:#71717a;padding:4px 0">Nenhum outro board salvo na pasta.</div>';
    } else {
      otherFiles.forEach(fl => {
        const it = document.createElement('button');
        it.className = 'kb-export-item';
        it.innerHTML = `<span>📄 ${fl.stem || stemName(fl.name)}</span><span style="color:#4ade80;font-size:11px;font-weight:600">Enviar p/ board →</span>`;
        it.onclick = async () => {
          const payload = JSON.stringify({ wbKanbanExport: 1, kanban: reassignKanbanIds(kb) });
          const res = await window.pywebview.api.export_kanban_to_file(fl.name, payload);
          if (res?.ok) {
            modal.classList.remove('open');
            showKbToast(`Kanban enviado para "${res.target}" (${res.board_name})!`);
          } else {
            await wbAlert(res?.error || 'Falha ao exportar para arquivo.');
          }
        };
        fList.appendChild(it);
      });
    }
    box.append(fLbl, fList);
  }

  const dlBtn = document.createElement('button');
  dlBtn.className = 'on';
  dlBtn.style.padding = '8px 12px';
  dlBtn.textContent = '💾 Exportar arquivo Kanban (.json)...';
  dlBtn.onclick = async () => {
    const cleanName = (kb.name || 'kanban').replace(/[^\w\-]+/g, '_') + '_kanban.json';
    const payload = JSON.stringify({ wbKanbanExport: 1, exportedAt: new Date().toISOString(), kanban: kb }, null, 2);
    if (isDesktopApp && window.pywebview?.api) {
      const res = await window.pywebview.api.export_kanban_dialog(payload, cleanName);
      if (res?.ok) { modal.classList.remove('open'); showKbToast('Kanban exportado em JSON!'); }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
    a.download = cleanName;
    a.click();
    modal.classList.remove('open');
    showKbToast('Kanban exportado em JSON!');
  };
  box.appendChild(dlBtn);

  modal.innerHTML = '';
  modal.appendChild(box);
  modal.classList.add('open');
  modal.onclick = ev => { if (ev.target === modal) modal.classList.remove('open'); };
}

function importKanbanObject(rawData) {
  const src = (rawData && typeof rawData === 'object' && rawData.kanban) ? rawData.kanban : rawData;
  if (!src || typeof src !== 'object' || !Array.isArray(src.cols)) {
    wbAlert('Arquivo JSON não contém um Kanban válido.');
    return null;
  }
  const kb = reassignKanbanIds(src);
  const c = midWorld();
  kb.x = Math.round(c.x - kb.w / 2);
  kb.y = Math.round(c.y - kb.h / 2);
  objs.push(kb);
  commit();
  renderKanbanLayer();
  updateKanbanToolbarUI();
  draw();
  showKbToast(`Kanban "${kb.name}" importado!`);
  return kb;
}

async function importKanbanFlow() {
  closePopovers();
  if (isDesktopApp && window.pywebview?.api) {
    const res = await window.pywebview.api.import_kanban_dialog();
    if (res?.ok && res.data) importKanbanObject(res.data);
    else if (res && !res.cancelled && res.error) await wbAlert(res.error);
    return;
  }
  $('kbImportFileInput').click();
}

if ($('kbImportFileInput')) {
  $('kbImportFileInput').onchange = e => {
    const f = e.target.files[0];
    if (!f) return;
    f.text().then(txt => {
      try { importKanbanObject(JSON.parse(txt)); } catch (err) { wbAlert('JSON inválido.'); }
    });
    e.target.value = '';
  };
}
if ($('kbTrayNewBtn')) $('kbTrayNewBtn').onclick = () => createKanbanAt();
if ($('kbTrayImportBtn')) $('kbTrayImportBtn').onclick = () => importKanbanFlow();

function startKanbanCardDrag(ev, kb, srcCol, card, cardEl) {
  if (kb.locked) return;
  const sx = ev.clientX, sy = ev.clientY;
  const r = cardEl.getBoundingClientRect();
  const ox = sx - r.left, oy = sy - r.top;
  let started = false, ghost = null, indicator = null;
  let dropTarget = null; // { colId, idx }

  const clearIndicator = () => { if (indicator && indicator.parentNode) indicator.parentNode.removeChild(indicator); };

  const onMove = mv => {
    if (!started) {
      if (Math.hypot(mv.clientX - sx, mv.clientY - sy) < 6) return;
      started = true;
      cardEl.classList.add('kb-dragging');
      ghost = document.createElement('div');
      ghost.className = 'kb-drag-ghost';
      ghost.style.width = Math.max(160, Math.min(280, r.width)) + 'px';
      ghost.style.background = card.color;
      ghost.style.color = kbTextCol(card.color);
      ghost.style.border = '1px solid rgba(255,255,255,.35)';
      ghost.innerHTML = `<div style="font-size:12.5px;font-weight:600">${card.title}</div>`;
      document.body.appendChild(ghost);
      indicator = document.createElement('div');
      indicator.className = 'kb-drop-indicator';
    }
    ghost.style.left = (mv.clientX - ox) + 'px';
    ghost.style.top = (mv.clientY - oy) + 'px';

    clearIndicator();
    dropTarget = null;
    const worldEl = cardEl.closest('.kb-world');
    if (!worldEl) return;
    const bodies = worldEl.querySelectorAll('.kb-col-cards');
    for (const listEl of bodies) {
      const br = listEl.getBoundingClientRect();
      if (mv.clientX >= br.left - 8 && mv.clientX <= br.right + 8 && mv.clientY >= br.top - 16 && mv.clientY <= br.bottom + 16) {
        const colId = listEl.dataset.colId;
        const cards = [...listEl.querySelectorAll('.kb-card')].filter(el => el !== cardEl);
        let insertIdx = cards.length;
        for (let i = 0; i < cards.length; i++) {
          const cr = cards[i].getBoundingClientRect();
          if (mv.clientY < cr.top + cr.height / 2) { insertIdx = i; break; }
        }
        if (insertIdx < cards.length) listEl.insertBefore(indicator, cards[insertIdx]);
        else listEl.appendChild(indicator);
        dropTarget = { colId, idx: insertIdx };
        break;
      }
    }
  };

  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    cardEl.classList.remove('kb-dragging');
    clearIndicator();
    if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
    if (!started) return;
    if (dropTarget) {
      const dstCol = kb.cols.find(c => c.id === dropTarget.colId);
      if (dstCol) {
        const oldIdx = srcCol.cards.findIndex(x => x.id === card.id);
        if (oldIdx >= 0) {
          srcCol.cards.splice(oldIdx, 1);
          const idx = Math.max(0, Math.min(dstCol.cards.length, dropTarget.idx));
          dstCol.cards.splice(idx, 0, card);
          commit();
          renderKanbanLayer();
        }
      }
    }
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

function startKanbanColDrag(ev, kb, col, colEl) {
  if (kb.locked) return;
  const sx = ev.clientX, sy = ev.clientY;
  let started = false;
  let targetIdx = kb.cols.indexOf(col);

  const onMove = mv => {
    if (!started) {
      if (Math.hypot(mv.clientX - sx, mv.clientY - sy) < 8) return;
      started = true;
      colEl.classList.add('kb-dragging');
    }
    const wrap = colEl.closest('.kb-cols-wrap');
    if (!wrap) return;
    const cols = [...wrap.querySelectorAll('.kb-col')];
    targetIdx = cols.length - 1;
    for (let i = 0; i < cols.length; i++) {
      const r = cols[i].getBoundingClientRect();
      if (mv.clientX < r.left + r.width / 2) { targetIdx = i; break; }
    }
  };

  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    colEl.classList.remove('kb-dragging');
    if (!started) return;
    const curIdx = kb.cols.indexOf(col);
    if (curIdx >= 0 && targetIdx !== curIdx) {
      kb.cols.splice(curIdx, 1);
      const dst = Math.max(0, Math.min(kb.cols.length, targetIdx > curIdx ? targetIdx - 1 : targetIdx));
      kb.cols.splice(dst, 0, col);
      commit();
      renderKanbanLayer();
    }
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

function renderKanbanLayer() {
  const layer = $('kanbanLayer');
  if (!layer) return;
  layer.innerHTML = '';

  if (kbSelectedId && !objs.some(o => o.id === kbSelectedId && o.type === 'kanban' && !o.kbClosed && !o.kbMinimized)) {
    kbSelectedId = 0;
  }

  const kbs = objs.filter(o => o.type === 'kanban' && !o.kbClosed);
  kbs.forEach(kb => {
    normalizeKanbanObj(kb);
    const worldEl = document.createElement('div');
    worldEl.className = 'kb-world'
      + (kb.kbMinimized ? ' kb-minimized' : (' wb-resizable' + (kbSelectedId === kb.id ? ' wb-selected' : '') + (kb.locked ? ' wb-locked' : '')))
      + (kbHighlightId === kb.id ? ' kb-highlight' : '');
    worldEl.dataset.kbId = String(kb.id);

    if (kb.kbMinimized) {
      const bub = document.createElement('div');
      bub.className = 'kb-mini-bubble';
      bub.style.background = kb.bgColor;
      bub.style.color = kbTextCol(kb.bgColor);
      bub.style.borderColor = kb.borderColor || 'rgba(255,255,255,.78)';
      bub.innerHTML = `K<div class="kb-mini-tip">Kanban (${kb.name})</div>`;
      bub.onpointerdown = ev => {
        if (ev.button !== 0) return;
        ev.stopPropagation();
        const sx = ev.clientX, sy = ev.clientY;
        const snaps = captureClusterMove([kb.id]);
        let moved = false;
        const onMove = mv => {
          if (!moved && Math.hypot(mv.clientX - sx, mv.clientY - sy) > 4) moved = true;
          if (moved && !kb.locked) {
            applyClusterMove(snaps, (mv.clientX - sx) / cam.z, (mv.clientY - sy) / cam.z);
            draw();
          }
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          if (moved) { if (!kb.locked) commit(); }
          else {
            kb.kbMinimized = false;
            enforceFixedLinks(kb.id);
            commit(); renderKanbanLayer(); updateKanbanToolbarUI(); draw();
          }
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      };
      bub.oncontextmenu = ev => { ev.preventDefault(); ev.stopPropagation(); openKanbanContextMenu(kb, ev.clientX, ev.clientY); };
      worldEl.appendChild(bub);
      layer.appendChild(worldEl);
      return;
    }

    // 1) Barra Superior Separada (Configurações + Minimizar + Fechar)
    worldEl.addEventListener('pointerdown', ev => {
      if (ev.button === 0) setKanbanFocus(kb.id);
    }, true);
    const topbar = document.createElement('div');
    topbar.className = 'kb-topbar';
    topbar.style.background = kb.barColor;
    topbar.style.color = kbTextCol(kb.barColor);
    topbar.style.borderColor = kb.borderColor;
    topbar.innerHTML = `<span class="kb-grip" title="Arraste para mover o Kanban">⋮⋮</span>`;

    const { el: tInp } = createKanbanRichField({
      className: 'kb-title-inp kb-rich-inp',
      placeholder: 'Nome do Kanban...',
      title: 'Nome do Kanban (selecione palavras e use 🔤 Fonte p/ formatar)',
      singleLine: true,
      baseFs: 13.5,
      baseBold: true,
      getBaseColor: () => kbTextCol(kb.barColor),
      getText: () => kb.name || 'Kanban',
      getRuns: () => kb.nameRuns,
      setTextAndRuns: (txt, rns) => {
        const tr = trimTextAndRuns(txt, rns);
        kb.name = tr.text || 'Kanban';
        if (tr.text && tr.runs) kb.nameRuns = tr.runs; else delete kb.nameRuns;
        updateKanbanToolbarUI();
      }
    });

    const addColBtn = document.createElement('button');
    addColBtn.className = 'kb-top-btn';
    addColBtn.textContent = '+ Coluna';
    addColBtn.title = 'Adicionar nova coluna';
    addColBtn.onclick = ev => {
      ev.stopPropagation();
      const first = kb.cols[0];
      kb.cols.push({
        id: kbNextId(),
        title: 'Nova Coluna',
        headerColor: first ? first.headerColor : '#3f3f46',
        bodyColor: first ? first.bodyColor : '#323238',
        cards: []
      });
      commit(); renderKanbanLayer();
    };

    const colBtn = document.createElement('button');
    colBtn.className = 'kb-top-btn';
    colBtn.textContent = '🎨 Cores';
    colBtn.title = 'Personalizar cores do Kanban, barra e bordas';
    colBtn.onclick = ev => { ev.stopPropagation(); openKanbanColorPop(colBtn, { kind: 'board', kbId: kb.id }); };

    const fontBtn = document.createElement('button');
    fontBtn.className = 'kb-top-btn';
    fontBtn.textContent = '🔤 Fonte';
    fontBtn.title = 'Formatar texto selecionado no Kanban (Negrito, Itálico, Cor, Tamanho ou Estilo de fonte)';
    fontBtn.onclick = ev => { ev.stopPropagation(); openStandaloneFontPop(fontBtn); };

    const expBtn = document.createElement('button');
    expBtn.className = 'kb-top-btn';
    expBtn.textContent = '📤 Exportar';
    expBtn.title = 'Exportar este Kanban para outro quadro ou arquivo';
    expBtn.onclick = ev => { ev.stopPropagation(); openKanbanExportModal(kb); };

    const lockBtn = document.createElement('button');
    lockBtn.className = 'kb-top-btn' + (kb.locked ? ' on' : '');
    lockBtn.textContent = kb.locked ? '🔒' : '🔓';
    lockBtn.title = kb.locked ? 'Desbloquear posição e edição' : 'Bloquear posição e tamanho';
    lockBtn.onclick = ev => { ev.stopPropagation(); kb.locked = !kb.locked; commit(); renderKanbanLayer(); };

    const winBtns = document.createElement('div');
    winBtns.className = 'kb-win-btns';
    const minBtn = document.createElement('button');
    minBtn.className = 'kb-min-btn';
    minBtn.textContent = '−';
    minBtn.title = 'Minimizar para bolinha K';
    minBtn.onclick = ev => {
      ev.stopPropagation();
      kb.kbMinimized = true;
      if (kbSelectedId === kb.id) kbSelectedId = 0;
      closeKanbanModals();
      commit(); renderKanbanLayer(); updateKanbanToolbarUI(); draw();
    };
    const closeBtn = document.createElement('button');
    closeBtn.className = 'kb-close-btn';
    closeBtn.textContent = '×';
    closeBtn.title = 'Fechar (mantém salvo na barra de ferramentas)';
    closeBtn.onclick = ev => {
      ev.stopPropagation();
      kb.kbClosed = true;
      if (kbSelectedId === kb.id) kbSelectedId = 0;
      closeKanbanModals();
      commit(); renderKanbanLayer(); updateKanbanToolbarUI(); draw();
    };
    winBtns.append(minBtn, closeBtn);
    topbar.append(tInp, addColBtn, colBtn, fontBtn, expBtn, lockBtn, winBtns);

    topbar.onpointerdown = ev => {
      if (ev.button !== 0 || ev.target.closest('button,input,[contenteditable="true"]')) return;
      ev.stopPropagation();
      if (kb.locked) return;
      const sx = ev.clientX, sy = ev.clientY;
      const snaps = captureClusterMove([kb.id]);
      let moved = false;
      const onMove = mv => {
        if (!moved && Math.hypot(mv.clientX - sx, mv.clientY - sy) > 2) moved = true;
        if (moved) {
          applyClusterMove(snaps, (mv.clientX - sx) / cam.z, (mv.clientY - sy) / cam.z);
          draw();
        }
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (moved) commit();
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    };
    topbar.oncontextmenu = ev => { ev.preventDefault(); ev.stopPropagation(); openKanbanContextMenu(kb, ev.clientX, ev.clientY); };

    // 2) Quadro Principal abaixo com Colunas (Cabeçalho separado + Corpo separado)
    const frame = document.createElement('div');
    frame.className = 'kb-frame';
    frame.style.background = kb.bgColor;
    frame.style.color = kbTextCol(kb.bgColor);
    frame.style.borderColor = kb.borderColor;

    const colsWrap = document.createElement('div');
    colsWrap.className = 'kb-cols-wrap';

    kb.cols.forEach(col => {
      const colEl = document.createElement('div');
      colEl.className = 'kb-col';

      // Cabeçalho separado da Coluna
      const cHead = document.createElement('div');
      cHead.className = 'kb-col-head';
      cHead.style.background = col.headerColor;
      cHead.style.color = kbTextCol(col.headerColor);
      cHead.style.borderColor = kb.borderColor;

      const { el: cTitleInp } = createKanbanRichField({
        className: 'kb-col-title-inp kb-rich-inp',
        placeholder: 'Coluna...',
        title: 'Renomear coluna (selecione palavras e use 🔤 Fonte p/ formatar)',
        singleLine: true,
        baseFs: 12.5,
        baseBold: true,
        getBaseColor: () => kbTextCol(col.headerColor),
        getText: () => col.title || 'Coluna',
        getRuns: () => col.titleRuns,
        setTextAndRuns: (txt, rns) => {
          const tr = trimTextAndRuns(txt, rns);
          col.title = tr.text || 'Coluna';
          if (tr.text && tr.runs) col.titleRuns = tr.runs; else delete col.titleRuns;
        }
      });

      const cCnt = document.createElement('span');
      cCnt.className = 'kb-col-cnt';
      cCnt.textContent = String(col.cards.length);

      const cColBtn = document.createElement('button');
      cColBtn.className = 'kb-ico-btn';
      cColBtn.textContent = '🎨';
      cColBtn.title = 'Mudar cor do cabeçalho e corpo desta coluna';
      cColBtn.onclick = ev => { ev.stopPropagation(); openKanbanColorPop(cColBtn, { kind: 'col', kbId: kb.id, colId: col.id }); };

      const cDelBtn = document.createElement('button');
      cDelBtn.className = 'kb-ico-btn danger';
      cDelBtn.textContent = '×';
      cDelBtn.title = 'Remover esta coluna';
      cDelBtn.onclick = async ev => {
        ev.stopPropagation();
        if (col.cards.length && !(await wbConfirm(`Remover a coluna "${col.title}" com ${col.cards.length} cartão(ões)?`, { confirmText: 'Remover', cancelText: 'Cancelar', danger: true }))) return;
        kb.cols = kb.cols.filter(x => x.id !== col.id);
        commit(); renderKanbanLayer();
      };

      cHead.append(cTitleInp, cCnt, cColBtn, cDelBtn);
      cHead.onpointerdown = ev => {
        if (ev.button !== 0 || ev.target.closest('button,input,[contenteditable="true"]')) return;
        ev.stopPropagation();
        startKanbanColDrag(ev, kb, col, colEl);
      };

      // Corpo separado da Coluna
      const cBody = document.createElement('div');
      cBody.className = 'kb-col-body';
      cBody.style.background = col.bodyColor;
      cBody.style.color = kbTextCol(col.bodyColor);
      cBody.style.borderColor = kb.borderColor;

      const cCards = document.createElement('div');
      cCards.className = 'kb-col-cards';
      cCards.dataset.colId = col.id;

      col.cards.forEach(cd => {
        const cardEl = document.createElement('div');
        cardEl.className = 'kb-card' + (cd.done ? ' is-done' : '');
        cardEl.style.background = cd.color;
        cardEl.style.color = kbTextCol(cd.color);

        if (cd.tags && cd.tags.length) {
          const tRow = document.createElement('div');
          tRow.className = 'kb-card-tags';
          cd.tags.forEach(tg => {
            const sp = document.createElement('span');
            sp.className = 'kb-tag';
            sp.style.background = tg.color;
            sp.style.color = kbTextCol(tg.color);
            sp.textContent = tg.text;
            tRow.appendChild(sp);
          });
          cardEl.appendChild(tRow);
        }

        const main = document.createElement('div');
        main.className = 'kb-card-main';
        const chk = document.createElement('button');
        chk.className = 'kb-card-chk' + (cd.done ? ' done' : '');
        chk.textContent = cd.done ? '✓' : '';
        chk.title = cd.done ? 'Desmarcar' : 'Marcar como concluído';
        chk.onclick = ev => {
          ev.stopPropagation();
          cd.done = !cd.done;
          commit(); renderKanbanLayer();
        };
        const titleEl = document.createElement('div');
        titleEl.className = 'kb-card-title';
        titleEl.innerHTML = runsToSafeHtml(cd.title || '', cd.titleRuns, 1);
        titleEl.onclick = ev => {
          ev.stopPropagation();
          openKanbanCardModal(kb.id, col.id, cd.id);
        };

        const acts = document.createElement('div');
        acts.className = 'kb-card-actions';
        const cdColBtn = document.createElement('button');
        cdColBtn.className = 'kb-ico-btn'; cdColBtn.textContent = '🎨'; cdColBtn.title = 'Mudar cor do cartão';
        cdColBtn.onclick = ev => { ev.stopPropagation(); openKanbanColorPop(cdColBtn, { kind: 'card', kbId: kb.id, colId: col.id, cardId: cd.id }); };
        const cdDelBtn = document.createElement('button');
        cdDelBtn.className = 'kb-ico-btn danger'; cdDelBtn.textContent = '×'; cdDelBtn.title = 'Remover cartão';
        cdDelBtn.onclick = ev => {
          ev.stopPropagation();
          col.cards = col.cards.filter(x => x.id !== cd.id);
          commit(); renderKanbanLayer();
        };
        acts.append(cdColBtn, cdDelBtn);
        main.append(chk, titleEl, acts);
        cardEl.appendChild(main);

        const hasDesc = !!(cd.desc && cd.desc.trim());
        const hasChk = cd.checklist && cd.checklist.length > 0;
        if (hasDesc || hasChk) {
          const meta = document.createElement('div');
          meta.className = 'kb-card-meta';
          if (hasDesc) {
            const dB = document.createElement('span');
            dB.className = 'kb-badge'; dB.textContent = '≡'; dB.title = 'Possui descrição';
            meta.appendChild(dB);
          }
          if (hasChk) {
            const dn = cd.checklist.filter(x => x.done).length, tot = cd.checklist.length;
            const cB = document.createElement('span');
            cB.className = 'kb-badge' + (dn === tot ? ' done' : '');
            cB.textContent = `☑ ${dn}/${tot}`;
            meta.appendChild(cB);
          }
          cardEl.appendChild(meta);
        }

        cardEl.onpointerdown = ev => {
          if (ev.button !== 0 || ev.target.closest('button')) return;
          ev.stopPropagation();
          startKanbanCardDrag(ev, kb, col, cd, cardEl);
        };
        cCards.appendChild(cardEl);
      });

      const isAddingHere = kbEditingColCard && kbEditingColCard.kbId === kb.id && kbEditingColCard.colId === col.id;
      const footer = document.createElement('div');
      if (isAddingHere) {
        const box = document.createElement('div');
        box.className = 'kb-inline-new';
        let inlineTxt = '', inlineRuns = undefined;
        const submitCard = () => {
          const tr = trimTextAndRuns(inlineTxt, inlineRuns);
          kbEditingColCard = null;
          if (tr.text) {
            col.cards.push({
              id: kbNextId(),
              title: tr.text,
              ...(tr.runs ? { titleRuns: tr.runs } : {}),
              desc: '', color: '#1e1e24', done: false, tags: [], checklist: []
            });
            commit();
          }
          renderKanbanLayer();
        };
        const { el: ta } = createKanbanRichField({
          className: 'kb-inline-ta kb-rich-ta',
          placeholder: 'Título do cartão... (Enter adiciona)',
          singleLine: false,
          submitOnPlainEnter: true,
          baseFs: 12.5,
          baseBold: false,
          getBaseColor: () => '#f4f4f5',
          getText: () => inlineTxt,
          getRuns: () => inlineRuns,
          setTextAndRuns: (txt, rns) => { inlineTxt = txt; inlineRuns = rns; },
          onEnter: () => submitCard()
        });
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;gap:5px';
        const ok = document.createElement('button');
        ok.className = 'kb-top-btn on'; ok.textContent = 'Adicionar';
        const cancel = document.createElement('button');
        cancel.className = 'kb-top-btn'; cancel.textContent = 'Cancelar';
        ok.onclick = ev => { ev.stopPropagation(); submitCard(); };
        cancel.onclick = ev => { ev.stopPropagation(); kbEditingColCard = null; renderKanbanLayer(); };
        ta.addEventListener('keydown', ev => {
          if (ev.key === 'Escape') { ev.preventDefault(); kbEditingColCard = null; renderKanbanLayer(); }
        });
        row.append(ok, cancel);
        box.append(ta, row);
        footer.appendChild(box);
        setTimeout(() => ta.focus({ preventScroll: true }), 0);
      } else {
        const addBtn = document.createElement('button');
        addBtn.className = 'kb-add-card-btn';
        addBtn.textContent = '+ Adicionar um cartão';
        addBtn.onclick = ev => {
          ev.stopPropagation();
          kbEditingColCard = { kbId: kb.id, colId: col.id };
          renderKanbanLayer();
        };
        footer.appendChild(addBtn);
      }

      cBody.append(cCards, footer);
      colEl.append(cHead, cBody);
      colsWrap.appendChild(colEl);
    });

    const ghostColBtn = document.createElement('button');
    ghostColBtn.className = 'kb-add-col-ghost';
    ghostColBtn.textContent = '+ Adicionar outra coluna';
    ghostColBtn.onclick = ev => { ev.stopPropagation(); addColBtn.click(); };
    colsWrap.appendChild(ghostColBtn);

    frame.appendChild(colsWrap);

    worldEl.append(topbar, frame);
    attachWbResizeHandles(worldEl, {
      minW: 480,
      minH: 300,
      round: true,
      isLocked: () => !!kb.locked,
      getScale: () => cam.z,
      getBox: () => ({ x: kb.x, y: kb.y, w: kb.w, h: kb.h }),
      setBox: b => {
        kb.x = b.x;
        kb.y = b.y;
        kb.w = b.w;
        kb.h = b.h;
        enforceFixedLinks(kb.id);
        draw();
      },
      onStart: () => setKanbanFocus(kb.id),
      onEnd: changed => { if (changed) commit(); }
    });
    layer.appendChild(worldEl);
  });

  syncKanbanTransforms();
  updateKanbanPassthrough();
}

// Wheel (zoom ou scroll da lista) + Pan com botão do meio sobre a camada Kanban
if ($('kanbanLayer')) {
  $('kanbanLayer').addEventListener('wheel', e => {
    const cardsBox = e.target.closest('.kb-col-cards');
    if (cardsBox && !e.ctrlKey && cardsBox.scrollHeight > cardsBox.clientHeight + 2) {
      const canUp = e.deltaY < 0 && cardsBox.scrollTop > 0;
      const canDn = e.deltaY > 0 && cardsBox.scrollTop + cardsBox.clientHeight < cardsBox.scrollHeight - 1;
      if (canUp || canDn) return;
    }
    const colsWrap = e.target.closest('.kb-cols-wrap');
    if (colsWrap && !e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY) && colsWrap.scrollWidth > colsWrap.clientWidth + 2) {
      return;
    }
    e.preventDefault();
    const isTrackpad = !!(wbColorPrefs && wbColorPrefs.trackpadMode);
    const zSpd = (wbColorPrefs && Number(wbColorPrefs.zoomSpeed)) || 1;
    if (isTrackpad && !e.ctrlKey && !e.metaKey) {
      cam.x -= e.deltaX;
      cam.y -= e.deltaY;
      syncCurrentBoard(); persist(); draw();
      return;
    }
    const baseRate = (e.ctrlKey || e.metaKey) ? 0.01 : 0.0015;
    const f = Math.exp(-e.deltaY * baseRate * zSpd);
    const nz = Math.min(8, Math.max(0.08, cam.z * f));
    cam.x = e.clientX - (e.clientX - cam.x) * nz / cam.z;
    cam.y = e.clientY - (e.clientY - cam.y) * nz / cam.z;
    cam.z = nz;
    syncCurrentBoard(); persist(); draw();
  }, { passive: false });

  $('kanbanLayer').addEventListener('pointerdown', e => {
    if (editing) finishEdit();
    closePopovers(standaloneFontAnchor ? 'ctxPop' : null);
    if (!e.target.closest('[contenteditable="true"], button') && standaloneFontAnchor) closeCtxPops();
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
    }
  });
}

function drawKanbanToExportCanvas(c, o) {
  normalizeKanbanObj(o);
  c.save();
  if (o.kbMinimized) {
    c.beginPath();
    c.arc(o.x + 28, o.y + 28, 27, 0, Math.PI * 2);
    c.fillStyle = o.bgColor;
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = o.borderColor || '#ffffff';
    c.stroke();
    c.fillStyle = kbTextCol(o.bgColor);
    c.font = '900 22px "Segoe UI", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('K', o.x + 28, o.y + 29);
    c.restore();
    return;
  }
  const barH = 42, gap = 8, fy = o.y + barH + gap, fh = Math.max(200, o.h - barH - gap);
  c.fillStyle = o.barColor;
  c.strokeStyle = o.borderColor;
  c.lineWidth = 1.5;
  c.beginPath(); c.roundRect(o.x, o.y, o.w, barH, 12); c.fill(); c.stroke();
  drawSingleLineRich(c, o.name || 'Kanban', o.nameRuns, {
    fs: 14, ff: 'sans', bold: true, color: kbTextCol(o.barColor)
  }, o.x + 14, o.y + barH / 2, o.w - 28, 'middle');

  c.fillStyle = o.bgColor;
  c.strokeStyle = o.borderColor;
  c.beginPath(); c.roundRect(o.x, fy, o.w, fh, 14); c.fill(); c.stroke();

  const cols = o.cols || [];
  if (cols.length) {
    const pad = 10, cGap = 10;
    const cw = Math.max(120, Math.min(280, (o.w - pad * 2 - cGap * (cols.length - 1)) / cols.length));
    cols.forEach((col, i) => {
      const cx = o.x + pad + i * (cw + cGap);
      const cy = fy + pad, chH = 38, by = cy + chH + 8, bh = fh - pad * 2 - chH - 8;
      if (cx + cw > o.x + o.w) return;
      c.fillStyle = col.headerColor; c.strokeStyle = o.borderColor;
      c.beginPath(); c.roundRect(cx, cy, cw, chH, 10); c.fill(); c.stroke();
      drawSingleLineRich(c, col.title || '', col.titleRuns, {
        fs: 13, ff: 'sans', bold: true, color: kbTextCol(col.headerColor)
      }, cx + 10, cy + chH / 2, cw - 20, 'middle');

      c.fillStyle = col.bodyColor; c.strokeStyle = o.borderColor;
      c.beginPath(); c.roundRect(cx, by, cw, bh, 10); c.fill(); c.stroke();
      let cardY = by + 8;
      (col.cards || []).forEach(cd => {
        if (cardY + 34 > by + bh) return;
        c.fillStyle = cd.color;
        c.beginPath(); c.roundRect(cx + 8, cardY, cw - 16, 30, 8); c.fill();
        drawSingleLineRich(c, cd.title || '', cd.titleRuns, {
          fs: 12, ff: 'sans', bold: true, color: kbTextCol(cd.color)
        }, cx + 16, cardY + 15, cw - 32, 'middle');
        cardY += 37;
      });
    });
  }
  c.restore();
}

