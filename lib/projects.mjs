import fs from 'node:fs/promises';
import path from 'node:path';
import { cfg } from './config.mjs';
import { run, slugify, validSlug, validHost, toYaml, rand } from './util.mjs';
import { loadTemplate, loadCatalog, generate } from './engine.mjs';
import { provisioners } from './db.mjs';

const cname = (slug) => `app-${slug}`;
const projDir = (slug) => path.join(cfg.projectsDir, slug);
const exists = (p) => fs.access(p).then(() => true, () => false);

// ---------- jobs (long-running operations streamed to the UI) ----------
const jobs = new Map();
export function startJob(title, fn) {
  const id = rand(12);
  const job = { id, title, status: 'running', log: '', startedAt: Date.now(), result: null };
  jobs.set(id, job);
  const log = (s) => { job.log += s.endsWith('\n') ? s : s + '\n'; if (job.log.length > 200000) job.log = job.log.slice(-150000); };
  Promise.resolve()
    .then(() => fn(log))
    .then((r) => { job.status = 'done'; job.result = r ?? null; })
    .catch((e) => { job.status = 'failed'; log('ERROR: ' + (e?.message || e)); })
    .finally(() => { job.endedAt = Date.now(); setTimeout(() => jobs.delete(id), 3600_000).unref(); });
  return id;
}
export const getJob = (id) => jobs.get(id);

// ---------- helpers ----------
const compose = (slug, args, opts = {}) =>
  run('docker', ['compose', '-p', cname(slug), ...args], { cwd: projDir(slug), ...opts });

async function readConfig(slug) {
  try { return JSON.parse(await fs.readFile(path.join(projDir(slug), 'app.config.json'), 'utf8')); } catch { return null; }
}

async function containerStates() {
  const r = await run('docker', ['ps', '-a', '--filter', 'label=playground.managed=true', '--format',
    '{{.Label "playground.project"}}|{{.Names}}|{{.State}}|{{.Status}}']);
  const by = {};
  for (const line of r.stdout.split('\n').filter(Boolean)) {
    const [slug, name, state, status] = line.split('|');
    (by[slug] ??= []).push({ name, state, status });
  }
  return by;
}
function summarize(containers = []) {
  if (!containers.length) return 'not-deployed';
  const running = containers.filter((c) => c.state === 'running').length;
  if (running === containers.length) return 'running';
  if (running === 0) return containers.some((c) => c.state === 'exited' && /\(0\)/.test(c.status)) && containers.length > 0 ? 'stopped' : 'stopped';
  return 'partial';
}

export async function listProjects() {
  const states = await containerStates();
  const out = [];
  let entries = [];
  try { entries = await fs.readdir(cfg.projectsDir, { withFileTypes: true }); } catch {}
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const c = await readConfig(e.name);
    if (!c) continue;
    out.push({ ...c, status: summarize(states[e.name]), containers: states[e.name] || [],
      url: `https://${c.domain}`, ideUrl: `${cfg.codeUrl}/?folder=${cfg.codeFolderBase}/${c.slug}` });
  }
  return out.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function getProject(slug) {
  if (!validSlug(slug)) return null;
  const c = await readConfig(slug);
  if (!c) return null;
  const states = await containerStates();
  let envKeys = [];
  try {
    envKeys = (await fs.readFile(path.join(projDir(slug), '.env'), 'utf8')).split('\n').filter((l) => /^[A-Za-z_]/.test(l)).map((l) => l.split('=')[0]);
  } catch {}
  return { ...c, status: summarize(states[slug]), containers: states[slug] || [], envKeys,
    url: `https://${c.domain}`, ideUrl: `${cfg.codeUrl}/?folder=${cfg.codeFolderBase}/${c.slug}` };
}

