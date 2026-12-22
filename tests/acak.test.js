// Tes acak: hitungan aplikasi dibandingkan dengan penghitung lugu (menit demi menit, hari demi hari).
import test from 'node:test';
import assert from 'node:assert/strict';
import { siapkan, orang, hadir, tandai, gaji, tutup, POLA5, POLA6, hariMinggu, rentang, geser } from './bantu.js';
import { pengali, sisaKasbon, sisaDiSlip } from '../js/hitung.js';
import { LIBUR_2027 } from '../js/aturan.js';

let benih = 20261223;
const acak = (n) => { benih = (benih * 48271) % 2147483647; return benih % n; };
const ambil = (a) => a[acak(a.length)];
const libur = new Set(LIBUR_2027.map((x) => x.day));
const p2 = (n) => String(n).padStart(2, '0');
const jamDariMenit = (m) => `${p2(Math.floor((m % 1440) / 60))}:${p2(m % 60)}`;

// pengali lugu, ditulis ulang dari pasal, dalam dua kali lipat
function kaliLugu(kind, days, ke) {
  if (kind === 'kerja') return ke === 1 ? 3 : 4;
  if (days === 5) return ke <= 8 ? 4 : ke === 9 ? 6 : 8;
  if (kind === 'pendek') return ke <= 5 ? 4 : ke === 6 ? 6 : 8;
  return ke <= 7 ? 4 : ke === 8 ? 6 : 8;
}
const menitDemiMenit = (kind, days, n) => { let t = 0; for (let m = 0; m < n; m += 1) t += kaliLugu(kind, days, Math.floor(m / 60) + 1); return t; };

test('pengali lembur sama dengan hitungan menit demi menit', () => {
  for (const kind of ['kerja', 'istirahat', 'resmi', 'pendek']) {
    for (const days of [5, 6]) {
      if (kind === 'pendek' && days === 5) continue;
      for (let n = 0; n <= 1440; n += 1) assert.equal(pengali(kind, days, n).w2, menitDemiMenit(kind, days, n), `${kind} ${days} ${n}`);
    }
  }
});

const bulatLugu = (num, den) => Number((2n * BigInt(num) + BigInt(den)) / (2n * BigInt(den)));
const urutAngka = (a) => [...a].sort((x, y) => x - y);

