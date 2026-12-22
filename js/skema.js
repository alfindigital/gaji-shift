// Bentuk tiap catatan. Dipakai saat membaca penyimpanan, menyimpan, dan memulihkan cadangan.
import { hariSah, jamSah, panjang, selisih } from './tanggal.js';
import { uangSah } from './uang.js';

export const APP = 'gaji-shift';
export const VERSI_CADANGAN = 1;
export const STORES = ['emp', 'shift', 'sched', 'att', 'kasbon', 'draft', 'closed', 'log', 'thr'];
export const BATAS = { karyawan: 100, hadir: 150000, hadirAwas: 100000, jadwal: 150000, shift: 30 };
// Batas berkas pulihkan diturunkan dari batas catatan: tiap catatan hadir membawa paling banyak sekitar
// 1.700 byte (hadir, jadwal, salinan beku periodenya), tiap jadwal tambahan 100 byte, ditambah ruang seperempat.
// Diuji di tests/tinjau.test.js dengan mengukur cadangan sungguhan.
BATAS.berkas = Math.ceil((BATAS.hadir * 1700 + BATAS.jadwal * 100) * 1.3);
export const STATUS_HADIR = { hadir: 'Hadir', sakit: 'Sakit', izinB: 'Izin dibayar', izinT: 'Izin tidak dibayar', cuti: 'Cuti', alpa: 'Alpa', libur: 'Tidak bekerja (libur)' };
export const STATUS_KERJA = { tetap: 'Tetap', kontrak: 'Kontrak', lepas: 'Harian lepas' };
export const CARA_UPAH = { bulanan: 'Bulanan', harian: 'Harian', jam: 'Per jam' };
export const BERHENTI = { sendiri: 'Berhenti sendiri', phk: 'Diberhentikan pengusaha', kontrak: 'Kontrak habis' };

const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const str = (x, max = 200, min = 0) => typeof x === 'string' && x.length >= min && x.length <= max * 2;
const bil = (x, lo, hi) => Number.isSafeInteger(x) && x >= lo && x <= hi;
const uang = (x) => uangSah(x);
const besar = (x) => Number.isSafeInteger(x) && x >= 0 && x <= 1e15;
const daftar = (x, f, max = 5000) => Array.isArray(x) && x.length <= max && x.every(f);
const pilih = (x, o) => typeof x === 'string' && Object.hasOwn(o, x);
const id = (x) => str(x, 60, 1) && !x.includes('|');
const hariAtauKosong = (x) => x === '' || hariSah(x);

export function polaSah(p) {
  return obj(p) && (p.days === 5 || p.days === 6)
    && daftar(p.off, (d) => bil(d, 1, 7), 7) && new Set(p.off).size === 7 - p.days && p.off.length === 7 - p.days
    && bil(p.short, 0, 7) && bil(p.shortH, 1, 7) && (p.days === 5 || (p.short >= 1 && !p.off.includes(p.short)))
    && jamSah(p.in) && jamSah(p.out) && p.in !== p.out && bil(p.brk, 0, 720) && p.brk < panjang(p.in, p.out);
}
export const upahSah = (w) => obj(w) && hariSah(w.from) && uang(w.base) && w.base > 0 && uang(w.fixed) && uang(w.daily);
export const persenSah = (x) => obj(x) && str(x.name, 40, 1) && bil(x.bp, 1, 10000) && uang(x.cap);

