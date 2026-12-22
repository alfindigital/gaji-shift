// Hitungan THR (Permenaker 6/2016). Murni.
import { tambahBulan, geser, selisih, tulisHari, tulisBulan } from './tanggal.js';
import { bulat, rupiah } from './uang.js';
import { hariSebulan } from './aturan.js';
import { upahPada, siklus } from './hitung.js';

export const batasBayar = (day) => geser(day, -7);
// Bulan penuh tercapai di tanggal yang sama, atau hari terakhir bulan kalau tanggal itu tidak ada.
export function masaBulan(mulai, hariRaya) {
  let n = (Number(hariRaya.slice(0, 4)) - Number(mulai.slice(0, 4))) * 12 + Number(hariRaya.slice(5, 7)) - Number(mulai.slice(5, 7));
  while (n > 0 && tambahBulan(mulai, n) > hariRaya) n -= 1;
  return Math.max(0, n);
}
// Hak menurut status dan tanggal berhenti.
export function hakThr(emp, hariRaya) {
  if (emp.start > hariRaya) return { wajib: false, alasan: 'Belum mulai bekerja pada hari raya itu.' };
  if (!emp.end || emp.end >= hariRaya) return { wajib: true, alasan: 'Masih bekerja pada hari raya.' };
  const jarak = selisih(emp.end, hariRaya);
  if (emp.status === 'kontrak') return { wajib: false, alasan: `Kontrak berakhir ${tulisHari(emp.end)}, sebelum hari raya: tidak wajib (Pasal 7 ayat 3).` };
  if (emp.status === 'lepas') return { wajib: false, alasan: `Harian lepas berhenti ${tulisHari(emp.end)}, sebelum hari raya. Ketentuan 30 hari hanya untuk karyawan tetap (Pasal 7).` };
  if (emp.endWhy !== 'phk') return { wajib: false, alasan: `Berhenti ${tulisHari(emp.end)} bukan karena diberhentikan pengusaha. Ketentuan 30 hari tidak berlaku (Pasal 7).` };
  return jarak <= 30
    ? { wajib: true, alasan: `Karyawan tetap diberhentikan pengusaha ${jarak} hari sebelum hari raya: tetap berhak (Pasal 7).` }
    : { wajib: false, alasan: `Diberhentikan ${jarak} hari sebelum hari raya, lebih dari 30 hari: tidak wajib.` };
}
// Siapa yang ditawarkan di daftar THR: semua yang tidak diarsipkan, yang sudah dicentang,
// dan arsip yang masih bekerja atau baru berhenti paling lama 30 hari sebelum hari raya.
export const calonThr = (data, t) => [...data.emp.values()]
  .filter((e) => !e.arch || t.members[e.id] || (!!e.end && selisih(e.end, t.day) <= 30))
  .sort((a, b) => a.name.localeCompare(b.name, 'id'));
export const JARAK_THR = 330;
// Daftar THR lain yang sudah ditutup untuk orang yang sama dalam setahun (Permenaker 6/2016 Pasal 5: sekali setahun).
export const thrLain = (data, t, empId) => [...data.thr.values()]
  .find((o) => o.id !== t.id && o.closed && Math.abs(selisih(o.day, t.day)) < JARAK_THR && o.closed.rows.some((r) => r.emp === empId)) || null;
export const pakaiRataRata = (emp) => emp.status === 'lepas' || emp.pay === 'jam';

