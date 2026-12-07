// Template engine: turns a template + add-ons + options into a file map and a docker-compose definition.
import fs from 'node:fs/promises';
import path from 'node:path';
import { cfg } from './config.mjs';
import { rand } from './util.mjs';

const INJECT_KEYS = ['IMPORTS', 'USES', 'MVN_DEPS', 'PIP', 'HEAD', 'BODY_END', 'PHP_PACKAGES', 'EXTRA', 'TSTYPES'];
const readJson = async (p) => JSON.parse(await fs.readFile(p, 'utf8'));
const exists = (p) => fs.access(p).then(() => true, () => false);

async function walk(dir, base = dir) {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(full, base)));
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

export async function loadTemplate(id) {
  if (!/^[a-z0-9-]+$/.test(id)) return null;
  const dir = path.join(cfg.templatesDir, id);
  if (!(await exists(path.join(dir, 'template.json')))) return null;
  const tpl = await readJson(path.join(dir, 'template.json'));
  tpl.id = id;
  tpl.dir = dir;
  return tpl;
}

// Where an add-on lives: the template's own addons/ dir first, then its addonDirs.
async function findAddon(tpl, id) {
  const dirs = [{ dir: `${tpl.id}/addons`, root: '' }, ...(tpl.addonDirs || [])];
  for (const d of dirs) {
    const p = path.join(cfg.templatesDir, d.dir, id);
    if (await exists(path.join(p, 'addon.json'))) {
      const meta = await readJson(path.join(p, 'addon.json'));
      return { id, dir: p, root: d.root || '', meta };
    }
  }
  return null;
}

export async function loadCatalog() {
  const entries = await fs.readdir(cfg.templatesDir, { withFileTypes: true });
  const out = [];
  for (const e of entries) {
    if (!e.isDirectory() || e.name.startsWith('_')) continue;
    const tpl = await loadTemplate(e.name);
    if (!tpl) continue;
    const addons = [];
    for (const id of tpl.addons || []) {
      const a = await findAddon(tpl, id);
      if (a) addons.push({ id, label: a.meta.label, description: a.meta.description || '', group: a.meta.group || null });
    }
    out.push({
      id: tpl.id, label: tpl.label, description: tpl.description, runtime: tpl.runtime,
      category: tpl.category, kind: tpl.kind || 'web', order: tpl.order ?? 100,
      defaultAddons: tpl.defaultAddons || [], needs: tpl.needs || [], addons,
    });
  }
  return out.sort((a, b) => a.order - b.order);
}

function render(text, vars, secrets) {
  return text.replace(/@@([A-Za-z0-9_:]+)@@/g, (m, key) => {
    if (key.startsWith('SECRET:')) {
      const n = key.slice(7);
      secrets[n] ??= rand(32);
      return secrets[n];
    }
    return key in vars ? String(vars[key]) : m;
  });
}
const renderDeep = (v, vars, secrets) =>
  typeof v === 'string' ? render(v, vars, secrets)
    : Array.isArray(v) ? v.map((x) => renderDeep(x, vars, secrets))
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, renderDeep(x, vars, secrets)]))
    : v;

async function readTree(dir, prefix, into) {
  if (!(await exists(dir))) return;
  for (const rel of await walk(dir)) {
    if (rel === 'addon.json') continue;
    into.set(path.posix.join(prefix, rel), await fs.readFile(path.join(dir, rel), 'utf8'));
  }
}

async function collectBase(tpl, into) {
  for (const inc of tpl.include || []) {
    const sub = await loadTemplate(inc.template);
    if (!sub) throw new Error(`Template ${tpl.id} includes unknown template ${inc.template}`);
    await readTree(path.join(sub.dir, 'base'), inc.to || '', into);
  }
  await readTree(path.join(tpl.dir, 'base'), '', into);
}

const mergeObj = (a = {}, b = {}) => ({ ...a, ...b });

