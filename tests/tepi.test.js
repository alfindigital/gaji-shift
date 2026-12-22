// Tepi, masukan buruk, gagal simpan, dua tab, cadangan rusak, THR.
import test from 'node:test';
import assert from 'node:assert/strict';
import { siapkan, orang, formulir, hadir, tandai, putus, isiPenuh, gaji, tutup, idUji, POLA5, POLA6 } from './bantu.js';
import { createRepo } from '../js/repo.js';
import { rencana, infoHari, siklus, telatMenit, petaLibur, tahunSiap } from '../js/hitung.js';
import { hitungThr, bulanRata } from '../js/thr.js';
import { bacaRupiah, bacaSeratus, bulat } from '../js/uang.js';
import { hariSah, jamSah, tambahBulan } from '../js/tanggal.js';
import { selCsv } from '../js/teks.js';

const jumlahPotong = (h) => h.cuts.reduce((a, c) => a + c.amount, 0);

test('masukan buruk tidak dibaca jadi angka lain', () => {
  assert.equal(bacaRupiah('1.500'), 1500);
  assert.equal(bacaRupiah('Rp 2.000.000'), 2000000);
  for (const x of ['', '1,5', '1.5', '12a', '-3', '1e5', '1.000.00', '1000000000']) assert.equal(bacaRupiah(x), null, x);
  assert.equal(bacaSeratus('2,5'), 250);
  assert.equal(bacaSeratus('1'), 100);
  for (const x of ['', '1,234', 'x', '-1']) assert.equal(bacaSeratus(x), null, x);
  for (const x of ['2027-02-29', '2027-13-01', '2027-1-1', '', '?']) assert.equal(hariSah(x), false, x);
  for (const x of ['24:00', '8:00', '', '12:60']) assert.equal(jamSah(x), false, x);
  assert.equal(bulat(1, 2), 1);
  assert.equal(bulat(499, 1000), 0);
  for (const x of ['=1+1', '+a', '-a', '@a', ' =a', 'x;=1']) assert.ok(selCsv(x).includes("'"), x);
  assert.equal(selCsv(-5), '-5');
});

test('siklus gaji: tanggal 26, 29, 30, 31 dan mingguan', () => {
  const b = (anchor, d) => siklus({ freq: 'bulanan', anchor }, d);
  assert.deepEqual(b(26, '2027-01-10'), ['2026-12-26', '2027-01-25']);
  assert.deepEqual(b(26, '2027-01-26'), ['2027-01-26', '2027-02-25']);
  assert.deepEqual(b(1, '2027-02-15'), ['2027-02-01', '2027-02-28']);
  assert.deepEqual(b(31, '2027-02-27'), ['2027-01-31', '2027-02-27']);
  assert.deepEqual(b(31, '2027-02-28'), ['2027-02-28', '2027-03-30']);
  assert.deepEqual(b(30, '2027-03-29'), ['2027-02-28', '2027-03-29']);
  assert.deepEqual(b(29, '2028-02-29'), ['2028-02-29', '2028-03-28']);
  assert.deepEqual(siklus({ freq: 'mingguan', anchor: 6 }, '2027-01-01'), ['2026-12-26', '2027-01-01']);
  // setahun penuh tanpa lubang dan tumpang tindih
  for (const anchor of [1, 26, 28, 29, 30, 31]) {
    let [a, z] = b(anchor, '2027-01-01');
    for (let i = 0; i < 14; i += 1) {
      const besok = new Date(Date.parse(z) + 86400000).toISOString().slice(0, 10);
      const [a2, z2] = b(anchor, besok);
      assert.equal(a2, besok, `${anchor} ${a} ${z}`);
      assert.ok((Date.parse(z2) - Date.parse(a2)) / 86400000 <= 30);
      [a, z] = [a2, z2];
    }
  }
  assert.equal(tambahBulan('2027-01-31', 1), '2027-02-28');
});

