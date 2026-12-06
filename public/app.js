const $ = (s, r = document) => r.querySelector(s);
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

let catalog = { templates: [] };
let chosen = null;
let timer = null;

// ---------- tabs ----------
function showTab(name) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  $('#tab-projects').hidden = name !== 'projects';
  $('#tab-new').hidden = name !== 'new';
  if (name === 'projects') loadProjects();
}
document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));
$('#refresh').addEventListener('click', loadProjects);

// ---------- jobs ----------
async function follow(jobId, onLog) {
  for (;;) {
    const j = await api('/jobs/' + jobId);
    onLog(j.log, j);
    if (j.status !== 'running') return j;
    await new Promise((r) => setTimeout(r, 1200));
  }
}
function jobDialog(title, jobId, after) {
  $('#logTitle').textContent = title;
  $('#logBody').textContent = 'Starting…';
  $('#logDialog').showModal();
  follow(jobId, (log) => { const b = $('#logBody'); b.textContent = log; b.scrollTop = b.scrollHeight; })
    .then((j) => { toast(j.status === 'done' ? `${title}: done` : `${title}: failed`, j.status !== 'done'); after?.(); })
    .catch((e) => toast(e.message, true));
}
$('#logClose').addEventListener('click', () => $('#logDialog').close());

// ---------- projects ----------
async function loadProjects() {
  const box = $('#projects');
  try {
    const list = await api('/projects');
    box.replaceChildren(...(list.length ? list.map(projectCard) : [el('div', { class: 'empty' }, 'No projects yet. Create one from the New project tab.')]));
  } catch (e) { box.replaceChildren(el('div', { class: 'empty' }, 'Could not load projects: ' + e.message)); }
  clearTimeout(timer);
  timer = setTimeout(() => { if (!$('#tab-projects').hidden && !$('#logDialog').open) loadProjects(); }, 8000);
}
function projectCard(p) {
  const act = (label, path, method = 'POST', cls = 'ghost') =>
    el('button', { class: cls, onclick: async () => {
      try { const { jobId } = await api(`/projects/${p.slug}${path}`, { method }); jobDialog(`${label} ${p.slug}`, jobId, loadProjects); }
      catch (e) { toast(e.message, true); }
    } }, label);
  const del = el('button', { class: 'ghost danger', onclick: async () => {
    const typed = prompt(`This permanently deletes "${p.slug}": its containers, volumes, databases and files.\nType the project name to confirm:`);
    if (typed !== p.slug) return;
    try { const { jobId } = await api(`/projects/${p.slug}?confirm=${encodeURIComponent(typed)}`, { method: 'DELETE' }); jobDialog(`Delete ${p.slug}`, jobId, loadProjects); }
    catch (e) { toast(e.message, true); }
  } }, 'Delete');
  const logs = el('button', { class: 'ghost', onclick: async () => {
    try { const { logs } = await api(`/projects/${p.slug}/logs?tail=300`); $('#logTitle').textContent = `Logs: ${p.slug}`; $('#logBody').textContent = logs || '(no output)'; $('#logDialog').showModal(); }
    catch (e) { toast(e.message, true); }
  } }, 'Logs');
  return el('div', { class: 'proj' },
    el('div', { class: 'top' },
      el('span', { class: 'name' }, p.name), el('span', { class: `pill ${p.status}` }, p.status.replace('-', ' ')),
      el('span', { class: 'tag' }, p.templateLabel || p.template), ...(p.protect ? [el('span', { class: 'tag' }, 'login required')] : [])),
    el('div', { class: 'meta' }, el('a', { href: p.url, target: '_blank', rel: 'noopener' }, p.domain),
      p.addons?.length ? ' · ' + p.addons.join(', ') : '', ' · created ' + new Date(p.createdAt).toLocaleString()),
    el('div', { class: 'btns' },
      act(p.status === 'not-deployed' ? 'Deploy' : 'Rebuild', '/deploy', 'POST', 'primary'),
      ...(p.status === 'running' || p.status === 'partial' ? [act('Restart', '/restart'), act('Stop', '/stop')] : p.status === 'stopped' ? [act('Start', '/start')] : []),
      logs, el('a', { href: p.ideUrl, target: '_blank', rel: 'noopener' }, el('button', { class: 'ghost' }, 'Open in IDE')), del));
}

// ---------- new project ----------
function renderTemplates() {
  const grid = $('#templates');
  grid.replaceChildren(...catalog.templates.map((t) =>
    el('div', { class: 'card', 'data-id': t.id, onclick: () => choose(t) }, el('span', { class: 'cat' }, t.category), el('b', {}, t.label), el('small', {}, t.runtime), el('br'), el('small', {}, t.description))));
}
function choose(t) {
  chosen = t;
  document.querySelectorAll('#templates .card').forEach((c) => c.classList.toggle('chosen', c.dataset.id === t.id));
  $('#config').hidden = false;
  const box = $('#addons');
  box.replaceChildren(...(t.addons.length ? t.addons.map((a) =>
    el('label', { class: 'check' }, el('input', { type: 'checkbox', value: a.id, 'data-group': a.group || '', ...(t.defaultAddons.includes(a.id) ? { checked: true } : {}) }), el('span', {}, a.label, ' ', el('small', {}, a.description)))) : [el('span', { class: 'hint' }, 'No add-ons for this template.')]));
  box.querySelectorAll('input').forEach((i) => i.addEventListener('change', () => {
    if (i.checked && i.dataset.group) box.querySelectorAll(`input[data-group="${i.dataset.group}"]`).forEach((o) => { if (o !== i) o.checked = false; });
  }));
  $('#protectRow').hidden = !catalog.protectAvailable;
  const needs = t.needs.length ? ` This template also provisions ${t.needs.join(' + ')}.` : '';
  $('#domainHint').textContent = (t.kind === 'job' ? 'Test reports are served on this domain.' : 'The app is served over HTTPS on this domain.') + needs;
  syncDomain();
}
let domainTouched = false;
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
function syncDomain() {
  if (domainTouched) return;
  const s = slugify($('#name').value);
  $('#domain').value = s ? `${s}.${catalog.baseDomain}` : '';
}
$('#name').addEventListener('input', syncDomain);
$('#domain').addEventListener('input', () => { domainTouched = $('#domain').value !== ''; });

$('#create').addEventListener('click', async () => {
  if (!chosen) return toast('Choose a template', true);
  const name = $('#name').value.trim();
  if (!name) return toast('Enter a project name', true);
  const addons = [...document.querySelectorAll('#addons input:checked')].map((i) => i.value);
  const btn = $('#create');
  btn.disabled = true;
  const log = $('#createLog');
  log.hidden = false; log.textContent = 'Starting…';
  try {
    const { jobId } = await api('/projects', { method: 'POST', body: JSON.stringify({
      template: chosen.id, name, domain: $('#domain').value.trim(), addons, deploy: $('#deploy').checked, protect: $('#protect').checked && catalog.protectAvailable }) });
    const j = await follow(jobId, (t) => { log.textContent = t; log.scrollTop = log.scrollHeight; });
    if (j.status === 'done') { toast('Project created'); $('#name').value = ''; domainTouched = false; syncDomain(); setTimeout(() => showTab('projects'), 800); }
    else toast('Create failed — see log', true);
  } catch (e) { toast(e.message, true); }
  btn.disabled = false;
});

(async () => {
  try { catalog = await api('/catalog'); renderTemplates(); } catch (e) { toast('Could not load catalog: ' + e.message, true); }
  loadProjects();
})();
