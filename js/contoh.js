// Data karangan untuk mencoba, disimpan di basis data terpisah.
import { hariDari, geser, senin, hariMinggu } from './tanggal.js';

export async function isiContoh(repo, now) {
  const today = hariDari(now);
  const mulai = `${geser(today, -200).slice(0, 7)}-01`;
  const tahun = new Set([today.slice(0, 4), geser(today, -62).slice(0, 4), geser(today, 30).slice(0, 4)]);
  for (const y of tahun) if (y !== '2027') await repo.aturLibur('tahun', { year: Number(y), lengkap: true });
  const pola = { days: 6, off: [7], short: 6, shortH: 5, in: '08:00', out: '16:00', brk: 60 };
  const orang = async (id, name, role, pay, base, extra = {}) => repo.simpanKaryawan({
    id, name, role, start: mulai, end: '', endWhy: '', status: 'tetap', pay, freq: 'bulanan', anchor: 1, noOT: false, holidayPaid: pay === 'bulanan' ? false : true,
    divisor: 'hk', pola, wages: [{ from: mulai, base, fixed: extra.fixed || 0, daily: extra.daily || 0 }], percents: [], ...extra,
  });
  await orang('c1', 'Sari', 'Kasir', 'bulanan', 2600000, { fixed: 300000, daily: 15000 });
  await orang('c2', 'Budi', 'Dapur', 'bulanan', 2800000);
  await orang('c3', 'Tono', 'Antar', 'harian', 100000, { daily: 10000 });
  await orang('c4', 'Wati', 'Paruh waktu', 'jam', 15000);
  const shift = (id, name, code, color, start, end, min) => repo.simpanShift({ id, name, code, color, start, end, brk: 60, min });
  await shift('sp', 'Pagi', 'P', 0, '07:00', '15:00', 2);
  await shift('ss', 'Siang', 'S', 1, '14:00', '22:00', 1);
  await shift('sm', 'Malam', 'M', 4, '22:00', '06:00', 0);
  const minggu = senin(today);
  const pilihan = { c1: 'sp', c2: 'sp', c3: 'ss', c4: 'sm' };
  for (const [id, sh] of Object.entries(pilihan)) {
    // Sabtu memakai jam pola (hari pendek), supaya seminggu tetap 40 jam
    for (let i = 0; i < 6; i += 1) await repo.setJadwal(id, geser(minggu, i), i < 5 ? sh : 'P');
  }
  const awalBulan = `${today.slice(0, 7)}-01`;
  const lalu = geser(awalBulan, -1);
  const awalLalu = `${lalu.slice(0, 7)}-01`;
  for (const id of ['c1', 'c2', 'c3', 'c4']) {
    const s = await repo.muat();
    const n = repo.kosongSesuaiJadwal(s, id, awalLalu, today).length;
    if (n) await repo.isiSesuaiJadwal(id, awalLalu, today, n);
  }
  // satu contoh lembur yang sudah disetujui dan satu hari sakit, di bulan lalu
  const catatan = async (id, urutan) => {
    const s = await repo.muat();
    return [...s.att.values()].filter((a) => a.emp === id && a.day <= lalu && a.st === 'hadir' && hariMinggu(a.day) < 6).sort((a, b) => (a.day < b.day ? -1 : 1))[urutan];
  };
  const x = await catatan('c1', 2);
  if (x) {
    await repo.simpanHadir({ emp: 'c1', day: x.day, v: x.v, st: 'hadir', in: '08:00', out: '19:00', brk: 60 });
    await repo.putusLembur('c1', x.day, x.v + 1, 180, { work: 600, kind: 'kerja', normal: 420 });
  }
  const y = await catatan('c2', 4);
  if (y) await repo.simpanHadir({ emp: 'c2', day: y.day, v: y.v, st: 'sakit', in: '', out: '', brk: 0 });
  await repo.tambahKasbon({ id: 'ck', emp: 'c2', day: awalLalu, amount: 1000000, inst: 300000, note: 'Contoh' });
}