test('rencana: pola, tabel, hari ke-7, libur resmi, cuti bersama', async () => {
  const { repo } = await siapkan('2027-05-31');
  const e = await orang(repo);
  await repo.simpanShift({ id: 'p', name: 'Pagi', code: 'P1', color: 0, start: '07:00', end: '15:00', brk: 60, min: 0 });
  let s = await repo.muat();
  const r = (d) => rencana(s, s.emp.get(e.id), d);
  assert.deepEqual([r('2027-04-04').kind, r('2027-04-05').kind, r('2027-04-05').source], ['istirahat', 'kerja', 'pola']);
  assert.equal(r('2027-04-10').normal, 300);
  assert.deepEqual([r('2027-04-10').start, r('2027-04-10').end, r('2027-04-10').menitRencana], ['08:00', '14:00', 300]);
  await repo.setJadwal(e.id, '2027-04-05', 'p');
  s = await repo.muat();
  assert.deepEqual([r('2027-04-05').source, r('2027-04-05').start, r('2027-04-06').start, r('2027-04-04').dijadwalkan], ['tabel', '07:00', '08:00', false], 'hari lain disalin dari pola');
  // hari ke-7 di tabel 6 hari: hari libur mingguan pola yang jadi hari istirahat
  await repo.setJadwal(e.id, '2027-04-11', 'p');
  await repo.setJadwal(e.id, '2027-04-05', 'p');
  for (const d of ['06', '07', '08', '09', '10']) await repo.setJadwal(e.id, `2027-04-${d}`, 'p');
  s = await repo.muat();
  assert.deepEqual([r('2027-04-11').kind, r('2027-04-11').ekstra, r('2027-04-10').kind], ['istirahat', true, 'kerja']);
  assert.equal(r('2027-05-01').kind, 'pendek');
  assert.equal(r('2027-03-28').kind, 'resmi');
  // cuti bersama bukan libur resmi
  assert.equal(petaLibur().has('2027-03-09'), false);
  await repo.aturLibur('tambah', { day: '2027-03-09', name: 'Cuti bersama', type: 'bersama' });
  s = await repo.muat();
  assert.deepEqual([r('2027-03-09').kind, r('2027-03-09').wajibIsi, r('2027-03-09').terencana], ['kerja', false, true]);
  await assert.rejects(repo.aturLibur('tambah', { day: '2027-03-10', name: 'x', type: 'bersama' }), /sudah libur resmi/);
  await repo.aturLibur('hapus', { day: '2027-03-09' });
  await repo.aturLibur('hapus', { day: '2027-03-10' });
  s = await repo.muat();
  assert.equal(s.libur.has('2027-03-10'), false, 'libur bawaan bisa dihapus');
  assert.equal(tahunSiap(s.liburKv, 2028), false);
});

test('tahun tanpa daftar libur menahan penutupan', async () => {
  const { repo } = await siapkan('2028-02-05');
  const e = await orang(repo, { start: '2028-01-01' });
  await isiPenuh(repo, e, '2028-01-01', '2028-01-31');
  await assert.rejects(tutup(repo, e, '2028-01-01'), /libur tahun 2028 belum diisi/i);
});

test('hari kosong, belum pulang, lembur belum diputuskan, dan periode belum selesai menahan penutupan', async () => {
  const { repo, atur } = await siapkan('2027-04-30', '23:00');
  const e = await orang(repo);
  await assert.rejects(tutup(repo, e, '2027-04-01'), /belum diisi/);
  await isiPenuh(repo, e, '2027-04-01', '2027-04-30');
  atur('2027-04-29');
  await assert.rejects(tutup(repo, e, '2027-04-01'), /selesai 30 Apr/);
  atur('2027-05-01');
  await assert.rejects(tutup(repo, e, '2027-04-01'), /belum diisi/, 'tanggal 30 belum diisi');
  await hadir(repo, e, '2027-04-30', '08:00', '', 0);
  await assert.rejects(tutup(repo, e, '2027-04-01'), /belum pulang/);
  await hadir(repo, e, '2027-04-30', '08:00', '18:00', 60);
  await assert.rejects(tutup(repo, e, '2027-04-01'), /lembur belum diputuskan/);
  await putus(repo, e, '2027-04-30');
  // jam diubah sesudah diputuskan: diminta lagi
  await hadir(repo, e, '2027-04-30', '07:00', '17:00', 60);
  await assert.rejects(tutup(repo, e, '2027-04-01'), /lembur belum diputuskan/);
  await putus(repo, e, '2027-04-30', 0);
  const h = await tutup(repo, e, '2027-04-01');
  assert.equal(h.lembur.length, 0);
  assert.match(h.awas.join(' '), /tidak disetujui/);
});

test('jadwal atau libur berubah sesudah lembur diputuskan: diminta lagi', async () => {
  const { repo } = await siapkan('2027-05-01');
  const e = await orang(repo);
  await hadir(repo, e, '2027-04-05', '08:00', '18:00', 60, 120);
  await repo.aturLibur('tambah', { day: '2027-04-05', name: 'Libur daerah' });
  const s = await repo.muat();
  const h = infoHari(s, s.emp.get(e.id), '2027-04-05');
  assert.deepEqual([h.putus, h.ot, h.usul], [true, 0, 540]);
});

