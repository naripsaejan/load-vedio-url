const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { pipeline } = require('node:stream/promises');
const execFile = require('node:util').promisify(require('node:child_process').execFile);
const platform = require('./platform');
const { executable, localDirectory, windows } = require('./tools');
const parsers = {
  facebook: require('./downloaders/facebook'),
  instagram: require('./downloaders/instagram'),
  youtube: require('./downloaders/youtube'),
  tiktok: require('./downloaders/tiktok')
};

const files = new Map([
  ['/', 'text/html'], ['/index.html', 'text/html'], ['/styles.css', 'text/css'],
  ['/platform.js', 'text/javascript'], ['/app.js', 'text/javascript']
]);
const host = '127.0.0.1:3080';
const limit = 200 * 1024 * 1024;
let active;

function videoURL(input) {
  let url;
  try { url = new URL(input); } catch { return null; }
  if (!/^https?:$/.test(url.protocol) || url.port || url.username || url.password) return null;
  url.protocol = 'https:';
  return parsers[platform(url)]?.(url) || null;
}

function run(url, args, signal) {
  return execFile(executable('yt-dlp'), [
    '--ignore-config', '--no-plugin-dirs', '--no-cache-dir', '--no-warnings',
    '--js-runtimes', windows ? 'deno:' + executable('deno') : 'deno',
    ...(windows ? ['--ffmpeg-location', localDirectory()] : []), '--encoding', 'utf-8',
    '--no-playlist', '--playlist-items', '1', '--socket-timeout', '15',
    '--retries', '1', '--match-filter', '!is_live', ...args, '--', url
  ], { windowsHide: true, timeout: 180000, signal, maxBuffer: 16 * 1024 * 1024 });
}

function describe(raw) {
  const info = raw.entries ? raw.entries.find(Boolean) : raw;
  if (!info || info.is_live) throw new Error('No video');
  const heights = (info.formats || [])
    .filter(f => f.ext === 'mp4' && f.vcodec !== 'none' && Number.isInteger(f.height) && f.height > 0)
    .map(f => f.height);
  return {
    title: String(info.title || 'วิดีโอ').slice(0, 180),
    thumbnail: /^https:\/\//.test(info.thumbnail) ? info.thumbnail : '',
    heights: [...new Set(heights)].sort((a,b) => b - a)
  };
}

async function download(job, res, signal) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'clip-'));
  try {
    const output = path.join(dir, 'clip.mp4');
    const filter = '[ext=mp4]' + (job.height ? '[height=' + job.height + ']' : '');
    const task = run(job.url, [
      '--max-filesize', String(limit), '--newline', '--progress', '--no-simulate',
      '--progress-template', 'download:PROGRESS %(progress._percent_str)s',
      '-f', 'bv' + filter + '+ba[ext=m4a]/b' + filter + '/bv' + filter,
      '--merge-output-format', 'mp4', '-o', output
    ], signal);
    const lines = require('node:readline').createInterface({input: task.child.stdout});
    lines.on('line', line => {
      const match = line.match(/^PROGRESS\s+([\d.]+)%/);
      if (match) job.percent = Math.min(100, Math.round(Number(match[1])));
      if (line.includes('[Merger]')) job.merging = true;
    });
    await task;
    const size = (await fs.stat(output)).size;
    if (!size || size > limit) return res.writeHead(413).end();
    const file = await fs.open(output);
    res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': size });
    await pipeline(file.createReadStream(), res);
  } finally {
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

function json(res, data) {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(data));
}

async function handle(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  if (req.headers.host !== host) return res.writeHead(403).end();
  if (req.method === 'GET' && files.has(req.url)) {
    const data = await fs.readFile(path.join(__dirname, req.url === '/' ? 'index.html' : req.url));
    return res.writeHead(200, { 'Content-Type': files.get(req.url) + '; charset=utf-8' }).end(data);
  }
  if (req.method === 'GET' && active && req.url === '/progress/' + active.id) {
    return json(res, {percent: active.percent, merging: active.merging});
  }
  if (req.method !== 'POST' || !['/info','/video'].includes(req.url)) return res.writeHead(404).end();
  if (req.headers.origin !== 'http://' + host || req.headers['content-type'] !== 'application/json') {
    return res.writeHead(403).end();
  }
  let body = '';
  for await (const chunk of req.setEncoding('utf8')) {
    body += chunk;
    if (body.length > 8192) return res.writeHead(400).end();
  }
  let input;
  try { input = JSON.parse(body); } catch { return res.writeHead(400).end(); }
  const url = videoURL(input?.url);
  const height = input?.height ?? 0;
  if (!url || !Number.isInteger(height) || height < 0 || height > 16384 ||
      !/^[a-f0-9-]{36}$/.test(input.id)) return res.writeHead(400).end();
  if (active) return res.writeHead(429).end();
  const controller = new AbortController();
  res.once('close', () => controller.abort());
  active = {url, height, id: input.id};
  try {
    if (req.url === '/info') {
      const {stdout} = await run(url, ['-J', '--skip-download'], controller.signal);
      return json(res, describe(JSON.parse(stdout)));
    }
    await download(active, res, controller.signal);
  } finally { active = null; }
}

if (require.main === module) {
  http.createServer((req, res) => handle(req, res).catch(error => {
    if (res.destroyed || res.writableEnded) return;
    if (res.headersSent) return res.destroy();
    res.writeHead(error.code === 'ENOENT' && error.syscall?.startsWith('spawn') ? 503 : 502).end();
  })).listen(3080, '127.0.0.1', () => console.log('http://' + host));
}
module.exports = { videoURL, handle, describe };
