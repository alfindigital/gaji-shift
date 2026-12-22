// Semua operasi. Tiap perubahan satu transaksi dan diperiksa terhadap isi terbaru di dalam transaksi itu,
// jadi dua tab tidak bisa saling menimpa diam-diam.
import { Ditolak, tolak } from './galat.js';
import { hariDari, jamDari, hariSah, jamSah, geser, panjang, menit, tulisHari, rentang, senin, hariMinggu, selisih } from './tanggal.js';
import { uangSah, rupiah, MAKS } from './uang.js';
import { rapikan } from './teks.js';
import {
  LIBUR, hariDraf, kunciHari, petaLibur, LIBUR_KOSONG, rencana, infoHari, hitungGaji, bekukan, periodeMemuat, periodeKaryawan, sisaKasbon,
  bekerjaPada, masukBesoknya, rentangPeriode, hariTerlompat, JENIS_POTONGAN, PERLU_SETUJU,
} from './hitung.js';
import { hitungThr, thrLain } from './thr.js';
import { STORES, KV, BATAS, APP, VERSI_CADANGAN, sah, lepaskanYatim } from './skema.js';

export { Ditolak, tolak };
export function idBaru() {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}
const BASI = 'Data ini sudah diubah (mungkin di tab lain). Tutup isian ini, lihat data terbaru, lalu ulangi.';
export const perluCadangan = (s, now) => s.emp.size > 0 && (!s.kv.backup || now - s.kv.backup.at > 7 * 86400000);

