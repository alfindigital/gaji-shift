// Hitungan rencana hari, hadir, lembur, dan gaji. Murni: data masuk, hasil keluar.
import { geser, senin, hariMinggu, rentang, panjang, menit, selisih, tambahBulan, tulisHari, tulisMenit } from './tanggal.js';
import { bulat, jumlah, rupiah, tulisSeratus } from './uang.js';
import { LIBUR_2027, tingkatLembur, PEMBAGI_SEJAM, hariSebulan, BATAS_LEMBUR_HARI, BATAS_LEMBUR_MINGGU } from './aturan.js';

export const kunciHari = (emp, day) => `${emp}|${day}`;
export const LIBUR_KOSONG = { add: [], off: [], years: [] };

// ---------- indeks ----------
// Dibangun sekali per isi penyimpanan (rev), supaya tidak menyisir semua catatan untuk tiap karyawan.
const gudang = new WeakMap();
function indeks(data, nama, bangun) {
  let i = gudang.get(data);
  if (!i || i.rev !== data.rev) { i = { rev: data.rev }; gudang.set(data, i); }
  i[nama] ||= bangun();
  return i[nama];
}
const tutupanPer = (data) => indeks(data, 'tutup', () => {
  const m = new Map();
  for (const c of data.closed.values()) { if (!m.has(c.emp)) m.set(c.emp, []); m.get(c.emp).push(c); }
  for (const list of m.values()) list.sort((a, b) => (a.from < b.from ? -1 : 1));
  return m;
});
function bekuPada(data, empId, day) {
  if (!data.closed.size) return null;
  return tutupanPer(data).get(empId)?.find((c) => c.from <= day && day <= c.to) || null;
}
// Keadaan hari itu di salinan beku periode tertutup.
const hariBeku = (data, empId, day) => bekuPada(data, empId, day)?.snap.days.find((x) => x.day === day) || null;
const hadirAwal = (data, empId) => indeks(data, 'awal', () => {
  const m = new Map();
  for (const x of data.att.values()) if (!m.has(x.emp) || x.day < m.get(x.emp)) m.set(x.emp, x.day);
  return m;
}).get(empId) || '';

// ---------- daftar libur ----------
export function petaLibur(libur = LIBUR_KOSONG) {
  const m = new Map();
  for (const x of LIBUR_2027) if (!libur.off.includes(x.day)) m.set(x.day, { name: x.name, type: 'resmi' });
  for (const x of libur.add) if (x.type === 'resmi' || !m.has(x.day)) m.set(x.day, { name: x.name, type: x.type });
  return m;
}
// Daftar tahun 2027 sudah bawaan. Tahun lain baru dipercaya kalau pengguna menyatakannya lengkap.
export const tahunSiap = (libur, tahun) => tahun === 2027 || (libur || LIBUR_KOSONG).years.includes(tahun);
export function tahunBelumSiap(libur, a, b) {
  const out = [];
  for (let y = Number(a.slice(0, 4)); y <= Number(b.slice(0, 4)); y += 1) if (!tahunSiap(libur, y)) out.push(y);
  return out;
}

