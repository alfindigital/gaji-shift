// Keadaan aplikasi: penyimpanan aktif (asli atau contoh), isian yang belum disimpan, tema, angka tersembunyi.
import { openDb, deleteDb } from './db.js';
import { createRepo, idBaru, Ditolak } from './repo.js';
import { isiContoh } from './contoh.js';
import { rupiah } from './uang.js';
import { beriTahu } from './ui.js';

export const DB_ASLI = 'gajishift';
export const DB_CONTOH = 'gajishift-contoh';
const MODE = 'gajishift:mode';
const TEMA = 'gajishift:tema';
const SAMAR = 'gajishift:samar';
const FORM = 'gajishift:isian';

const ambil = (box, k) => { try { return box().getItem(k); } catch { return null; } };
const taruh = (box, k, v) => { try { if (v) box().setItem(k, v); else box().removeItem(k); } catch { /* bukan data penting */ } };
const lokal = () => localStorage;
const sesiTab = () => sessionStorage;

export const hooks = { render: async () => {}, kabar() {}, lain() {} };
const saluran = 'BroadcastChannel' in self ? new BroadcastChannel('gajishift') : null;
export const app = { db: null, repo: null, contoh: false, persisted: false };

// ---------- isian yang belum disimpan ----------
let isian = {};
const kunciForm = () => FORM + (app.contoh ? ':contoh' : '');
export const simpanIsian = () => taruh(sesiTab, kunciForm(), Object.keys(isian).length ? JSON.stringify(isian) : '');
export function draf(nama, awal) {
  if (!isian[nama] && awal) isian[nama] = awal();
  return isian[nama];
}
export const gantiDraf = (nama, isi) => { isian[nama] = isi; simpanIsian(); return isi; };
export const buangDraf = (nama) => { delete isian[nama]; simpanIsian(); };
export function buangSemuaIsian() { isian = {}; simpanIsian(); }
export { idBaru };

// ---------- angka tersembunyi (bukan pengaman) ----------
export const samarkah = () => ambil(lokal, SAMAR) === '1';
export const setSamar = (v) => taruh(lokal, SAMAR, v ? '1' : '');
export const samar = (teks) => (samarkah() ? String(teks).replace(/Rp [\d.]+/g, 'Rp •••') : String(teks));
export const rp = (n) => samar(rupiah(n));

export async function buka() {
  app.contoh = ambil(lokal, MODE) === 'contoh';
  const nama = app.contoh ? DB_CONTOH : DB_ASLI;
  app.db?.close();
  app.db = await openDb(nama);
  app.repo = createRepo({ db: app.db, onChange: () => saluran?.postMessage({ db: nama }) });
  try { isian = JSON.parse(ambil(sesiTab, kunciForm()) || '{}'); } catch { isian = {}; }
}

saluran?.addEventListener('message', (e) => {
  if (e.data?.mode) hooks.lain('mode');
  else if (e.data?.db === (app.contoh ? DB_CONTOH : DB_ASLI)) hooks.lain('data');
});

const bersihContoh = () => taruh(sesiTab, `${FORM}:contoh`, '');
export async function mulaiContoh() {
  await deleteDb(DB_CONTOH);
  const db = await openDb(DB_CONTOH);
  try { await isiContoh(createRepo({ db }), Date.now()); } finally { db.close(); }
  bersihContoh();
  taruh(lokal, MODE, 'contoh');
  await buka();
  saluran?.postMessage({ mode: true });
}
export async function tutupContoh() {
  bersihContoh();
  taruh(lokal, MODE, '');
  await buka();
  saluran?.postMessage({ mode: true });
  await deleteDb(DB_CONTOH);
}

export const GAGAL_SIMPAN = 'GAGAL DISIMPAN. Penyimpanan browser mungkin penuh atau diblokir. Langkah terakhir TIDAK masuk, isianmu tetap ada. Kosongkan ruang, unduh cadangan, lalu coba lagi.';
export function jelaskan(err) {
  if (err instanceof Ditolak) return samar(err.message);
  console.warn(err);
  return GAGAL_SIMPAN;
}
// Jalankan satu aksi. Gagal selalu diberitahukan, tidak pernah diam.
export async function aksi(fn, kabar) {
  try {
    await fn();
    if (kabar) hooks.kabar(kabar);
    await hooks.render();
    return true;
  } catch (err) {
    beriTahu(err instanceof Ditolak ? 'Belum bisa' : 'Belum tersimpan', jelaskan(err));
    return false;
  }
}
// Untuk dialog: galat tampil di dalam dialog yang tetap terbuka.
export async function dalamDialog(fn, kabar) {
  try { await fn(); } catch (err) { throw new Error(err instanceof Ditolak || err.constructor === Error ? samar(err.message) : jelaskan(err)); }
  if (kabar) hooks.kabar(kabar);
  await hooks.render();
  return true;
}

export const tema = {
  get: () => ambil(lokal, TEMA) || '',
  set(v) { taruh(lokal, TEMA, v); this.apply(); },
  apply() {
    const v = this.get();
    if (v === 'terang' || v === 'gelap') document.documentElement.dataset.theme = v;
    else delete document.documentElement.dataset.theme;
  },
};
export const pergi = (hash) => { if (location.hash === hash) hooks.render(); else location.hash = hash; };
