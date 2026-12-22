// Lembur mingguan: lewat 40 jam kerja biasa dalam minggu Senin sampai Minggu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { siapkan, orang, hadir, tandai, putus, isiPenuh, gaji, tutup, POLA5, POLA6 } from './bantu.js';
import { infoHari } from '../js/hitung.js';

// Senin 5 sampai Minggu 11 April 2027, tanpa libur resmi.
const SEN_JUM = ['2027-04-05', '2027-04-06', '2027-04-07', '2027-04-08', '2027-04-09'];
const MINGGU = '2027-04-11';
const SABTU = '2027-04-10';

// Jadwal Senin-Jumat ditambah Minggu (Sabtu libur): hari keenam bukan hari terpendek.
async function tukarSabtu(repo, emp, sabtu = SABTU, minggu = MINGGU) {
  await repo.setJadwal(emp.id, minggu, 'P');
  await repo.setJadwal(emp.id, sabtu, '');
}
const isi = async (repo, emp, days, pulang = '16:00') => { for (const d of days) await hadir(repo, emp, d, '08:00', pulang); };
const info = async (repo, emp, day) => { const s = await repo.muat(); return infoHari(s, s.emp.get(emp.id), day); };
const usulan = async (repo, emp, days) => { const out = []; for (const d of days) out.push((await info(repo, emp, d)).usul); return out; };

test('acuan: enam hari 7 jam = 42 jam, usulan 2 jam di hari keenam = Rp70.000', async () => {
  const { repo } = await siapkan('2027-05-01');
  const e = await orang(repo, { base: 3460000, start: '2027-04-01' });
  await tukarSabtu(repo, e);
  await isi(repo, e, [...SEN_JUM, MINGGU]);
  assert.deepEqual(await usulan(repo, e, [...SEN_JUM, MINGGU]), [0, 0, 0, 0, 0, 120]);
  assert.equal((await info(repo, e, MINGGU)).minggu, 120);
  await putus(repo, e, MINGGU);
  const h = await gaji(repo, e, MINGGU);
  assert.equal(h.lembur[0].amount, 70000);
  assert.match(h.lembur[0].pengali, /1,5x selama 1 j, 2x selama 1 j; hari ini lewat 40 jam seminggu: 2 j/);
});

test('pola 5 x 8 jam, minggu dengan satu sakit atau cuti: tidak ada usulan', async () => {
  const { repo } = await siapkan('2027-05-01');
  const a = await orang(repo, { pola: POLA5 });
  await isi(repo, a, SEN_JUM, '17:00');
  assert.deepEqual(await usulan(repo, a, SEN_JUM), [0, 0, 0, 0, 0]);
  for (const st of ['sakit', 'cuti']) {
    const b = await orang(repo);
    await tukarSabtu(repo, b);
    await isi(repo, b, [...SEN_JUM.slice(1), MINGGU]);
    await tandai(repo, b, SEN_JUM[0], st);
    assert.deepEqual(await usulan(repo, b, [...SEN_JUM.slice(1), MINGGU]), [0, 0, 0, 0, 0], st);
  }
});

test('hari terpendek dikerjakan 7 jam: 2 jam harian saja, tidak dihitung dua kali', async () => {
  const { repo } = await siapkan('2027-05-01');
  const e = await orang(repo);
  await isi(repo, e, [...SEN_JUM, SABTU]);
  assert.deepEqual(await usulan(repo, e, [...SEN_JUM, SABTU]), [0, 0, 0, 0, 0, 120]);
  assert.equal((await info(repo, e, SABTU)).minggu, 0);
});

test('harian dan mingguan di hari yang sama digabung; hari istirahat dan libur resmi tidak ikut', async () => {
  const { repo } = await siapkan('2027-05-01');
  const e = await orang(repo, { base: 3460000 });
  await tukarSabtu(repo, e);
  await isi(repo, e, SEN_JUM);
  await hadir(repo, e, MINGGU, '08:00', '18:00'); // 9 jam: 2 jam harian + 2 jam mingguan
  assert.equal((await info(repo, e, MINGGU)).usul, 240);
  // Sabtu istirahat yang dikerjakan: seluruhnya lembur, tidak menambah jumlah mingguan
  await hadir(repo, e, SABTU, '08:00', '16:00');
  assert.deepEqual([(await info(repo, e, SABTU)).usul, (await info(repo, e, SABTU)).minggu, (await info(repo, e, MINGGU)).usul], [420, 0, 240]);
  // Rabu jadi libur resmi: keluar dari jumlah mingguan
  await repo.aturLibur('tambah', { day: SEN_JUM[2], name: 'Libur daerah' });
  assert.equal((await info(repo, e, MINGGU)).minggu, 0);
});

