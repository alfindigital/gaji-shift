// Contoh acuan dari brief. Semua angka di sini dihitung dengan tangan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { siapkan, orang, hadir, tandai, isiPenuh, gaji, tutup, POLA5, POLA6 } from './bantu.js';
import { rencana, pengali, dasarSebulan, upahLembur, infoHari } from '../js/hitung.js';
import { hitungThr, masaBulan, batasBayar } from '../js/thr.js';

const lem = (kind, days, menit, dasar) => upahLembur(pengali(kind, days, menit).w2, dasarSebulan(dasar, 0));

test('pengali lembur sesuai pasal', () => {
  assert.equal(lem('kerja', 6, 180, 3460000), 110000);
  assert.equal(lem('kerja', 6, 90, 3460000), 50000);
  assert.equal(lem('istirahat', 6, 480, 3460000), 340000);
  assert.equal(lem('pendek', 6, 420, 3460000), 340000);
  assert.equal(lem('istirahat', 6, 420, 3460000), 280000);
  assert.equal(lem('resmi', 5, 600, 3460000), 460000);
  assert.equal(pengali('istirahat', 6, 720).w2, 7 * 4 * 60 + 6 * 60 + 4 * 8 * 60, 'jam di atas tabel tetap 4 kali');
});
test('dasar 75% hanya kalau pokok dan tetap kurang dari 75% seluruh upah', () => {
  assert.deepEqual(dasarSebulan(2000000, 1000000), [9000000, 4]);
  assert.deepEqual(dasarSebulan(2400000, 600000), [2400000, 1]);
});
test('harian Rp120.000: sebulan 25 kali, 1 jam lembur Rp26.012', async () => {
  const { repo, atur } = await siapkan('2027-04-07');
  const e = await orang(repo, { pay: 'harian', base: 120000, start: '2027-04-05' });
  await hadir(repo, e, '2027-04-05', '08:00', '17:00', 60, 60);
  atur('2027-04-30');
  const h = await gaji(repo, e, '2027-04-05');
  assert.equal(h.lembur[0].amount, 26012);
  assert.match(h.lembur[0].dasar, /3\.000\.000/);
});

async function hariLembur(pola, day, masuk, pulang, brk) {
  const { repo } = await siapkan('2027-04-30');
  const e = await orang(repo, { base: 3460000, pola });
  await hadir(repo, e, day, masuk, pulang, brk);
  const s = await repo.muat();
  const h = infoHari(s, s.emp.get(e.id), day);
  await repo.putusLembur(e.id, day, h.att.v, h.usul, { work: h.work, kind: h.plan.kind, normal: h.plan.normal });
  return (await gaji(repo, e, day)).lembur[0];
}
test('contoh lembur lewat data hadir sungguhan', async () => {
  assert.equal((await hariLembur(POLA6, '2027-04-05', '08:00', '19:00', 60)).amount, 110000); // Senin 10 jam
  assert.equal((await hariLembur(POLA6, '2027-04-04', '08:00', '17:00', 60)).amount, 340000); // Minggu 8 jam
  assert.equal((await hariLembur(POLA6, '2027-04-04', '08:00', '16:00', 60)).amount, 280000); // Minggu 7 jam
});
test('libur resmi di hari terpendek dan pola 5 hari', async () => {
  const { repo } = await siapkan('2027-05-31');
  const e = await orang(repo, { base: 3460000 });
  await hadir(repo, e, '2027-05-01', '08:00', '16:00', 60, 420); // Sabtu, Hari Buruh
  const h = await gaji(repo, e, '2027-05-01');
  assert.equal(h.lembur[0].amount, 340000);
  const b = await orang(repo, { base: 3460000, pola: POLA5 });
  await hadir(repo, b, '2027-05-06', '07:00', '18:00', 60, 600); // Kamis, libur resmi
  assert.equal((await gaji(repo, b, '2027-05-06')).lembur[0].amount, 460000);
});

