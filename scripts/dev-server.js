/**
 * Local development server: serves the game AND runs the /api functions.
 *
 *   npm run dev            -> http://localhost:3000
 *   PORT=4000 npm run dev  -> another port
 *
 * Why not just `vercel dev`? That needs a Vercel login. This server needs
 * nothing: with no Supabase variables it uses an in-memory database, so you
 * can play and test right after unzipping. Put SUPABASE_URL and
 * SUPABASE_SECRET_KEY in a .env file to test against your real database.
 *
 * It also applies the headers from vercel.json, so local testing catches
 * problems (like a blocked script) that would otherwise appear only online.
 */
import http from 'node:http';
import { readFileSync, existsSync, statSync, createReadStream } from 'node:fs';
import { join, normalize, extname, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
loadDotEnv(join(root, '.env'));

const PORT = Number(process.env.PORT) || 3000;
const vercelHeaders = loadVercelHeaders(join(root, 'vercel.json'));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.sql': 'text/plain; charset=utf-8',
  '.map': 'application/json'
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  applyHeaders(url.pathname, res);

  if (url.pathname.startsWith('/api/')) return runFunction(url.pathname, req, res);
  return serveStatic(url.pathname, res);
});

server.listen(PORT, () => {
  const mode = process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY ? 'Supabase' : 'in-memory (no database needed)';
  console.log(`EcoSort dev server: http://localhost:${PORT}`);
  console.log(`API data: ${mode}`);
});

async function runFunction(pathname, req, res) {
  const name = pathname.slice('/api/'.length).replace(/\/$/, '');
  // Only simple names like "items"; "_lib" helpers are not routes (same as Vercel).
  if (!/^[a-z][a-z0-9-]*$/.test(name) || !existsSync(join(root, 'api', `${name}.js`))) {
    return sendPlain(res, 404, 'Not found');
  }
  try {
    const mod = await import(pathToFileURL(join(root, 'api', `${name}.js`)).href);
    await mod.default(req, res);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) sendPlain(res, 500, 'Function crashed');
  }
}

function serveStatic(pathname, res) {
  let path = decodeURIComponent(pathname);
  if (path.endsWith('/')) path += 'index.html';
  const file = normalize(join(root, path));
  const relative = file.slice(root.length);
  // Block "../" tricks, hidden files such as .env, and node_modules.
  if (!file.startsWith(root) || relative.split(sep).some((part) => part.startsWith('.'))
      || relative.split(sep)[0] === 'node_modules' || relative.startsWith(`node_modules${sep}`)) {
    return sendPlain(res, 404, 'Not found');
  }
  if (!existsSync(file) || !statSync(file).isFile()) return sendPlain(res, 404, 'Not found');
  res.statusCode = 200;
  res.setHeader('Content-Type', MIME[extname(file).toLowerCase()] || 'application/octet-stream');
  createReadStream(file).pipe(res);
}

function sendPlain(res, status, text) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end(text);
}

/** Tiny .env reader (KEY=value lines) so we need no extra package. */
function loadDotEnv(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match || line.trim().startsWith('#')) continue;
    const value = match[2].replace(/^(['"])(.*)\1$/, '$2');
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
}

/** Turns vercel.json header rules ("/assets/(.*)") into regex matchers. */
function loadVercelHeaders(path) {
  if (!existsSync(path)) return [];
  const config = JSON.parse(readFileSync(path, 'utf8'));
  const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return (config.headers || []).map((rule) => ({
    // Only the "(.*)" wildcard is used in our vercel.json, so that is all we support.
    pattern: new RegExp(`^${rule.source.split('(.*)').map(escape).join('.*')}$`),
    headers: rule.headers
  }));
}

function applyHeaders(pathname, res) {
  for (const rule of vercelHeaders) {
    if (rule.pattern.test(pathname)) {
      for (const { key, value } of rule.headers) res.setHeader(key, value);
    }
  }
}