// ---------- rencana hari ----------
export const jamNormal = (pola, day) => (pola.days === 5 ? 480 : hariMinggu(day) === pola.short ? pola.shortH * 60 : 420);
// Jam kerja menurut pola. Di hari terpendek pulangnya lebih awal, supaya tidak jadi lembur sendiri.
export function jamPola(pola, day) {
  if (pola.days !== 6 || hariMinggu(day) !== pola.short) return { start: pola.in, end: pola.out, brk: pola.brk };
  const brk = pola.shortH > 4 ? pola.brk : 0;
  const akhir = (menit(pola.in) + pola.shortH * 60 + brk) % 1440;
  return { start: pola.in, end: `${String(Math.floor(akhir / 60)).padStart(2, '0')}:${String(akhir % 60).padStart(2, '0')}`, brk };
}
// Isi tabel jadwal selain id shift: 'P' = jam pola, 'L' = libur (dipakai kalau seluruh hari terbuka minggu itu libur,
// supaya tabelnya tidak dianggap kosong lalu pola berlaku lagi).
export const LIBUR = 'L';
// data: { sched: Map(emp|day), shifts: Map, libur: Map }
export function rencana(data, emp, day) {
  const pola = emp.pola;
  const awal = senin(day);
  const minggu = Array.from({ length: 7 }, (_, i) => geser(awal, i));
  const tabel = minggu.some((d) => data.sched.has(kunciHari(emp.id, d)));
  const menurutPola = (d) => !pola.off.includes(hariMinggu(d));
  // Hari mana saja yang hari kerja di minggu itu: hari yang gajinya sudah ditutup memakai keadaan bekunya,
  // hari di luar masa kerja memakai pola (supaya pembagi upah tidak menyusut), sisanya tabel atau pola.
  const beku = minggu.map((d) => hariBeku(data, emp.id, d));
  const sel = [];
  const bisaGeser = [];
  minggu.forEach((d, i) => {
    const diluar = !beku[i] && !bekerjaPada(emp, d);
    const masuk = beku[i] ? beku[i].jadwal && !beku[i].ekstra : diluar || !tabel ? menurutPola(d) : (data.sched.get(kunciHari(emp.id, d))?.shift ?? LIBUR) !== LIBUR;
    if (!masuk) return;
    sel.push(d);
    if (!beku[i] && !diluar) bisaGeser.push(d);
  });
  const ke = minggu.indexOf(day);
  const cell = data.sched.get(kunciHari(emp.id, day));
  const dijadwalkan = beku[ke] ? beku[ke].jadwal : sel.includes(day);
  // Lebih banyak hari kerja daripada pola (6 atau 5): kelebihannya dihitung sebagai hari istirahat.
  // Yang dipilih lebih dulu: hari libur mingguan pola, lalu yang paling akhir di minggu itu.
  let ekstra = !!beku[ke]?.ekstra;
  if (!beku[ke] && sel.length > pola.days) {
    const nilai = (d) => (pola.off.includes(hariMinggu(d)) ? 10 : 0) + hariMinggu(d);
    ekstra = [...bisaGeser].sort((a, b) => nilai(b) - nilai(a)).slice(0, sel.length - pola.days).includes(day);
  }
  const libur = data.libur.get(day);
  const resmi = libur?.type === 'resmi';
  const bersama = libur?.type === 'bersama';
  const kind = beku[ke] ? beku[ke].kind : resmi ? (pola.days === 6 && hariMinggu(day) === pola.short ? 'pendek' : 'resmi') : !dijadwalkan || ekstra ? 'istirahat' : 'kerja';
  const shift = tabel && cell && cell.shift !== 'P' ? data.shifts.get(cell.shift) || null : null;
  const jam = shift ? { start: shift.start, end: shift.end, brk: shift.brk } : jamPola(pola, day);
  return {
    source: tabel ? 'tabel' : 'pola', dijadwalkan, ekstra, libur: libur || null, resmi, bersama, kind, shift, ...jam,
    normal: jamNormal(pola, day),
    menitRencana: Math.max(0, panjang(jam.start, jam.end) - jam.brk),
    // hari yang harus diisi sebelum gaji ditutup
    wajibIsi: dijadwalkan && !bersama,
    // hari kerja terencana (pembagi upah bulanan); libur resmi tidak ikut
    terencana: dijadwalkan && !ekstra && !resmi,
    // libur resmi yang jatuh di hari yang semestinya kerja
    liburKerja: resmi && (dijadwalkan || !pola.off.includes(hariMinggu(day))),
  };
}