export function createRepo({ db, now = Date.now, newId = idBaru, onChange = () => {} }) {
  let cache = null;

  function turunan(s) {
    s.liburKv = s.kv.libur || LIBUR_KOSONG;
    s.libur = petaLibur(s.liburKv);
    s.atur = s.kv.atur || { gap: 8 };
    // nama pendek yang dipakai modul hitungan
    s.emps = s.emp; s.shifts = s.shift; s.drafts = s.draft; s.thrs = s.thr;
    return s;
  }
  async function muat(t) {
    const rev = (await t.get('kv', 'rev'))?.v || 0;
    if (cache && cache.rev === rev) return cache;
    const s = { rev, rusak: [], kv: {} };
    const semua = await Promise.all(STORES.map((store) => t.all(store)));
    for (const store of STORES) {
      s[store] = new Map();
      for (const row of semua.shift()) {
        if (sah(store, row)) s[store].set(row.id, row); else s.rusak.push({ store, row });
      }
    }
    s.rusak.push(...lepaskanYatim(s));
    for (const [k, check] of Object.entries(KV)) {
      const row = await t.get('kv', k);
      if (row === undefined) continue;
      try { s.kv[k] = check(row.v); } catch { s.rusak.push({ store: 'kv', row }); }
    }
    cache = turunan(s);
    return cache;
  }
  const baca = () => db.tx('readonly', muat);

  // fn(w, s): w menulis, s isi terbaru (jangan diubah langsung). Kembalikan { hasil, tetap }.
  async function tulis(fn) {
    const patch = [];
    let lama = null;
    let ulang = false;
    const out = await db.tx('readwrite', async (t) => {
      const s = await muat(t);
      lama = s.rev;
      const selBaru = new Set();
      const w = {
        put: async (store, v) => {
          if (store === 'sched' && !s.sched.has(v.id)) {
            selBaru.add(v.id);
            if (s.sched.size + selBaru.size > BATAS.jadwal) tolak('Jadwal sudah penuh. Unduh cadangan dulu.');
          }
          if (store !== 'kv' && !sah(store, v)) tolak('Isian belum benar.');
          await t.put(store, v); patch.push([store, v.id ?? v.k, v]);
        },
        del: async (store, k) => { await t.del(store, k); patch.push([store, k, undefined]); },
        clear: async (store) => { await t.clear(store); ulang = true; },
        // banyak baris sekaligus (pulihkan): isinya dibaca ulang sesudahnya
        putMany: async (store, rows) => {
          if (rows.some((v) => !sah(store, v))) tolak('Isian belum benar.');
          await t.putMany(store, rows); ulang = true;
        },
      };
      const r = await fn(w, s);
      if (!r?.tetap) await t.put('kv', { k: 'rev', v: s.rev + 1 });
      else patch.length = 0;
      return r;
    });
    if (out?.tetap) return out.hasil;
    if (ulang || !cache || cache.rev !== lama) cache = null;
    else {
      for (const [store, k, v] of patch) {
        if (store === 'kv') { if (v) cache.kv[k] = v.v; else delete cache.kv[k]; }
        else if (v === undefined) cache[store].delete(k); else cache[store].set(k, v);
      }
      cache.rev = lama + 1;
      turunan(cache);
    }
    onChange();
    return out?.hasil;
  }

  const hariIni = () => hariDari(now());
  const jamKini = () => jamDari(now());
  const karyawan = (s, id) => s.emp.get(id) || tolak('Karyawan ini sudah tidak ada. Pilih lagi.');
  const tanggal = (d, label = 'Tanggal') => (hariSah(d) ? d : tolak(`${label} belum lengkap atau belum benar.`));
  const jam = (x, label) => (jamSah(x) ? x : tolak(`${label} belum lengkap.`));
  const uang = (n, label, min = 0) => (uangSah(n, min) ? n : tolak(`${label} belum benar. Isi angka rupiah ${min ? 'lebih dari 0, ' : ''}tanpa koma, paling besar ${rupiah(MAKS)}.`));
  const versi = (ada, v) => { if (!ada || ada.v !== v) tolak(BASI); return ada; };
  const terkunci = (s, emp, day) => {
    const c = periodeMemuat(s, emp.id, day);
    if (c) tolak(`${tulisHari(day)} sudah masuk gaji yang ditutup (${tulisHari(c.from)} sampai ${tulisHari(c.to)}) untuk ${emp.name}. Buka lagi periodenya kalau memang salah.`);
  };
  const dalamKerja = (emp, day) => {
    if (!bekerjaPada(emp, day)) tolak(`${emp.name} belum atau sudah tidak bekerja pada ${tulisHari(day)}.`);
  };

  // ---------- karyawan ----------
  function susunKaryawan(s, f, lama) {
    const name = rapikan(f.name, 40) || tolak('Nama panggilan belum diisi.');
    if ([...s.emp.values()].some((e) => e.id !== f.id && !e.arch && e.name.toLowerCase() === name.toLowerCase())) tolak('Sudah ada karyawan dengan nama itu. Bedakan, misalnya tambah bagian.');
    const start = tanggal(f.start, 'Tanggal mulai');
    const end = f.end ? tanggal(f.end, 'Tanggal berhenti') : '';
    if (end && end < start) tolak('Tanggal berhenti lebih awal dari tanggal mulai.');
    if (end && !['sendiri', 'phk', 'kontrak'].includes(f.endWhy)) tolak('Pilih alasan berhenti.');
    if (!['tetap', 'kontrak', 'lepas'].includes(f.status)) tolak('Pilih status.');
    if (!['bulanan', 'harian', 'jam'].includes(f.pay)) tolak('Pilih cara upah.');
    if (f.status === 'lepas' && f.pay === 'bulanan') tolak('Harian lepas tidak diupah bulanan. Pilih harian atau per jam.');
    const freq = f.pay === 'bulanan' ? 'bulanan' : f.freq;
    if (freq !== 'bulanan' && freq !== 'mingguan') tolak('Pilih jadwal gajian.');
    const anchor = Number(f.anchor);
    if (!Number.isInteger(anchor) || anchor < 1 || anchor > (freq === 'mingguan' ? 7 : 31)) tolak(freq === 'mingguan' ? 'Pilih hari mulai minggu gaji.' : 'Tanggal mulai periode gaji harus 1 sampai 31.');
    if (f.pay !== 'bulanan' && typeof f.holidayPaid !== 'boolean') tolak('Jawab dulu: libur resmi tetap dibayar atau tidak?');
    const p = f.pola || {};
    const days = Number(p.days);
    if (days !== 5 && days !== 6) tolak('Pilih pola 6 atau 5 hari kerja.');
    const off = [...new Set((p.off || []).map(Number))].sort();
    if (off.length !== 7 - days) tolak(`Pola ${days} hari kerja perlu ${7 - days} hari libur mingguan.`);
    const short = days === 6 ? Number(p.short) : 0;
    if (days === 6 && !(short >= 1 && short <= 7 && !off.includes(short))) tolak('Hari terpendek harus salah satu hari kerja.');
    const shortH = days === 6 ? Number(p.shortH) : 5;
    if (!Number.isInteger(shortH) || shortH < 1 || shortH > 7) tolak('Jam hari terpendek harus 1 sampai 7.');
    if (days === 6 && shortH !== 5) {
      // 40 jam seminggu = 5 hari x 7 jam + 5 jam
      if (shortH > 5) tolak('Hari terpendek lebih dari 5 jam membuat jam normal seminggu lewat 40 jam. Isi 5 atau kurang.');
    }
    const masuk = jam(p.in, 'Jam masuk');
    const pulangNya = jam(p.out, 'Jam pulang');
    const brk = Number(p.brk);
    if (String(p.brk).trim() === '' || !Number.isInteger(brk) || brk < 0 || brk > 720 || brk >= panjang(masuk, pulangNya) || masuk === pulangNya) tolak('Jam masuk, pulang, dan istirahat belum masuk akal.');
    const wages = (f.wages || []).map((w) => ({
      from: tanggal(w.from, 'Tanggal berlaku upah'), base: uang(w.base, f.pay === 'bulanan' ? 'Upah pokok' : f.pay === 'harian' ? 'Upah per hari' : 'Upah per jam', 1),
      fixed: f.pay === 'bulanan' ? uang(w.fixed, 'Tunjangan tetap') : 0, daily: uang(w.daily, 'Tunjangan per hari hadir'),
    })).sort((a, b) => (a.from < b.from ? -1 : 1));
    if (!wages.length) tolak('Upah belum diisi.');
    if (new Set(wages.map((w) => w.from)).size !== wages.length) tolak('Ada dua upah dengan tanggal berlaku yang sama.');
    if (wages[0].from > start) tolak(`Upah pertama harus berlaku paling lambat sejak tanggal mulai (${tulisHari(start)}).`);
    const percents = (f.percents || []).map((x) => ({
      name: rapikan(x.name, 40) || tolak('Nama potongan persen belum diisi.'),
      bp: Number.isInteger(x.bp) && x.bp >= 1 && x.bp <= 10000 ? x.bp : tolak('Persen potongan harus lebih dari 0 sampai 100, paling banyak dua angka di belakang koma.'),
      cap: uang(x.cap, 'Batas upah'),
    }));
    const emp = {
      id: f.id, v: lama ? lama.v + 1 : 1, name, role: rapikan(f.role, 40), start, end, endWhy: end ? f.endWhy : '', status: f.status, pay: f.pay, freq, anchor,
      noOT: !!f.noOT, holidayPaid: f.pay === 'bulanan' ? false : f.holidayPaid,
      pola: { days, off, short, shortH, in: masuk, out: pulangNya, brk }, wages, percents, arch: lama ? lama.arch : false,
    };
    // Angka upah tidak punya satuan: upah harian lama tidak boleh terbaca sebagai upah bulanan.
    if (lama && lama.pay !== emp.pay) {
      if ([...s.att.values()].some((a) => a.emp === emp.id && !periodeMemuat(s, emp.id, a.day))) {
        tolak('Masih ada catatan hadir yang belum digaji. Tutup gajinya dulu, baru ganti cara upah.');
      }
      if (emp.wages.some((w) => lama.wages.some((o) => o.base === w.base))) tolak('Cara upah diganti, tetapi ada angka upah lama. Isi ulang semua baris upah dengan satuan yang baru.');
    }
    // Hari kerja di periode yang sudah ditutup tidak boleh bertambah atau berkurang: tidak akan pernah dibayar ulang.
    if (lama && (lama.start !== emp.start || lama.end !== emp.end)) {
      for (const c of periodeKaryawan(s, emp.id)) {
        for (const d of rentang(c.from, c.to)) {
          if (bekerjaPada(lama, d) !== bekerjaPada(emp, d)) tolak(`Gaji ${tulisHari(c.from)} sampai ${tulisHari(c.to)} sudah ditutup, dan masa kerja yang baru mengubah hari di dalamnya (${tulisHari(d)}). Buka lagi periode itu dulu, mulai dari yang terakhir.`);
        }
      }
    }
    // Bonus atau potongan yang belum digaji tidak boleh jatuh ke periode yang sudah ditutup.
    const d = lama && s.draft.get(emp.id);
    if (d) {
      for (const x of [...d.extra, ...d.cuts]) {
        const pindah = hariDraf(emp, x.day);
        if (pindah !== hariDraf(lama, x.day) && periodeMemuat(s, emp.id, pindah)) tolak(`"${x.name}" belum masuk gaji mana pun, dan dengan masa kerja yang baru tidak ada lagi periode untuknya. Hapus dulu barisnya, atau buka lagi periode ${tulisHari(pindah)}.`);
      }
    }
    for (const a of s.att.values()) {
      if (a.emp === emp.id && !bekerjaPada(emp, a.day) && !periodeMemuat(s, emp.id, a.day)) tolak(`Ada catatan hadir tanggal ${tulisHari(a.day)} di luar masa kerja yang baru. Catatan itu akan hilang dari gaji. Hapus dulu catatannya kalau memang salah.`);
    }
    return emp;
  }

  // ---------- jadwal ----------
  async function taruhSel(w, s, emp, day, value) {
    const k = kunciHari(emp.id, day);
    if (!value) { if (s.sched.has(k)) await w.del('sched', k); return; }
    if (value !== 'P' && value !== LIBUR) {
      const sh = s.shift.get(value) || tolak('Shift ini sudah tidak ada. Pilih lagi.');
      if (sh.arch && s.sched.get(k)?.shift !== value) tolak(`Shift ${sh.name} sudah diarsipkan.`);
    }
    await w.put('sched', { id: k, emp: emp.id, day, shift: value });
  }

  // ---------- gaji ----------
  const BATAS_BERUBAH = 'Batas periode ini sudah berubah. Buka lagi dari daftar gaji.';
  // Baris tambahan disimpan per karyawan; acuannya tengah periode tempat ia dibuat.
  async function ubahDraft(empId, from, fn) {
    return tulis(async (w, s) => {
      const emp = karyawan(s, empId);
      tanggal(from, 'Awal periode');
      terkunci(s, emp, from);
      const range = rentangPeriode(s, emp, from);
      if (range.from !== from) tolak(BATAS_BERUBAH);
      const d = s.draft.has(emp.id) ? structuredClone(s.draft.get(emp.id)) : { id: emp.id, v: 0, emp: emp.id, extra: [], cuts: [], kasbon: [] };
      const di = (x) => { const y = hariDraf(emp, x.day); return y >= range.from && y <= range.to; };
      const day = hariDraf(emp, geser(range.from, Math.floor(selisih(range.from, range.to) / 2)));
      if (fn(d, s, { day, di }) === false) return { tetap: true };
      d.v += 1;
      await w.put('draft', d);
      return { hasil: d };
    });
  }
  const hitung = (s, emp, from) => {
    const range = rentangPeriode(s, emp, from);
    if (range.from !== from) tolak(BATAS_BERUBAH);
    return hitungGaji(s, emp, range, hariIni());
  };

  const api = {
    muat: baca,
    hariIni,
    jamKini,

    simpanKaryawan: (f) => tulis(async (w, s) => {
      const lama = f.v ? versi(s.emp.get(f.id), f.v) : null;
      if (!f.v && s.emp.has(f.id)) return { tetap: true, hasil: s.emp.get(f.id) }; // ketuk dua kali
      if (!lama && [...s.emp.values()].filter((e) => !e.arch).length >= BATAS.karyawan) tolak(`Sudah ${BATAS.karyawan} karyawan aktif. Arsipkan yang sudah berhenti dulu.`);
      const emp = susunKaryawan(s, f, lama);
      await w.put('emp', emp);
      return { hasil: emp };
    }),
    arsipKaryawan: (id, v, arch) => tulis(async (w, s) => {
      const e = versi(s.emp.get(id), v);
      if (!arch && [...s.emp.values()].filter((x) => !x.arch).length >= BATAS.karyawan) tolak(`Sudah ${BATAS.karyawan} karyawan aktif.`);
      await w.put('emp', { ...e, v: e.v + 1, arch });
    }),
    punyaCatatan: (s, id) => ['att', 'sched', 'kasbon', 'draft', 'closed', 'log'].some((st) => [...s[st].values()].some((r) => r.emp === id))
      || [...s.thr.values()].some((t) => t.members[id] || t.closed?.rows.some((r) => r.emp === id)),
    hapusKaryawan: (id) => tulis(async (w, s) => {
      karyawan(s, id);
      if (api.punyaCatatan(s, id)) tolak('Karyawan ini sudah punya catatan. Arsipkan saja.');
      await w.del('emp', id);
    }),

    simpanShift: (f) => tulis(async (w, s) => {
      const lama = f.v ? versi(s.shift.get(f.id), f.v) : null;
      if (!f.v && s.shift.has(f.id)) return { tetap: true };
      if (!lama && s.shift.size >= BATAS.shift) tolak(`Paling banyak ${BATAS.shift} jenis shift.`);
      const name = rapikan(f.name, 30) || tolak('Nama shift belum diisi.');
      const code = rapikan(f.code, 3).toUpperCase() || tolak('Huruf singkat belum diisi.');
      if ([...s.shift.values()].some((x) => x.id !== f.id && !x.arch && x.code === code)) tolak(`Huruf singkat ${code} sudah dipakai shift lain.`);
      const start = jam(f.start, 'Jam mulai');
      const end = jam(f.end, 'Jam selesai');
      if (start === end) tolak('Jam mulai dan selesai tidak boleh sama.');
      const brk = Number(f.brk);
      if (String(f.brk).trim() === '' || !Number.isInteger(brk) || brk < 0 || brk >= panjang(start, end) || brk > 720) tolak('Istirahat (menit) belum masuk akal.');
      const min = Number(f.min || 0);
      if (!Number.isInteger(min) || min < 0 || min > 100) tolak('Kebutuhan orang harus 0 sampai 100.');
      const color = Number(f.color);
      await w.put('shift', { id: f.id, v: lama ? lama.v + 1 : 1, name, code, color: color >= 0 && color <= 5 ? color : 0, start, end, brk, min, arch: lama ? lama.arch : false });
    }),
    arsipShift: (id, v, arch) => tulis(async (w, s) => {
      const x = versi(s.shift.get(id), v);
      await w.put('shift', { ...x, v: x.v + 1, arch });
    }),
    hapusShift: (id) => tulis(async (w, s) => {
      if ([...s.sched.values()].some((c) => c.shift === id)) tolak('Shift ini sudah dipakai di jadwal. Arsipkan saja.');
      await w.del('shift', id);
    }),

    // nilai: id shift, 'P' (jam pola), atau '' (libur).
    setJadwal: (empId, day, nilai) => tulis(async (w, s) => {
      const emp = karyawan(s, empId);
      tanggal(day);
      dalamKerja(emp, day);
      terkunci(s, emp, day);
      const awal = senin(day);
      const minggu = Array.from({ length: 7 }, (_, i) => geser(awal, i));
      const adaTabel = minggu.some((d) => s.sched.has(kunciHari(emp.id, d)));
      // Hari lain yang tetap punya isian sesudah ini. Tanpa satu pun, tabelnya kosong dan pola berlaku lagi.
      let sisa = minggu.filter((d) => d !== day && s.sched.has(kunciHari(emp.id, d))).length;
      if (!adaTabel) {
        // Minggu masih mengikuti pola: salin hari kerja pola ke tabel supaya hanya hari ini yang berubah.
        for (const d of minggu) {
          if (d === day || emp.pola.off.includes(hariMinggu(d)) || !bekerjaPada(emp, d) || periodeMemuat(s, emp.id, d)) continue;
          await taruhSel(w, s, emp, d, 'P');
          sisa += 1;
        }
      }
      await taruhSel(w, s, emp, day, nilai || (sisa ? '' : LIBUR));
      return {};
    }),
    salinMinggu: (mingguIni) => tulis(async (w, s) => {
      const tujuan = senin(tanggal(mingguIni));
      let n = 0;
      for (const emp of s.emp.values()) {
        if (emp.arch) continue;
        const asal = Array.from({ length: 7 }, (_, i) => s.sched.get(kunciHari(emp.id, geser(tujuan, i - 7))));
        if (!asal.some(Boolean)) continue;
        let isi = 0;
        let terbuka = '';
        for (let i = 0; i < 7; i += 1) {
          const d = geser(tujuan, i);
          if (!bekerjaPada(emp, d) || periodeMemuat(s, emp.id, d)) continue;
          let v = asal[i]?.shift || '';
          if (v && v !== 'P' && s.shift.get(v)?.arch) v = 'P';
          const k = kunciHari(emp.id, d);
          terbuka ||= d;
          if (v) { await w.put('sched', { id: k, emp: emp.id, day: d, shift: v }); isi += 1; } else if (s.sched.has(k)) await w.del('sched', k);
          n += 1;
        }
        // Semua hari yang masih terbuka libur: tandai, supaya pola tidak berlaku lagi.
        if (terbuka && !isi && !Array.from({ length: 7 }, (_, i) => geser(tujuan, i)).some((d) => periodeMemuat(s, emp.id, d) && s.sched.has(kunciHari(emp.id, d)))) await taruhSel(w, s, emp, terbuka, LIBUR);
      }
      if (!n) tolak('Minggu lalu belum ada isinya di tabel.');
      return { hasil: n };
    }),

    // ---------- hadir ----------
    masuk: (empId, day) => tulis(async (w, s) => {
      const emp = karyawan(s, empId);
      const today = hariIni();
      if (day !== today && day !== geser(today, -1)) tolak('Tombol Masuk hanya untuk hari ini atau shift semalam.');
      dalamKerja(emp, day);
      terkunci(s, emp, day);
      const k = kunciHari(emp.id, day);
      if (s.att.has(k)) tolak(`${emp.name} sudah tercatat untuk ${tulisHari(day)}.`);
      if (s.att.size >= BATAS.hadir) tolak('Catatan hadir sudah penuh. Unduh cadangan dan CSV dulu.');
      await w.put('att', { id: k, v: 1, emp: emp.id, day, st: 'hadir', in: jamKini(), out: '', brk: 0, inEdit: false, outEdit: false, ot: null });
      return {};
    }),
    pulang: (empId, day) => tulis(async (w, s) => {
      const emp = karyawan(s, empId);
      const today = hariIni();
      if (day !== today && day !== geser(today, -1)) tolak('Jam pulang yang sudah lama diisi lewat tampilan bulan.');
      terkunci(s, emp, day);
      const a = s.att.get(kunciHari(emp.id, day));
      if (!a || a.st !== 'hadir') tolak(`${emp.name} belum tercatat masuk.`);
      if (a.out) tolak(`${emp.name} sudah tercatat pulang.`);
      const out = jamKini();
      if (out === a.in) tolak('Jam masuknya baru saja dicatat. Tunggu sebentar untuk mencatat pulang.');
      if (day === today && menit(out) < menit(a.in)) tolak('Jam pulang lebih awal dari jam masuk. Periksa jam perangkat.');
      const plan = rencana(s, emp, day);
      const besok = day !== today && masukBesoknya(plan, a.in);
      if (day !== today && (besok ? menit(out) < menit(a.in) : menit(out) > menit(a.in))) tolak('Sudah lebih dari 24 jam sejak masuk. Isi jam pulang lewat tampilan bulan.');
      const lama = panjang(a.in, out);
      // istirahat bawaan hanya dipotong kalau kerjanya lebih dari 4 jam
      const brk = lama > 240 && plan.brk < lama ? plan.brk : 0;
      await w.put('att', { ...a, v: a.v + 1, out, brk, ot: null });
      return {};
    }),
    // f: { emp, day, v (0 = baru), st, in, out, brk }
    simpanHadir: (f) => tulis(async (w, s) => {
      const emp = karyawan(s, f.emp);
      const day = tanggal(f.day);
      dalamKerja(emp, day);
      terkunci(s, emp, day);
      const k = kunciHari(emp.id, day);
      const lama = s.att.get(k);
      if ((lama?.v || 0) !== f.v) tolak(BASI);
      const today = hariIni();
      const st = f.st;
      if (!['hadir', 'sakit', 'izinB', 'izinT', 'cuti', 'alpa', 'libur'].includes(st)) tolak('Pilih keterangan hadirnya.');
      if (day > today && !['cuti', 'izinB', 'izinT'].includes(st)) tolak('Hari yang belum tiba hanya bisa diisi cuti atau izin.');
      const plan = rencana(s, emp, day);
      if (st === 'libur' && plan.dijadwalkan && !plan.resmi && !plan.ekstra) tolak('Hari itu hari kerja. Pilih sakit, izin, cuti, atau alpa.');
      let masukNya = '';
      let pulangNya = '';
      let brk = 0;
      if (st === 'hadir') {
        masukNya = jam(f.in, 'Jam masuk');
        pulangNya = f.out ? jam(f.out, 'Jam pulang') : '';
        brk = Number(f.brk);
        if (String(f.brk).trim() === '' || !Number.isInteger(brk) || brk < 0) tolak('Istirahat (menit) belum benar.');
        if (pulangNya) {
          if (pulangNya === masukNya) tolak('Jam masuk dan pulang sama.');
          if (brk >= panjang(masukNya, pulangNya)) tolak('Istirahat lebih lama dari jam kerjanya.');
        } else brk = 0;
        const kini = jamKini();
        if (day === today && (masukNya > kini || (pulangNya && (pulangNya > kini || pulangNya < masukNya)))) tolak('Jam yang belum terjadi tidak bisa dicatat.');
        if (day === geser(today, -1) && pulangNya && (pulangNya < masukNya || masukBesoknya(plan, masukNya)) && pulangNya > kini) tolak('Jam pulang itu belum terjadi.');
      }
      const sama = lama && lama.st === st && lama.in === masukNya && lama.out === pulangNya && lama.brk === brk;
      if (sama) return { tetap: true };
      if (!lama && s.att.size >= BATAS.hadir) tolak('Catatan hadir sudah penuh. Unduh cadangan dan CSV dulu.');
      await w.put('att', {
        id: k, v: (lama?.v || 0) + 1, emp: emp.id, day, st, in: masukNya, out: pulangNya, brk,
        inEdit: st === 'hadir' && (lama?.st === 'hadir' && lama.in === masukNya ? lama.inEdit : true),
        outEdit: !!pulangNya && (lama?.out === pulangNya ? lama.outEdit : true), ot: null,
      });
      return {};
    }),
    hapusHadir: (empId, day, v) => tulis(async (w, s) => {
      const emp = karyawan(s, empId);
      terkunci(s, emp, day);
      versi(s.att.get(kunciHari(emp.id, day)), v);
      await w.del('att', kunciHari(emp.id, day));
    }),
    // Hari lampau yang kosong dan dijadwalkan. Libur resmi diisi "tidak bekerja", bukan hadir.
    kosongSesuaiJadwal: (s, empId, from, to) => {
      const emp = s.emp.get(empId);
      const out = [];
      if (!emp) return out;
      const akhir = geser(hariIni(), -1);
      for (const day of rentang(from, to < akhir ? to : akhir)) {
        if (!bekerjaPada(emp, day) || s.att.has(kunciHari(empId, day)) || periodeMemuat(s, empId, day)) continue;
        const plan = rencana(s, emp, day);
        // shift semalam yang belum selesai belum boleh diisi
        if (day === akhir && plan.end < plan.start && plan.end > jamKini()) continue;
        if (plan.wajibIsi) out.push({ day, st: plan.resmi ? 'libur' : 'hadir', in: plan.resmi ? '' : plan.start, out: plan.resmi ? '' : plan.end, brk: plan.resmi ? 0 : plan.brk });
      }
      return out;
    },
    isiSesuaiJadwal: (empId, from, to, harapan) => tulis(async (w, s) => {
      const emp = karyawan(s, empId);
      const isi = api.kosongSesuaiJadwal(s, empId, from, to);
      if (isi.length !== harapan) tolak('Isinya berubah sejak dihitung. Ulangi.');
      if (s.att.size + isi.length > BATAS.hadir) tolak('Catatan hadir sudah penuh.');
      for (const x of isi) {
        await w.put('att', { id: kunciHari(emp.id, x.day), v: 1, emp: emp.id, ...x, inEdit: x.st === 'hadir', outEdit: x.st === 'hadir', ot: null });
      }
      return { hasil: isi.length };
    }),
    // lihat: menit kerja yang dilihat pengguna waktu memutuskan.
    putusLembur: (empId, day, v, min, lihat) => tulis(async (w, s) => {
      const emp = karyawan(s, empId);
      terkunci(s, emp, day);
      const a = versi(s.att.get(kunciHari(emp.id, day)), v);
      const h = infoHari(s, emp, day);
      if (emp.noOT) tolak(`${emp.name} diatur tidak mendapat lembur.`);
      if (!h.work) tolak('Jam masuk dan pulang belum lengkap.');
      if (h.work !== lihat.work || h.plan.kind !== lihat.kind || h.plan.normal !== lihat.normal || h.minggu !== lihat.minggu) tolak('Jadwal atau jamnya baru berubah. Lihat usulan yang baru.');
      if (!Number.isInteger(min) || min < 0 || min > h.work) tolak(`Menit lembur harus 0 sampai ${h.work}.`);
      await w.put('att', { ...a, v: a.v + 1, ot: { min, work: h.work, normal: h.plan.normal, minggu: h.minggu, kind: h.plan.kind } });
      return {};
    }),

    // ---------- kasbon ----------
    tambahKasbon: (f) => tulis(async (w, s) => {
      if (s.kasbon.has(f.id)) return { tetap: true };
      const emp = karyawan(s, f.emp);
      const day = tanggal(f.day);
      if (day > hariIni()) tolak('Tanggal kasbon belum tiba.');
      const amount = uang(f.amount, 'Jumlah kasbon', 1);
      const inst = uang(f.inst, 'Cicilan per gajian', 1);
      await w.put('kasbon', { id: f.id, v: 1, emp: emp.id, day, amount, inst, note: rapikan(f.note, 100), cash: [] });
      return {};
    }),
    ubahCicilan: (id, v, inst) => tulis(async (w, s) => {
      const k = versi(s.kasbon.get(id), v);
      await w.put('kasbon', { ...k, v: k.v + 1, inst: uang(inst, 'Cicilan per gajian', 1) });
    }),
    bayarKasbon: (id, v, f) => tulis(async (w, s) => {
      const k = s.kasbon.get(id) || tolak('Kasbon ini sudah tidak ada.');
      if (k.cash.some((c) => c.id === f.id)) return { tetap: true };
      versi(k, v);
      const day = tanggal(f.day);
      if (day > hariIni() || day < k.day) tolak('Tanggal bayar harus di antara tanggal kasbon dan hari ini.');
      const amount = uang(f.amount, 'Jumlah bayar', 1);
      const sisa = sisaKasbon(s, k);
      if (amount > sisa) tolak(`Sisa kasbon tinggal ${rupiah(sisa)}.`);
      await w.put('kasbon', { ...k, v: k.v + 1, cash: [...k.cash, { id: f.id, day, amount }] });
      return {};
    }),
    hapusKasbon: (id, v) => tulis(async (w, s) => {
      const k = versi(s.kasbon.get(id), v);
      if (k.cash.length || sisaKasbon(s, k) !== k.amount) tolak('Kasbon ini sudah ada cicilan atau pembayaran, jadi tidak bisa dihapus.');
      await w.del('kasbon', id);
    }),

    // ---------- baris gaji ----------
    tambahBaris: (empId, from, b) => ubahDraft(empId, from, (d, s, { day }) => {
      if ([...d.extra, ...d.cuts].some((x) => x.id === b.id)) return false;
      const name = rapikan(b.name, 60) || tolak('Nama barisnya belum diisi.');
      if (b.type === 'borongan') {
        const qty = Number.isInteger(b.qty) && b.qty > 0 && b.qty <= 999999999 ? b.qty : tolak('Jumlah borongan belum benar (paling banyak dua angka di belakang koma).');
        const rate = uang(b.rate, 'Tarif borongan', 1);
        if ((qty / 100) * rate > MAKS) tolak('Hasil borongannya terlalu besar.');
        d.extra.push({ id: b.id, day, type: 'borongan', name, qty, rate });
      } else if (b.type === 'bonus' || b.type === 'komisi') d.extra.push({ id: b.id, day, type: b.type, name, amount: uang(b.amount, 'Jumlah', 1) });
      else if (Object.hasOwn(JENIS_POTONGAN, b.type)) {
        if (PERLU_SETUJU[b.type] && !b.ok) tolak(`Centang dulu: ${PERLU_SETUJU[b.type]}.`);
        d.cuts.push({ id: b.id, day, kind: b.type, name, amount: uang(b.amount, 'Jumlah potongan', 1) });
      } else tolak('Pilih jenis barisnya.');
      return true;
    }),
    hapusBaris: (empId, from, id) => ubahDraft(empId, from, (d) => {
      d.extra = d.extra.filter((x) => x.id !== id);
      d.cuts = d.cuts.filter((x) => x.id !== id);
    }),
    aturCicilan: (empId, from, kid, amount) => ubahDraft(empId, from, (d, s, { day, di }) => {
      const k = s.kasbon.get(kid) || tolak('Kasbon ini sudah tidak ada.');
      if (amount !== null) {
        const biasa = Math.min(k.inst, sisaKasbon(s, k));
        uang(amount, 'Potongan kasbon');
        if (amount > biasa) tolak(`Potongan kasbon gajian ini hanya bisa diturunkan, paling banyak ${rupiah(biasa)}.`);
      }
      d.kasbon = d.kasbon.filter((x) => x.id !== kid || !di(x));
      if (amount !== null) d.kasbon.push({ id: kid, day, amount });
    }),

    // lihat: angka bersih yang dilihat pengguna. Kalau hitungan sekarang beda, tidak ditutup.
    tutup: (empId, from, lihat, { lompatOk = false } = {}) => tulis(async (w, s) => {
      const emp = karyawan(s, empId);
      const id = kunciHari(emp.id, from);
      if (s.closed.has(id)) tolak('Periode ini sudah ditutup.');
      const h = hitung(s, emp, from);
      if (h.tahan.length) tolak(h.tahan[0]);
      if (h.net !== lihat.net || h.gross !== lihat.gross || h.to !== lihat.to) tolak(`Angkanya berubah sejak tadi (sekarang ${rupiah(h.net)}). Periksa lagi sebelum menutup.`);
      const lompat = hariTerlompat(s, emp, from);
      if (lompat && !lompatOk) tolak(`Ada ${lompat} hari kerja di antara periode sebelumnya dan periode ini yang belum digaji. Centang dulu kalau memang sengaja.`);
      await w.put('closed', { id, v: 1, emp: emp.id, from, to: h.to, at: now(), paid: '', snap: bekukan(s, emp, h) });
      return { hasil: id };
    }),
    bukaLagi: (id, v, reason) => tulis(async (w, s) => {
      const c = versi(s.closed.get(id), v);
      if (c.paid) tolak('Sudah ditandai dibayar. Batalkan tanda bayarnya dulu.');
      if (periodeKaryawan(s, c.emp).some((x) => x.from > c.from)) tolak('Hanya periode terakhir karyawan ini yang bisa dibuka lagi.');
      const alasan = rapikan(reason, 200) || tolak('Tulis alasan membuka lagi.');
      await w.del('closed', id);
      await w.put('log', { id: newId(), emp: c.emp, name: c.snap.name, from: c.from, to: c.to, at: now(), reason: alasan, net: c.snap.net });
      return {};
    }),
    tandaiBayar: (id, v, day) => tulis(async (w, s) => {
      const c = versi(s.closed.get(id), v);
      if (day) { tanggal(day, 'Tanggal bayar'); if (day > hariIni()) tolak('Tanggal bayar belum tiba.'); }
      await w.put('closed', { ...c, v: c.v + 1, paid: day });
    }),

    // ---------- THR ----------
    buatThr: (f) => tulis(async (w, s) => {
      if (s.thr.has(f.id)) return { tetap: true, hasil: f.id };
      const name = rapikan(f.name, 40) || tolak('Nama hari raya belum diisi.');
      const day = tanggal(f.day, 'Tanggal hari raya');
      const ada = [...s.thr.values()].find((t) => t.day === day || (t.name.toLowerCase() === name.toLowerCase() && Math.abs(Date.parse(t.day) - Date.parse(day)) < 200 * 86400000));
      if (ada) tolak(`Daftar THR ${ada.name} (${tulisHari(ada.day)}) sudah ada. Pakai daftar itu supaya tidak ada yang dibayar dua kali.`);
      await w.put('thr', { id: f.id, v: 1, name, day, members: {}, closed: null, paid: '' });
      return { hasil: f.id };
    }),
    // isi null = keluarkan. months dan amount 0 = ikut hitungan.
    anggotaThr: (id, v, empId, isi) => tulis(async (w, s) => {
      const t = versi(s.thr.get(id), v);
      if (t.closed) tolak('Daftar THR ini sudah ditutup.');
      const emp = karyawan(s, empId);
      const members = { ...t.members };
      if (!isi) delete members[empId];
      else {
        const dasar = hitungThr(s, emp, t.day, {});
        const months = isi.months || 0;
        if (months && (!Number.isInteger(months) || months > 12 || months < Math.min(12, dasar.hitungBulan))) tolak(`Angka bulan hanya bisa dinaikkan: paling sedikit ${Math.min(12, dasar.hitungBulan)}, paling banyak 12.`);
        const hist = isi.hist || {};
        for (const x of Object.values(hist)) uang(x, 'Upah bulan itu');
        const baru = { months: months > dasar.hitungBulan ? months : 0, amount: 0, hist };
        const amount = isi.amount || 0;
        if (amount) {
          const h = hitungThr(s, emp, t.day, baru);
          uang(amount, 'Jumlah THR');
          if (amount < h.hitung) tolak(`Jumlah THR tidak boleh di bawah hitungan (${rupiah(h.hitung)}).`);
          baru.amount = amount > h.hitung ? amount : 0;
        }
        members[empId] = baru;
      }
      await w.put('thr', { ...t, v: t.v + 1, members });
    }),
    barisThr: (s, t) => Object.entries(t.members).map(([empId, isi]) => {
      const emp = s.emp.get(empId);
      return emp ? { emp, isi, ...hitungThr(s, emp, t.day, isi) } : null;
    }).filter(Boolean).sort((a, b) => a.emp.name.localeCompare(b.emp.name, 'id')),
    tutupThr: (id, v, lihat) => tulis(async (w, s) => {
      const t = versi(s.thr.get(id), v);
      if (t.closed) tolak('Sudah ditutup.');
      if (s.rusak.length) tolak('Ada catatan rusak. Periksa di menu Data dulu.');
      const rows = api.barisThr(s, t);
      if (!rows.length) tolak('Belum ada yang dicentang.');
      for (const r of rows) {
        if (r.kurang.length) tolak(`${r.emp.name}: upah ${r.kurang.length} bulan belum diisi.`);
        const lain = thrLain(s, t, r.emp.id);
        if (lain) tolak(`${r.emp.name} sudah dapat THR di daftar ${lain.name} (${tulisHari(lain.day)}). THR diberikan sekali setahun per orang: keluarkan dari daftar ini.`);
        if (!r.amount) tolak(`${r.emp.name}: jumlahnya Rp 0. ${r.alasan} Keluarkan dari daftar.`);
      }
      if (rows.reduce((a, r) => a + r.amount, 0) !== lihat) tolak('Angkanya berubah sejak tadi. Periksa lagi.');
      const closed = { at: now(), rows: rows.map((r) => ({ emp: r.emp.id, name: r.emp.name, role: r.emp.role, months: r.months, amount: r.amount, hitung: r.hitung, dasar: r.dasar, alasan: r.alasan })) };
      await w.put('thr', { ...t, v: t.v + 1, closed });
      return {};
    }),
    bukaThr: (id, v) => tulis(async (w, s) => {
      const t = versi(s.thr.get(id), v);
      if (t.paid) tolak('Sudah ditandai dibayar. Batalkan tanda bayarnya dulu.');
      await w.put('thr', { ...t, v: t.v + 1, closed: null });
    }),
    bayarThr: (id, v, day) => tulis(async (w, s) => {
      const t = versi(s.thr.get(id), v);
      if (!t.closed) tolak('Tutup daftarnya dulu.');
      if (day) { tanggal(day, 'Tanggal bayar'); if (day > hariIni()) tolak('Tanggal bayar belum tiba.'); }
      await w.put('thr', { ...t, v: t.v + 1, paid: day });
    }),
    hapusThr: (id, v) => tulis(async (w, s) => {
      const t = versi(s.thr.get(id), v);
      if (t.closed) tolak('Daftar yang sudah ditutup tidak bisa dihapus.');
      await w.del('thr', id);
    }),

    // ---------- libur dan aturan ----------
    aturLibur: (aksi, x) => tulis(async (w, s) => {
      const k = structuredClone(s.liburKv);
      if (aksi === 'tambah') {
        const day = tanggal(x.day);
        const name = rapikan(x.name, 60) || tolak('Nama hari libur belum diisi.');
        const type = x.type === 'bersama' ? 'bersama' : 'resmi';
        if (type === 'bersama' && s.libur.get(day)?.type === 'resmi') tolak('Tanggal itu sudah libur resmi.');
        k.add = [...k.add.filter((a) => a.day !== day), { day, name, type }];
        k.off = k.off.filter((d) => d !== day);
      } else if (aksi === 'hapus') {
        k.add = k.add.filter((a) => a.day !== x.day);
        if (petaLibur({ ...k, add: k.add }).has(x.day)) k.off = [...new Set([...k.off, x.day])];
      } else if (aksi === 'tahun') {
        const y = Number(x.year);
        if (!Number.isInteger(y) || y < 1950 || y > 2150) tolak('Tahun belum benar.');
        k.years = x.lengkap ? [...new Set([...k.years, y])] : k.years.filter((a) => a !== y);
      }
      await w.put('kv', { k: 'libur', v: k });
    }),
    aturUmum: (gap) => tulis(async (w) => {
      const n = Number(gap);
      if (String(gap).trim() === '' || !Number.isInteger(n) || n < 0 || n > 24) tolak('Jeda harus 0 sampai 24 jam.');
      await w.put('kv', { k: 'atur', v: { gap: n } });
    }),

    // ---------- cadangan ----------
    cadangan: async () => {
      let file;
      await tulis(async (w, s) => {
        file = { app: APP, versi: VERSI_CADANGAN, at: now(), data: {}, kv: {} };
        for (const store of STORES) file.data[store] = [...s[store].values()];
        for (const k of ['libur', 'atur']) if (s.kv[k]) file.kv[k] = s.kv[k];
        if (s.rusak.length) file.rusak = s.rusak;
        file = structuredClone(file);
        await w.put('kv', { k: 'backup', v: { at: now() } });
        return {};
      });
      return file;
    },
    periksaCadangan: (obj) => {
      if (!obj || typeof obj !== 'object' || obj.app !== APP) tolak('Ini bukan berkas cadangan Gaji dan Shift.');
      if (obj.versi !== VERSI_CADANGAN || !obj.data || typeof obj.data !== 'object') tolak('Versi cadangan ini tidak dikenal.');
      const data = {};
      const rusak = [];
      for (const store of STORES) {
        const rows = obj.data[store];
        if (!Array.isArray(rows)) tolak('Berkas cadangannya tidak utuh.');
        data[store] = new Map();
        for (const row of rows) {
          if (sah(store, row) && !data[store].has(row.id)) data[store].set(row.id, row); else rusak.push({ store, row });
        }
      }
      rusak.push(...lepaskanYatim(data));
      const kv = {};
      for (const [k, check] of Object.entries(KV)) {
        if (k === 'backup' || obj.kv?.[k] === undefined) continue;
        try { kv[k] = check(obj.kv[k]); } catch { rusak.push({ store: 'kv', row: { k, v: obj.kv[k] } }); }
      }
      return { data, kv, rusak, jumlah: Object.fromEntries(STORES.map((s) => [s, data[s].size])) };
    },
    pulihkan: (obj) => tulis(async (w) => {
      const p = api.periksaCadangan(obj);
      for (const store of STORES) {
        await w.clear(store);
        await w.putMany(store, [...p.data[store].values()]);
      }
      await w.clear('kv');
      for (const [k, v] of Object.entries(p.kv)) await w.put('kv', { k, v });
      return { hasil: p };
    }),
  };
  return api;
}