export function dbVars(dbs) {
  const v = {};
  if (dbs.postgres) {
    const d = dbs.postgres;
    Object.assign(v, {
      PG_HOST: d.host, PG_PORT: d.port, PG_DB: d.db, PG_USER: d.user, PG_PASSWORD: d.password,
      PG_URL: `postgresql://${d.user}:${d.password}@${d.host}:${d.port}/${d.db}`,
      PG_JDBC: `jdbc:postgresql://${d.host}:${d.port}/${d.db}`,
    });
  }
  if (dbs.mysql) {
    const d = dbs.mysql;
    Object.assign(v, {
      MYSQL_HOST: d.host, MYSQL_PORT: d.port, MYSQL_DB: d.db, MYSQL_USER: d.user, MYSQL_PASSWORD: d.password,
      MYSQL_URL: `mysql://${d.user}:${d.password}@${d.host}:${d.port}/${d.db}`,
      MYSQL_JDBC: `jdbc:mysql://${d.host}:${d.port}/${d.db}`,
    });
  }
  return v;
}

/**
 * opts: { name, slug, domain, addons[], protect, dbs, secrets? }
 * returns { files: Map, compose, env, needs, meta }
 */
export async function generate(tpl, opts) {
  const { name, slug, domain, protect = false, dbs = {} } = opts;
  const forced = tpl.forceAddons || [];
  const addonIds = [...new Set([...forced, ...(opts.addons || [])])];
  const allowed = new Set([...(tpl.addons || []), ...forced]);
  const addons = [];
  const groups = new Map();
  for (const id of addonIds) {
    if (!allowed.has(id)) throw new Error(`Add-on "${id}" is not available for ${tpl.label}`);
    const a = await findAddon(tpl, id);
    if (!a) throw new Error(`Add-on "${id}" is missing from the template files`);
    if (a.meta.group) {
      if (groups.has(a.meta.group)) throw new Error(`Choose only one ${a.meta.group} add-on (${groups.get(a.meta.group)} and ${id})`);
      groups.set(a.meta.group, id);
    }
    addons.push(a);
  }

  const secrets = opts.secrets || {};
  const inject = Object.fromEntries(INJECT_KEYS.map((k) => [k, []]));
  for (const a of addons) for (const [k, list] of Object.entries(a.meta.inject || {})) (inject[k] ??= []).push(...list);

  const vars = {
    APP_NAME: name, SLUG: slug, DOMAIN: domain, TEMPLATE: tpl.id, PORT: tpl.appPort ?? tpl.route?.port ?? 3000,
    BASE_DOMAIN: cfg.baseDomain, ...dbVars(dbs),
    ...Object.fromEntries(Object.entries(inject).map(([k, v]) => [k, v.join('\n')])),
  };

  // 1. file tree: included templates, own base, then add-on overlays
  const raw = new Map();
  await collectBase(tpl, raw);
  for (const a of addons) await readTree(a.dir, a.root, raw);

  // 2. package.json / extra merges
  for (const a of addons) {
    const m = a.meta;
    if (m.npm || m.npmDev || m.scripts) {
      const file = path.posix.join(a.root, 'package.json');
      if (!raw.has(file)) throw new Error(`Add-on ${a.id} expects ${file}`);
      const pkg = JSON.parse(raw.get(file));
      if (m.npm) pkg.dependencies = mergeObj(pkg.dependencies, m.npm);
      if (m.npmDev) pkg.devDependencies = mergeObj(pkg.devDependencies, m.npmDev);
      if (m.scripts) pkg.scripts = mergeObj(pkg.scripts, m.scripts);
      raw.set(file, JSON.stringify(pkg, null, 2) + '\n');
    }
  }

  // 3. render
  const files = new Map();
  for (const [p, text] of raw) files.set(render(p, vars, secrets), render(text, vars, secrets));

  // 4. env
  const envMap = {};
  const addEnv = (e) => { for (const [k, v] of Object.entries(renderDeep(e || {}, vars, secrets))) envMap[k] = v; };
  addEnv({ APP_NAME: name, PORT: String(tpl.appPort ?? tpl.route?.port ?? 3000), ...(tpl.env || {}) });
  for (const a of addons) addEnv(a.meta.env);

  // 5. compose
  const built = buildCompose(tpl, addons, { slug, domain, protect, vars, secrets, dbs });

  // 6. docker-compose.yml gets committed to git, so passwords live in .env and compose reads them from there
  let json = JSON.stringify(built);
  for (const [n, value] of Object.entries(secrets)) {
    if (!json.includes(value)) continue;
    const key = 'SECRET_' + n.toUpperCase();
    json = json.replaceAll(value, () => '${' + key + '}');
    envMap[key] = value;
  }
  const compose = JSON.parse(json);
  if (protect) {
    compose.services[(tpl.route || { service: 'app' }).service].labels[`traefik.http.middlewares.${slug}-auth.basicauth.users`] = '${PLAYGROUND_AUTH}';
    envMap.PLAYGROUND_AUTH = `'${cfg.protectUsers}'`; // single quotes keep the $ signs literal
  }

  const needs = [...new Set([...(tpl.needs || []), ...addons.flatMap((a) => a.meta.needs || [])])];
  return { files, compose, env: envMap, needs, addons: addons.map((a) => a.id) };
}

