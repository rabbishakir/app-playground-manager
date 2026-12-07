// Generates every template with (a) no add-ons, (b) each add-on alone, (c) all compatible add-ons,
// and checks for leftover tokens, valid JSON, and writes the output for further validation.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { loadCatalog, loadTemplate, generate, leftoverTokens } from '../lib/engine.mjs';
import { toYaml } from '../lib/util.mjs';
import { cfg } from '../lib/config.mjs';

process.env.PROTECT_USERS = process.env.PROTECT_USERS || 'admin:$apr1$x$y';
cfg.protectUsers = 'admin:$apr1$abc$def';
const fakeDbs = {
  postgres: { host: 'platform-data-postgres-1', port: 5432, db: 'p_demo', user: 'p_demo', password: 'pgpass123' },
  mysql: { host: 'mysql-data-mysql-1', port: 3306, db: 'p_demo', user: 'p_demo', password: 'mysqlpass123' },
};
const out = process.argv[2] || path.join(os.tmpdir(), 'tm-out');
await fs.rm(out, { recursive: true, force: true });
let failures = 0, count = 0;

for (const t of await loadCatalog()) {
  const tpl = await loadTemplate(t.id);
  const ids = t.addons.map((a) => a.id);
  const combos = [[], ...ids.map((i) => [i])];
  const seenGroups = new Set(); const all = [];
  for (const a of t.addons) { if (a.group) { if (seenGroups.has(a.group)) continue; seenGroups.add(a.group); } all.push(a.id); }
  combos.push(all);
  for (const addons of combos) {
    count++;
    const label = `${t.id}[${addons.join('+') || 'base'}]`;
    try {
      const g = await generate(tpl, { name: 'Demo App', slug: 'demo', domain: 'demo.example.com', addons, protect: addons.length === all.length && all.length > 0, dbs: fakeDbs });
      const bad = leftoverTokens(g.files);
      if (bad.length) throw new Error('leftover tokens: ' + bad.join(' | '));
      for (const [p, text] of g.files) if (p.endsWith('package.json') || p.endsWith('.json')) JSON.parse(text);
      // docker-compose.yml gets committed to GitHub, so passwords must stay in .env
      const yml = toYaml(g.compose);
      if (yml.includes('$apr1')) throw new Error('login hash in docker-compose.yml');
      for (const [k, v] of Object.entries(g.env)) {
        if (/SECRET|PASSWORD/.test(k) && String(v).length >= 12 && yml.includes(String(v))) throw new Error(`${k} is in docker-compose.yml`);
      }
      for (const m of yml.matchAll(/(?<!\$)\$\{(\w+)\}/g)) if (!(m[1] in g.env)) throw new Error(`\${${m[1]}} has no value in .env`);
      if (/[0-9a-f]{32}/.test(yml)) throw new Error('generated password in docker-compose.yml');
      const dir = path.join(out, label.replace(/[^a-z0-9+\[\]-]/gi, '_'));
      for (const [p, text] of g.files) { await fs.mkdir(path.dirname(path.join(dir, p)), { recursive: true }); await fs.writeFile(path.join(dir, p), text); }
      await fs.writeFile(path.join(dir, 'docker-compose.yml'), toYaml(g.compose) + '\n');
      await fs.writeFile(path.join(dir, '.env'), Object.entries(g.env).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');
    } catch (e) { failures++; console.error('FAIL', label, '-', e.message); }
  }
}
console.log(`${count} combinations, ${failures} failures. Output: ${out}`);
process.exit(failures ? 1 : 0);
