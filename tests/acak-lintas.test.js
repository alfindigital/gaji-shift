// Tes acak dua periode berurutan dengan TABEL jadwal: minggu melintasi periode tertutup, masuk dan berhenti
// di tengah jalan, kasbon, potongan, bonus. Penghitung lugu di bawah ditulis ulang dari aturan, tanpa hitung.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { siapkan, orang, hadir, tandai, gaji, tutup, POLA5, POLA6, hariMinggu, rentang, geser } from './bantu.js';
import { LIBUR_2027 } from '../js/aturan.js';
import { infoHari } from '../js/hitung.js';

let benih = 7041998;
const acak = (n) => { benih = (benih * 48271) % 2147483647; return benih % n; };
const ambil = (a) => a[acak(a.length)];
const libur = new Set(LIBUR_2027.map((x) => x.day));
const p2 = (n) => String(n).padStart(2, '0');
const jamDariMenit = (m) => `${p2(Math.floor((m % 1440) / 60))}:${p2(m % 60)}`;
const bulat = (num, den) => Number((2n * BigInt(num) + BigInt(den)) / (2n * BigInt(den)));
const urut = (a) => [...a].sort((x, y) => x - y);
const senin = (d) => geser(d, 1 - hariMinggu(d));
function kali(kind, days, ke) {
  if (kind === 'kerja') return ke === 1 ? 3 : 4;
  if (days === 5) return ke <= 8 ? 4 : ke === 9 ? 6 : 8;
  if (kind === 'pendek') return ke <= 5 ? 4 : ke === 6 ? 6 : 8;
  return ke <= 7 ? 4 : ke === 8 ? 6 : 8;
}
const kaliJumlah = (kind, days, n) => { let t = 0; for (let m = 0; m < n; m += 1) t += kali(kind, days, Math.floor(m / 60) + 1); return t; };

const BULAN = [['2027-03-01', '2027-03-31'], ['2027-04-01', '2027-04-30']];