// ---------- hadir ----------
export const durasiKerja = (att) => (att.in && att.out ? Math.max(0, panjang(att.in, att.out) - att.brk) : 0);
export const lengkapHadir = (att) => !!att && (att.st !== 'hadir' || !!(att.in && att.out));
// Shift yang melewati tengah malam dan jam Masuk-nya sudah di tanggal berikutnya (mis. 00.30 untuk shift 22.00).
export const masukBesoknya = (plan, jamIn) => plan.end < plan.start && menit(jamIn) < menit(plan.end);
// Kartu shift kemarin yang belum pulang masih perlu tampil hari ini?
export const semalamTerbuka = (att, plan, kini) => att?.st === 'hadir' && !att.out && (kini < menit(att.in) || masukBesoknya(plan, att.in));
export function telatMenit(att, plan) {
  if (!att?.in || !plan.dijadwalkan || plan.kind !== 'kerja') return 0;
  let d = menit(att.in) - menit(plan.start);
  if (d < -720) d += 1440;
  if (d > 720) d -= 1440;
  return Math.max(0, d);
}
export const JAM_MINGGU = 40 * 60;
// Menit hari itu yang berada di atas 40 jam kerja normal dalam minggu Senin sampai Minggu (UU 27/2026 Pasal 115).
// np = menit normal hari itu. Hari sebelumnya ikut menjumlah. Hari yang gajinya sudah ditutup ikut menjumlah
// sebesar menit biasanya, juga kalau letaknya sesudah hari ini (periode yang ditutup mendahului).
function menitMingguan(data, emp, day, np) {
  const awal = senin(day);
  // Jalan pintas: kalau semua jam hadir minggu itu pun tidak lewat 40 jam, tidak perlu menyusun rencana tiap hari.
  let batas = np;
  for (let i = 0; i < 7; i += 1) {
    const d = geser(awal, i);
    const a = d === day ? null : data.att.get(kunciHari(emp.id, d));
    if (a?.st === 'hadir') batas += durasiKerja(a);
  }
  if (batas <= JAM_MINGGU) return 0;
  let sebelum = 0;
  for (let i = 0; i < 7; i += 1) {
    const d = geser(awal, i);
    if (d === day) continue;
    const c = bekuPada(data, emp.id, d);
    if (c) {
      const x = c.snap.days.find((y) => y.day === d);
      if (x && x.kind === 'kerja' && x.st === 'hadir') sebelum += Math.min(x.work, x.normal) - x.minggu;
      continue;
    }
    if (d > day || !bekerjaPada(emp, d)) continue;
    const a = data.att.get(kunciHari(emp.id, d));
    if (a?.st !== 'hadir') continue;
    const p = rencana(data, emp, d);
    if (p.kind === 'kerja') sebelum += Math.min(durasiKerja(a), p.normal);
  }
  return Math.max(0, Math.min(np, sebelum + np - JAM_MINGGU));
}
export function infoHari(data, emp, day) {
  const plan = rencana(data, emp, day);
  const att = data.att.get(kunciHari(emp.id, day)) || null;
  const work = att?.st === 'hadir' ? durasiKerja(att) : 0;
  // Hari yang gajinya sudah ditutup dibaca dari salinan bekunya.
  const beku = hariBeku(data, emp.id, day);
  if (beku) {
    const usulBeku = beku.kind === 'kerja' ? Math.max(0, beku.work - beku.normal) + beku.minggu : beku.work;
    return { day, plan, att, work, usul: emp.noOT ? 0 : usulBeku, minggu: beku.minggu, ot: beku.ot, putus: false, diputus: !!att?.ot };
  }
  const kerja = plan.kind === 'kerja';
  const minggu = !emp.noOT && kerja && work ? menitMingguan(data, emp, day, Math.min(work, plan.normal)) : 0;
  const usul = emp.noOT ? 0 : kerja ? Math.max(0, work - plan.normal) + minggu : work;
  // Keputusan gugur kalau jam, jenis hari, atau bagian mingguannya berubah.
  const sah = !!att?.ot && att.ot.work === work && att.ot.normal === plan.normal && att.ot.kind === plan.kind && att.ot.minggu === minggu;
  const ot = !emp.noOT && work && sah ? att.ot.min : 0;
  // Dicatat "tidak bekerja (libur)" waktu itu memang libur, sekarang hari kerja: harus diisi ulang.
  const usang = att?.st === 'libur' && plan.dijadwalkan && !plan.resmi && !plan.ekstra;
  return { day, plan, att, work, usul, minggu, ot, usang, putus: !emp.noOT && work > 0 && usul > 0 && !sah, diputus: sah };
}

// ---------- upah ----------
export function upahPada(emp, day) {
  let w = emp.wages[0];
  for (const x of emp.wages) if (x.from <= day) w = x;
  return w;
}
export const bekerjaPada = (emp, day) => day >= emp.start && (!emp.end || day <= emp.end);

