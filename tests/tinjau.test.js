// Satu tes per temuan tinjauan putaran 1. Semua angka dihitung dengan tangan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { siapkan, orang, hadir, tandai, putus, isiPenuh, gaji, tutup, geser, POLA6 } from './bantu.js';
import * as H from '../js/hitung.js';
import * as T from '../js/thr.js';
import { BATAS } from '../js/skema.js';

const baca = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const PAGI = { id: 'sp', name: 'Pagi', code: 'P', color: 0, start: '08:00', end: '16:00', brk: 60, min: 0 };
const karyawan = async (repo, e) => (await repo.muat()).emp.get(e.id);
const tutupThr = async (repo, id) => {
  const s = await repo.muat();
  const t = s.thr.get(id);
  await repo.tutupThr(id, t.v, repo.barisThr(s, t).reduce((a, r) => a + r.amount, 0));
};
const daftarThr = async (repo, id, name, day, emp) => {
  await repo.buatThr({ id, name, day });
  await repo.anggotaThr(id, 1, emp.id, {});
};

test('1. THR masa kerja 13 dan 38 bulan bisa ditutup, dibayar 1 bulan upah', async () => {
  for (const [start, bulan] of [['2026-02-10', 13], ['2024-01-01', 38]]) {
    const { repo } = await siapkan('2027-03-01');
    const e = await orang(repo, { start, base: 3000000, fixed: 300000 });
    await daftarThr(repo, 't1', 'Idul Fitri 2027', '2027-03-10', e);
    let s = await repo.muat();
    assert.equal(repo.barisThr(s, s.thr.get('t1'))[0].hitungBulan, bulan);
    await tutupThr(repo, 't1');
    s = await repo.muat();
    const r = s.thr.get('t1').closed.rows[0];
    assert.deepEqual([r.months, r.amount], [12, 3300000]);
  }
});

test('2. batas berkas pulihkan memuat cadangan terbesar di batas catatan, dengan ruang cukup', async () => {
  // Kasus paling boros per hari: gaji mingguan, lembur tiap hari, 10 potongan persen, jadwal tiap hari, nama panjang.
  const { repo, atur } = await siapkan('2027-04-05');
  await repo.simpanShift({ ...PAGI, id: 'a'.repeat(24) });
  const percents = Array.from({ length: 10 }, (_, i) => ({ name: `Potongan bernama sangat panjang ${i}`.padEnd(40, 'x'), bp: 10, cap: 0 }));
  const e = await orang(repo, { id: 'b'.repeat(24), name: 'N'.repeat(40), role: 'R'.repeat(40), pay: 'harian', base: 999999, daily: 99999, freq: 'mingguan', anchor: 1, start: '2027-04-05', percents });
  atur('2027-05-10', '23:30');
  let hari = 0;
  for (let w = 0; w < 4; w += 1) {
    const awal = geser('2027-04-05', 7 * w);
    for (let i = 0; i < 7; i += 1) {
      const d = geser(awal, i);
      await repo.setJadwal(e.id, d, 'a'.repeat(24));
      await hadir(repo, e, d, '08:00', '22:00', 60);
      await putus(repo, e, d);
      hari += 1;
    }
    await tutup(repo, e, awal, { lompatOk: true });
  }
  const file = await repo.cadangan();
  const perHari = Buffer.byteLength(JSON.stringify(file)) / hari;
  const terbesar = perHari * BATAS.hadir + 100 * (BATAS.jadwal - BATAS.hadir);
  assert.ok(BATAS.berkas >= terbesar * 1.25, `terbesar ${Math.round(terbesar / 1048576)} MB, batas ${Math.round(BATAS.berkas / 1048576)} MB`);
});

test('2b. jadwal juga dibatasi jumlahnya', async () => {
  const { repo } = await siapkan('2027-04-30');
  const e = await orang(repo);
  const asli = BATAS.jadwal;
  BATAS.jadwal = 3;
  try {
    await assert.rejects(repo.setJadwal(e.id, '2027-04-05', 'P'), /Jadwal sudah penuh/);
  } finally { BATAS.jadwal = asli; }
});

