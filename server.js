const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = __dirname;
const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT) || 27419;

const PUBLIC_FILES = new Set([
  '/index.html',
  '/styles.css',
  '/data.js',
  '/app.js',
  '/sim.js',
]);
const PUBLIC_PREFIXES = ['/assets/', '/vendor/'];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
};

const COMPRESSIBLE = new Set(['.html', '.css', '.js', '.svg', '.json']);

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

function resolvePublicPath(urlPath) {
  let clean;
  try {
    clean = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  } catch {
    return null;
  }
  const normalized = clean === '/' ? '/index.html' : path.posix.normalize(clean);
  const allowed = PUBLIC_FILES.has(normalized) || PUBLIC_PREFIXES.some((p) => normalized.startsWith(p));
  if (!allowed) return null;

  const fullPath = path.resolve(ROOT, '.' + normalized);
  if (fullPath !== ROOT && !fullPath.startsWith(ROOT + path.sep)) return null;
  return { normalized, fullPath };
}

const server = http.createServer((req, res) => {
  const method = req.method || 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD', ...SECURITY_HEADERS });
    res.end('Method Not Allowed');
    return;
  }

  const rawUrl = req.url || '/';
  const pathname = rawUrl.split('?')[0];

  if (pathname === '/healthz') {
    const body = JSON.stringify({ status: 'ok', service: 'teras' });
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...SECURITY_HEADERS,
    });
    res.end(method === 'HEAD' ? undefined : body);
    return;
  }

  const target = resolvePublicPath(rawUrl);
  if (!target) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS });
    res.end(method === 'HEAD' ? undefined : 'Not Found');
    return;
  }

  fs.stat(target.fullPath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS });
      res.end(method === 'HEAD' ? undefined : 'Not Found');
      return;
    }

    const ext = path.extname(target.fullPath).toLowerCase();
    const etag = `"${stat.size}-${Math.trunc(stat.mtimeMs)}"`;
    const isVendorOrAsset = target.normalized.startsWith('/assets/') || target.normalized.startsWith('/vendor/');
    const cacheControl = isVendorOrAsset ? 'public, max-age=604800' : 'public, no-cache';

    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': cacheControl,
      ETag: etag,
      ...SECURITY_HEADERS,
    };

    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, headers);
      res.end();
      return;
    }

    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    const useGzip = COMPRESSIBLE.has(ext) && /\bgzip\b/i.test(acceptEncoding);

    if (method === 'HEAD') {
      if (useGzip) headers['Content-Encoding'] = 'gzip';
      headers.Vary = 'Accept-Encoding';
      res.writeHead(200, headers);
      res.end();
      return;
    }

    const stream = fs.createReadStream(target.fullPath);
    stream.on('error', () => {
      if (!res.headersSent) res.writeHead(500, SECURITY_HEADERS);
      res.end();
    });

    if (useGzip) {
      headers['Content-Encoding'] = 'gzip';
      headers.Vary = 'Accept-Encoding';
      res.writeHead(200, headers);
      stream.pipe(zlib.createGzip()).pipe(res);
    } else {
      headers['Content-Length'] = stat.size;
      res.writeHead(200, headers);
      stream.pipe(res);
    }
  });
});

server.listen(PORT, HOST, () => {
  console.log(`TERAS listening on http://${HOST}:${PORT}`);
});

const shutdown = () => {
  server.close(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
