import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { cfg } from './lib/config.mjs';
import { loadCatalog } from './lib/engine.mjs';
import * as P from './lib/projects.mjs';
import { validSlug } from './lib/util.mjs';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const send = (res, status, data) => {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(data));
};
const body = (req) => new Promise((ok) => {
  let b = '';
  req.on('data', (x) => { b += x; if (b.length > 100000) req.destroy(); });
  req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch { ok(null); } });
});

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;

    if (p.startsWith('/api/')) {
      // CSRF guard for anything that changes state
      if (req.method !== 'GET') {
        const origin = req.headers.origin;
        if (origin && new URL(origin).host !== req.headers.host) return send(res, 403, { error: 'Cross-origin request blocked' });
        if (req.headers['x-requested-with'] !== 'playground') return send(res, 403, { error: 'Missing X-Requested-With header' });
      }
      if (p === '/api/health') return send(res, 200, { status: 'ok' });
      if (p === '/api/catalog' && req.method === 'GET') return send(res, 200, { baseDomain: cfg.baseDomain, protectAvailable: !!cfg.protectUsers, templates: await loadCatalog() });
      if (p === '/api/projects' && req.method === 'GET') return send(res, 200, await P.listProjects());
      if (p === '/api/projects' && req.method === 'POST') {
        const b = await body(req);
        if (!b) return send(res, 400, { error: 'Invalid JSON' });
        const deploy = b.deploy !== false;
        const jobId = P.startJob(`Create ${b.name}`, async (log) => {
          const cfgOut = await P.createProject(b, log);
          if (deploy) await P.deployProject(cfgOut.slug, log);
          return cfgOut;
        });
        return send(res, 202, { jobId });
      }
      let m = p.match(/^\/api\/jobs\/([a-f0-9]+)$/);
      if (m && req.method === 'GET') {
        const j = P.getJob(m[1]);
        return j ? send(res, 200, j) : send(res, 404, { error: 'Unknown job' });
      }
      m = p.match(/^\/api\/projects\/([a-z0-9-]+)(?:\/(deploy|start|stop|restart|logs))?$/);
      if (m) {
        const [, slug, action] = m;
        if (!validSlug(slug)) return send(res, 400, { error: 'Bad project name' });
        if (!action && req.method === 'GET') {
          const proj = await P.getProject(slug);
          return proj ? send(res, 200, proj) : send(res, 404, { error: 'Unknown project' });
        }
        if (action === 'logs' && req.method === 'GET') {
          const t = await P.logsProject(slug, url.searchParams.get('tail'));
          return t === null ? send(res, 404, { error: 'Unknown project' }) : send(res, 200, { logs: t });
        }
        if (action === 'deploy' && req.method === 'POST') return send(res, 202, { jobId: P.startJob(`Deploy ${slug}`, (log) => P.deployProject(slug, log)) });
        if (['start', 'stop', 'restart'].includes(action) && req.method === 'POST') return send(res, 202, { jobId: P.startJob(`${action} ${slug}`, (log) => P.actProject(slug, action, log)) });
        if (!action && req.method === 'DELETE') {
          if (url.searchParams.get('confirm') !== slug) return send(res, 400, { error: 'Type the project name to confirm deletion' });
          return send(res, 202, { jobId: P.startJob(`Delete ${slug}`, (log) => P.deleteProject(slug, log)) });
        }
      }
      return send(res, 404, { error: 'Not found' });
    }

    // static UI
    const file = p === '/' ? 'index.html' : p.slice(1);
    const full = path.join(cfg.publicDir, file);
    if (!full.startsWith(cfg.publicDir + path.sep)) { res.writeHead(403); return res.end(); }
    try {
      const data = await fs.readFile(full);
      res.writeHead(200, { 'content-type': MIME[path.extname(full)] || 'application/octet-stream', 'cache-control': 'no-cache' });
      res.end(data);
    } catch { res.writeHead(404); res.end('Not found'); }
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'Internal error: ' + e.message });
  }
});
server.listen(cfg.port, '0.0.0.0', () => console.log(`App Template Manager listening on ${cfg.port}`));