test('batas 4 jam dan 18 jam memberi peringatan tetapi tetap dibayar; hari istirahat tidak dihitung', async () => {
  const { repo } = await siapkan('2027-05-01');
  const e = await orang(repo);
  for (const d of ['05', '06', '07', '08']) await hadir(repo, e, `2027-04-${d}`, '08:00', '21:00', 60, 300);
  await hadir(repo, e, '2027-04-11', '08:00', '20:00', 60, 660);
  const h = await gaji(repo, e, '2027-04-05');
  assert.equal(h.lembur.length, 5);
  assert.match(h.awas.join(' '), /4 jam sehari/);
  assert.match(h.awas.join(' '), /18 jam seminggu \(20 j\)/);
});

test('golongan tanpa lembur, harian di hari istirahat, per jam dengan cuti', async () => {
  const { repo } = await siapkan('2027-05-01');
  const a = await orang(repo, { noOT: true });
  await hadir(repo, a, '2027-04-05', '08:00', '22:00', 60);
  assert.equal((await gaji(repo, a, '2027-04-05')).lembur.length, 0);
  const b = await orang(repo, { pay: 'harian', base: 100000, holidayPaid: false, start: '2027-04-04' });
  await hadir(repo, b, '2027-04-04', '08:00', '16:00', 60, 420); // Minggu
  const h = await gaji(repo, b, '2027-04-04');
  assert.deepEqual(h.upah.map((x) => x.label), ['Upah lembur'], 'hari istirahat tidak ditambah upah harian');
  assert.equal(h.lembur[0].amount, bulat(14 * 2500000, 173));
  const c = await orang(repo, { pay: 'jam', base: 20000, start: '2027-04-05', holidayPaid: false });
  await tandai(repo, c, '2027-04-05', 'cuti');
  await hadir(repo, c, '2027-04-06', '08:00', '19:00', 60, 180);
  const j = await gaji(repo, c, '2027-04-05');
  assert.equal(j.upah[0].amount, (7 + 7) * 20000);
  assert.equal(j.lembur[0].amount, 110000);
});

test('upah berubah di tengah periode: tiap hari memakai upah hari itu', async () => {
  const { repo } = await siapkan('2027-05-01');
  const e = await orang(repo, { base: 2600000 });
  await repo.simpanKaryawan({ ...e, wages: [...e.wages, { from: '2027-04-16', base: 3900000, fixed: 0, daily: 0 }] });
  await isiPenuh(repo, e, '2027-04-01', '2027-04-30');
  const h = await gaji(repo, e, '2027-04-01');
  // 1-15 April: 13 hari kerja, 16-30: 13 hari kerja (lembur Sabtu tidak ada karena jam pola pendek)
  assert.equal(h.net, 1300000 + 1950000);
});

test('masuk dan berhenti di tengah periode: sebanding hari kerja terencana', async () => {
  const { repo } = await siapkan('2027-05-01');
  const e = await orang(repo, { base: 2600000, start: '2027-04-16' });
  await isiPenuh(repo, e, '2027-04-16', '2027-04-30');
  assert.equal((await gaji(repo, e, '2027-04-16')).net, 1300000);
  const hariKerja = [...(await repo.muat()).att.keys()].map((k) => k.split('|')[1]).sort();
  await assert.rejects(repo.simpanKaryawan({ ...e, end: '2027-04-20', endWhy: 'sendiri' }), /di luar masa kerja/);
  // pembagi 25: masuk 16, alpa 12 dari 13
  const f = await orang(repo, { base: 2600000, start: '2027-04-16', divisor: 'tetap' });
  await isiPenuh(repo, f, '2027-04-16', '2027-04-30');
  for (const d of hariKerja.slice(1)) await tandai(repo, f, d, 'alpa');
  assert.equal((await gaji(repo, f, '2027-04-16')).net, 104000);
});

