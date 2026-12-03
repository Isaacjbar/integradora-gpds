/* Single-page client. Menus, tables and forms are rendered from GET /meta,
   so the same file serves every project. */
(() => {
  const API = window.APP.api;
  const KEY = `${window.APP.key}.session`;
  const META_KEY = `${window.APP.key}.meta`;
  const $app = document.getElementById('app');
  const $offline = document.getElementById('offline');
  const $toast = document.getElementById('toast');
  const state = { session: JSON.parse(localStorage.getItem(KEY) || 'null'), meta: null, current: null, cache: {}, mode: 'login' };

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const online = () => navigator.onLine;

  function toast(msg, isErr) {
    $toast.textContent = msg;
    $toast.className = `toast${isErr ? ' err' : ''}`;
    $toast.hidden = false;
    setTimeout(() => { $toast.hidden = true; }, 3200);
  }

  async function api(path, opts = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (state.session) headers.Authorization = `Bearer ${state.session.token}`;
    const res = await fetch(API + path, { ...opts, headers });
    const body = await res.json().catch(() => ({}));
    if (res.status === 401 && state.session) { logout(); throw new Error('Sesión expirada'); }
    if (!res.ok) throw new Error(body.error || 'Error de servidor');
    return body;
  }

  function logout() {
    localStorage.removeItem(KEY);
    state.session = null; state.meta = null;
    render();
  }

  function updateOffline() {
    $offline.hidden = online();
    document.body.classList.toggle('is-offline', !online());
    if (state.meta) render();
  }

  /* ---------- auth ---------- */
  function renderAuth() {
    const reg = state.mode === 'register';
    $app.innerHTML = `<div class="auth"><form class="card" id="authForm">
      <h1>${esc(window.APP.name)}</h1><p class="sub">${esc(window.APP.tagline)}</p>
      ${reg ? '<label>Nombre</label><input name="name" required minlength="2" autocomplete="name">' : ''}
      <label>Correo</label><input name="email" type="email" required autocomplete="email">
      <label>Contraseña</label><input name="password" type="password" required minlength="8" autocomplete="${reg ? 'new-password' : 'current-password'}">
      <div class="err" id="authErr"></div>
      <div class="row" style="justify-content:space-between;align-items:center">
        <button type="button" class="link" id="swap">${reg ? 'Ya tengo cuenta' : 'Crear cuenta'}</button>
        <button class="btn" ${online() ? '' : 'disabled'}>${reg ? 'Registrarme' : 'Entrar'}</button>
      </div></form></div>`;
    document.getElementById('swap').onclick = () => { state.mode = reg ? 'login' : 'register'; renderAuth(); };
    document.getElementById('authForm').onsubmit = async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target));
      try {
        const out = await api(reg ? '/auth/register' : '/auth/login', { method: 'POST', body: JSON.stringify(data) });
        state.session = out;
        localStorage.setItem(KEY, JSON.stringify(out));
        await boot();
      } catch (err) { document.getElementById('authErr').textContent = err.message; }
    };
  }

  /* ---------- data ---------- */
  async function loadMeta() {
    try {
      state.meta = await api('/meta');
      localStorage.setItem(META_KEY, JSON.stringify(state.meta));
    } catch (e) {
      const saved = localStorage.getItem(META_KEY);
      if (!saved || online()) throw e;
      state.meta = JSON.parse(saved);
    }
  }

  async function loadResource(table) {
    const key = `${window.APP.key}.data.${table}`;
    try {
      state.cache[table] = await api(`/${table}`);
      localStorage.setItem(key, JSON.stringify(state.cache[table]));
    } catch (e) {
      const saved = localStorage.getItem(key);
      if (saved) state.cache[table] = JSON.parse(saved); else throw e;
    }
    return state.cache[table];
  }

  const resByTable = (t) => state.meta.resources.find((r) => r.table === t);
  const canWrite = (res) => online() && (res.access === 'owned' || state.meta.role === 'SUPERADMIN');

  function cell(f, row) {
    const v = row[f.name];
    if (f.type === 'fk') {
      const ref = state.cache[f.ref]?.find((x) => x.id === v);
      return esc(ref ? (ref.name ?? ref.title ?? `#${v}`) : v);
    }
    if (f.type === 'date' && v) return esc(String(v).slice(0, 10));
    return esc(v);
  }

  /* ---------- views ---------- */
  async function renderShell() {
    const res = resByTable(state.current) || state.meta.resources[0];
    state.current = res.table;
    const refs = res.fields.filter((f) => f.type === 'fk').map((f) => f.ref);
    let rows = [];
    try {
      await Promise.all(refs.map(loadResource));
      rows = await loadResource(res.table);
    } catch (e) { toast(e.message, true); }

    const nav = state.meta.resources.map((r) => `<button class="nav ${r.table === res.table ? 'on' : ''}" data-t="${r.table}">${esc(r.label)}</button>`).join('');
    const head = res.fields.map((f) => `<th>${esc(f.label)}</th>`).join('');
    const body = rows.length ? rows.map((row) => `<tr>${res.fields.map((f) => `<td>${cell(f, row)}</td>`).join('')}
      <td class="actions">${canWrite(res) ? `<button class="btn ghost sm" data-e="${row.id}">Editar</button><button class="btn danger sm" data-d="${row.id}">Borrar</button>` : ''}</td></tr>`).join('')
      : `<tr><td colspan="${res.fields.length + 1}" class="empty">Sin registros</td></tr>`;

    $app.innerHTML = `<div class="shell"><aside class="side"><h1>${esc(state.meta.name)}</h1><p class="sub">${esc(state.meta.tagline)}</p>${nav}
      <div class="who">${esc(state.session.user.name)}<br><small>${esc(state.meta.role)}</small><br><button class="link" id="out" style="color:#fff">Cerrar sesión</button></div></aside>
      <main class="main"><div class="top">${esc(state.meta.name)}</div>
      <div class="bar"><h2 style="margin:0">${esc(res.label)}</h2>${canWrite(res) ? '<button class="btn" id="add">Nuevo</button>' : ''}</div>
      <table><thead><tr>${head}<th></th></tr></thead><tbody>${body}</tbody></table></main></div>`;

    document.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { state.current = b.dataset.t; renderShell(); }; });
    document.getElementById('out').onclick = logout;
    const add = document.getElementById('add');
    if (add) add.onclick = () => openForm(res, null);
    document.querySelectorAll('[data-e]').forEach((b) => { b.onclick = () => openForm(res, rows.find((r) => r.id === Number(b.dataset.e))); });
    document.querySelectorAll('[data-d]').forEach((b) => { b.onclick = () => remove(res, Number(b.dataset.d)); });
  }

  function input(f, value) {
    const v = value ?? '';
    const req = f.required ? 'required' : '';
    if (f.type === 'fk') {
      const opts = (state.cache[f.ref] || []).map((o) => `<option value="${o.id}" ${o.id === v ? 'selected' : ''}>${esc(o.name ?? o.title ?? o.id)}</option>`).join('');
      return `<select name="${f.name}" ${req}><option value="">Selecciona…</option>${opts}</select>`;
    }
    if (f.type === 'enum') return `<select name="${f.name}" ${req}>${f.options.map((o) => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    if (f.type === 'text') return `<textarea name="${f.name}" rows="3" ${req}>${esc(v)}</textarea>`;
    const type = f.type === 'int' ? 'number' : f.type === 'decimal' ? 'number' : f.type === 'date' ? 'date' : 'text';
    const extra = f.type === 'decimal' ? 'step="0.01" min="0"' : f.type === 'int' ? 'step="1" min="0"' : `maxlength="${f.max || 255}"`;
    const val = f.type === 'date' ? String(v).slice(0, 10) : v;
    return `<input name="${f.name}" type="${type}" value="${esc(val)}" ${extra} ${req}>`;
  }

  function openForm(res, row) {
    const wrap = document.createElement('div');
    wrap.className = 'modal';
    wrap.innerHTML = `<form class="card"><h2>${row ? 'Editar' : 'Nuevo'} · ${esc(res.label)}</h2>
      ${res.fields.map((f) => `<label>${esc(f.label)}${f.required ? ' *' : ''}</label>${input(f, row?.[f.name])}`).join('')}
      <div class="err" id="formErr"></div>
      <div class="row"><button type="button" class="btn ghost" id="cancel">Cancelar</button><button class="btn">Guardar</button></div></form>`;
    document.body.appendChild(wrap);
    wrap.querySelector('#cancel').onclick = () => wrap.remove();
    wrap.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target));
      try {
        await api(row ? `/${res.table}/${row.id}` : `/${res.table}`, { method: row ? 'PUT' : 'POST', body: JSON.stringify(data) });
        wrap.remove(); toast('Guardado'); renderShell();
      } catch (err) { wrap.querySelector('#formErr').textContent = err.message; }
    };
  }

  async function remove(res, id) {
    if (!confirm('¿Eliminar este registro?')) return;
    try { await api(`/${res.table}/${id}`, { method: 'DELETE' }); toast('Eliminado'); renderShell(); } catch (e) { toast(e.message, true); }
  }

  function render() {
    document.title = window.APP.name;
    document.documentElement.style.setProperty('--c', window.APP.color);
    if (!state.session) return renderAuth();
    if (state.meta) return renderShell();
  }

  async function boot() {
    try { await loadMeta(); render(); } catch (e) { if (state.session) toast(e.message, true); render(); }
  }

  window.addEventListener('online', updateOffline);
  window.addEventListener('offline', updateOffline);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
  $offline.hidden = online();
  render();
  if (state.session) boot();
})();
