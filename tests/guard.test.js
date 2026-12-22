// Aturan keras proyek, diperiksa otomatis.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const list = (dir) => readdirSync(new URL(`${dir}/`, root)).map((f) => `${dir}/${f}`);
const js = list('js');
const all = [...js, ...list('css'), ...list('tests'), ...list('tools'), 'index.html', 'sw.js', 'manifest.webmanifest', '_headers', 'README.md', 'package.json', 'LICENSE'];
const LOGIC = ['aturan', 'uang', 'tanggal', 'teks', 'hitung', 'thr', 'skema', 'repo', 'ekspor', 'db', 'contoh'];

test('tidak ada innerHTML, eval, penulisan HTML mentah, atau atribut style', () => {
  for (const f of js) assert.doesNotMatch(read(f), /innerHTML|outerHTML|insertAdjacentHTML|DOMParser|document\.write|\beval\(|new Function|[{,]\s*style:|setAttribute\(['"]style|\.style\b/, f);
});
test('tidak ada em dash', () => {
  for (const f of all) assert.ok(!read(f).includes('\u2014'), f);
});
test('tidak ada permintaan jaringan ke luar', () => {
  for (const f of [...js, ...list('css'), 'index.html', 'manifest.webmanifest']) {
    assert.deepEqual(read(f).match(/https?:\/\/[^\s'"`)$]+/g) || [], [], f);
    assert.doesNotMatch(read(f), /XMLHttpRequest|sendBeacon|WebSocket|EventSource|\bfetch\(|@import|url\(|wa\.me|t\.me\//, f);
  }
});
test('CSP ketat di halaman dan header', () => {
  const want = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'";
  assert.ok(read('index.html').includes(`content="${want}"`));
  assert.doesNotMatch(read('index.html'), /<script(?![^>]*src=)|\son\w+=|\sstyle=|unsafe-/);
  assert.ok(read('_headers').includes(`Content-Security-Policy: ${want}; frame-ancestors 'none'`));
});
test('tidak ada dependensi', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
});
test('service worker menyimpan semua berkas aplikasi', () => {
  const sw = read('sw.js');
  for (const f of [...js, ...list('css'), 'manifest.webmanifest', ...list('icons'), './']) assert.ok(sw.includes(`'${f}'`), f);
  assert.doesNotMatch(sw, /'[^']*index\.html'/);
  for (const [, f] of sw.matchAll(/'((?:js|css|icons)\/[^']+)'/g)) assert.ok(existsSync(new URL(f, root)), f);
  assert.ok(sw.includes("startsWith('gaji-shift-')"));
});
test('setiap nama yang diimpor memang diekspor', () => {
  for (const f of js) {
    for (const [, names, from] of read(f).matchAll(/^import\s*\{([^}]*)\}\s*from\s*'\.\/([^']+)';/gm)) {
      const src = read(`js/${from}`);
      const lewat = [...src.matchAll(/^export\s*\{([^}]*)\}/gm)].flatMap((m) => m[1].split(',').map((x) => x.trim()));
      for (const n of names.split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)) {
        assert.ok(lewat.includes(n) || new RegExp(`export\\s+(async\\s+)?(function\\*?|const|let|class)\\s+${n}\\b`).test(src), `${f} mengimpor ${n} dari ${from}`);
      }
    }
  }
});
test('logika murni tidak menyentuh halaman', () => {
  for (const f of LOGIC) assert.doesNotMatch(read(`js/${f}.js`), /\bdocument\.|\bwindow\.|localStorage\.|sessionStorage|from '\.\/(ui|ctx|view-)/, f);
});
test('data pribadi yang tidak perlu tidak punya tempat', () => {
  for (const f of ['js/skema.js', 'js/repo.js']) assert.doesNotMatch(read(f), /\b(nik|ktp|rekening|agama|alamat|foto|religion|npwp)\b\s*:/i, f);
});
test('tidak ada tarif BPJS atau pajak bawaan', () => {
  for (const f of js) assert.doesNotMatch(read(f), /bpjs[^.\n]*\d+\s*%|pph[^.\n]*\d+\s*%/i, f);
});
test('periode tertutup hanya dibuat saat tutup dan dibuang saat buka lagi', () => {
  const repo = read('js/repo.js');
  assert.equal([...repo.matchAll(/w\.del\('closed'/g)].length, 1);
  assert.equal([...repo.matchAll(/w\.put\('closed'/g)].length, 2, 'tutup, dan tanda bayar');
  assert.match(repo, /w\.put\('closed', \{ \.\.\.c, v: c\.v \+ 1, paid: day \}\)/);
});
test('sasaran ketuk minimal 44px', () => {
  const css = read('css/style.css');
  assert.match(css, /\.btn\s*\{[^}]*min-height: 44px; min-width: 44px/);
  assert.match(css, /input, select, textarea\s*\{[^}]*min-height: 44px/);
  assert.match(css, /\.centang\s*\{[^}]*min-height: 44px/);
  assert.match(css, /\.tabs a\s*\{[^}]*min-height: 55px/);
  assert.match(css, /summary\s*\{[^}]*min-height: 48px/);
  assert.match(css, /\.sel\s*\{[^}]*min-width: 54px; min-height: 60px/);
});
test('warna teks cukup kontras (AA) di tema terang dan gelap', () => {
  const css = read('css/style.css');
  const tema = (sel) => Object.fromEntries([...css.slice(css.indexOf(sel)).split('}')[0].matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
  const rasio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const gelap = tema(':root[data-theme="gelap"]');
  assert.deepEqual(tema(':root:not([data-theme="terang"])'), gelap, 'dua blok gelap harus sama');
  for (const t of [tema(':root {'), gelap]) {
    const pasangan = [['ink', 'bg'], ['ink', 'surface'], ['muted', 'bg'], ['muted', 'surface'], ['muted', 'note-bg'], ['on-primary', 'primary'], ['primary', 'bg'], ['primary', 'surface'], ['bad', 'bg'], ['bad', 'surface'], ['bad', 'bad-bg'], ['ink', 'bad-bg'], ['ink', 'note-bg'], ['ink', 'warn-bg'],
      ...[0, 1, 2, 3, 4, 5].flatMap((i) => [['ink', `s${i}`]])];
    for (const [a, b] of pasangan) assert.ok(rasio(t[a], t[b]) >= 4.5, `${a} di ${b}: ${rasio(t[a], t[b]).toFixed(2)}`);
  }
});

test('kontrol bawaan browser ikut tema yang dipilih (color-scheme terikat)', () => {
  const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  assert.match(css, /:root \{\s*color-scheme: light;/);
  assert.match(css, /:root\[data-theme="gelap"\] \{\s*color-scheme: dark;/);
  assert.match(css, /:root:not\(\[data-theme="terang"\]\) \{\s*color-scheme: dark;/);
});