test('periode: tidak tumpang tindih, lompatan diberi tahu, hanya terakhir yang bisa dibuka, dibayar harus dibatalkan dulu', async () => {
  const { repo } = await siapkan('2027-07-01');
  const e = await orang(repo, { start: '2027-04-01' });
  for (const [a, z] of [['04-01', '04-30'], ['05-01', '05-31'], ['06-01', '06-30']]) await isiPenuh(repo, e, `2027-${a}`, `2027-${z}`);
  await tutup(repo, e, '2027-04-01');
  await assert.rejects(tutup(repo, e, '2027-06-01'), /belum digaji/);
  await tutup(repo, e, '2027-06-01', { lompatOk: true });
  // ganti tanggal mulai periode: tidak menimpa yang sudah ditutup
  const emp = (await repo.muat()).emp.get(e.id);
  await repo.simpanKaryawan({ ...emp, anchor: 26 });
  const h = await gaji(repo, e, '2027-05-10');
  assert.deepEqual([h.from, h.to], ['2027-05-01', '2027-05-25']);
  let s = await repo.muat();
  const april = s.closed.get(`${e.id}|2027-04-01`);
  const juni = s.closed.get(`${e.id}|2027-06-01`);
  await assert.rejects(repo.bukaLagi(april.id, april.v, 'x'), /periode terakhir/);
  await repo.tandaiBayar(juni.id, juni.v, '2027-07-01');
  await assert.rejects(repo.bukaLagi(juni.id, juni.v + 1, 'x'), /Batalkan tanda bayar/);
  await repo.tandaiBayar(juni.id, juni.v + 1, '');
  await assert.rejects(repo.bukaLagi(juni.id, juni.v + 2, ' '), /alasan/);
  await repo.bukaLagi(juni.id, juni.v + 2, 'salah');
  s = await repo.muat();
  assert.equal([...s.log.values()][0].reason, 'salah');
});

test('potongan: perlu persetujuan, gaji bersih tidak minus, iuran di luar 50%', async () => {
  const { repo } = await siapkan('2027-05-01');
  const e = await orang(repo, { base: 2000000, percents: [{ name: 'Iuran', bp: 8000, cap: 0 }] });
  await isiPenuh(repo, e, '2027-04-01', '2027-04-30');
  await assert.rejects(repo.tambahBaris(e.id, '2027-04-01', { id: 'd', type: 'denda', name: 'telat', amount: 5 }), /Centang dulu/);
  await assert.rejects(repo.tambahBaris(e.id, '2027-04-01', { id: 'd', type: 'lain', name: '', amount: 5 }), /Nama/);
  await repo.tambahBaris(e.id, '2027-04-01', { id: 'd', type: 'denda', name: 'telat', amount: 200000, ok: true });
  let h = await gaji(repo, e, '2027-04-01');
  assert.equal(h.net, 200000);
  assert.deepEqual(h.tahan, [], '200.000 = 50% dari 400.000');
  await repo.tambahBaris(e.id, '2027-04-01', { id: 'l', type: 'lain', name: 'x', amount: 300000 });
  h = await gaji(repo, e, '2027-04-01');
  assert.match(h.tahan.join(' '), /minus/);
  await repo.hapusBaris(e.id, '2027-04-01', 'l');
  await repo.tambahBaris(e.id, '2027-04-01', { id: 'b', type: 'borongan', name: 'jahit', qty: 250, rate: 333 });
  await repo.tambahBaris(e.id, '2027-04-01', { id: 'b', type: 'borongan', name: 'jahit', qty: 250, rate: 333 });
  h = await gaji(repo, e, '2027-04-01');
  assert.equal(h.upah.filter((x) => x.type === 'borongan').length, 1, 'ketuk dua kali tetap satu baris');
  assert.equal(h.upah.at(-1).amount, 833);
  assert.equal(h.net, h.gross - jumlahPotong(h));
});

test('catatan hadir: hari depan, jam belum terjadi, hari kerja tidak bisa "libur", masuk dua kali', async () => {
  const { repo, atur } = await siapkan('2027-04-05', '09:00');
  const e = await orang(repo);
  await assert.rejects(tandai(repo, e, '2027-04-06', 'alpa'), /belum tiba/);
  await tandai(repo, e, '2027-04-07', 'cuti');
  await assert.rejects(hadir(repo, e, '2027-04-05', '08:00', '17:00'), /belum terjadi/);
  await assert.rejects(tandai(repo, e, '2027-04-05', 'libur'), /hari kerja/);
  await assert.rejects(hadir(repo, e, '2027-04-03', '08:00', '08:00'), /sama/);
  await assert.rejects(hadir(repo, e, '2027-04-03', '08:00', '09:00', 60), /lebih lama/);
  await repo.masuk(e.id, '2027-04-05');
  await assert.rejects(repo.masuk(e.id, '2027-04-05'), /sudah tercatat/);
  await assert.rejects(repo.pulang(e.id, '2027-04-05'), /baru saja/);
  atur('2027-04-05', '12:00');
  await repo.pulang(e.id, '2027-04-05');
  const s = await repo.muat();
  assert.deepEqual([s.att.get(`${e.id}|2027-04-05`).brk, infoHari(s, s.emp.get(e.id), '2027-04-05').work], [0, 180]);
  assert.equal(telatMenit(s.att.get(`${e.id}|2027-04-05`), rencana(s, s.emp.get(e.id), '2027-04-05')), 60);
  assert.equal(telatMenit({ in: '00:30' }, { dijadwalkan: true, kind: 'kerja', start: '22:00' }), 150);
});