test('keputusan diminta lagi hanya di hari yang usulannya berubah', async () => {
  const { repo } = await siapkan('2027-05-01');
  const e = await orang(repo);
  await tukarSabtu(repo, e);
  await hadir(repo, e, SEN_JUM[0], '08:00', '18:00', 60, 120);
  await isi(repo, e, SEN_JUM.slice(1));
  await hadir(repo, e, MINGGU, '08:00', '16:00', 60, 120);
  await hadir(repo, e, SEN_JUM[1], '08:00', '15:00'); // Selasa jadi 6 jam
  const minggu = await info(repo, e, MINGGU);
  assert.deepEqual([minggu.usul, minggu.putus, minggu.ot], [60, true, 0]);
  const senin = await info(repo, e, SEN_JUM[0]);
  assert.deepEqual([senin.diputus, senin.ot], [true, 120]);
  assert.match((await gaji(repo, e, MINGGU)).tahan.join(' '), /usulan lembur belum diputuskan/);
});

test('usulan yang dilihat sudah basi karena hari lain berubah: ditolak', async () => {
  const { repo } = await siapkan('2027-05-01');
  const e = await orang(repo);
  await tukarSabtu(repo, e);
  await isi(repo, e, [...SEN_JUM, MINGGU]);
  const lama = await info(repo, e, MINGGU);
  await tandai(repo, e, SEN_JUM[0], 'sakit');
  await assert.rejects(repo.putusLembur(e.id, MINGGU, lama.att.v, lama.usul, { work: lama.work, kind: lama.plan.kind, normal: lama.plan.normal, minggu: lama.minggu }), /baru berubah/);
});

test('per jam: menit lembur mingguan tidak dibayar dobel', async () => {
  const { repo } = await siapkan('2027-05-01');
  const e = await orang(repo, { pay: 'jam', base: 20000, holidayPaid: false, start: '2027-04-05' });
  await tukarSabtu(repo, e);
  await isi(repo, e, [...SEN_JUM, MINGGU]);
  const jamBiasa = async () => (await gaji(repo, e, MINGGU)).upah.find((x) => x.label === 'Upah per jam').amount;
  await putus(repo, e, MINGGU);
  assert.equal(await jamBiasa(), 40 * 20000);
  assert.equal((await gaji(repo, e, MINGGU)).lembur[0].amount, 70000);
  await putus(repo, e, MINGGU, 60);
  assert.equal(await jamBiasa(), 41 * 20000);
  await putus(repo, e, MINGGU, 0);
  assert.equal(await jamBiasa(), 42 * 20000);
  assert.match((await gaji(repo, e, MINGGU)).awas.join(' '), /tidak disetujui/);
});

test('golongan tanpa upah lembur: tidak ada usulan mingguan', async () => {
  const { repo } = await siapkan('2027-05-01');
  const e = await orang(repo, { noOT: true });
  await tukarSabtu(repo, e);
  await isi(repo, e, [...SEN_JUM, MINGGU]);
  assert.equal((await info(repo, e, MINGGU)).usul, 0);
});

test('minggu melewati batas periode: hari tertutup ikut menjumlah, tidak berubah, hari sesudah batas tidak menahan', async () => {
  // Senin 27 September sampai Minggu 3 Oktober 2027, tanpa libur resmi.
  const { repo, atur } = await siapkan('2027-09-30');
  const e = await orang(repo, { base: 3460000, start: '2027-09-01' });
  await isiPenuh(repo, e, '2027-09-01', '2027-09-29');
  await hadir(repo, e, '2027-09-30', '08:00', '16:00');
  await tukarSabtu(repo, e, '2027-10-02', '2027-10-03');
  await tutup(repo, e, '2027-09-01');
  let s = await repo.muat();
  const beku = JSON.stringify([...s.closed.values()]);
  atur('2027-10-31');
  await isi(repo, e, ['2027-10-01', '2027-10-03']);
  assert.equal((await info(repo, e, '2027-10-03')).usul, 120);
  s = await repo.muat();
  assert.equal(JSON.stringify([...s.closed.values()]), beku);
  assert.equal((await info(repo, e, '2027-09-30')).usul, 0);
});

test('periode yang belakangan ditutup duluan: kelebihan jam jatuh ke hari yang belum ditutup', async () => {
  const { repo } = await siapkan('2027-05-01');
  // gaji mingguan Kamis-Rabu, jadi minggu Senin-Minggu terbelah
  const e = await orang(repo, { pay: 'harian', base: 120000, freq: 'mingguan', anchor: 4, start: '2027-04-05' });
  await tukarSabtu(repo, e);
  await isiPenuh(repo, e, '2027-04-08', '2027-04-14');
  await tutup(repo, e, '2027-04-08', { lompatOk: true });
  await isi(repo, e, SEN_JUM.slice(0, 3));
  assert.deepEqual(await usulan(repo, e, SEN_JUM.slice(0, 3)), [0, 0, 120]);
});
