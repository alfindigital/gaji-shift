import { createRepo } from '../js/repo.js';
import { memDb } from './memdb.js';
import { rentangPeriode, hitungGaji } from '../js/hitung.js';
import { geser, hariMinggu, rentang } from '../js/tanggal.js';

export const jamLokal = (day, jam = '18:00') => { const [y, m, d] = day.split('-').map(Number); const [h, mi] = jam.split(':').map(Number); return new Date(y, m - 1, d, h, mi).getTime(); };
let urut = 0;
export const idUji = () => `u${(urut += 1).toString(36)}`;
export async function siapkan(hari = '2027-04-30', jam = '18:00') {
  const jamNya = { t: jamLokal(hari, jam) };
  const db = memDb();
  const repo = createRepo({ db, now: () => jamNya.t, newId: idUji });
  await repo.aturLibur('tahun', { year: 2026, lengkap: true });
  return { db, repo, jam: jamNya, atur: (d, j) => { jamNya.t = jamLokal(d, j || '18:00'); } };
}
export const POLA6 = { days: 6, off: [7], short: 6, shortH: 5, in: '08:00', out: '16:00', brk: 60 };
export const POLA5 = { days: 5, off: [6, 7], short: 0, shortH: 5, in: '08:00', out: '17:00', brk: 60 };
export function formulir(o = {}) {
  const pay = o.pay || 'bulanan';
  const start = o.start || '2026-01-01';
  return {
    id: o.id || idUji(), name: o.name || `K${urut}`, role: '', start, end: '', endWhy: '', status: o.status || 'tetap', pay,
    freq: 'bulanan', anchor: 1, noOT: false, holidayPaid: pay === 'bulanan' ? false : true, pola: POLA6,
    wages: [{ from: start, base: o.base ?? (pay === 'bulanan' ? 3460000 : pay === 'harian' ? 120000 : 20000), fixed: o.fixed || 0, daily: o.daily || 0 }],
    percents: [], ...o,
  };
}
export async function orang(repo, o) {
  const f = formulir(o);
  await repo.simpanKaryawan(f);
  return (await repo.muat()).emp.get(f.id);
}
export async function hadir(repo, emp, day, masuk, pulang, brk = 60, ot) {
  let s = await repo.muat();
  const v = s.att.get(`${emp.id}|${day}`)?.v || 0;
  await repo.simpanHadir({ emp: emp.id, day, v, st: 'hadir', in: masuk, out: pulang, brk });
  if (ot !== undefined) await putus(repo, emp, day, ot);
}
export async function putus(repo, emp, day, min) {
  const s = await repo.muat();
  const { infoHari } = await import('../js/hitung.js');
  const h = infoHari(s, s.emp.get(emp.id), day);
  await repo.putusLembur(emp.id, day, h.att.v, min ?? h.usul, { work: h.work, kind: h.plan.kind, normal: h.plan.normal, minggu: h.minggu });
}
export async function tandai(repo, emp, day, st) {
  const s = await repo.muat();
  await repo.simpanHadir({ emp: emp.id, day, v: s.att.get(`${emp.id}|${day}`)?.v || 0, st, in: '', out: '', brk: 0 });
}
// Isi semua hari terjadwal yang kosong sesuai jam pola.
export async function isiPenuh(repo, emp, from, to) {
  const s = await repo.muat();
  const n = repo.kosongSesuaiJadwal(s, emp.id, from, to).length;
  if (n) await repo.isiSesuaiJadwal(emp.id, from, to, n);
}
export async function gaji(repo, emp, day) {
  const s = await repo.muat();
  const e = s.emp.get(emp.id);
  return hitungGaji(s, e, rentangPeriode(s, e, day), repo.hariIni());
}
export async function tutup(repo, emp, day, opsi) {
  const h = await gaji(repo, emp, day);
  await repo.tutup(emp.id, h.from, { net: h.net, gross: h.gross, to: h.to }, opsi);
  return h;
}
export { geser, hariMinggu, rentang };