test('isian karyawan diperiksa', async () => {
  const { repo } = await siapkan();
  const coba = (o, pola) => assert.rejects(repo.simpanKaryawan(formulir(o)), pola);
  await coba({ name: ' ' }, /Nama/);
  await coba({ start: '' }, /Tanggal mulai/);
  await coba({ end: '?' }, /Tanggal berhenti/);
  await coba({ end: '2026-02-01' }, /alasan/);
  await coba({ pay: 'harian', holidayPaid: undefined }, /libur resmi/);
  await coba({ status: 'lepas' }, /Harian lepas/);
  await coba({ base: 0 }, /Upah pokok/);
  await coba({ anchor: 32 }, /1 sampai 31/);
  await coba({ pola: { ...POLA6, short: 7 } }, /terpendek/);
  await coba({ pola: { ...POLA5, off: [7] } }, /2 hari libur/);
  await coba({ wages: [{ from: '2026-02-01', base: 1, fixed: 0, daily: 0 }] }, /Upah pertama/);
  await coba({ percents: [{ name: 'x', bp: 0, cap: 0 }] }, /Persen/);
  const e = await orang(repo, { name: 'Ani' });
  await coba({ name: 'ani' }, /nama itu/);
  await assert.rejects(repo.simpanKaryawan({ ...e, v: 9 }), /sudah diubah/);
  await repo.simpanKaryawan({ ...e });
  const s = await repo.muat();
  assert.deepEqual({ ...s.emp.get(e.id), v: e.v }, e, 'menyimpan tanpa mengubah tidak mengubah isi');
});

test('simpan gagal tidak meninggalkan data campuran', async () => {
  const { db, repo } = await siapkan('2027-05-01');
  const e = await orang(repo);
  await isiPenuh(repo, e, '2027-04-01', '2027-04-30');
  const sebelum = db.snapshot();
  db.failCommit = true;
  await assert.rejects(tutup(repo, e, '2027-04-01'), /tiruan/);
  db.failCommit = false;
  assert.equal(db.snapshot(), sebelum);
  assert.equal((await repo.muat()).closed.size, 0, 'cache tidak ikut berubah');
  db.arm(5);
  await assert.rejects(repo.salinMinggu('2027-04-12').then(() => repo.setJadwal(e.id, '2027-05-03', '')), Error);
  db.arm(3);
  await assert.rejects(repo.setJadwal(e.id, '2027-05-03', ''), /tiruan/);
  db.arm(0);
  assert.equal((await repo.muat()).sched.size, 0);
  const file = await repo.cadangan();
  const awal = db.snapshot();
  db.arm(20);
  await assert.rejects(repo.pulihkan(file), /tiruan/);
  assert.equal(db.snapshot(), awal);
  db.arm(0);
});

test('dua tab: isian lama ditolak, angka yang berubah tidak ditutup', async () => {
  const { db, repo, jam } = await siapkan('2027-05-01');
  const tab2 = createRepo({ db, now: () => jam.t, newId: idUji });
  const e = await orang(repo);
  await isiPenuh(repo, e, '2027-04-01', '2027-04-30');
  const h = await gaji(repo, e, '2027-04-01');
  await tab2.tambahBaris(e.id, '2027-04-01', { id: 'x', type: 'bonus', name: 'b', amount: 1000 });
  await assert.rejects(repo.tutup(e.id, '2027-04-01', { net: h.net, gross: h.gross, to: h.to }), /berubah/);
  const s = await repo.muat();
  const a = s.att.get(`${e.id}|2027-04-01`);
  await tab2.simpanHadir({ emp: e.id, day: '2027-04-01', v: a.v, st: 'sakit', in: '', out: '', brk: 0 });
  await assert.rejects(repo.simpanHadir({ emp: e.id, day: '2027-04-01', v: a.v, st: 'alpa', in: '', out: '', brk: 0 }), /sudah diubah/);
  assert.equal((await repo.muat()).att.get(`${e.id}|2027-04-01`).st, 'sakit');
  await tutup(tab2, e, '2027-04-01');
  await assert.rejects(tandai(repo, e, '2027-04-02', 'alpa'), /sudah masuk gaji/);
});