// Maret 2027 ditutup pada Rabu 31; minggu 29 Maret sampai 4 April terbelah.
async function lintas(pay, lewatSalin) {
  const { repo, atur } = await siapkan('2027-03-31');
  await repo.simpanShift(PAGI);
  const e = await orang(repo, { pay, base: pay === 'harian' ? 120000 : 3460000, holidayPaid: true });
  await isiPenuh(repo, e, '2027-03-01', '2027-03-30');
  await tandai(repo, e, '2027-03-29', 'sakit');
  await hadir(repo, e, '2027-03-31', '08:00', '16:00');
  if (lewatSalin) await repo.setJadwal(e.id, '2027-03-27', 'sp'); // isi minggu lalu supaya bisa disalin
  await tutup(repo, e, '2027-03-01', { lompatOk: true });
  atur('2027-04-30');
  if (lewatSalin) {
    await repo.salinMinggu('2027-03-29');
    await repo.setJadwal(e.id, '2027-04-04', 'sp');
  } else await repo.setJadwal(e.id, '2027-04-04', 'sp');
  await isiPenuh(repo, e, '2027-04-01', '2027-04-30');
  for (const d of ['2027-04-01', '2027-04-02', '2027-04-03', '2027-04-04']) {
    const s = await repo.muat();
    if (H.infoHari(s, s.emp.get(e.id), d).putus) await putus(repo, e, d);
  }
  const s = await repo.muat();
  return { minggu: H.infoHari(s, s.emp.get(e.id), '2027-04-04'), h: await gaji(repo, e, '2027-04-10') };
}
test('3. kerja Minggu di minggu yang melintasi periode tertutup dibayar sebagai hari istirahat', async () => {
  const b = await lintas('bulanan');
  assert.deepEqual([b.minggu.plan.kind, b.minggu.usul], ['istirahat', 420]);
  assert.equal(b.h.lembur.reduce((a, x) => a + x.amount, 0), 280000);
  assert.equal((await lintas('harian')).h.gross, 3242775);
  assert.equal((await lintas('bulanan', true)).minggu.plan.kind, 'istirahat');
});

test('4. masuk atau berhenti di tengah minggu dengan tabel: pembagi tidak menyusut', async () => {
  for (const [o, hariShift, net] of [[{ start: '2027-04-15' }, '2027-04-15', 1300000], [{ end: '2027-04-05', endWhy: 'sendiri' }, '2027-04-05', 400000]]) {
    const { repo } = await siapkan('2027-04-30');
    await repo.simpanShift(PAGI);
    const e = await orang(repo, { base: 2600000, ...o });
    await repo.setJadwal(e.id, hariShift, 'sp');
    await isiPenuh(repo, e, '2027-04-01', '2027-04-30');
    assert.equal((await gaji(repo, e, hariShift)).net, net);
  }
});