// Siklus gaji yang memuat tanggal itu.
export function siklus(emp, day) {
  if (emp.freq === 'mingguan') {
    const a = geser(day, -((hariMinggu(day) - emp.anchor + 7) % 7));
    return [a, geser(a, 6)];
  }
  const awalBulan = `${day.slice(0, 7)}-01`;
  const mulaiDi = (n) => tambahBulan(awalBulan, n, emp.anchor);
  let n = 0;
  if (day < mulaiDi(0)) n = -1;
  return [mulaiDi(n), geser(mulaiDi(n + 1), -1)];
}

export function pengali(kind, days, menitLembur) {
  const tingkat = tingkatLembur(kind, days);
  const bagian = [];
  let w2 = 0;
  let dari = 0;
  for (const [sampai, x2] of tingkat) {
    const n = Math.min(menitLembur, sampai * 60) - dari;
    if (n <= 0) break;
    w2 += n * x2;
    dari += n;
    const akhir = bagian.at(-1);
    if (akhir && akhir[0] === x2 / 2) akhir[1] += n; else bagian.push([x2 / 2, n]);
  }
  return { w2, bagian };
}
export const tulisPengali = (bagian) => bagian.map(([k, m]) => `${String(k).replace('.', ',')}x selama ${tulisMenit(m)}`).join(', ');

// Dasar upah sebulan untuk lembur sebagai pecahan [pembilang, penyebut]. T = tunjangan tidak tetap sebulan.
export function dasarSebulan(F, T) {
  return T > 0 && F < 3 * T ? [3 * (F + T), 4] : [F, 1];
}
export const upahLembur = (w2, [num, den]) => bulat(BigInt(w2) * BigInt(num), BigInt(PEMBAGI_SEJAM) * 120n * BigInt(den));
export const upahLemburTarif = (w2, tarif) => bulat(BigInt(w2) * BigInt(tarif), 120n);

// Hadir yang lupa dicatat pulang, dan usulan lembur yang belum diputuskan.
export function menunggu(data, hariIni) {
  const lembur = [];
  const lupa = [];
  const kemarin = geser(hariIni, -1);
  for (const a of data.att.values()) {
    if (a.st !== 'hadir') continue;
    const emp = data.emp.get(a.emp);
    if (!emp || !bekerjaPada(emp, a.day) || bekuPada(data, emp.id, a.day)) continue;
    if (!a.out) { if (a.day < kemarin) lupa.push({ emp, day: a.day }); continue; }
    if (!emp.noOT && infoHari(data, emp, a.day).putus) lembur.push({ emp, day: a.day });
  }
  const urut = (x, y) => (x.day + x.emp.name < y.day + y.emp.name ? -1 : 1);
  return { lembur: lembur.sort(urut), lupa: lupa.sort(urut) };
}

// ---------- kasbon ----------
export function cicilanTerpotong(data, kasbonId) {
  return indeks(data, 'potong', () => {
    const m = new Map();
    for (const c of data.closed.values()) for (const x of c.snap.cuts) if (x.kasbon) m.set(x.kasbon, (m.get(x.kasbon) || 0) + x.amount);
    return m;
  }).get(kasbonId) || 0;
}
export const sisaKasbon = (data, k) => k.amount - jumlah(k.cash) - cicilanTerpotong(data, k.id);

export const JENIS_POTONGAN = {
  denda: 'Denda', ganti: 'Ganti rugi', sewa: 'Sewa', utang: 'Utang atau cicilan', lebih: 'Kelebihan bayar', lain: 'Lain-lain',
};
export const PERLU_SETUJU = {
  denda: 'Denda ini diatur di perjanjian kerja atau peraturan perusahaan',
  ganti: 'Ganti rugi ini sesuai perjanjian kerja atau peraturan perusahaan',
  sewa: 'Ada kesepakatan tertulis soal sewa ini',
  utang: 'Ada kesepakatan tertulis soal utang atau cicilan ini',
};
export const periodeKaryawan = (data, emp) => tutupanPer(data).get(emp) || [];
export const periodeMemuat = (data, emp, day) => periodeKaryawan(data, emp).find((c) => c.from <= day && day <= c.to) || null;