test('cadangan: utuh pulih persis; satu catatan rusak dipisah dan disebut', async () => {
  const { db, repo } = await siapkan('2027-05-01');
  const e = await orang(repo);
  const f = await orang(repo);
  await isiPenuh(repo, e, '2027-04-01', '2027-04-30');
  await repo.tambahKasbon({ id: 'kb', emp: e.id, day: '2027-04-02', amount: 100000, inst: 50000 });
  await tutup(repo, e, '2027-04-01');
  await repo.buatThr({ id: 'th', name: 'Idul Fitri', day: '2027-03-10' });
  const file = JSON.parse(JSON.stringify(await repo.cadangan()));
  const baru = await siapkan('2027-05-01');
  await baru.repo.pulihkan(file);
  const lagi = await baru.repo.cadangan();
  assert.deepEqual(lagi.data, file.data);
  assert.deepEqual(lagi.kv, file.kv);
  // rusak di penyimpanan: cadangan tetap bisa dibuat dan dipulihkan
  db.data.get('att').get(`${e.id}|2027-04-01`).in = 'xx';
  db.data.get('emp').get(f.id).pay = 'lain';
  db.data.get('kv').set('rev', { k: 'rev', v: 9999 });
  let s = await repo.muat();
  assert.equal(s.rusak.length, 2);
  const rusakFile = JSON.parse(JSON.stringify(await repo.cadangan()));
  const p = await baru.repo.pulihkan(rusakFile);
  assert.equal(p.rusak.length, 0, 'yang rusak sudah terpisah di file.rusak');
  assert.equal(rusakFile.rusak.length, 2);
  // berkas diubah tangan
  rusakFile.data.emp.push({ id: 'z' });
  rusakFile.data.closed[0].snap.net += 1;
  const q = baru.repo.periksaCadangan(rusakFile);
  assert.deepEqual(q.rusak.map((r) => r.store).sort(), ['closed', 'emp']);
  for (const x of [null, {}, { app: 'lain' }, { app: 'gaji-shift', versi: 2, data: {} }, { app: 'gaji-shift', versi: 1, data: {} }]) {
    await assert.rejects(baru.repo.pulihkan(x), /cadangan/i);
  }
});

test('catatan rusak milik karyawan menahan penutupan gajinya', async () => {
  const { db, repo } = await siapkan('2027-05-01');
  const e = await orang(repo);
  await isiPenuh(repo, e, '2027-04-01', '2027-04-30');
  db.data.get('att').set(`${e.id}|2027-04-04`, { id: `${e.id}|2027-04-04`, emp: e.id, day: '2027-04-04', st: 'x' });
  db.data.get('kv').set('rev', { k: 'rev', v: 9999 });
  await assert.rejects(tutup(repo, e, '2027-04-01'), /rusak/);
});

test('karyawan bercatatan tidak bisa dihapus, hanya diarsipkan', async () => {
  const { repo } = await siapkan('2027-05-01');
  const e = await orang(repo);
  const f = await orang(repo);
  await tandai(repo, e, '2027-04-05', 'sakit');
  await assert.rejects(repo.hapusKaryawan(e.id), /Arsipkan/);
  await repo.hapusKaryawan(f.id);
  await repo.arsipKaryawan(e.id, 1, true);
  assert.equal((await repo.muat()).emp.get(e.id).arch, true);
});