test('dua periode acak bertabel sama dengan penghitung lugu', async () => {
  const hitungan = { mingguan: 0, ekstra: 0, lintas: 0, keluar: 0, masuk: 0, kasbon: 0 };
  for (let kasus = 0; kasus < 160; kasus += 1) {
    const pola = ambil([POLA6, POLA6, POLA5]);
    const pay = ambil(['bulanan', 'bulanan', 'harian', 'jam']);
    const base = pay === 'bulanan' ? 1500000 + acak(8000000) : pay === 'harian' ? 60000 + acak(250000) : 9000 + acak(30000);
    const fixed = pay === 'bulanan' && acak(2) ? acak(900000) : 0;
    const daily = acak(2) ? acak(40000) : 0;
    const holidayPaid = pay !== 'bulanan' && acak(2) === 1;
    const start = acak(2) ? `2027-03-${p2(1 + acak(20))}` : '2027-01-01';
    const end = acak(3) === 0 ? `2027-04-${p2(3 + acak(25))}` : '';
    const percents = acak(2) ? [{ name: 'Iuran', bp: 1 + acak(200), cap: acak(2) ? 2000000 : 0 }] : [];
    if (start > '2027-03-01') hitungan.masuk += 1;
    if (end) hitungan.keluar += 1;
    const { repo, db } = await siapkan('2027-05-01');
    const e = await orang(repo, { pola, pay, base, fixed, daily, holidayPaid, start, percents, ...(end ? { end, endWhy: 'sendiri' } : {}) });
    const kerja = (d) => d >= start && (!end || d <= end);
    const menurutPola = (d) => !pola.off.includes(hariMinggu(d));
    const sel = new Set();
    const beku = new Map(); // hari yang gajinya sudah ditutup
    let rev = 1000;
    const pasang = (dari, sampai) => {
      for (let s = senin(dari); s <= sampai; s = geser(s, 7)) {
        const belah = s === '2027-03-29';
        if (!belah && acak(3) === 0) continue; // minggu ini tetap pola
        const tujuh = [0, 1, 2, 3, 4, 5, 6].map((i) => geser(s, i));
        const banyak = ambil([pola.days, pola.days, pola.days, 7, 3]);
        const sisa = [...tujuh];
        // separuh minggu pola 6 hari: Sabtu (hari pendek) ditukar Minggu, supaya lewat 40 jam bisa terjadi
        const tukar = pola.days === 6 && (belah ? acak(5) : acak(2)) ? [0, 1, 2, 3, 4, 6].map((i) => tujuh[i]) : null;
        for (let i = 0; i < (tukar ? 6 : banyak); i += 1) {
          const d = tukar ? tukar[i] : sisa.splice(acak(sisa.length), 1)[0];
          if (d < dari || d > sampai || !kerja(d)) continue;
          sel.add(d);
          db.data.get('sched').set(`${e.id}|${d}`, { id: `${e.id}|${d}`, emp: e.id, day: d, shift: 'P' });
        }
      }
      db.data.get('kv').set('rev', { k: 'rev', v: (rev += 1) });
    };
    const rencanaLugu = (day) => {
      const tujuh = [0, 1, 2, 3, 4, 5, 6].map((i) => geser(senin(day), i));
      const tabel = tujuh.some((d) => sel.has(d));
      const masuk = (d) => (beku.has(d) ? beku.get(d).jadwal : !kerja(d) || !tabel ? menurutPola(d) : sel.has(d));
      const ikut = tujuh.filter(masuk);
      const geserable = ikut.filter((d) => !beku.has(d) && kerja(d))
        .sort((a, b) => Number(!menurutPola(b)) - Number(!menurutPola(a)) || hariMinggu(b) - hariMinggu(a));
      const ekstra = geserable.slice(0, Math.max(0, ikut.length - pola.days)).includes(day);
      const dij = ikut.includes(day);
      const resmi = libur.has(day);
      const pendek = pola.days === 6 && hariMinggu(day) === 6;
      return {
        dij, ekstra, resmi, normal: pola.days === 5 ? 480 : pendek ? 300 : 420,
        kind: resmi ? (pendek ? 'pendek' : 'resmi') : dij && !ekstra ? 'kerja' : 'istirahat',
        terencana: dij && !ekstra && !resmi, liburKerja: resmi && (dij || menurutPola(day)),
      };
    };

    let sisaKasbon = 0;
    let cicil = 0;
    if (acak(2)) {
      sisaKasbon = 100000 + acak(600000);
      cicil = 50000 + acak(200000);
      await repo.tambahKasbon({ id: `k${kasus}`, emp: e.id, day: start > '2027-03-01' ? start : '2027-03-01', amount: sisaKasbon, inst: cicil });
      hitungan.kasbon += 1;
    }

    for (const [ke, [awal, akhir]] of BULAN.entries()) {
      const hari = [...rentang(awal, akhir)].filter(kerja);
      if (!hari.length) continue;
      const label = `kasus ${kasus} ${pay} pola ${pola.days} ${awal} mulai ${start} berhenti ${end}`;
      pasang(awal, akhir);
      // isi hadir
      const catatan = new Map();
      for (const day of hari) {
        const r = rencanaLugu(day);
        let st = '';
        if (r.dij && !r.resmi && !r.ekstra && acak(8)) st = 'hadir';
        else if (r.dij && !r.resmi && !r.ekstra) st = ambil(['hadir', 'sakit', 'alpa', 'izinT', 'izinB', 'cuti']);
        else if (r.dij) st = ambil(['hadir', 'hadir', 'libur']);
        else if (!acak(5)) st = 'hadir';
        let work = 0;
        if (st === 'hadir') {
          const mulai = acak(1440);
          const lama = acak(12) ? 510 + acak(240) : 30 + acak(900);
          const brk = acak(Math.min(90, lama));
          work = lama - brk;
          await hadir(repo, e, day, jamDariMenit(mulai), jamDariMenit(mulai + lama), brk);
        } else if (st) await tandai(repo, e, day, st);
        catatan.set(day, { st, work });
      }
      // lembur harian dan mingguan, urut tanggal
      for (const day of hari) {
        const r = rencanaLugu(day);
        const c = catatan.get(day);
        const np = r.kind === 'kerja' && c.st === 'hadir' ? Math.min(c.work, r.normal) : 0;
        let sebelum = 0;
        for (let i = 0; i < 7; i += 1) {
          const d = geser(senin(day), i);
          if (beku.has(d)) { sebelum += beku.get(d).np - beku.get(d).minggu; continue; }
          if (d >= day || !catatan.has(d)) continue;
          const q = rencanaLugu(d);
          if (q.kind === 'kerja' && catatan.get(d).st === 'hadir') sebelum += Math.min(catatan.get(d).work, q.normal);
        }
        const minggu = Math.max(0, Math.min(np, sebelum + np - 2400));
        const usul = c.st !== 'hadir' ? 0 : r.kind === 'kerja' ? Math.max(0, c.work - r.normal) + minggu : c.work;
        Object.assign(c, { r, np, minggu, usul, ot: usul ? ambil([usul, usul, 0, acak(usul + 1)]) : 0 });
        const s = await repo.muat();
        const i = infoHari(s, s.emp.get(e.id), day);
        assert.deepEqual([i.plan.kind, i.usul, i.minggu], [r.kind, usul, c.st === 'hadir' ? minggu : 0], `${label} ${day}`);
        if (usul) await repo.putusLembur(e.id, day, i.att.v, c.ot, { work: i.work, kind: i.plan.kind, normal: i.plan.normal, minggu: i.minggu });
        if (minggu) { hitungan.mingguan += 1; if (ke === 1 && day <= '2027-04-04') hitungan.lintas += 1; }
        if (r.ekstra) hitungan.ekstra += 1;
      }
      // upah
      let P = 0;
      for (const d of rentang(awal, akhir)) if (rencanaLugu(d).terencana) P += 1;
      let dibayar = 0; let nHarian = 0; let menitJam = 0; let presensi = 0;
      for (const day of hari) {
        const { st, work, ot, r } = catatan.get(day);
        const bayar = st ? !['alpa', 'izinT'].includes(st) : !r.dij;
        const cuti = ['sakit', 'cuti', 'izinB'].includes(st);
        if (st === 'hadir') presensi += 1;
        if (r.terencana && bayar) dibayar += 1;
        if (pay === 'harian') {
          if (r.liburKerja && holidayPaid) nHarian += 1;
          else if (r.terencana && (cuti || st === 'hadir')) nHarian += 1;
        }
        if (pay === 'jam') {
          if (st === 'hadir') {
            if (r.kind === 'kerja') menitJam += Math.max(0, Math.min(work - ot, r.normal));
            if (r.liburKerja && holidayPaid) menitJam += r.normal;
          } else if ((r.liburKerja && holidayPaid) || (cuti && r.terencana)) menitJam += r.normal;
        }
      }
      const harus = [];
      let pokok = 0;
      if (pay === 'bulanan') {
        pokok = P ? bulat(base * dibayar, P) : 0;
        harus.push(pokok);
        if (fixed && hari.some((d) => catatan.get(d).r.terencana)) { const t = bulat(fixed * dibayar, P); harus.push(t); pokok += t; }
      }
      if (nHarian) { harus.push(base * nHarian); pokok += base * nHarian; }
      if (menitJam) { const x = bulat(menitJam * base, 60); harus.push(x); pokok += x; }
      const T = daily * presensi;
      if (T) harus.push(T);
      const penuh = start <= awal && (!end || end >= akhir);
      const sebulanHari = pola.days === 6 ? 25 : 21;
      let lembur = 0; let adaLembur = false;
      for (const day of hari) {
        const { ot, r } = catatan.get(day);
        if (!ot) continue;
        adaLembur = true;
        const w2 = kaliJumlah(r.kind, pola.days, ot);
        if (pay === 'jam') { lembur += bulat(w2 * base, 120); continue; }
        const F = pay === 'bulanan' ? base + fixed : base * sebulanHari;
        const Th = daily ? (penuh ? T : Math.max(T, daily * sebulanHari)) : 0;
        let num = F; let den = 1;
        if (Th && F * 4 < 3 * (F + Th)) { num = 3 * (F + Th); den = 4; }
        lembur += bulat(BigInt(w2) * BigInt(num), 173 * 120 * den);
      }
      if (adaLembur) harus.push(lembur);
      const bonus = acak(2) ? 1000 + acak(300000) : 0;
      if (bonus) { await repo.tambahBaris(e.id, awal, { id: `b${kasus}${ke}`, type: 'bonus', name: 'Bonus', amount: bonus }); harus.push(bonus); }
      const potong = [];
      for (const x of percents) potong.push(bulat(BigInt(x.cap ? Math.min(pokok, x.cap) : pokok) * BigInt(x.bp), 10000));
      const iuran = potong.reduce((a, b) => a + b, 0);
      const gross = harus.reduce((a, b) => a + b, 0);
      const separuh = Math.floor(Math.max(0, gross - bonus - iuran) / 2);
      let lain = 0;
      if (acak(2) && separuh > 10) {
        lain = 1 + acak(Math.floor(separuh / 4) || 1);
        await repo.tambahBaris(e.id, awal, { id: `p${kasus}${ke}`, type: 'lebih', name: 'Lebih', amount: lain });
        potong.push(lain);
      }
      let kb = Math.min(cicil, sisaKasbon);
      if (kb) {
        if (lain + kb > separuh) { kb = 0; await repo.aturCicilan(e.id, awal, `k${kasus}`, 0); }
        else potong.push(kb);
      }
      const h = await gaji(repo, e, awal);
      assert.deepEqual(urut(h.upah.map((x) => x.amount)), urut(harus), label);
      assert.deepEqual(urut(h.cuts.map((x) => x.amount)), urut(potong), label);
      assert.equal(h.net, gross - potong.reduce((a, b) => a + b, 0), label);
      assert.deepEqual(h.tahan, [], label);
      await tutup(repo, e, awal, { lompatOk: true });
      sisaKasbon -= kb;
      const beku1 = JSON.stringify([...(await repo.muat()).closed.values()]);
      for (const day of hari) {
        const { r, np, minggu } = catatan.get(day);
        beku.set(day, { jadwal: r.dij && !r.ekstra, np, minggu });
      }
      if (ke === 1) assert.ok(beku1.includes(awal));
    }
  }
  for (const [k, v] of Object.entries(hitungan)) assert.ok(v > 8, `kejadian ${k} hanya ${v} kali: ${JSON.stringify(hitungan)}`);
});