// ---------- create ----------
export async function createProject(input, log) {
  const tpl = await loadTemplate(String(input.template || ''));
  if (!tpl) throw new Error('Unknown template');
  const name = String(input.name || '').trim();
  const slug = slugify(name);
  if (!validSlug(slug)) throw new Error('Name must contain 3-40 letters/numbers');
  if (['api', 'www', 'code', 'db', 'mysql', 'templates'].includes(slug)) throw new Error(`"${slug}" is reserved`);
  const domain = String(input.domain || `${slug}.${cfg.baseDomain}`).trim().toLowerCase();
  if (!validHost(domain)) throw new Error('Invalid domain');
  if (await exists(projDir(slug))) throw new Error(`Project "${slug}" already exists`);
  const existing = await listProjects();
  if (existing.some((p) => p.domain === domain)) throw new Error(`Domain ${domain} is already used by another project`);
  const addons = (input.addons || []).map(String);
  const protect = !!input.protect;

  const provisioned = {};
  const dir = projDir(slug);
  const cleanup = async () => {
    for (const [k] of Object.entries(provisioned)) await provisioners[k].drop(slug).catch(() => {});
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  };

  try {
    // first pass only to learn which databases are needed (no side effects)
    const probe = await generate(tpl, { name, slug, domain, addons, protect: false, dbs: {} });
    for (const need of probe.needs) {
      if (!provisioners[need]) continue;
      log(`Provisioning ${need} database for ${slug}…`);
      provisioned[need] = await provisioners[need].provision(slug);
    }
    log(`Generating ${tpl.label} project…`);
    const secrets = {};
    const gen = await generate(tpl, { name, slug, domain, addons, protect, dbs: provisioned, secrets });

    await fs.mkdir(dir, { recursive: true });
    for (const [rel, text] of gen.files) {
      const target = path.join(dir, rel);
      if (!target.startsWith(dir + path.sep)) throw new Error('Bad template path ' + rel);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, text);
      if (rel.endsWith('.sh')) await fs.chmod(target, 0o755);
    }
    await fs.writeFile(path.join(dir, 'docker-compose.yml'), toYaml(gen.compose) + '\n');

    if (tpl.scaffold === 'laravel') await scaffoldLaravel(dir, slug, domain, gen, log);

    const envText = Object.entries(gen.env).map(([k, v]) => `${k}=${String(v).replace(/\n/g, '\\n')}`).join('\n') + '\n';
    await fs.writeFile(path.join(dir, '.env'), envText, { mode: 0o600 });
    await fs.writeFile(path.join(dir, '.gitignore'), '.env\nnode_modules\n__pycache__\ntarget\nvendor\n');

    const config = {
      slug, name, template: tpl.id, templateLabel: tpl.label, domain, addons: gen.addons, protect,
      databases: Object.fromEntries(Object.entries(provisioned).map(([k, v]) => [k, { db: v.db, user: v.user }])),
      kind: tpl.kind || 'web', createdAt: new Date().toISOString(),
    };
    await fs.writeFile(path.join(dir, 'app.config.json'), JSON.stringify(config, null, 2) + '\n');
    log(`Project files written to ${dir}`);
    return config;
  } catch (e) {
    log('Create failed, rolling back…');
    await cleanup();
    throw e;
  }
}

async function scaffoldLaravel(dir, slug, domain, gen, log) {
  const appDir = path.join(dir, 'app');
  await fs.mkdir(appDir, { recursive: true });
  log('Scaffolding Laravel with Composer (this takes a minute)…');
  const r = await run('docker', ['run', '--rm', '-v', `${appDir}:/app`, 'composer:2', 'create-project', 'laravel/laravel', '/app',
    '--prefer-dist', '--no-interaction', '--no-progress'], { onData: () => {} });
  if (r.code !== 0) throw new Error('composer create-project failed: ' + (r.stderr || r.stdout).slice(-600));
  if (gen.addons.includes('redis')) {
    const q = await run('docker', ['run', '--rm', '-v', `${appDir}:/app`, '-w', '/app', 'composer:2', 'require', 'predis/predis', '--no-interaction', '--no-progress']);
    if (q.code !== 0) throw new Error('composer require predis failed: ' + (q.stderr || q.stdout).slice(-400));
  }
  const envFile = await fs.readFile(path.join(appDir, '.env'), 'utf8');
  const key = envFile.match(/^APP_KEY=(.+)$/m)?.[1];
  if (!key) throw new Error('Laravel APP_KEY was not generated');
  gen.env.APP_KEY = key;
  gen.env.APP_URL = `https://${domain}`;
  // behind Traefik: trust forwarded proto so URLs are generated as https
  try {
    const f = path.join(appDir, 'bootstrap', 'app.php');
    let t = await fs.readFile(f, 'utf8');
    t = t.replace(/(->withMiddleware\(function \(Middleware \$middleware\)[^{]*\{)/, "$1\n        $middleware->trustProxies(at: '*');");
    await fs.writeFile(f, t);
  } catch {}
}

// ---------- lifecycle ----------
export async function deployProject(slug, log) {
  const c = await readConfig(slug);
  if (!c) throw new Error('Unknown project');
  log(`docker compose up -d --build (${slug})`);
  const r = await compose(slug, ['up', '-d', '--build', '--remove-orphans'], { onData: log });
  if (r.code !== 0) throw new Error('Deploy failed (exit ' + r.code + ')');
  log('Deployed. https://' + c.domain);
}

export async function actProject(slug, action, log) {
  const c = await readConfig(slug);
  if (!c) throw new Error('Unknown project');
  const map = { start: ['start'], stop: ['stop'], restart: ['restart'] };
  if (!map[action]) throw new Error('Unknown action');
  const r = await compose(slug, map[action], { onData: log });
  if (r.code !== 0) throw new Error(`${action} failed (exit ${r.code})`);
}

export async function logsProject(slug, tail = 200) {
  if (!(await readConfig(slug))) return null;
  const n = Math.min(Math.max(parseInt(tail, 10) || 200, 10), 2000);
  const r = await compose(slug, ['logs', '--no-color', '--tail', String(n)]);
  return (r.stdout + r.stderr).slice(-200000);
}

export async function deleteProject(slug, log) {
  const c = await readConfig(slug);
  if (!c) throw new Error('Unknown project');
  log('Stopping and removing containers, volumes and images…');
  await compose(slug, ['down', '-v', '--rmi', 'local', '--remove-orphans'], { onData: log });
  for (const k of Object.keys(c.databases || {})) {
    log(`Dropping ${k} database…`);
    await provisioners[k].drop(slug);
  }
  await fs.rm(projDir(slug), { recursive: true, force: true });
  log('Deleted ' + slug);
}

export { loadCatalog };