test('THR: hak menurut status, angka hanya naik, tidak dua kali, beku sesudah ditutup', async () => {
  const { repo } = await siapkan('2027-03-01');
  const e = await orang(repo, { base: 3000000, fixed: 300000, start: '2026-09-10' });
  const berhenti = (status, endWhy, end) => ({ ...e, status, endWhy, end });
  const s = await repo.muat();
  const hak = (x) => hitungThr(s, x, '2027-03-10').wajib;
  assert.equal(hak(berhenti('tetap', 'phk', '2027-02-08')), true);
  assert.equal(hak(berhenti('tetap', 'phk', '2027-02-07')), false);
  assert.equal(hak(berhenti('tetap', 'sendiri', '2027-03-01')), false);
  assert.equal(hak(berhenti('kontrak', 'phk', '2027-03-09')), false);
  assert.equal(hak(berhenti('kontrak', 'kontrak', '2027-03-10')), true);

  await repo.buatThr({ id: 't', name: 'Idul Fitri', day: '2027-03-10' });
  await assert.rejects(repo.buatThr({ id: 't2', name: 'idul fitri', day: '2027-03-11' }), /sudah ada/);
  await assert.rejects(repo.anggotaThr('t', 1, e.id, { months: 4 }), /dinaikkan/);
  await assert.rejects(repo.anggotaThr('t', 1, e.id, { amount: 1649999 }), /tidak boleh di bawah/);
  await repo.anggotaThr('t', 1, e.id, { months: 12, amount: 3500000 });
  let t = (await repo.muat()).thr.get('t');
  assert.equal(repo.barisThr(await repo.muat(), t)[0].amount, 3500000);
  await repo.tutupThr('t', t.v, 3500000);
  await repo.simpanKaryawan({ ...e, name: 'Lain', wages: [{ ...e.wages[0], base: 9000000 }] });
  t = (await repo.muat()).thr.get('t');
  assert.deepEqual([t.closed.rows[0].amount, t.closed.rows[0].name], [3500000, e.name]);
  await assert.rejects(repo.anggotaThr('t', t.v, e.id, null), /sudah ditutup/);
});

test('THR harian lepas: rata-rata dari periode tertutup, bulan tanpa data wajib diisi', async () => {
  const { repo } = await siapkan('2027-03-01');
  const e = await orang(repo, { pay: 'harian', status: 'lepas', base: 100000, holidayPaid: false, start: '2026-12-10' });
  assert.deepEqual(bulanRata(e, '2027-03-10'), ['2027-01', '2027-02']);
  await isiPenuh(repo, e, '2027-01-01', '2027-01-31');
  await tutup(repo, e, '2027-01-01', { lompatOk: true });
  let s = await repo.muat();
  let h = hitungThr(s, s.emp.get(e.id), '2027-03-10');
  assert.deepEqual([h.kurang.map((x) => x.ym), h.amount, h.months], [['2027-02'], 0, 3]);
  await repo.buatThr({ id: 't', name: 'Idul Fitri', day: '2027-03-10' });
  await repo.anggotaThr('t', 1, e.id, {});
  await assert.rejects(repo.tutupThr('t', 2, 0), /belum diisi/);
  s = await repo.muat();
  const januari = [...s.closed.values()][0].snap.gross;
  h = hitungThr(s, s.emp.get(e.id), '2027-03-10', { hist: { '2027-02': 2000001 } });
  assert.equal(h.amount, bulat((januari + 2000001) * 3, 24));
  // satu minggu saja tidak dianggap sebulan penuh
  const w = await orang(repo, { pay: 'harian', status: 'lepas', base: 100000, holidayPaid: false, start: '2026-01-05', freq: 'mingguan', anchor: 1 });
  await isiPenuh(repo, w, '2027-02-01', '2027-02-07');
  await tutup(repo, w, '2027-02-01');
  s = await repo.muat();
  h = hitungThr(s, s.emp.get(w.id), '2027-03-10');
  assert.equal(h.kurang.length, 12);
  assert.equal(h.kurang.at(-1).sebagian, 500000); // 6 Februari libur dan tidak dibayar
});

test('batas 100 karyawan dan 3 tahun catatan tetap lancar', async () => {
  const { db, repo } = await siapkan('2027-12-31', '23:00');
  const ids = [];
  for (let i = 0; i < 100; i += 1) ids.push((await orang(repo, { name: `N${i}`, start: '2025-01-01' })).id);
  await assert.rejects(orang(repo, { name: 'lebih' }), /100 karyawan/);
  const hari = [];
  for (let t = Date.UTC(2025, 0, 1); t <= Date.UTC(2027, 11, 30); t += 86400000) hari.push(new Date(t).toISOString().slice(0, 10));
  for (const emp of ids) {
    for (const day of hari) {
      const id = `${emp}|${day}`;
      db.data.get('att').set(id, { id, v: 1, emp, day, st: 'hadir', in: '08:00', out: '16:00', brk: 60, inEdit: false, outEdit: false, ot: null });
    }
  }
  db.data.get('kv').set('rev', { k: 'rev', v: 100000 });
  let t = performance.now();
  let s = await repo.muat();
  assert.equal(s.att.size, 100 * hari.length);
  t = performance.now();
  await repo.masuk(ids[0], '2027-12-31');
  await repo.muat();
  assert.ok(performance.now() - t < 1500, 'menyimpan satu catatan tidak memuat ulang semuanya');
  t = performance.now();
  s = await repo.muat();
  for (const id of ids) await gaji(repo, s.emp.get(id), '2027-12-01');
  assert.ok(performance.now() - t < 4000, `hitung 100 slip: ${performance.now() - t} ms`);
});

