const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) e.append(k?.nodeType ? k : document.createTextNode(k ?? ''));
  return e;
};
const api = async (path, opts = {}) => {
  const r = await fetch('/api' + path, { ...opts, headers: { 'content-type': 'application/json', 'x-requested-with': 'playground' } });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || r.statusText);
  return data;
};
const toast = (msg, err) => {
  const d = el('div', { class: err ? 'err' : '' }, msg);
  $('#toast').append(d);
  setTimeout(() => d.remove(), err ? 7000 : 3500);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

let catalog = null;
let projects = null;
let projectsErr = null;
let confirmSlug = null;
let pollTimer = null;
const STATUS = {
  running: 'Running', stopped: 'Stopped', partial: 'Partly running', 'not-deployed': 'Not deployed',
};
const FILTERS = [
  ['all', 'All', () => true],
  ['running', 'Running', (p) => p.status === 'running'],
  ['stopped', 'Stopped', (p) => p.status === 'stopped'],
  ['attention', 'Needs attention', (p) => p.status === 'partial' || p.status === 'not-deployed'],
];

// ---------- routing: the hash carries the tab, the filters and the chosen template ----------
function parseHash() {
  const [path, qs = ''] = location.hash.replace(/^#\/?/, '').split('?');
  return { route: path === 'new' ? 'new' : 'projects', params: new URLSearchParams(qs) };
}
function setParams(route, params, replace = true) {
  const qs = params.toString();
  const h = `#/${route}${qs ? '?' + qs : ''}`;
  if (replace) history.replaceState(null, '', h); else location.hash = h;
}
function route() {
  const { route: r, params } = parseHash();
  $('#view-projects').hidden = r !== 'projects';
  $('#view-new').hidden = r !== 'new';
  $$('.tabs a').forEach((a) => (a.dataset.route === r ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  document.title = r === 'new' ? 'New project · Playground' : 'Projects · Playground';
  clearTimeout(pollTimer);
  if (r === 'projects') {
    $('#q').value = params.get('q') || '';
    loadProjects();
  } else {
    ensureCatalog().then(() => {
      const t = catalog?.templates.find((x) => x.id === params.get('template'));
      if (t) choose(t, false); else if (!chosen) clearChoice();
    });
  }
}
window.addEventListener('hashchange', route);

// ---------- jobs and the log sheet ----------
async function follow(jobId, onLog) {
  for (;;) {
    const j = await api('/jobs/' + jobId);
    onLog(j.log, j);
    if (j.status !== 'running') return j;
    await sleep(1200);
  }
}
const setStamp = (node, status) => {
  node.className = 'stamp ' + (status === 'running' ? 'working' : status);
  node.textContent = status === 'running' ? 'Working' : status === 'done' ? 'Done' : 'Failed';
};
const pin = (pre) => { pre.scrollTop = pre.scrollHeight; };
function openSheet(title, text, status) {
  $('#sheetTitle').textContent = title;
  $('#sheetBody').textContent = text;
  const s = $('#sheetState');
  if (status) setStamp(s, status); else { s.className = 'stamp'; s.textContent = ''; }
  if (!$('#sheet').open) $('#sheet').showModal();
}
function runJob(title, jobId, after) {
  openSheet(title, 'Starting…', 'running');
  follow(jobId, (log) => { $('#sheetBody').textContent = log; pin($('#sheetBody')); })
    .then((j) => { setStamp($('#sheetState'), j.status); toast(`${title}: ${j.status === 'done' ? 'done' : 'failed'}`, j.status !== 'done'); after?.(); })
    .catch((e) => { setStamp($('#sheetState'), 'failed'); toast(e.message, true); });
}
$('#sheetClose').addEventListener('click', () => $('#sheet').close());
$('#sheet').addEventListener('click', (e) => { if (e.target === $('#sheet')) $('#sheet').close(); });
$('#sheet').addEventListener('close', () => { if (parseHash().route === 'projects') schedulePoll(); });

// ---------- projects ----------
const relTime = (iso) => {
  const s = (new Date(iso).getTime() - Date.now()) / 1000;
  const f = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  for (const [u, n] of [['day', 86400], ['hour', 3600], ['minute', 60]]) if (Math.abs(s) >= n) return f.format(Math.round(s / n), u);
  return 'just now';
};
function skeleton(n = 4) {
  return el('div', { 'aria-hidden': 'true' }, ...Array.from({ length: n }, () => el('div', { class: 'skel-row' }, el('span', { class: 'sk' }), el('span', { class: 'sk' }), el('span', { class: 'sk' }), el('span', { class: 'sk' }))));
}
async function loadProjects() {
  const box = $('#projects');
  if (!projects) { box.setAttribute('aria-busy', 'true'); box.replaceChildren(skeleton()); }
  try {
    projects = await api('/projects');
    projectsErr = null;
  } catch (e) {
    projectsErr = e.message;
    if (projects) toast('Could not refresh: ' + e.message, true);
  }
  box.removeAttribute('aria-busy');
  if (parseHash().route === 'projects') { renderProjects(); schedulePoll(); }
}
function schedulePoll() {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(() => {
    const busy = $('#sheet').open || confirmSlug || $('.more[open]') || document.activeElement === $('#q');
    if (parseHash().route === 'projects' && !busy) loadProjects(); else if (parseHash().route === 'projects') schedulePoll();
  }, 8000);
}
function currentFilter() { return parseHash().params.get('status') || 'all'; }
function renderProjects() {
  const box = $('#projects');
  const tools = $('#tools');
  if (!projects) {
    tools.hidden = true; $('#count').textContent = '';
    box.replaceChildren(el('div', { class: 'state bad', role: 'alert' },
      el('h2', {}, 'Projects did not load'),
      el('p', {}, `${projectsErr}. The server may be restarting; try again in a few seconds.`),
      el('button', { type: 'button', class: 'btn', onclick: () => { projectsErr = null; loadProjects(); } }, 'Try again')));
    return;
  }
  $('#count').textContent = projects.length ? `${projects.length} ${projects.length === 1 ? 'project' : 'projects'}` : '';
  if (!projects.length) {
    tools.hidden = true;
    box.replaceChildren(el('div', { class: 'state' },
      el('h2', {}, 'No projects yet'),
      el('p', {}, 'Pick a template and it creates the folder, the database, the domain and the containers.'),
      el('a', { class: 'btn primary', href: '#/new' }, 'Create the first project')));
    return;
  }
  tools.hidden = false;
  const active = currentFilter();
  const q = ($('#q').value || '').trim().toLowerCase();
  $('#seg').replaceChildren(...FILTERS.map(([id, label, fn]) => el('button', {
    type: 'button', 'aria-pressed': String(id === active),
    onclick: () => { const p = parseHash().params; if (id === 'all') p.delete('status'); else p.set('status', id); setParams('projects', p); renderProjects(); },
  }, label, el('span', { class: 'n num' }, String(projects.filter(fn).length)))));
  const fn = (FILTERS.find((f) => f[0] === active) || FILTERS[0])[2];
  const rows = projects.filter((p) => fn(p) && (!q || [p.name, p.slug, p.domain, p.templateLabel, p.template].join(' ').toLowerCase().includes(q)));
  if (!rows.length) {
    box.replaceChildren(el('div', { class: 'state' },
      el('h2', {}, 'Nothing matches'),
      el('p', {}, q ? `No project matches “${q}” in this view.` : 'No project is in this state right now.'),
      el('button', { type: 'button', class: 'btn', onclick: () => { $('#q').value = ''; setParams('projects', new URLSearchParams()); renderProjects(); } }, 'Clear filters')));
    return;
  }
  box.replaceChildren(el('table', {},
    el('thead', {}, el('tr', {}, ...['Project', 'State', 'Domain', 'Template', 'Created', ''].map((h) => el('th', { scope: 'col' }, h)))),
    el('tbody', {}, ...rows.flatMap(projectRows))));
}
$('#q').addEventListener('input', () => {
  const p = parseHash().params;
  if ($('#q').value) p.set('q', $('#q').value); else p.delete('q');
  setParams('projects', p);
  renderProjects();
});

async function act(p, label, path, method = 'POST') {
  try {
    const { jobId } = await api(`/projects/${p.slug}${path}`, { method });
    runJob(`${label} ${p.slug}`, jobId, loadProjects);
  } catch (e) { toast(e.message, true); }
}
async function showLogs(p) {
  try {
    const { logs } = await api(`/projects/${p.slug}/logs?tail=300`);
    openSheet(`Logs: ${p.slug}`, logs || '(no output yet)');
    pin($('#sheetBody'));
  } catch (e) { toast(e.message, true); }
}
function projectRows(p) {
  const up = p.status === 'running' || p.status === 'partial';
  const menuItem = (label, fn, cls = '') => el('button', { type: 'button', class: cls, onclick: (e) => { e.target.closest('details').open = false; fn(); } }, label);
  const menu = el('details', { class: 'more' },
    el('summary', { class: 'btn sm', 'aria-label': `More actions for ${p.name}` }, 'More'),
    el('div', { class: 'menu' },
      menuItem(p.status === 'not-deployed' ? 'Deploy' : 'Rebuild and restart', () => act(p, p.status === 'not-deployed' ? 'Deploy' : 'Rebuild', '/deploy')),
      ...(up ? [menuItem('Restart', () => act(p, 'Restart', '/restart')), menuItem('Stop', () => act(p, 'Stop', '/stop'))] : p.status === 'stopped' ? [menuItem('Start', () => act(p, 'Start', '/start'))] : []),
      el('a', { href: p.ideUrl, target: '_blank', rel: 'noopener' }, 'Open in IDE'),
      el('hr'),
      menuItem('Delete…', () => { confirmSlug = p.slug; renderProjects(); setTimeout(() => $('#confirmInput')?.focus(), 0); }, 'danger')));
  const main = el('tr', {},
    el('td', { class: 'cell-name' },
      el('span', { class: 'name' }, p.name),
      el('span', { class: 'sub' }, [p.addons?.length ? p.addons.join(', ') : '', p.protect ? 'login required' : ''].filter(Boolean).join(', ') || 'No add-ons')),
    el('td', { class: 'cell-state' }, el('span', { class: `stamp ${p.status}` }, STATUS[p.status] || p.status)),
    el('td', { class: 'cell-dom' }, p.status === 'not-deployed' ? el('span', { class: 'dom' }, p.domain) : el('a', { class: 'dom', href: p.url, target: '_blank', rel: 'noopener' }, p.domain)),
    el('td', { class: 'cell-tpl' }, p.templateLabel || p.template),
    el('td', { class: 'cell-when' }, el('span', { class: 'when', title: new Date(p.createdAt).toLocaleString() }, relTime(p.createdAt))),
    el('td', { class: 'cell-acts' }, el('div', { class: 'acts' },
      ...(p.status === 'running' ? [el('a', { class: 'btn sm', href: p.url, target: '_blank', rel: 'noopener', 'aria-label': `Open ${p.name}` }, 'Open')] : []),
      el('button', { type: 'button', class: 'btn sm', 'aria-label': `Logs for ${p.name}`, onclick: () => showLogs(p) }, 'Logs'),
      menu)));
  if (confirmSlug !== p.slug) return [main];
  const input = el('input', { id: 'confirmInput', name: 'confirm', class: 'mono', 'aria-label': `Type ${p.slug} to confirm`, placeholder: p.slug, autocomplete: 'off', spellcheck: 'false' });
  const go = el('button', { type: 'button', class: 'btn sm danger', disabled: true, onclick: async () => {
    try { const { jobId } = await api(`/projects/${p.slug}?confirm=${encodeURIComponent(p.slug)}`, { method: 'DELETE' }); confirmSlug = null; runJob(`Delete ${p.slug}`, jobId, loadProjects); }
    catch (e) { toast(e.message, true); }
  } }, 'Delete project');
  input.addEventListener('input', () => { go.disabled = input.value !== p.slug; });
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { confirmSlug = null; renderProjects(); } if (e.key === 'Enter' && !go.disabled) go.click(); });
  const sure = el('tr', { class: 'confirm-row' }, el('td', { colspan: '6' }, el('div', { class: 'confirm' },
    el('p', {}, `Deleting ${p.slug} removes its containers, volumes, databases and files, and it cannot be undone. Type the project name to confirm.`),
    input, go,
    el('button', { type: 'button', class: 'btn sm', onclick: () => { confirmSlug = null; renderProjects(); } }, 'Cancel'))));
  return [main, sure];
}
document.addEventListener('click', (e) => { $$('.more[open]').forEach((d) => { if (!d.contains(e.target)) d.open = false; }); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $$('.more[open]').forEach((d) => { d.open = false; d.querySelector('summary').focus(); }); });

// ---------- new project ----------
let chosen = null;
let domainTouched = false;
let catalogP = null;
function ensureCatalog() { return catalog ? Promise.resolve() : (catalogP ||= loadCatalog().finally(() => { catalogP = null; })); }
async function loadCatalog() {
  const box = $('#templates');
  box.setAttribute('aria-busy', 'true');
  box.replaceChildren(skeleton(5));
  try {
    catalog = await api('/catalog');
    $('#host').textContent = `*.${catalog.baseDomain}`;
    renderTemplates();
  } catch (e) {
    box.replaceChildren(el('div', { class: 'state bad', role: 'alert' },
      el('h2', {}, 'Templates did not load'), el('p', {}, e.message),
      el('button', { type: 'button', class: 'btn', onclick: () => { ensureCatalog().then(route); } }, 'Try again')));
  }
  box.removeAttribute('aria-busy');
}
function renderTemplates() {
  const groups = new Map();
  [...catalog.templates].sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.label.localeCompare(b.label))
    .forEach((t) => { if (!groups.has(t.category)) groups.set(t.category, []); groups.get(t.category).push(t); });
  $('#templates').replaceChildren(...[...groups].map(([cat, list]) => el('div', { class: 'group', role: 'radiogroup', 'aria-label': cat },
    el('h3', {}, cat[0].toUpperCase() + cat.slice(1)),
    ...list.map((t) => el('label', { class: 'tpl' },
      el('input', { type: 'radio', name: 'template', value: t.id, ...(chosen?.id === t.id ? { checked: true } : {}), onchange: () => choose(t, true) }),
      el('span', {}, el('b', {}, t.label), el('small', {}, t.description)),
      el('span', { class: 'rt' }, t.runtime))))));
}
function clearChoice() {
  chosen = null;
  $('#cfg').hidden = true;
  $('#cfg-empty').hidden = false;
}
function choose(t, writeUrl) {
  chosen = t;
  if (writeUrl) setParams('new', new URLSearchParams({ template: t.id }));
  const radio = $(`input[name="template"][value="${t.id}"]`);
  if (radio) radio.checked = true;
  $('#runbox').hidden = true;
  $('#cfg').hidden = false;
  $('#cfg-empty').hidden = true;
  $('#formErr').hidden = true;
  $('#chosen').replaceChildren(t.label, el('small', {}, t.runtime));
  const box = $('#addons');
  box.replaceChildren(...(t.addons.length ? t.addons.map((a) =>
    el('label', { class: 'check' },
      el('input', { type: 'checkbox', value: a.id, 'data-group': a.group || '', ...(t.defaultAddons.includes(a.id) ? { checked: true } : {}) }),
      el('span', {}, a.label, el('small', {}, a.description)))) : [el('p', { class: 'help' }, 'This template has no add-ons.')]));
  $$('input', box).forEach((i) => i.addEventListener('change', () => {
    if (i.checked && i.dataset.group) $$(`input[data-group="${i.dataset.group}"]`, box).forEach((o) => { if (o !== i) o.checked = false; });
  }));
  $('#protectRow').hidden = !catalog.protectAvailable;
  const needs = t.needs.length ? ` It also sets up ${t.needs.join(' and ')}.` : '';
  $('#domainHint').textContent = (t.kind === 'job' ? 'Test reports are served on this domain.' : 'Served over HTTPS on this domain.') + needs;
  syncDomain();
  if (writeUrl && matchMedia('(max-width: 60rem)').matches) $('#form').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function syncDomain() {
  if (domainTouched || !catalog) return;
  const s = slugify($('#name').value);
  $('#domain').value = s ? `${s}.${catalog.baseDomain}` : '';
}
$('#name').addEventListener('input', syncDomain);
$('#domain').addEventListener('input', () => { domainTouched = $('#domain').value !== ''; });

function formError(msg, field) {
  const e = $('#formErr');
  e.textContent = msg; e.hidden = false;
  field?.focus();
}
function showRun(running) {
  $('#cfg').hidden = running; $('#runbox').hidden = !running;
}
$('#form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (!chosen) return;
  const name = $('#name').value.trim();
  if (!name) return formError('Give the project a name.', $('#name'));
  $('#formErr').hidden = true;
  const addons = $$('#addons input:checked').map((i) => i.value);
  const log = $('#createLog');
  $('#create').disabled = true;
  showRun(true);
  $('#runTitle').textContent = `Creating ${slugify(name)}`;
  setStamp($('#runState'), 'running');
  $('#runActs').hidden = true;
  log.textContent = 'Starting…';
  let ok = false;
  try {
    const { jobId } = await api('/projects', { method: 'POST', body: JSON.stringify({
      template: chosen.id, name, domain: $('#domain').value.trim(), addons, deploy: $('#deploy').checked, protect: $('#protect').checked && !!catalog.protectAvailable }) });
    const j = await follow(jobId, (t) => { log.textContent = t; pin(log); });
    ok = j.status === 'done';
    setStamp($('#runState'), j.status);
  } catch (e) {
    log.textContent += `\n${e.message}`;
    setStamp($('#runState'), 'failed');
    toast(e.message, true);
  }
  $('#create').disabled = false;
  $('#runActs').hidden = false;
  $('#again').textContent = ok ? 'Create another' : 'Back to the form';
  if (ok) { projects = null; $('#name').value = ''; domainTouched = false; $('#domain').value = ''; toast('Project created'); }
});
$('#again').addEventListener('click', () => { showRun(false); $('#name').focus(); });

(async () => {
  route();
  ensureCatalog();
})();