// Bulan kalender yang dihitung untuk rata-rata: paling banyak 12 bulan penuh terakhir sebelum bulan hari raya
// (atau sebelum bulan berhenti). Bulan pertama yang tidak penuh tidak ikut, kecuali hanya itu yang ada.
export function bulanRata(emp, hariRaya) {
  const acuan = emp.end && emp.end < hariRaya ? geser(emp.end, 1) : hariRaya;
  const penuh = [];
  const sebagian = [];
  for (let i = 12; i >= 1; i -= 1) {
    const ym = tambahBulan(`${acuan.slice(0, 7)}-01`, -i).slice(0, 7);
    if (`${ym}-01` >= emp.start) penuh.push(ym);
    else if (ym >= emp.start.slice(0, 7)) sebagian.push(ym);
  }
  return penuh.length ? penuh : sebagian;
}
// Upah yang diterima di satu bulan menurut periode tertutup yang berakhir di bulan itu (bonus bukan upah).
// Lengkap hanya kalau SEMUA siklus gaji yang berakhir di bulan itu sudah ditutup (mis. kelima minggunya).
export function upahBulan(data, emp, ym) {
  const punya = [...data.closed.values()].filter((c) => c.emp === emp.id && c.to.slice(0, 7) === ym);
  const total = punya.reduce((t, c) => t + c.snap.upah.reduce((a, x) => a + (x.type === 'bonus' ? 0 : x.amount), 0), 0);
  let lengkap = punya.length > 0;
  for (let d = `${ym}-01`; d.slice(0, 7) <= ym;) {
    const [a, b] = siklus(emp, d);
    if (b.slice(0, 7) === ym) {
      const akhir = emp.end && emp.end < b ? emp.end : b;
      for (let x = a > emp.start ? a : emp.start; x <= akhir; x = geser(x, 1)) {
        if (!punya.some((c) => c.from <= x && x <= c.to)) { lengkap = false; break; }
      }
    }
    d = geser(b, 1);
  }
  return { total, lengkap, ada: punya.length > 0 };
}

// isi: { months, amount, hist: { 'YYYY-MM': rupiah } } dari pengguna (0 atau kosong = tidak diubah).
export function hitungThr(data, emp, hariRaya, isi = {}) {
  const hak = hakThr(emp, hariRaya);
  const hitungBulan = emp.start > hariRaya ? 0 : masaBulan(emp.start, hariRaya);
  // Yang dicatat dan dibayar paling banyak 12 bulan; masa kerja sebenarnya tetap ada di hitungBulan.
  const months = Math.min(12, Math.max(hitungBulan, isi.months || 0));
  const porsi = months;
  const out = { ...hak, hitungBulan, months, kurang: [], sumber: [], hitung: 0, amount: 0, dasar: '' };
  if (months < 1) {
    out.wajib = false;
    out.alasan = hak.wajib ? 'Masa kerja kurang dari 1 bulan: tidak wajib.' : hak.alasan;
  }
  const pada = emp.end && emp.end < hariRaya ? emp.end : hariRaya;
  if (pakaiRataRata(emp)) {
    let jumlahUpah = 0;
    let bulan = bulanRata(emp, hariRaya);
    if (!bulan.length) bulan = [pada.slice(0, 7)];
    for (const ym of bulan) {
      const u = upahBulan(data, emp, ym);
      const isian = isi.hist?.[ym];
      if (u.lengkap) { jumlahUpah += u.total; out.sumber.push({ ym, amount: u.total, dari: 'periode ditutup' }); }
      else if (Number.isSafeInteger(isian)) { jumlahUpah += isian; out.sumber.push({ ym, amount: isian, dari: 'diisi' }); }
      else out.kurang.push({ ym, sebagian: u.ada ? u.total : 0 });
    }
    if (!out.kurang.length) {
      out.hitung = bulat(BigInt(jumlahUpah) * BigInt(porsi), BigInt(bulan.length) * 12n);
      out.dasar = `rata-rata ${bulan.length} bulan (${tulisBulan(bulan[0])} sampai ${tulisBulan(bulan.at(-1))}) = ${rupiah(bulat(jumlahUpah, bulan.length))}`;
    }
  } else {
    const w = upahPada(emp, pada);
    let sebulan;
    if (emp.pay === 'harian') {
      const x = hariSebulan(emp.pola.days);
      sebulan = w.base * x;
      out.dasar = `${x} x upah harian ${rupiah(w.base)} = ${rupiah(sebulan)} (pendekatan)`;
    } else {
      sebulan = w.base + w.fixed;
      out.dasar = `upah pokok + tunjangan tetap = ${rupiah(sebulan)}`;
    }
    out.hitung = bulat(BigInt(sebulan) * BigInt(porsi), 12);
  }
  if (months < 1) out.hitung = 0;
  out.amount = Math.max(out.hitung, isi.amount || 0);
  return out;
}
