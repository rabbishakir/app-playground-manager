import { spawn } from 'node:child_process';
import crypto from 'node:crypto';

export const rand = (n = 24) => crypto.randomBytes(Math.ceil(n / 2)).toString('hex').slice(0, n);

export function run(cmd, args, { cwd, input, env, onData, timeout = 0 } = {}) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env } });
    let stdout = '';
    let stderr = '';
    const timer = timeout ? setTimeout(() => p.kill('SIGKILL'), timeout) : null;
    p.stdout.on('data', (d) => { stdout += d; onData?.(d.toString()); });
    p.stderr.on('data', (d) => { stderr += d; onData?.(d.toString()); });
    p.on('error', (e) => resolve({ code: 127, stdout, stderr: stderr + e.message }));
    p.on('close', (code) => { if (timer) clearTimeout(timer); resolve({ code, stdout, stderr }); });
    p.stdin.on('error', () => {});
    p.stdin.end(input ?? '');
  });
}

export const slugify = (s) =>
  String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/g, '');
export const validSlug = (s) => /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(s);
export const validHost = (h) =>
  /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(h);

// Minimal YAML writer, enough for docker-compose files (strings are JSON-quoted, which is valid YAML).
const scalar = (v) => (v === null || v === undefined ? 'null' : typeof v === 'string' ? JSON.stringify(v) : String(v));
export function toYaml(v, ind = 0) {
  const pad = ' '.repeat(ind);
  if (Array.isArray(v)) {
    if (!v.length) return pad + '[]';
    return v
      .map((x) => {
        if (x && typeof x === 'object') return pad + '- ' + toYaml(x, ind + 2).slice(ind + 2);
        return pad + '- ' + scalar(x);
      })
      .join('\n');
  }
  if (v && typeof v === 'object') {
    const keys = Object.keys(v);
    if (!keys.length) return pad + '{}';
    return keys
      .map((k) => {
        const x = v[k];
        const key = /^[A-Za-z0-9_.-]+$/.test(k) ? k : JSON.stringify(k);
        if (x && typeof x === 'object' && (Array.isArray(x) ? x.length : Object.keys(x).length)) {
          return `${pad}${key}:\n${toYaml(x, ind + 2)}`;
        }
        if (x && typeof x === 'object') return `${pad}${key}: ${Array.isArray(x) ? '[]' : '{}'}`;
        return `${pad}${key}: ${scalar(x)}`;
      })
      .join('\n');
  }
  return pad + scalar(v);
}
