/* Barra de abas em HTML para plataformas sem a titlebar nativa do Windows (Linux/macOS).
   No Windows as abas são desenhadas pela titlebar WinForms (src/app.py); aqui nada é criado. */
(function () {
  if (/Windows/i.test(navigator.userAgent)) return;

  const css = document.createElement('style');
  css.textContent =
    '*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}' +
    '#wbTabBar{position:fixed;top:6px;left:50%;transform:translateX(-50%);z-index:9600;display:none;gap:4px;' +
    'align-items:center;max-width:60vw;padding:3px;background:rgba(20,20,26,.92);border:1px solid #2e2e38;border-radius:10px;font:12px system-ui,sans-serif}' +
    '#wbTabBar button{all:unset;cursor:pointer;color:#a1a1aa;padding:3px 9px;border-radius:7px;white-space:nowrap;max-width:160px;overflow:hidden;text-overflow:ellipsis}' +
    '#wbTabBar button:hover{background:#2a2a34;color:#fff}' +
    '#wbTabBar button.on{background:#4c2fa6;color:#fff;font-weight:600}' +
    '#wbTabBar .x{padding:3px 5px;opacity:.6}';
  document.head.appendChild(css);

  const bar = document.createElement('div');
  bar.id = 'wbTabBar';
  document.body.appendChild(bar);

  function btn(label, cls, fn, title) {
    const b = document.createElement('button');
    b.textContent = label;
    if (cls) b.className = cls;
    if (title) b.title = title;
    b.addEventListener('click', fn);
    return b;
  }

  window.wbSetTabs = function (st) {
    if (!st) return;
    bar.textContent = '';
    bar.appendChild(btn('⌂', st.is_dashboard ? 'on' : '', () => window.wbOpenDashboard && window.wbOpenDashboard(), 'Home'));
    (st.open_tabs || []).forEach(function (t) {
      const on = !st.is_dashboard && t.filename === st.active_file;
      bar.appendChild(btn(t.name, on ? 'on' : '', () => window.wbSwitchTab && window.wbSwitchTab(t.filename)));
      bar.appendChild(btn('×', 'x', () => window.wbCloseTab && window.wbCloseTab(t.filename)));
    });
    bar.appendChild(btn('+', '', () => window.wbOpenConnectBoardModal && window.wbOpenConnectBoardModal()));
    bar.style.display = 'flex';
  };

  window.addEventListener('pywebviewready', function () {
    const api = window.pywebview && window.pywebview.api;
    if (api && api.get_tabs_state) api.get_tabs_state().then(window.wbSetTabs);
  });
})();