test('5. isian salah dijelaskan apa adanya; pesan penyimpanan penuh hanya untuk galat penyimpanan', async () => {
  const G = await import('../js/galat.js');
  assert.equal(G.jelaskan(new G.Ditolak('Persen potongan belum benar.')), 'Persen potongan belum benar.');
  for (const name of ['QuotaExceededError', 'AbortError', 'UnknownError', 'InvalidStateError']) assert.equal(G.jelaskan(new DOMException('x', name)), G.GAGAL_SIMPAN, name);
  assert.equal(G.jelaskan(new TypeError('x is undefined')), G.GALAT_LAIN);
  for (const f of readdirSync(new URL('../js', import.meta.url))) {
    if (/^(view-|ui\.js|cetak\.js)/.test(f)) assert.doesNotMatch(baca(`js/${f}`), /new Error\((?!'Browser menolak)/, f);
  }
});

test('6. shift malam dengan Masuk sesudah 00.00: kartu tetap ada, Pulang diterima, menit benar', async () => {
  const { repo, atur } = await siapkan('2027-04-05', '12:00');
  await repo.simpanShift({ id: 'sm', name: 'Malam', code: 'M', color: 4, start: '22:00', end: '06:00', brk: 60, min: 0 });
  const e = await orang(repo);
  const f = await orang(repo);
  for (const x of [e, f]) await repo.setJadwal(x.id, '2027-04-05', 'sm');
  atur('2027-04-06', '00:30');
  await repo.masuk(e.id, '2027-04-05');
  atur('2027-04-06', '06:00');
  let s = await repo.muat();
  const plan = H.rencana(s, e, '2027-04-05');
  assert.equal(H.semalamTerbuka(s.att.get(`${e.id}|2027-04-05`), plan, 360), true);
  await repo.pulang(e.id, '2027-04-05');
  s = await repo.muat();
  assert.equal(H.infoHari(s, e, '2027-04-05').work, 270);
  // jalur isi manual
  await repo.simpanHadir({ emp: f.id, day: '2027-04-05', v: 0, st: 'hadir', in: '00:30', out: '06:00', brk: 60 });
  s = await repo.muat();
  assert.equal(H.infoHari(s, f, '2027-04-05').work, 270);
  atur('2027-04-06', '03:00');
  await assert.rejects(repo.simpanHadir({ emp: f.id, day: '2027-04-05', v: 1, st: 'hadir', in: '00:30', out: '05:00', brk: 0 }), /belum terjadi/);
});

test('7. yang berhenti dalam 30 hari lalu diarsipkan tetap muncul di daftar THR', async () => {
  const { repo } = await siapkan('2027-03-01');
  const baru = await orang(repo, { name: 'Baru', end: '2027-02-20', endWhy: 'phk' });
  const lama = await orang(repo, { name: 'Lama', end: '2026-12-01', endWhy: 'phk' });
  for (const x of [baru, lama]) await repo.arsipKaryawan(x.id, 1, true);
  await repo.buatThr({ id: 't1', name: 'Idul Fitri 2027', day: '2027-03-10' });
  const s = await repo.muat();
  assert.deepEqual(T.calonThr(s, s.thr.get('t1')).map((x) => x.name), ['Baru']);
});

test('8. tanggal berhenti atau mulai tidak boleh mengubah hari di periode tertutup', async () => {
  const { repo, atur } = await siapkan('2027-04-10');
  const e = await orang(repo, { base: 2600000, end: '2027-04-10', endWhy: 'kontrak', status: 'kontrak', start: '2027-04-05' });
  await isiPenuh(repo, e, '2027-04-05', '2027-04-09');
  await hadir(repo, e, '2027-04-10', '08:00', '13:00', 0);
  await tutup(repo, e, '2027-04-05', { lompatOk: true });
  atur('2027-05-31');
  const cur = await karyawan(repo, e);
  await assert.rejects(repo.simpanKaryawan({ ...cur, end: '', endWhy: '' }), /sudah ditutup.*Buka lagi/);
  await assert.rejects(repo.simpanKaryawan({ ...cur, end: '2027-04-08' }), /sudah ditutup|di luar masa kerja/);
  await assert.rejects(repo.simpanKaryawan({ ...cur, start: '2027-04-01', wages: [{ ...cur.wages[0], from: '2027-04-01' }] }), /sudah ditutup.*Buka lagi/);
  await repo.simpanKaryawan({ ...cur, name: 'Ganti nama' });
});

test('9. bonus dan potongan draf tidak hilang atau dobel saat tanggal mulai periode diganti', async () => {
  const { repo } = await siapkan('2027-06-30');
  const e = await orang(repo, { base: 2600000 });
  await repo.tambahBaris(e.id, '2027-04-01', { id: 'b1', type: 'bonus', name: 'Target', amount: 500000 });
  await repo.tambahBaris(e.id, '2027-04-01', { id: 'p1', type: 'lebih', name: 'Kelebihan', amount: 1000 });
  for (const anchor of [2, 26, 16]) {
    const cur = await karyawan(repo, e);
    await repo.simpanKaryawan({ ...cur, anchor });
    const s = await repo.muat();
    const em = s.emp.get(e.id);
    const dapat = [];
    let d = '2027-02-01';
    while (d < '2027-07-01') {
      const h = H.hitungGaji(s, em, H.rentangPeriode(s, em, d), repo.hariIni());
      for (const x of h.upah) if (x.id === 'b1') dapat.push(h.from);
      for (const x of h.cuts) if (x.id === 'p1') dapat.push(h.from);
      d = new Date(Date.parse(h.to) + 86400000).toISOString().slice(0, 10);
    }
    assert.equal(dapat.length, 2, `anchor ${anchor}: ${dapat}`);
    assert.equal(dapat[0], dapat[1]);
  }
  // dibuang dari periode tempat ia tampil sekarang
  const s = await repo.muat();
  const em = s.emp.get(e.id);
  const r = H.rentangPeriode(s, em, '2027-04-15');
  await repo.hapusBaris(e.id, r.from, 'b1');
  assert.ok(!(await gaji(repo, e, '2027-04-15')).upah.some((x) => x.id === 'b1'));
});

test('10. tampilan tidak menulis rupiah tanpa lewat penyamaran', () => {
  for (const f of readdirSync(new URL('../js', import.meta.url))) {
    if (/^view-/.test(f)) assert.doesNotMatch(baca(`js/${f}`), /\brupiah\(/, f);
  }
});

test('11. THR sekali setahun per orang; orang lain dengan hari raya berdekatan boleh', async () => {
  const { repo, atur } = await siapkan('2027-03-01');
  const a = await orang(repo);
  const b = await orang(repo);
  await daftarThr(repo, 'n', 'Nyepi 2027', '2027-03-08', a);
  await daftarThr(repo, 'i', 'Idul Fitri 2027', '2027-03-10', b);
  await daftarThr(repo, 'l', 'Lebaran', '2027-03-11', a);
  await tutupThr(repo, 'n');
  await tutupThr(repo, 'i');
  await assert.rejects(tutupThr(repo, 'l'), /sudah dapat THR.*Nyepi 2027/);
  atur('2028-03-01');
  await daftarThr(repo, 'i28', 'Idul Fitri 2028', '2028-02-27', a);
  await tutupThr(repo, 'i28');
});

test('12. "tidak bekerja (libur)" di hari yang bukan lagi libur menahan penutupan', async () => {
  const { repo } = await siapkan('2027-04-30');
  const e = await orang(repo, { pay: 'harian', base: 120000 });
  await repo.aturLibur('tambah', { day: '2027-04-07', name: 'Uji' });
  await tandai(repo, e, '2027-04-07', 'libur');
  await isiPenuh(repo, e, '2027-04-01', '2027-04-30');
  await hadir(repo, e, '2027-04-30', '08:00', '16:00');
  assert.deepEqual((await gaji(repo, e, '2027-04-10')).tahan, []);
  await repo.aturLibur('hapus', { day: '2027-04-07' });
  assert.match((await gaji(repo, e, '2027-04-10')).tahan.join(' '), /7 Apr 2027/);
});

test('13. teks golongan tanpa lembur memuat syarat PP 35/2021 Pasal 27 ayat 3', () => {
  for (const f of ['js/view-karyawan.js', 'js/aturan.js']) {
    const s = baca(f);
    for (const kata of [/pelaksana/, /waktu kerja(nya)? tidak dapat dibatasi/, /upah lebih tinggi/]) assert.match(s, kata, `${f} ${kata}`);
  }
});

test('14. angka dan tanggal di cetakan tidak terpotong ke baris lain', () => {
  const cetak = baca('css/style.css').split('@media print')[1];
  assert.match(cetak, /\.cetak \.angka[^{]*\{[^}]*white-space: nowrap/);
  assert.match(cetak, /\.p-daftar[^{]*\{[^}]*overflow-wrap: normal/);
});

// Batas waktu diukur terhadap kerja acuan di mesin yang sama, supaya mesin yang sedang sibuk tidak menggagalkan tes.
const waktuCpu = (fn) => { const c = process.cpuUsage(); fn(); const u = process.cpuUsage(c); return (u.user + u.system) / 1000; };
const acuan = () => {
  const m = new Map();
  for (let i = 0; i < 300000; i += 1) {
    const k = `e${i % 100}|${new Date(1e12 + (i % 3000) * 86400000).toISOString().slice(0, 10)}`;
    m.set(k, (m.get(k) || 0) + 1);
  }
};

test('15. pulihkan menulis berkelompok, dan usulan lembur pada data besar cepat', async () => {
  const { db, repo } = await siapkan('2027-12-31', '23:00');
  const ids = [];
  for (let i = 0; i < 100; i += 1) ids.push((await orang(repo, { name: `N${i}`, start: '2027-01-01' })).id);
  for (const emp of ids) {
    for (let t = Date.UTC(2027, 0, 1); t <= Date.UTC(2027, 11, 30); t += 86400000) {
      const day = new Date(t).toISOString().slice(0, 10);
      db.data.get('att').set(`${emp}|${day}`, { id: `${emp}|${day}`, v: 1, emp, day, st: 'hadir', in: '08:00', out: '16:00', brk: 60, inEdit: false, outEdit: false, ot: null });
    }
  }
  db.data.get('kv').set('rev', { k: 'rev', v: 9999 });
  const s = await repo.muat();
  let n = 0;
  const ms = waktuCpu(() => { n = H.menunggu(s, '2027-12-31').lembur.length; });
  const rasio = ms / waktuCpu(acuan);
  assert.ok(n > 0);
  // kode lama (hitung ulang minggu per hari) sekitar 7 kali acuan, kode sekarang sekitar 2
  assert.ok(rasio < 4, `menunggu ${Math.round(ms)} ms, ${rasio.toFixed(1)} kali acuan, untuk ${s.att.size} catatan`);
  const file = await repo.cadangan();
  db.writes = 0;
  db.banyak = 0;
  await repo.pulihkan(file);
  assert.ok(db.banyak >= 2, 'pulihkan memakai tulisan berkelompok');
});

test('THR: akhir bulan, 29 Februari, dan harian lepas dengan data bolong', async () => {
  assert.equal(T.masaBulan('2027-01-31', '2027-02-28'), 1);
  assert.equal(T.masaBulan('2027-01-31', '2027-02-27'), 0);
  assert.equal(T.masaBulan('2028-02-29', '2029-02-28'), 12);
  assert.equal(T.masaBulan('2028-02-29', '2029-02-27'), 11);
  assert.equal(T.batasBayar('2028-03-07'), '2028-02-29');
  const { repo } = await siapkan('2027-03-01');
  const e = await orang(repo, { pay: 'harian', status: 'lepas', base: 100000, holidayPaid: false, start: '2026-11-15' });
  await isiPenuh(repo, e, '2027-01-01', '2027-01-31');
  await tutup(repo, e, '2027-01-01', { lompatOk: true });
  await daftarThr(repo, 't', 'Idul Fitri 2027', '2027-03-10', e);
  let s = await repo.muat();
  const r = repo.barisThr(s, s.thr.get('t'))[0];
  assert.deepEqual(r.kurang.map((x) => x.ym), ['2026-12', '2027-02']);
  await assert.rejects(tutupThr(repo, 't'), /belum diisi/);
  await repo.anggotaThr('t', 2, e.id, { hist: { '2026-12': 1000000, '2027-02': 0 } });
  s = await repo.muat();
  const jan = [...s.closed.values()][0].snap.gross;
  const x = repo.barisThr(s, s.thr.get('t'))[0];
  // rata-rata 3 bulan x 3 bulan masa kerja / 12
  assert.equal(x.amount, Math.round(((jan + 1000000) * 3) / 36));
  assert.equal(POLA6.days, 6);
});

// ---------- temuan putaran 2 ----------
test('A. memilih Libur selalu berlaku, juga kalau tidak ada hari kerja lain yang terbuka di minggu itu', async () => {
  const { repo } = await siapkan('2027-04-02');
  const e = await orang(repo, { base: 2600000, start: '2027-04-03' });
  await repo.setJadwal(e.id, '2027-04-03', '');
  let s = await repo.muat();
  assert.equal(H.rencana(s, e, '2027-04-03').dijadwalkan, false);
  await repo.setJadwal(e.id, '2027-04-03', 'P');
  s = await repo.muat();
  assert.equal(H.rencana(s, e, '2027-04-03').dijadwalkan, true);
  assert.equal(s.sched.size, 1);

  const b = await siapkan('2027-04-30');
  const f = await orang(b.repo, { base: 2600000 });
  await isiPenuh(b.repo, f, '2027-04-01', '2027-04-29');
  await hadir(b.repo, f, '2027-04-30', '08:00', '16:00');
  await tutup(b.repo, f, '2027-04-10', { lompatOk: true });
  await b.repo.setJadwal(f.id, '2027-05-01', '');
  s = await b.repo.muat();
  assert.equal(H.rencana(s, f, '2027-05-01').dijadwalkan, false);
  assert.equal(H.rencana(s, f, '2027-04-30').dijadwalkan, true);
});

test('A2. seminggu penuh dibuat libur satu per satu tidak kembali ke pola, dan ikut tersalin serta tercadangkan', async () => {
  const { repo } = await siapkan('2027-04-30');
  const e = await orang(repo, { base: 2600000 });
  for (let i = 0; i < 7; i += 1) await repo.setJadwal(e.id, geser('2027-05-03', i), '');
  const kerja = (s, mulai) => Array.from({ length: 7 }, (_, i) => H.rencana(s, e, geser(mulai, i)).dijadwalkan).filter(Boolean).length;
  assert.equal(kerja(await repo.muat(), '2027-05-03'), 0);
  await repo.salinMinggu('2027-05-10');
  assert.equal(kerja(await repo.muat(), '2027-05-10'), 0);
  const file = JSON.parse(JSON.stringify(await repo.cadangan()));
  await repo.pulihkan(file);
  const s = await repo.muat();
  assert.equal(s.rusak.length, 0);
  assert.equal(kerja(s, '2027-05-10'), 0);
  await repo.setJadwal(e.id, '2027-05-05', 'P');
  assert.equal(kerja(await repo.muat(), '2027-05-03'), 1);
});

test('A3. salin minggu yang hari terbukanya libur semua, dan sebulan tanpa hari kerja menahan gaji bulanan', async () => {
  const { repo } = await siapkan('2027-04-30');
  const e = await orang(repo, { base: 2600000 });
  await repo.setJadwal(e.id, '2027-04-24', ''); // Sabtu minggu lalu libur
  await isiPenuh(repo, e, '2027-04-01', '2027-04-29');
  await hadir(repo, e, '2027-04-30', '08:00', '16:00');
  await tutup(repo, e, '2027-04-10', { lompatOk: true });
  await repo.salinMinggu('2027-04-26');
  assert.equal(H.rencana(await repo.muat(), e, '2027-05-01').dijadwalkan, false);

  const b = await siapkan('2027-06-30');
  const f = await orang(b.repo, { base: 2600000 });
  for (let d = '2027-05-31'; d <= '2027-07-04'; d = geser(d, 1)) await b.repo.setJadwal(f.id, d, '');
  const h = await gaji(b.repo, f, '2027-06-10');
  assert.ok(h.tahan.some((x) => /Tidak ada satu pun hari kerja/.test(x)));
});

test('B. hari ke-7 yang dikerjakan tetap tampil dijadwalkan sesudah periode ditutup', async () => {
  const { repo } = await siapkan('2027-04-30');
  await repo.simpanShift(PAGI);
  const e = await orang(repo, { base: 2600000 });
  for (let i = 0; i < 7; i += 1) await repo.setJadwal(e.id, geser('2027-04-05', i), 'sp');
  await isiPenuh(repo, e, '2027-04-01', '2027-04-29');
  await hadir(repo, e, '2027-04-30', '08:00', '16:00');
  for (let i = 0; i < 7; i += 1) {
    const d = geser('2027-04-05', i);
    if (H.infoHari(await repo.muat(), e, d).putus) await putus(repo, e, d);
  }
  const lihat = async () => { const p = H.rencana(await repo.muat(), e, '2027-04-11'); return [p.dijadwalkan, p.ekstra, p.kind, p.terencana, p.shift?.name]; };
  const sebelum = await lihat();
  assert.deepEqual(sebelum, [true, true, 'istirahat', false, 'Pagi']);
  await tutup(repo, e, '2027-04-10', { lompatOk: true });
  assert.deepEqual(await lihat(), sebelum);
});

test('C. bonus karyawan yang berhenti tetap di periode terakhir kerjanya sesudah batas periode diganti', async () => {
  for (const duluan of [true, false]) {
    const { repo } = await siapkan('2027-05-31');
    const berhenti = { end: '2027-04-05', endWhy: 'sendiri' };
    let e = await orang(repo, { base: 2600000, ...(duluan ? berhenti : {}) });
    await isiPenuh(repo, e, '2027-03-01', '2027-04-05');
    await repo.tambahBaris(e.id, '2027-04-01', { id: 'b', type: 'bonus', name: 'Uang pisah', amount: 500000 });
    if (!duluan) await repo.simpanKaryawan({ ...(await karyawan(repo, e)), ...berhenti });
    await repo.simpanKaryawan({ ...(await karyawan(repo, e)), anchor: 10 });
    e = await karyawan(repo, e);
    const akhir = await gaji(repo, e, '2027-04-02');
    assert.equal(akhir.upah.filter((x) => x.type === 'bonus').length, 1);
    assert.equal((await gaji(repo, e, '2027-04-20')).upah.filter((x) => x.type === 'bonus').length, 0);
  }
});

test('C2. masa kerja yang diubah tidak boleh menjatuhkan bonus ke periode tertutup', async () => {
  const { repo } = await siapkan('2027-05-31');
  const e = await orang(repo, { base: 2600000 });
  await isiPenuh(repo, e, '2027-04-01', '2027-04-30');
  await tutup(repo, e, '2027-04-10', { lompatOk: true });
  await repo.tambahBaris(e.id, '2027-05-01', { id: 'b', type: 'bonus', name: 'Mei', amount: 500000 });
  const f = { ...(await karyawan(repo, e)), end: '2027-04-30', endWhy: 'sendiri' };
  await assert.rejects(repo.simpanKaryawan(f), /belum masuk gaji mana pun/);
  await repo.hapusBaris(e.id, '2027-05-01', 'b');
  await repo.simpanKaryawan({ ...f, v: (await karyawan(repo, e)).v });
});

test('D. bonus dari layar yang batas periodenya sudah diganti ditolak', async () => {
  const { repo } = await siapkan('2027-04-30');
  const e = await orang(repo, { base: 2600000 });
  await repo.simpanKaryawan({ ...(await karyawan(repo, e)), anchor: 2 });
  await assert.rejects(repo.tambahBaris(e.id, '2027-04-01', { id: 'b', type: 'bonus', name: 'April', amount: 500000 }), /Batas periode ini sudah berubah/);
  assert.equal((await repo.muat()).draft.size, 0);
});