async function bulanan(alpa, divisor, base = 2600000) {
  // April 2027 dengan pola 6 hari: 30 hari, 4 Minggu = 26 hari kerja, tanpa libur resmi.
  const { repo } = await siapkan('2027-05-01');
  const e = await orang(repo, { base, divisor });
  await isiPenuh(repo, e, '2027-04-01', '2027-04-30');
  const s = await repo.muat();
  const hariKerja = [...s.att.values()].map((a) => a.day).sort();
  assert.equal(hariKerja.length, 26);
  for (const d of hariKerja.slice(0, alpa)) await tandai(repo, e, d, 'alpa');
  return gaji(repo, e, '2027-04-01');
}
test('bulanan: potongan hari tidak dibayar', async () => {
  assert.equal((await bulanan(2, 'hk')).net, 2400000);
  assert.equal((await bulanan(2, 'tetap')).net, 2392000);
  assert.equal((await bulanan(26, 'hk')).net, 0);
  assert.equal((await bulanan(26, 'tetap')).net, 0);
  assert.equal((await bulanan(25, 'hk')).net, 100000);
  assert.equal((await bulanan(25, 'tetap')).net, 104000);
  assert.equal((await bulanan(0, 'tetap')).net, 2600000);
});
test('kasbon Rp1.000.000 cicilan Rp300.000 habis di gajian ke-4', async () => {
  const { repo, atur } = await siapkan('2027-01-01');
  const e = await orang(repo, { base: 3000000, start: '2027-01-01' });
  await repo.tambahKasbon({ id: 'kb', emp: e.id, day: '2027-01-01', amount: 1000000, inst: 300000 });
  const potong = [];
  for (let m = 1; m <= 5; m += 1) {
    const awal = `2027-0${m}-01`;
    const akhir = new Date(Date.UTC(2027, m, 0)).toISOString().slice(0, 10);
    atur(`2027-0${m + 1}-01`);
    await isiPenuh(repo, e, awal, akhir);
    const h = await tutup(repo, e, awal);
    potong.push(h.cuts.reduce((a, c) => a + c.amount, 0));
    const s = await repo.muat();
    if (m === 3) assert.equal(1000000 - potong.reduce((a, b) => a + b, 0), 100000);
    assert.ok(s.closed.size === m);
  }
  assert.deepEqual(potong, [300000, 300000, 300000, 100000, 0]);
});
test('potongan di atas 50% upah menahan penutupan dan menyebut maksimumnya', async () => {
  const { repo } = await siapkan('2027-05-01');
  const e = await orang(repo, { base: 2000000 });
  await isiPenuh(repo, e, '2027-04-01', '2027-04-30');
  await repo.tambahKasbon({ id: 'kb', emp: e.id, day: '2027-04-02', amount: 1100000, inst: 1100000 });
  const h = await gaji(repo, e, '2027-04-01');
  assert.equal(h.maks50, 1000000);
  assert.match(h.tahan.join(' '), /melebihi 50%.*Rp 1\.000\.000/);
  await assert.rejects(tutup(repo, e, '2027-04-01'), /50%/);
  await repo.aturCicilan(e.id, '2027-04-01', 'kb', 1000000);
  assert.equal((await tutup(repo, e, '2027-04-01')).net, 1000000);
});
test('iuran 1% dengan batas upah Rp12.000.000', async () => {
  const { repo } = await siapkan('2027-05-01');
  const e = await orang(repo, { base: 15000000, percents: [{ name: 'Iuran', bp: 100, cap: 12000000 }] });
  await isiPenuh(repo, e, '2027-04-01', '2027-04-30');
  assert.equal((await gaji(repo, e, '2027-04-01')).cuts[0].amount, 120000);
});
test('THR menurut masa kerja', async () => {
  const { repo } = await siapkan('2027-03-01');
  const cek = async (start, months, amount) => {
    const e = await orang(repo, { base: 3000000, fixed: 300000, start });
    const h = hitungThr(await repo.muat(), e, '2027-03-10');
    assert.deepEqual([h.months, h.amount, h.wajib], [months, amount, months >= 1], start);
  };
  await cek('2026-03-10', 12, 3300000);
  await cek('2026-09-10', 6, 1650000);
  await cek('2026-09-11', 5, 1375000);
  await cek('2027-02-10', 1, 275000);
  await cek('2027-02-11', 0, 0);
  assert.equal(batasBayar('2027-03-10'), '2027-03-03');
  assert.equal(masaBulan('2027-01-31', '2027-02-28'), 1, 'hari terakhir bulan');
  assert.equal(masaBulan('2028-01-31', '2028-02-28'), 0);
  assert.equal(masaBulan('2028-02-29', '2029-02-28'), 12);
});
test('shift 22.00 sampai 06.00 tercatat di tanggal mulai, juga di malam tahun baru dan akhir bulan', async () => {
  for (const day of ['2026-12-31', '2027-02-28', '2027-04-30']) {
    const besok = new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10);
    const { repo, atur } = await siapkan(day, '22:00');
    const e = await orang(repo, { pola: { ...POLA6, off: [1], short: 6 }, start: '2026-01-01' });
    await repo.simpanShift({ id: 'mlm', name: 'Malam', code: 'M', color: 1, start: '22:00', end: '06:00', brk: 60, min: 1 });
    await repo.setJadwal(e.id, day, 'mlm');
    await repo.masuk(e.id, day);
    atur(besok, '06:00');
    await repo.pulang(e.id, day);
    const s = await repo.muat();
    assert.equal(s.att.size, 1);
    const h = infoHari(s, s.emp.get(e.id), day);
    assert.deepEqual([h.att.day, h.work, h.att.in, h.att.out], [day, 420, '22:00', '06:00']);
    assert.equal(rencana(s, s.emp.get(e.id), day).source, 'tabel');
  }
});