// Periode yang disarankan: sesudah penutupan terakhir, atau siklus yang memuat hari ini.
export function periodeBerikut(data, emp, hariIni) {
  const akhir = periodeKaryawan(data, emp.id).reduce((m, c) => (c.to > m ? c.to : m), '');
  // Belum pernah ditutup: mulai dari catatan hadir paling awal, supaya gaji bulan lalu tidak terlewat.
  let d = akhir ? geser(akhir, 1) : hariIni;
  if (!akhir) { const a = hadirAwal(data, emp.id); if (a && a < d) d = a; }
  if (emp.end && d > emp.end) d = emp.end;
  if (d < emp.start) d = emp.start;
  return rentangPeriode(data, emp, d);
}
// Periode yang memuat hari itu: siklusnya, dipangkas supaya tidak menimpa periode yang sudah ditutup.
export function rentangPeriode(data, emp, day) {
  const ada = periodeMemuat(data, emp.id, day);
  if (ada) return { from: ada.from, to: ada.to, cycle: ada.snap.cycle };
  const cycle = siklus(emp, day);
  let [from, to] = cycle;
  for (const c of periodeKaryawan(data, emp.id)) {
    if (c.to < day && c.to >= from) from = geser(c.to, 1);
    if (c.from > day && c.from <= to) to = geser(c.from, -1);
  }
  return { from, to, cycle };
}
export function hariTerlompat(data, emp, from) {
  const tutupan = periodeKaryawan(data, emp.id);
  const sebelum = tutupan.filter((c) => c.to < from).map((c) => c.to).sort().at(-1);
  let mulai = sebelum ? geser(sebelum, 1) : '';
  if (!sebelum && !tutupan.length) {
    // Belum pernah ditutup: hitung dari catatan hadir paling awal, atau tanggal mulai kalau masih baru.
    mulai = selisih(emp.start, from) <= 62 ? emp.start : from;
    const a = hadirAwal(data, emp.id);
    if (a && a < mulai) mulai = a;
  }
  if (!mulai) return 0;
  let n = 0;
  for (const d of rentang(mulai, geser(from, -1))) if (bekerjaPada(emp, d)) n += 1;
  return n;
}

// Upah bulanan untuk satu komponen (pokok atau tunjangan tetap): sebanding hari kerja terencana.
// hari: [{ v: nilai komponen di hari itu, bayar: boolean }] hanya hari terencana selama masih bekerja.
const porsiBulanan = (hari, P) => (P ? bulat(BigInt(hari.reduce((a, h) => a + (h.bayar ? h.v : 0), 0)), P) : 0);

const hitungPer = (m, key, n) => m.set(key, (m.get(key) || 0) + n);