test('slip acak sama dengan hitungan hari demi hari, kasbon pas, buka lagi memulihkan, periode tertutup beku', async () => {
  let dibuka = 0;
  let adaMingguan = 0;
  for (let kasus = 0; kasus < 120; kasus += 1) {
    const pola = kasus % 2 ? POLA6 : ambil([POLA6, POLA5]);
    const pay = ambil(['bulanan', 'bulanan', 'harian', 'jam']);
    const base = pay === 'bulanan' ? 1000000 + acak(9000000) : pay === 'harian' ? 50000 + acak(300000) : 8000 + acak(40000);
    const fixed = pay === 'bulanan' && acak(2) ? acak(1500000) : 0;
    const daily = acak(2) ? acak(60000) : 0;
    const holidayPaid = pay !== 'bulanan' && acak(2) === 1;
    const bulan = 1 + acak(12);
    const awal = `2027-${p2(bulan)}-01`;
    const akhir = new Date(Date.UTC(2027, bulan, 0)).toISOString().slice(0, 10);
    const { repo } = await siapkan(geser(akhir, 1));
    const e = await orang(repo, { pola, pay, base, fixed, daily, holidayPaid, start: awal });
    const label = `kasus ${kasus} ${pay} pola ${pola.days} ${awal}`;

    // sebagian kasus menukar hari kerja lewat tabel, supaya lembur mingguan benar-benar terjadi
    const tabel = new Map();
    if (kasus % 2) {
      for (const day of rentang(awal, akhir)) {
        if (hariMinggu(day) !== 1 || geser(day, 6) > akhir) continue;
        const sisa = [0, 1, 2, 3, 4, 5, 6].map((i) => geser(day, i));
        const pilih = [];
        while (pilih.length < pola.days) pilih.push(sisa.splice(acak(sisa.length), 1)[0]);
        for (const d of pilih) await repo.setJadwal(e.id, d, 'P');
        for (const d of sisa) await repo.setJadwal(e.id, d, '');
        for (const d of pilih) tabel.set(d, true);
        for (const d of sisa) tabel.set(d, false);
      }
    }
    let jumlahMinggu = 0;
    let P = 0; let dibayar = 0; let hariHarian = 0; let menitJam = 0; let presensi = 0;
    const lembur = [];
    for (const day of rentang(awal, akhir)) {
      const off = pola.off.includes(hariMinggu(day));
      const jadwal = tabel.has(day) ? tabel.get(day) : !off;
      const resmi = libur.has(day);
      const pendek = pola.days === 6 && hariMinggu(day) === 6;
      const normal = pola.days === 5 ? 480 : pendek ? 300 : 420;
      const kind = resmi ? (pendek ? 'pendek' : 'resmi') : jadwal ? 'kerja' : 'istirahat';
      const terencana = jadwal && !resmi;
      const liburKerja = resmi && (jadwal || !off);
      if (hariMinggu(day) === 1) jumlahMinggu = 0;
      if (terencana) P += 1;
      let st = '';
      if (terencana && kasus % 2 && acak(40)) st = 'hadir';
      else if (terencana) st = ambil(['hadir', 'hadir', 'hadir', 'hadir', 'hadir', 'hadir', 'sakit', 'alpa', 'izinT', 'izinB', 'cuti']);
      else if (jadwal) st = ambil(['hadir', 'libur']); // libur resmi yang dijadwalkan
      else if (!acak(4)) st = 'hadir';
      let ot = 0; let work = 0;
      if (st === 'hadir') {
        const masuk = acak(1440);
        const lama = kasus % 2 && acak(40) ? 500 + acak(400) : 30 + acak(900);
        const brk = acak(Math.min(90, lama));
        work = lama - brk;
        let mingguan = 0;
        if (kind === 'kerja') {
          for (let m = 0; m < Math.min(work, normal); m += 1) { jumlahMinggu += 1; if (jumlahMinggu > 2400) mingguan += 1; }
        }
        if (mingguan) adaMingguan += 1;
        const usul = kind === 'kerja' ? Math.max(0, work - normal) + mingguan : work;
        ot = usul ? ambil([usul, usul, 0, acak(usul + 1)]) : 0;
        await hadir(repo, e, day, jamDariMenit(masuk), jamDariMenit(masuk + lama), brk, usul ? ot : undefined);
        presensi += 1;
      } else if (st) await tandai(repo, e, day, st);
      const bayarHari = !['alpa', 'izinT'].includes(st);
      if (terencana && bayarHari) dibayar += 1;
      if (pay === 'harian') {
        if (liburKerja && holidayPaid) hariHarian += 1;
        else if (terencana && bayarHari) hariHarian += 1;
      }
      if (pay === 'jam') {
        const rm = normal; // jam pola: penuh sepanjang jam normal hari itu
        if (st === 'hadir') {
          if (kind === 'kerja') menitJam += Math.max(0, Math.min(work - ot, normal));
          if (liburKerja && holidayPaid) menitJam += rm;
        } else if (liburKerja && holidayPaid) menitJam += rm;
        else if (terencana && ['sakit', 'cuti', 'izinB'].includes(st)) menitJam += rm;
      }
      if (ot) lembur.push({ kind, ot });
    }

    const T = daily * presensi;
    const harus = [];
    if (pay === 'bulanan') {
      harus.push(bulatLugu(base * dibayar, P));
      if (fixed) harus.push(bulatLugu(fixed * dibayar, P));
    }
    if (hariHarian) harus.push(base * hariHarian);
    if (menitJam) harus.push(bulatLugu(menitJam * base, 60));
    if (T) harus.push(T);
    let totalLembur = 0;
    for (const x of lembur) {
      const w2 = menitDemiMenit(x.kind, pola.days, x.ot);
      if (pay === 'jam') { totalLembur += bulatLugu(w2 * base, 120); continue; }
      const F = pay === 'bulanan' ? base + fixed : base * (pola.days === 6 ? 25 : 21);
      let num = F; let den = 1;
      if (T && F * 4 < 3 * (F + T)) { num = 3 * (F + T); den = 4; }
      totalLembur += bulatLugu(BigInt(w2) * BigInt(num), 173 * 120 * den);
    }
    if (totalLembur) harus.push(totalLembur);

    await repo.tambahKasbon({ id: `k${kasus}`, emp: e.id, day: awal, amount: 1 + acak(800000), inst: 1 + acak(200000) });
    let h = await gaji(repo, e, awal);
    assert.deepEqual(urutAngka(h.upah.map((x) => x.amount)), urutAngka(harus), label);
    assert.equal(h.gross, h.upah.reduce((a, x) => a + x.amount, 0), label);
    assert.equal(h.net, h.gross - h.cuts.reduce((a, x) => a + x.amount, 0), label);
    assert.equal(h.kosong.length + h.belumPutus.length, 0, label);
    if (h.tahan.length) { await repo.aturCicilan(e.id, h.from, `k${kasus}`, 0); h = await gaji(repo, e, awal); }
    assert.deepEqual(h.tahan, [], label);

    const isi = async () => {
      const s = await repo.muat();
      return Object.fromEntries(['emp', 'att', 'kasbon', 'draft', 'sched', 'closed'].map((st) => [st, structuredClone([...s[st].values()].sort((a, b) => (a.id < b.id ? -1 : 1)))]));
    };
    const sebelum = await isi();
    await tutup(repo, e, awal);
    let s = await repo.muat();
    const k = s.kasbon.get(`k${kasus}`);
    const potong = h.cuts.filter((c) => c.kind === 'kasbon').reduce((a, c) => a + c.amount, 0);
    const snap = () => [...s.closed.values()][0].snap;
    assert.equal(sisaKasbon(s, k), k.amount - potong, label);
    assert.equal(sisaDiSlip(snap()), k.amount - potong, label);
    const tunai = kasus % 4 === 0 && sisaKasbon(s, k) > 0;
    if (tunai) {
      await repo.bayarKasbon(k.id, k.v, { id: 'b1', day: awal, amount: 1 });
      s = await repo.muat();
      assert.equal(sisaKasbon(s, s.kasbon.get(k.id)), k.amount - potong - 1, label);
    }
    const beku = JSON.stringify([...s.closed.values()]);
    const hariBaru = [...rentang(awal, akhir)].find((d) => !libur.has(d));
    // ubah pengaturan sesudah ditutup: periode tertutup tidak boleh berubah
    await repo.aturLibur('tambah', { day: hariBaru, name: 'Libur baru' });
    const asli = sebelum.emp[0];
    const emp = (await repo.muat()).emp.get(e.id);
    await repo.simpanKaryawan({ ...emp, name: 'Ganti', wages: [{ ...emp.wages[0], base: emp.wages[0].base + 1000 }], pola: pola === POLA6 ? POLA5 : POLA6 });
    assert.equal(JSON.stringify([...(await repo.muat()).closed.values()]), beku, label);
    await assert.rejects(tandai(repo, e, awal, 'alpa'), /sudah masuk gaji/);

    if (!tunai) {
      // balikkan perubahan lalu buka lagi: keadaan kembali persis
      await repo.aturLibur('hapus', { day: hariBaru });
      const e2 = (await repo.muat()).emp.get(e.id);
      await repo.simpanKaryawan({ ...asli, v: e2.v });
      s = await repo.muat();
      const c = [...s.closed.values()][0];
      await repo.bukaLagi(c.id, c.v, 'salah hitung');
      s = await repo.muat();
      assert.equal(s.closed.size, 0);
      assert.equal(s.log.size, 1);
      const h2 = await gaji(repo, e, awal);
      assert.deepEqual([h2.net, h2.gross, h2.cuts, h2.upah], [h.net, h.gross, h.cuts, h.upah], label);
      const sesudah = await isi();
      sesudah.emp[0].v = sebelum.emp[0].v;
      assert.deepEqual(sesudah, sebelum, label);
      dibuka += 1;
    }
  }
  assert.ok(dibuka > 60);
  assert.ok(adaMingguan > 20, `lembur mingguan hanya muncul ${adaMingguan} kali`);
});