function buildCompose(tpl, addons, { slug, domain, protect, vars, secrets, dbs }) {
  const services = renderDeep(structuredClone(tpl.services || { app: { build: '.' } }), vars, secrets);
  const volumes = { ...(tpl.volumes || {}) };
  const route = tpl.route || { service: 'app', port: 3000 };
  const dbServices = tpl.dbServices || [route.service];
  const envServices = tpl.envServices || dbServices;
  const nets = new Set(['default']);
  if (route) nets.add('proxy');
  if (dbs.postgres) nets.add('platform_db');
  if (dbs.mysql) nets.add('mysql_private');

  for (const a of addons) {
    const c = renderDeep(a.meta.compose || {}, vars, secrets);
    for (const [k, v] of Object.entries(c.services || {})) services[k] = v;
    Object.assign(volumes, c.volumes || {});
    for (const [svc, extra] of Object.entries(c.merge || {})) {
      const s = services[svc];
      if (!s) continue;
      for (const [k, v] of Object.entries(extra)) s[k] = Array.isArray(v) ? [...(s[k] || []), ...v] : { ...(s[k] || {}), ...v };
    }
  }

  const baseLabels = { 'playground.managed': 'true', 'playground.project': slug };
  for (const [svcName, s] of Object.entries(services)) {
    s.restart ??= 'unless-stopped';
    const own = Array.isArray(s.labels) ? Object.fromEntries(s.labels.map((l) => l.split(/=(.*)/s).slice(0, 2))) : s.labels || {};
    s.labels = { ...baseLabels, ...own };
    const isMain = dbServices.includes(svcName);
    const list = isMain ? ['default'] : ['default'];
    if (isMain) {
      if (dbs.postgres) list.push('platform_db');
      if (dbs.mysql) list.push('mysql_private');
    }
    if (svcName === route.service) list.push('proxy');
    s.networks = [...new Set([...(s.networks || []), ...list])];
    if (envServices.includes(svcName)) s.env_file = ['.env'];
  }

  const r = services[route.service];
  const L = r.labels;
  L['traefik.enable'] = 'true';
  L['traefik.docker.network'] = cfg.proxyNetwork;
  L[`traefik.http.routers.${slug}.rule`] = `Host(\`${domain}\`)`;
  L[`traefik.http.routers.${slug}.entrypoints`] = 'websecure';
  L[`traefik.http.routers.${slug}.tls.certresolver`] = cfg.certResolver;
  L[`traefik.http.services.${slug}.loadbalancer.server.port`] = String(route.port);
  if (protect) {
    if (!cfg.protectUsers) throw new Error('Login protection is not configured on this manager (PROTECT_USERS)');
    L[`traefik.http.routers.${slug}.middlewares`] = `${slug}-auth`;
    L[`traefik.http.middlewares.${slug}-auth.basicauth.users`] = ''; // set from .env by generate()
  }

  const networks = {};
  networks.default = {};
  networks.proxy = { external: true, name: cfg.proxyNetwork };
  if (dbs.postgres) networks.platform_db = { external: true, name: cfg.pg.network };
  if (dbs.mysql) networks.mysql_private = { external: true, name: cfg.mysql.network };
  // only declare networks that are actually used
  const used = new Set(Object.values(services).flatMap((s) => s.networks));
  for (const k of Object.keys(networks)) if (!used.has(k)) delete networks[k];
  delete networks.default;

  const out = { services };
  if (Object.keys(volumes).length) out.volumes = volumes;
  if (Object.keys(networks).length) out.networks = networks;
  return out;
}

export function leftoverTokens(files) {
  const bad = [];
  for (const [p, t] of files) {
    const m = t.match(/@@[A-Za-z0-9_:]+@@/g);
    if (m) bad.push(`${p}: ${[...new Set(m)].join(', ')}`);
  }
  return bad;
}
