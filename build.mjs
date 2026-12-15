// Builds the playable into ONE self-contained file, dist/index.html, with
// the JS, CSS, SVGs and the DM Sans font all inlined, so it makes no network
// requests (ad networks require this).
//
//   node build.mjs           build once
//   node build.mjs --serve   rebuild on change, serve with live reload on the LAN

import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, watch } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, deflateRawSync } from 'node:zlib';

const root = dirname(fileURLToPath(import.meta.url));
const src = (p) => join(root, 'src', p);
const serve = process.argv.includes('--serve');
const PORT = Number(process.env.PORT) || 5173;
// Dev output stays out of dist/, so dist/index.html is always the shippable build.
const OUT = process.env.OUT_DIR || join(root, serve ? '.dev' : 'dist');

const fontPath = join(root, 'node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2');
const fontDataUrl = `data:font/woff2;base64,${readFileSync(fontPath).toString('base64')}`;

// Live reload for dev only: esbuild's serve emits a 'change' event per rebuild.
const LIVE_RELOAD = `<script>new EventSource('/esbuild').addEventListener('change',()=>location.reload())</script>`;

async function assemble(js) {
  const css = readFileSync(src('styles.css'), 'utf8').replace('__DM_SANS__', fontDataUrl);
  const { code: minCss } = await esbuild.transform(css, { loader: 'css', minify: true, target: ['safari13', 'chrome70'] });
  const html = readFileSync(src('index.html'), 'utf8')
    .replace('<!--STYLES-->', () => `<style>${minCss}</style>`)
    // A function replacement, so `$&`-style patterns in the bundle stay literal.
    .replace('<!--SCRIPT-->', () => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>${serve ? LIVE_RELOAD : ''}`);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'index.html'), html);
  const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
  console.log(`${serve ? '.dev' : 'dist'}/index.html  ${kb(Buffer.byteLength(html))}  (gzip ${kb(gzipSync(html).length)})`);
  if (!serve) {
    // A copy for sharing as a hosted page (a Claude artifact): adds the
    // short description such pages carry, nothing else.
    mkdirSync(join(OUT, 'share'), { recursive: true });
    writeFileSync(join(OUT, 'share', 'index.html'), html.replace(/(<title>[^<]*<\/title>)/, `$1\n  <meta name="claude:search" content="${SHARE_DESCRIPTION}" />`));
    console.log('dist/share/index.html  (hosted preview copy)');
    const zip = zipFile('index.html', googleAds(html));
    writeFileSync(join(OUT, 'cofee-playable-google-ads.zip'), zip);
    console.log(`dist/cofee-playable-google-ads.zip  ${kb(zip.length)}  (Google Ads App campaigns)`);
  }
}

const SHARE_DESCRIPTION = 'A mobile playable ad for CoFee, a fee-collection app. Play as Latte, a cat in a coffee cup, chasing fee-dodging students around a cartoon playground under a ticking clock and bonking them with a giant mallet. Bright top-down 3/4 view with fog of war, playground equipment, power-ups, combos and a score, ending on a CoFee endcard. An arcade chase game, like tag or whack-a-mole.';

// Google Ads (App campaigns) wants, in the HTML5 ZIP's index.html:
//  - its exit API script, so only our CTA buttons open the store (without
//    it Google makes the WHOLE ad one click target, and every tap in the
//    game would leave). ad.js already calls ExitApi.exit() when present.
//  - an ad.orientation meta tag (the game plays in both).
function googleAds(html) {
  return html
    .replace(/<meta name="ad\.size"[^>]*>/, '<meta name="ad.orientation" content="portrait,landscape" />')
    .replace('</head>', '<script type="text/javascript" src="https://tpc.googlesyndication.com/pagead/gadgets/html5/api/exitapi.js"></script>\n</head>');
}

// A one-file ZIP (deflate), so the build needs no zip tool.
function zipFile(name, text) {
  const data = Buffer.from(text);
  const packed = deflateRawSync(data, { level: 9 });
  const crc = crc32(data);
  const nameBuf = Buffer.from(name);
  const d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0, 6); local.writeUInt16LE(8, 8);
  local.writeUInt16LE(time, 10); local.writeUInt16LE(date, 12); local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0, 8); central.writeUInt16LE(8, 10);
  central.writeUInt16LE(time, 12); central.writeUInt16LE(date, 14); central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(packed.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(nameBuf.length, 28);
  central.writeUInt32LE(0, 42);
  const offset = local.length + nameBuf.length + packed.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + nameBuf.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([local, nameBuf, packed, central, nameBuf, end]);
}

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = (crc ^ buf[i]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const options = {
  entryPoints: [src('js/main.js')],
  bundle: true,
  format: 'iife',
  minify: !serve,
  sourcemap: false,
  // Old Android WebViews and iOS 13 Safari still show up in ad inventory.
  target: 'es2018',
  loader: { '.svg': 'text' },
  write: false,
  outdir: join(OUT, '_bundle'),
  logLevel: 'warning',
  plugins: [
    {
      name: 'inline-into-html',
      setup(build) {
        build.onEnd(async (result) => {
          if (result.errors.length) return;
          const js = result.outputFiles.find((f) => f.path.endsWith('.js')).text;
          await assemble(js);
        });
      }
    }
  ]
};

if (!serve) {
  await esbuild.build(options);
} else {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  // CSS and HTML aren't in the JS graph; rebuild when they change too.
  watch(join(root, 'src'), (_, file) => {
    if (file && /\.(css|html)$/.test(file)) ctx.rebuild().catch(() => {});
  });
  // 5173 is often taken by another dev server; walk up to the next free port.
  let port = PORT;
  for (;; port++) {
    try {
      await ctx.serve({ servedir: OUT, port, host: '0.0.0.0' });
      break;
    } catch (e) {
      if (!/address already in use/.test(e.message) || port > PORT + 20) throw e;
    }
  }
  const lan = Object.values(networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal);
  console.log(`\nPlay it:  http://localhost:${port}/`);
  if (lan) console.log(`On your phone (same Wi-Fi):  http://${lan.address}:${port}/`);
  console.log(`Debug helpers:  http://localhost:${port}/?debug  (window.__cofee)\n`);
}