const BENTUK = {
  emp: (e) => id(e.id) && bil(e.v, 1, 1e9) && str(e.name, 40, 1) && str(e.role, 40) && hariSah(e.start) && hariAtauKosong(e.end)
    && (e.end === '' ? e.endWhy === '' : e.end >= e.start && pilih(e.endWhy, BERHENTI))
    && pilih(e.status, STATUS_KERJA) && pilih(e.pay, CARA_UPAH) && (e.freq === 'bulanan' || e.freq === 'mingguan')
    && !(e.pay === 'bulanan' && (e.freq !== 'bulanan' || e.status === 'lepas'))
    && bil(e.anchor, 1, e.freq === 'mingguan' ? 7 : 31) && typeof e.noOT === 'boolean' && typeof e.holidayPaid === 'boolean'
    && polaSah(e.pola)
    && daftar(e.wages, upahSah, 200) && e.wages.length > 0 && e.wages.every((w, i) => !i || w.from > e.wages[i - 1].from)
    && daftar(e.percents, persenSah, 10) && typeof e.arch === 'boolean',
  shift: (s) => id(s.id) && s.id !== 'P' && s.id !== 'L' && bil(s.v, 1, 1e9) && str(s.name, 30, 1) && str(s.code, 3, 1) && bil(s.color, 0, 5)
    && jamSah(s.start) && jamSah(s.end) && s.start !== s.end && bil(s.brk, 0, 720) && s.brk < panjang(s.start, s.end)
    && bil(s.min, 0, 100) && typeof s.arch === 'boolean',
  sched: (c) => id(c.emp) && hariSah(c.day) && c.id === `${c.emp}|${c.day}` && str(c.shift, 60, 1),
  att: (a) => id(a.emp) && hariSah(a.day) && a.id === `${a.emp}|${a.day}` && bil(a.v, 1, 1e9) && pilih(a.st, STATUS_HADIR)
    && (a.in === '' || jamSah(a.in)) && (a.out === '' || jamSah(a.out)) && bil(a.brk, 0, 1439)
    && (a.st === 'hadir' ? a.in !== '' && (a.out === '' || (a.in !== a.out && a.brk < panjang(a.in, a.out))) : a.in === '' && a.out === '')
    && typeof a.inEdit === 'boolean' && typeof a.outEdit === 'boolean'
    && (a.ot === null || (obj(a.ot) && bil(a.ot.min, 0, a.ot.work) && bil(a.ot.work, 0, 1440) && bil(a.ot.normal, 0, 480) && bil(a.ot.minggu, 0, 480) && str(a.ot.kind, 12, 1))),
  kasbon: (k) => id(k.id) && bil(k.v, 1, 1e9) && id(k.emp) && hariSah(k.day) && uang(k.amount) && k.amount > 0 && uang(k.inst) && k.inst > 0
    && str(k.note, 100) && daftar(k.cash, (c) => obj(c) && id(c.id) && hariSah(c.day) && uang(c.amount) && c.amount > 0, 500)
    && k.cash.reduce((a, c) => a + c.amount, 0) <= k.amount,
  // Satu draf per karyawan. Tiap baris membawa tanggal acuan `day`, jadi tidak hilang saat batas periode berubah.
  draft: (d) => id(d.emp) && d.id === d.emp && bil(d.v, 1, 1e9)
    && daftar(d.extra, (x) => obj(x) && id(x.id) && hariSah(x.day) && str(x.name, 60, 1) && (x.type === 'borongan' ? bil(x.qty, 1, 999999999) && uang(x.rate) : (x.type === 'bonus' || x.type === 'komisi') && uang(x.amount)), 2000)
    && daftar(d.cuts, (x) => obj(x) && id(x.id) && hariSah(x.day) && ['denda', 'ganti', 'sewa', 'utang', 'lebih', 'lain'].includes(x.kind) && str(x.name, 60, 1) && uang(x.amount), 2000)
    && daftar(d.kasbon, (x) => obj(x) && id(x.id) && hariSah(x.day) && uang(x.amount), 2000),
  closed: (c) => id(c.emp) && hariSah(c.from) && hariSah(c.to) && c.to >= c.from && selisih(c.from, c.to) <= 30 && c.id === `${c.emp}|${c.from}`
    && bil(c.v, 1, 1e9) && bil(c.at, 0, 1e15) && hariAtauKosong(c.paid) && snapSah(c.snap),
  log: (l) => id(l.id) && id(l.emp) && hariSah(l.from) && hariSah(l.to) && bil(l.at, 0, 1e15) && str(l.reason, 200, 1) && besar(l.net) && str(l.name, 60),
  thr: (t) => id(t.id) && bil(t.v, 1, 1e9) && str(t.name, 40, 1) && hariSah(t.day) && obj(t.members) && Object.keys(t.members).length <= 500
    && Object.values(t.members).every((m) => obj(m) && bil(m.months, 0, 12) && uang(m.amount) && obj(m.hist) && Object.values(m.hist).every(uang))
    && hariAtauKosong(t.paid) && (t.closed === null || (obj(t.closed) && bil(t.closed.at, 0, 1e15) && daftar(t.closed.rows, (r) => obj(r) && id(r.emp) && str(r.name, 40, 1) && str(r.role, 40) && bil(r.months, 0, 12) && besar(r.amount) && besar(r.hitung) && str(r.dasar, 300) && str(r.alasan, 300), 500))),
};
function snapSah(s) {
  return obj(s) && str(s.name, 40, 1) && str(s.role, 40) && pilih(s.pay, CARA_UPAH) && pilih(s.status, STATUS_KERJA)
    && Array.isArray(s.cycle) && s.cycle.length === 2 && s.cycle.every(hariSah)
    && daftar(s.days, (d) => obj(d) && hariSah(d.day) && str(d.st, 10) && str(d.in, 5) && str(d.out, 5) && bil(d.work, 0, 1440) && bil(d.ot, 0, 1440) && str(d.kind, 12) && bil(d.normal, 0, 480) && bil(d.minggu, 0, 480) && typeof d.jadwal === 'boolean' && typeof d.ekstra === 'boolean', 31)
    && daftar(s.upah, (x) => obj(x) && str(x.label, 120, 1) && str(x.detail, 300) && besar(x.amount), 300)
    && daftar(s.lembur, (x) => obj(x) && hariSah(x.day) && bil(x.min, 1, 1440) && str(x.pengali, 200) && str(x.dasar, 100) && besar(x.amount), 31)
    && daftar(s.cuts, (x) => obj(x) && str(x.kind, 10, 1) && str(x.label, 120, 1) && str(x.detail, 300) && besar(x.amount), 700)
    && daftar(s.kasbon, (k) => obj(k) && id(k.id) && hariSah(k.day) && besar(k.sisa), 700)
    && besar(s.gross) && besar(s.net)
    && s.gross === s.upah.reduce((a, x) => a + x.amount, 0) && s.net === s.gross - s.cuts.reduce((a, x) => a + x.amount, 0);
}