// Hitung satu periode. data: { emps, shifts, sched, att, kasbon, closed, drafts, libur(Map), liburKv, rusak }
export function hitungGaji(data, emp, range, hariIni) {
  const { from, to, cycle } = range;
  const tahan = [];
  const awas = [];
  const draft = drafUntuk(data, emp.id, from, to);
  const bulananan = emp.pay === 'bulanan';
  const sebulanHari = hariSebulan(emp.pola.days);

  const hari = [];
  const kosong = [];
  const belumPutus = [];
  const usang = [];
  for (const day of rentang(from, to)) {
    if (!bekerjaPada(emp, day)) continue;
    const info = infoHari(data, emp, day);
    hari.push(info);
    if (info.att ? !lengkapHadir(info.att) : info.plan.wajibIsi) kosong.push(day);
    if (info.putus) belumPutus.push(day);
    if (info.usang) usang.push(day);
  }

  // hari dibayar
  const dibayar = (h) => {
    const st = h.att?.st;
    if (st === 'alpa' || st === 'izinT') return false;
    if (st) return true;
    return h.plan.bersama || !h.plan.wajibIsi;
  };
  let presensi = 0;
  const tidakTetap = new Map(); // tarif -> hari hadir
  const harian = new Map(); // tarif -> hari dibayar
  const jam = new Map(); // tarif -> menit
  let tidakDibayar = 0;
  for (const h of hari) {
    const w = upahPada(emp, h.day);
    const st = h.att?.st;
    if (st === 'hadir') { presensi += 1; if (w.daily) hitungPer(tidakTetap, w.daily, 1); }
    if (h.plan.terencana && !dibayar(h)) tidakDibayar += 1;
    const cuti = st === 'sakit' || st === 'cuti' || st === 'izinB' || (!st && h.plan.bersama && h.plan.dijadwalkan);
    const liburDibayar = h.plan.liburKerja && emp.holidayPaid;
    if (emp.pay === 'harian') {
      let n = 0;
      if (liburDibayar) n = 1;
      else if (h.plan.terencana && (cuti || st === 'hadir')) n = 1;
      // golongan tanpa upah lembur yang tetap masuk di hari istirahat atau libur: upah harian
      if (emp.noOT && st === 'hadir' && h.plan.kind !== 'kerja') n += 1;
      if (n) hitungPer(harian, w.base, n);
    } else if (emp.pay === 'jam') {
      let m = 0;
      const rencanaMenit = Math.min(h.plan.menitRencana, h.plan.normal);
      if (st === 'hadir') {
        m = emp.noOT ? h.work : h.plan.kind === 'kerja' ? Math.max(0, Math.min(h.work - h.ot, h.plan.normal)) : 0;
        if (liburDibayar) m += rencanaMenit;
      } else if (liburDibayar || (cuti && h.plan.terencana)) m = rencanaMenit;
      if (m) hitungPer(jam, w.base, m);
    }
  }

  const upah = [];
  const tambah = (label, detail, amount, extra = {}) => upah.push({ label, detail, amount, ...extra });
  if (bulananan) {
    let P = 0;
    for (const day of rentang(cycle[0], cycle[1])) if (rencana(data, emp, day).terencana) P += 1;
    if (!P) tahan.push('Tidak ada satu pun hari kerja di jadwal periode ini, jadi upah bulanan tidak bisa dihitung. Periksa jadwalnya.');
    const terencana = hari.filter((h) => h.plan.terencana);
    const porsi = (k) => porsiBulanan(terencana.map((h) => ({ v: upahPada(emp, h.day)[k], bayar: dibayar(h) })), P);
    const det = `${terencana.length - tidakDibayar} dari ${P} hari kerja dibayar${tidakDibayar ? `, ${tidakDibayar} tidak dibayar` : ''}`;
    tambah('Upah pokok', det, porsi('base'));
    if (terencana.some((h) => upahPada(emp, h.day).fixed)) tambah('Tunjangan tetap', det, porsi('fixed'));
  }
  for (const [tarif, n] of harian) tambah('Upah harian', `${n} hari x ${rupiah(tarif)}`, tarif * n);
  for (const [tarif, m] of jam) tambah('Upah per jam', `${tulisMenit(m)} x ${rupiah(tarif)} per jam`, bulat(BigInt(m) * BigInt(tarif), 60));
  let T = 0;
  for (const [tarif, n] of tidakTetap) {
    tambah('Tunjangan hari hadir', `${n} hari x ${rupiah(tarif)}`, tarif * n);
    T += tarif * n;
  }
  const pokokTetap = jumlah(upah.filter((x) => x.label !== 'Tunjangan hari hadir'));

  // lembur
  const penuh = emp.freq === 'bulanan' && from === cycle[0] && to === cycle[1] && emp.start <= from && (!emp.end || emp.end >= to);
  const lembur = [];
  for (const h of hari) {
    if (!h.ot) continue;
    const w = upahPada(emp, h.day);
    const { w2, bagian } = pengali(h.plan.kind, emp.pola.days, h.ot);
    let amount;
    let dasar;
    if (emp.pay === 'jam') {
      amount = upahLemburTarif(w2, w.base);
      dasar = `${rupiah(w.base)} per jam`;
    } else {
      const F = bulananan ? w.base + w.fixed : w.base * sebulanHari;
      const Th = w.daily ? (penuh ? T : Math.max(T, w.daily * sebulanHari)) : 0;
      const d = dasarSebulan(F, Th);
      amount = upahLembur(w2, d);
      dasar = `${rupiah(bulat(d[0], d[1]))} sebulan / 173`;
    }
    const asal = h.minggu ? `; hari ini lewat 40 jam seminggu: ${tulisMenit(h.minggu)}` : '';
    lembur.push({ day: h.day, kind: h.plan.kind, min: h.ot, pengali: tulisPengali(bagian) + asal, dasar, amount });
    if (h.plan.kind === 'kerja' && h.ot > BATAS_LEMBUR_HARI) awas.push(`Lembur ${tulisHari(h.day)} lewat batas 4 jam sehari (${tulisMenit(h.ot)}). Tetap dibayar.`);
  }
  if (lembur.length) tambah('Upah lembur', `${tulisMenit(lembur.reduce((a, x) => a + x.min, 0))}, rincian per tanggal di bawah`, jumlah(lembur));
  for (let s = senin(from); s <= to; s = geser(s, 7)) {
    let n = 0;
    for (let i = 0; i < 7; i += 1) {
      const d = geser(s, i);
      if (!bekerjaPada(emp, d)) continue;
      const h = infoHari(data, emp, d);
      if (h.plan.kind === 'kerja') n += h.ot;
    }
    if (n > BATAS_LEMBUR_MINGGU) awas.push(`Lembur minggu ${tulisHari(s)} lewat batas 18 jam seminggu (${tulisMenit(n)}). Tetap dibayar.`);
  }
  for (const h of hari) {
    if (!h.work) continue;
    const lebih = h.usul - h.ot;
    if (h.diputus && lebih > 0) {
      awas.push(`${tulisHari(h.day)}: ${tulisMenit(lebih)} ${h.plan.kind === 'kerja' ? 'di atas jam normal' : 'di hari istirahat atau libur'} tidak disetujui, jadi tidak dibayar sebagai lembur.`);
    }
  }

  for (const x of draft.extra) {
    const amount = x.type === 'borongan' ? bulat(BigInt(x.qty) * BigInt(x.rate), 100) : x.amount;
    tambah(x.type === 'bonus' ? `Bonus: ${x.name}` : x.type === 'komisi' ? `Komisi: ${x.name}` : `Borongan: ${x.name}`,
      x.type === 'borongan' ? `${tulisSeratus(x.qty)} x ${rupiah(x.rate)}` : '', amount, { id: x.id, type: x.type });
  }
  const gross = jumlah(upah);

  // potongan
  const cuts = [];
  for (const x of emp.percents) {
    const dasar = x.cap ? Math.min(pokokTetap, x.cap) : pokokTetap;
    cuts.push({ kind: 'iuran', label: x.name, detail: `${tulisSeratus(x.bp)}% x ${rupiah(dasar)}`, amount: bulat(BigInt(dasar) * BigInt(x.bp), 10000) });
  }
  for (const x of draft.cuts) cuts.push({ kind: x.kind, id: x.id, label: `${JENIS_POTONGAN[x.kind]}: ${x.name}`, detail: '', amount: x.amount });
  const kasbon = [];
  const daftar = [...data.kasbon.values()].filter((k) => k.emp === emp.id && k.day <= to).sort((a, b) => (a.day + a.id < b.day + b.id ? -1 : 1));
  for (const k of daftar) {
    const sisa = sisaKasbon(data, k);
    if (sisa <= 0) continue;
    const biasa = Math.min(k.inst, sisa);
    const amount = Object.hasOwn(draft.kasbon, k.id) ? Math.min(draft.kasbon[k.id], biasa) : biasa;
    kasbon.push({ id: k.id, day: k.day, pinjam: k.amount, sisa, biasa, amount });
    if (amount) cuts.push({ kind: 'kasbon', kasbon: k.id, label: `Cicilan kasbon ${tulisHari(k.day)}`, detail: `sisa sesudah ini ${rupiah(sisa - amount)}`, amount });
  }
  const iuran = jumlah(cuts.filter((x) => x.kind === 'iuran'));
  const potong50 = jumlah(cuts.filter((x) => x.kind !== 'iuran'));
  const upah50 = Math.max(0, gross - jumlah(upah.filter((x) => x.type === 'bonus')) - iuran);
  const maks50 = Math.floor(upah50 / 2);
  const net = gross - jumlah(cuts);

  // penahan penutupan
  // Yang berhenti boleh digaji sejak hari terakhirnya, tidak menunggu periode habis.
  const selesai = emp.end && emp.end < to ? emp.end : to;
  if (selesai > hariIni) tahan.push(`Periode baru selesai ${tulisHari(selesai)}. Gaji ditutup pada atau sesudah hari itu.`);
  const tahun = tahunBelumSiap(data.liburKv, from, to);
  if (tahun.length) tahan.push(`Daftar libur tahun ${tahun.join(' dan ')} belum diisi. Buka Data, bagian Hari libur, isi lalu nyatakan lengkap.`);
  if (selisih(from, to) > 30) tahan.push('Periode lebih dari 1 bulan.');
  if (!hari.length) tahan.push('Tidak ada hari kerja karyawan ini di periode itu.');
  if (kosong.length) tahan.push(`${kosong.length} hari belum diisi atau belum pulang: ${kosong.slice(0, 6).map(tulisHari).join(', ')}${kosong.length > 6 ? ' dan lainnya' : ''}.`);
  if (usang.length) tahan.push(`${usang.length} hari dicatat "tidak bekerja (libur)" padahal sekarang hari kerja: ${usang.slice(0, 6).map(tulisHari).join(', ')}. Isi ulang hari itu.`);
  if (belumPutus.length) tahan.push(`${belumPutus.length} usulan lembur belum diputuskan: ${belumPutus.slice(0, 6).map(tulisHari).join(', ')}${belumPutus.length > 6 ? ' dan lainnya' : ''}.`);
  if (potong50 > maks50) tahan.push(`Potongan ${rupiah(potong50)} melebihi 50% upah pembayaran ini. Paling banyak ${rupiah(maks50)}. Turunkan cicilan kasbon atau potongan.`);
  if (net < 0) tahan.push(`Gaji bersih jadi minus ${rupiah(-net)}. Kurangi potongan.`);
  if (data.rusak?.some((r) => r.row?.emp === emp.id || r.store === 'emp')) tahan.push('Ada catatan rusak milik karyawan ini. Angkanya belum bisa dipercaya. Pulihkan dari cadangan yang baik.');
  if ([...data.closed.values()].some((c) => c.emp === emp.id && c.from <= to && c.to >= from && c.from !== from)) tahan.push('Periode ini menimpa periode yang sudah ditutup.');
  const lompat = hariTerlompat(data, emp, from);

  return {
    emp: emp.id, from, to, cycle, hari, kosong, belumPutus, upah, lembur, cuts, kasbon, gross, net, maks50, potong50, presensi, tidakDibayar, tahan, awas, lompat,
  };
}

