// Serves a site directory the way Cloudflare Pages does: extensionless URLs,
// _headers applied to every response, 404.html with a real 404 status.
//   node serve.js <dir> <port>
// CF_DECODE=<path to email-decode.min.js> also rewrites mailto links the way
// the zone's Email Address Obfuscation does (D-033) and serves Cloudflare's
// decoder, to prove the CSP in _headers does not break it on taxtrail.app.
// Fetch the decoder from https://taxtrail.app/cdn-cgi/scripts/5c5dd728/cloudflare-static/email-decode.min.js
const http = require('http'), fs = require('fs'), path = require('path');
const [root, port] = process.argv.slice(2);
const decodeJs = process.env.CF_DECODE;
const headers = {};
const hf = path.join(root, '_headers');
for (const line of (fs.existsSync(hf) ? fs.readFileSync(hf, 'utf8') : '').split('\n')) {
  const m = line.match(/^\s+([A-Za-z-]+):\s*(.+)$/); if (m) headers[m[1]] = m[2];
}
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.js': 'application/javascript' };
function obfuscate(html) {
  const key = 0x5a;
  const enc = (s) => key.toString(16).padStart(2, '0') + [...s].map((c) => (c.charCodeAt(0) ^ key).toString(16).padStart(2, '0')).join('');
  html = html.replace(/href="mailto:([^"]+)"/g, (_, t) => `href="/cdn-cgi/l/email-protection#${enc(t.replace(/&amp;/g, '&'))}"`);
  return html.replace('</body>', '<script data-cfasync="false" src="/cdn-cgi/scripts/5c5dd728/cloudflare-static/email-decode.min.js"></script></body>');
}
http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
  let file = null, status = 200;
  if (decodeJs && u.startsWith('/cdn-cgi/scripts/')) file = decodeJs;
  else {
    const cands = u.endsWith('/') ? [u + 'index.html'] : [u, u + '.html'];
    for (const c of cands) { const f = path.join(root, c); if (f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isFile()) { file = f; break; } }
    if (!file) { file = path.join(root, '404.html'); status = 404; }
  }
  let body = fs.readFileSync(file);
  const type = types[path.extname(file)] || 'application/octet-stream';
  if (decodeJs && type.startsWith('text/html')) body = Buffer.from(obfuscate(body.toString()));
  res.writeHead(status, { 'Content-Type': type, ...headers });
  res.end(body);
}).listen(Number(port), '127.0.0.1', () => console.log('serving', root, 'on', port));