export function sah(store, row) {
  try { return obj(row) && BENTUK[store](row) ? row : null; } catch { return null; }
}
export const KV = {
  libur: (v) => {
    if (obj(v) && daftar(v.add, (x) => obj(x) && hariSah(x.day) && str(x.name, 60, 1) && (x.type === 'resmi' || x.type === 'bersama'), 2000)
      && daftar(v.off, hariSah, 2000) && daftar(v.years, (y) => bil(y, 1950, 2150), 200)) return v;
    throw new Error('libur');
  },
  atur: (v) => { if (obj(v) && bil(v.gap, 0, 24)) return v; throw new Error('atur'); },
  backup: (v) => { if (obj(v) && bil(v.at, 0, 1e15)) return v; throw new Error('backup'); },
};

// Catatan yang menunjuk karyawan atau shift yang tidak ada dipisah. data: { store: Map }
export function lepaskanYatim(data) {
  const out = [];
  for (const store of ['sched', 'att', 'kasbon', 'draft']) {
    for (const [k, row] of data[store]) {
      if (!data.emp.has(row.emp) || (store === 'sched' && row.shift !== 'P' && row.shift !== 'L' && !data.shift.has(row.shift))) {
        data[store].delete(k);
        out.push({ store, row });
      }
    }
  }
  return out;
}