// Salinan lengkap yang dibekukan saat periode ditutup.
// Baris tambahan yang tanggal acuannya jatuh di periode itu. kasbon: { idKasbon: potongan paling kecil yang diminta }.
// Acuan di luar masa kerja ditarik ke hari kerja terdekat, supaya tidak jatuh di periode yang tidak bisa ditutup.
export const hariDraf = (emp, day) => (day < emp.start ? emp.start : emp.end && day > emp.end ? emp.end : day);
export function drafUntuk(data, empId, from, to) {
  const d = data.drafts.get(empId);
  const emp = data.emps.get(empId);
  const pas = (x) => { const day = hariDraf(emp, x.day); return day >= from && day <= to; };
  const kasbon = {};
  for (const x of d?.kasbon.filter(pas) || []) kasbon[x.id] = Math.min(x.amount, kasbon[x.id] ?? x.amount);
  return { extra: d?.extra.filter(pas) || [], cuts: d?.cuts.filter(pas) || [], kasbon };
}
export function bekukan(data, emp, h) {
  return {
    name: emp.name, role: emp.role, pay: emp.pay, status: emp.status, cycle: h.cycle,
    days: h.hari.map((x) => ({
      day: x.day, st: x.att?.st || '', in: x.att?.in || '', out: x.att?.out || '', work: x.work, ot: x.ot, kind: x.plan.kind, normal: x.plan.normal, minggu: x.minggu, jadwal: x.plan.dijadwalkan, ekstra: x.plan.ekstra,
    })),
    upah: h.upah.map(({ label, detail, amount, type }) => ({ label, detail, amount, ...(type ? { type } : {}) })),
    lembur: h.lembur, cuts: h.cuts.map(({ kind, label, detail, amount, kasbon }) => ({ kind, label, detail, amount, ...(kasbon ? { kasbon } : {}) })),
    kasbon: h.kasbon.map((k) => ({ id: k.id, day: k.day, sisa: k.sisa - k.amount })),
    gross: h.gross, net: h.net,
  };
}
// Sisa semua kasbon karyawan sesudah periode itu, untuk slip.
export const sisaDiSlip = (snap) => snap.kasbon.reduce((a, k) => a + k.sisa, 0);