test('THR mingguan: bulan dengan lima minggu belum lengkap kalau baru empat yang ditutup', async () => {
  const { repo } = await siapkan('2027-03-01');
  // minggu gaji Jumat-Kamis: Januari 2027 punya akhir minggu tanggal 7, 14, 21, 28 (4). Februari 4, 11, 18, 25.
  // minggu Senin-Minggu: Januari berakhir 3, 10, 17, 24, 31 (5).
  const w = await orang(repo, { pay: 'harian', status: 'lepas', base: 100000, holidayPaid: false, start: '2026-01-05', freq: 'mingguan', anchor: 1 });
  await isiPenuh(repo, w, '2026-12-28', '2027-01-31');
  for (const d of ['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25']) await tutup(repo, w, d, { lompatOk: true });
  let s = await repo.muat();
  const jan = () => hitungThr(s, s.emp.get(w.id), '2027-03-10').kurang.some((x) => x.ym === '2027-01');
  assert.equal(jan(), true);
  await tutup(repo, w, '2026-12-28', { lompatOk: true });
  s = await repo.muat();
  assert.equal(jan(), false);
});

test('ganti cara upah ditolak selama ada hari belum digaji atau angka lama', async () => {
  const { repo } = await siapkan('2027-05-01');
  const e = await orang(repo, { pay: 'harian', base: 100000, holidayPaid: true, start: '2027-04-01' });
  await isiPenuh(repo, e, '2027-04-01', '2027-04-30');
  const bulan = { ...e, pay: 'bulanan', holidayPaid: false, wages: [{ from: '2027-04-01', base: 2500000, fixed: 0, daily: 0 }] };
  await assert.rejects(repo.simpanKaryawan(bulan), /belum digaji/);
  await tutup(repo, e, '2027-04-01');
  await assert.rejects(repo.simpanKaryawan({ ...bulan, wages: e.wages }), /angka upah lama/);
  await repo.simpanKaryawan(bulan);
});

test('yang berhenti di tengah periode bisa digaji di hari terakhirnya', async () => {
  const { repo, atur } = await siapkan('2027-04-15', '23:00');
  const e = await orang(repo, { base: 2600000, start: '2027-04-01' });
  await repo.simpanKaryawan({ ...e, end: '2027-04-15', endWhy: 'sendiri' });
  await isiPenuh(repo, e, '2027-04-01', '2027-04-30');
  await hadir(repo, e, '2027-04-15', '08:00', '16:00');
  atur('2027-04-15', '23:30');
  assert.equal((await tutup(repo, e, '2027-04-01')).net, 1300000);
});

test('periode pertama yang melompati bulan sebelumnya diberi tahu', async () => {
  const { repo } = await siapkan('2027-07-01');
  const e = await orang(repo, { start: '2027-04-01' });
  await isiPenuh(repo, e, '2027-05-01', '2027-05-31');
  await assert.rejects(tutup(repo, e, '2027-05-01'), /belum digaji/);
});

test('shift semalam yang belum selesai tidak ikut diisi sesuai jadwal', async () => {
  const { repo, atur } = await siapkan('2027-04-06', '02:00');
  const e = await orang(repo);
  await repo.simpanShift({ id: 'm', name: 'Malam', code: 'M', color: 1, start: '22:00', end: '06:00', brk: 60, min: 0 });
  await repo.setJadwal(e.id, '2027-04-05', 'm');
  const hari = async () => repo.kosongSesuaiJadwal(await repo.muat(), e.id, '2027-04-05', '2027-04-06').map((x) => x.day);
  assert.deepEqual(await hari(), []);
  atur('2027-04-06', '07:00');
  assert.deepEqual(await hari(), ['2027-04-05']);
});

test('data contoh bisa dibuat di tanggal mana pun', async () => {
  const { isiContoh } = await import('../js/contoh.js');
  const { jamLokal } = await import('./bantu.js');
  for (const hari of ['2026-12-23', '2027-01-01', '2027-03-02', '2027-05-31', '2028-02-29']) {
    const repo = createRepo({ db: (await siapkan()).db, now: () => jamLokal(hari, '09:00') });
    await isiContoh(repo, jamLokal(hari, '09:00'));
    const s = await repo.muat();
    assert.equal(s.emp.size, 4, hari);
    assert.equal(s.rusak.length, 0, hari);
  }
});
