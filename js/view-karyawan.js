// Daftar karyawan dan formulirnya.
import { h, button, link, hint, note, peringatan, actions, judul, section, field, teks, pilih, radio, centang, dialog, waktu, cekLengkap } from './ui.js';
import { app, aksi, dalamDialog, draf, buangDraf, gantiDraf, idBaru, rp, samarkah } from './ctx.js';
import { tulisHari, NAMA_HARI } from './tanggal.js';
import { bacaRupiah, bacaSeratus, tulisSeratus } from './uang.js';
import { jamPola } from './hitung.js';
import { STATUS_KERJA, CARA_UPAH, BERHENTI } from './skema.js';
import { isianUang } from './view-gaji.js';

export function viewKaryawan(s) {
  const urut = [...s.emp.values()].sort((a, b) => a.name.localeCompare(b.name, 'id'));
  const li = (e) => {
    const w = e.wages.at(-1);
    return h('li', {},
      h('span', {}, h('b', {}, e.name), ` ${e.role ? `${e.role}. ` : ''}${STATUS_KERJA[e.status]}, ${CARA_UPAH[e.pay].toLowerCase()} ${rp(w.base)}${e.end ? `. Berhenti ${tulisHari(e.end)}` : ''}`),
      h('span', { class: 'actions' }, link('Hadir', `#/bulan/${e.id}/${app.repo.hariIni().slice(0, 7)}`, 'btn--small', { 'aria-label': `Kehadiran ${e.name}` }),
        link('Ubah', `#/orang/${e.id}`, 'btn--small', { 'aria-label': `Ubah data ${e.name}` })));
  };
  const aktif = urut.filter((e) => !e.arch);
  const arsip = urut.filter((e) => e.arch);
  return [
    judul('Karyawan'),
    actions(link('Tambah karyawan', '#/orang/baru', 'btn--primary', { id: 'tambah-orang' })),
    aktif.length >= 90 ? peringatan(`${aktif.length} dari 100 karyawan aktif.`) : null,
    aktif.length ? h('ul', { class: 'daftar' }, aktif.map(li)) : note('Belum ada karyawan.'),
    arsip.length ? h('details', { class: 'block' }, h('summary', {}, `Diarsipkan (${arsip.length})`), h('ul', { class: 'daftar' }, arsip.map(li))) : null,
    hint('Cukup nama panggilan. Aplikasi ini sengaja tidak menyimpan NIK, rekening, agama, alamat, atau foto.'),
  ];
}

const rupiahKeTeks = (n) => (n ? String(n) : '');
function dariKaryawan(e) {
  return {
    id: e.id, v: e.v, name: e.name, role: e.role, start: e.start, end: e.end, endWhy: e.endWhy, status: e.status, pay: e.pay, freq: e.freq, anchor: String(e.anchor),
    noOT: e.noOT, holidayPaid: e.pay === 'bulanan' ? '' : e.holidayPaid ? 'ya' : 'tidak', divisor: e.divisor,
    pola: { days: String(e.pola.days), off: e.pola.off.map(String), short: String(e.pola.short || 6), shortH: String(e.pola.shortH), in: e.pola.in, out: e.pola.out, brk: String(e.pola.brk) },
    wages: e.wages.map((w) => ({ from: w.from, base: String(w.base), fixed: rupiahKeTeks(w.fixed), daily: rupiahKeTeks(w.daily) })),
    percents: e.percents.map((p) => ({ name: p.name, pct: tulisSeratus(p.bp), cap: rupiahKeTeks(p.cap) })),
  };
}
const baru = (today) => ({
  id: idBaru(), v: 0, name: '', role: '', start: today, end: '', endWhy: '', status: '', pay: '', freq: 'bulanan', anchor: '1', noOT: false, holidayPaid: '', divisor: 'hk',
  pola: { days: '6', off: ['7'], short: '6', shortH: '5', in: '08:00', out: '16:00', brk: '60' },
  wages: [{ from: '', base: '', fixed: '', daily: '' }], percents: [],
});

// Isian teks -> bentuk yang diterima repo. Isian salah ditolak, tidak dijadikan 0.
function susun(d) {
  const uang = (t, label, kosongNol) => {
    if (kosongNol && String(t).trim() === '') return 0;
    const n = bacaRupiah(t);
    if (n === null) throw new Error(`${label} belum benar. Contoh: 150000 atau 150.000.`);
    return n;
  };
  return {
    ...d, v: d.v || undefined, anchor: Number(d.anchor), holidayPaid: d.holidayPaid === 'ya' ? true : d.holidayPaid === 'tidak' ? false : undefined,
    wages: d.wages.map((w, i) => ({
      from: w.from || (i === 0 ? d.start : ''), base: uang(w.base, d.pay === 'harian' ? 'Upah per hari' : d.pay === 'jam' ? 'Upah per jam' : 'Upah pokok'),
      fixed: uang(d.pay === 'bulanan' ? w.fixed : '', 'Tunjangan tetap', true), daily: uang(w.daily, 'Tunjangan per hari hadir', true),
    })),
    percents: d.percents.filter((p) => p.name.trim() || String(p.pct).trim() || String(p.cap).trim()).map((p) => {
      const bp = bacaSeratus(p.pct);
      if (bp === null) throw new Error('Persen potongan belum benar. Contoh: 1 atau 0,5.');
      return { name: p.name, bp, cap: uang(p.cap, 'Batas upah', true) };
    }),
  };
}

export function viewOrang(s, [id]) {
  const lama = id && id !== 'baru' ? s.emp.get(id) : null;
  if (id !== 'baru' && !lama) return [judul('Karyawan tidak ada'), link('Ke daftar', '#/karyawan', 'btn--primary')];
  const kunci = `orang|${lama?.id || 'baru'}`;
  let d = draf(kunci);
  const basi = d && lama && d.v !== lama.v;
  if (!d) d = draf(kunci, () => (lama ? dariKaryawan(lama) : baru(app.repo.hariIni())));
  const awal = lama ? JSON.stringify(dariKaryawan(lama)) : '';

  const form = h('form', { novalidate: true });
  const simpan = () => aksi(async () => {
    cekLengkap(form);
    if (lama && JSON.stringify(d) === awal) { buangDraf(kunci); location.hash = '#/karyawan'; return; }
    await app.repo.simpanKaryawan(susun(d));
    buangDraf(kunci);
    location.hash = '#/karyawan';
  }, 'Data karyawan tersimpan.');
  form.addEventListener('submit', (e) => { e.preventDefault(); simpan(); });

  const badan = h('div', {});
  const gambar = () => {
    const aktifId = document.activeElement?.id;
    const bulanan = d.pay === 'bulanan';
    const enam = d.pola.days === '6';
    const labelBase = d.pay === 'harian' ? 'Upah per hari (Rp)' : d.pay === 'jam' ? 'Upah per jam (Rp)' : 'Upah pokok sebulan (Rp)';
    const pendek = enam ? jamPola({ ...d.pola, days: 6, short: Number(d.pola.short), shortH: Number(d.pola.shortH) || 5, brk: Number(d.pola.brk) || 0, in: d.pola.in || '08:00' }, `2027-04-0${4 + Number(d.pola.short)}`) : null;
    badan.replaceChildren(
      h('fieldset', {}, h('legend', {}, 'Orangnya'),
        field('Nama panggilan', teks('o-name', d, 'name', { maxlength: '40' }), 'Tidak perlu nama lengkap.'),
        field('Bagian atau jabatan', teks('o-role', d, 'role', { maxlength: '40' })),
        field('Status', pilih('o-status', d, 'status', Object.entries(STATUS_KERJA), () => { if (d.status === 'lepas' && d.pay === 'bulanan') d.pay = ''; gambar(); })),
        h('div', { class: 'baris-isian' }, field('Tanggal mulai', waktu('o-start', d, 'start')), field('Tanggal berhenti (boleh kosong)', waktu('o-end', d, 'end', 'date', {}, () => gambar()))),
        d.end ? field('Alasan berhenti', pilih('o-why', d, 'endWhy', Object.entries(BERHENTI))) : null),
      h('fieldset', {}, h('legend', {}, 'Cara upah'),
        field('Dihitung', pilih('o-pay', d, 'pay', Object.entries(CARA_UPAH).filter(([k]) => !(d.status === 'lepas' && k === 'bulanan')), () => { if (d.pay === 'bulanan') d.freq = 'bulanan'; gambar(); if (lama) aksi(async () => {}); })),
        d.pay && !bulanan ? field('Dibayar', pilih('o-freq', d, 'freq', [['bulanan', 'Bulanan'], ['mingguan', 'Mingguan']], () => { d.anchor = '1'; gambar(); })) : null,
        d.freq === 'mingguan' && !bulanan
          ? field('Minggu gaji mulai hari', pilih('o-anchor', d, 'anchor', NAMA_HARI.slice(1).map((n, i) => [String(i + 1), n])))
          : field('Periode gaji mulai tanggal', teks('o-anchor', d, 'anchor', { inputmode: 'numeric' }), 'Contoh 26 artinya tanggal 26 sampai 25. Tanggal 29 sampai 31 di bulan yang pendek memakai hari terakhirnya.'),
        d.pay && !bulanan ? h('div', { class: 'field' }, h('p', { class: 'label' }, 'Libur resmi tetap dibayar? (wajib dijawab)'), radio('o-libur', d, 'holidayPaid', [['ya', 'Ya, dibayar'], ['tidak', 'Tidak dibayar']]),
          hint('Berlaku untuk libur resmi yang jatuh di hari yang semestinya kerja.')) : null,
        bulanan ? h('div', { class: 'field' }, h('p', { class: 'label' }, 'Potongan per hari tidak masuk dibagi'), radio('o-divisor', d, 'divisor', [['hk', 'Jumlah hari kerja di periode itu'], ['tetap', `Angka tetap ${enam ? 25 : 21}`]])) : null),
      h('fieldset', {}, h('legend', {}, 'Upah dan tanggal berlakunya'),
        hint('Naik upah: tambah baris baru dengan tanggal mulai berlaku. Jangan menimpa yang lama. Periode yang sudah ditutup tidak berubah.'),
        d.wages.map((w, i) => h('div', { class: 'upah' },
          field(i === 0 ? 'Berlaku sejak (kosong = tanggal mulai)' : 'Berlaku sejak', waktu(`w-from-${i}`, w, 'from')),
          field(labelBase, isianUang(`w-base-${i}`, w, 'base')),
          bulanan ? field('Tunjangan tetap sebulan (Rp)', isianUang(`w-fixed-${i}`, w, 'fixed')) : null,
          field('Tunjangan per hari hadir (Rp)', isianUang(`w-daily-${i}`, w, 'daily'), 'Misalnya uang makan. Boleh kosong.'),
          i ? button('Buang baris upah ini', () => { d.wages.splice(i, 1); gambar(); }, 'btn--small', { id: `w-buang-${i}` }) : null)),
        button('Tambah upah baru', () => { d.wages.push({ ...d.wages.at(-1), from: '' }); gambar(); }, 'btn--small', { id: 'w-tambah' })),
      h('fieldset', {}, h('legend', {}, 'Pola minggu'),
        field('Hari kerja seminggu', pilih('o-days', d.pola, 'days', [['6', '6 hari (7 jam sehari)'], ['5', '5 hari (8 jam sehari)']], () => {
          d.pola.off = d.pola.days === '5' ? ['6', '7'] : ['7'];
          if (d.pola.days === '5' && d.pola.out === '16:00') d.pola.out = '17:00';
          gambar();
        })),
        h('div', { class: 'field' }, h('p', { class: 'label' }, `Hari libur mingguan (pilih ${enam ? 1 : 2})`), h('div', { class: 'hari-pilih' }, NAMA_HARI.slice(1).map((n, i) => centang(`off-${i + 1}`, n, d.pola.off.includes(String(i + 1)), (v) => {
          d.pola.off = v ? [...d.pola.off, String(i + 1)] : d.pola.off.filter((x) => x !== String(i + 1));
        })))),
        enam ? h('div', { class: 'baris-isian' },
          field('Hari terpendek', pilih('o-short', d.pola, 'short', NAMA_HARI.slice(1).map((n, i) => [String(i + 1), n]), () => gambar())),
          field('Jam kerja hari terpendek', teks('o-shortH', d.pola, 'shortH', { inputmode: 'numeric' }))) : null,
        h('div', { class: 'baris-isian' },
          field('Jam masuk biasa', waktu('o-in', d.pola, 'in', 'time')),
          field('Jam pulang biasa', waktu('o-out', d.pola, 'out', 'time')),
          field('Istirahat (menit)', teks('o-brk', d.pola, 'brk', { inputmode: 'numeric' }))),
        pendek ? hint(`Di ${NAMA_HARI[Number(d.pola.short)]} jam pola selesai ${pendek.end}.`) : null),
      h('fieldset', {}, h('legend', {}, 'Lembur'),
        centang('o-noot', 'Tidak mendapat upah lembur', d.noOT, (v) => { d.noOT = v; gambar(); }),
        d.noOT ? peringatan('Hanya boleh untuk golongan jabatan tertentu (pemikir, perencana, pengendali, upah lebih tinggi) yang DIATUR TERTULIS di perjanjian kerja, peraturan perusahaan, atau perjanjian kerja bersama. Kalau tidak tertulis, lembur tetap wajib dibayar (PP 35/2021 Pasal 27).') : null),
      h('fieldset', {}, h('legend', {}, 'Potongan persen rutin'),
        hint('Misalnya iuran jaminan sosial bagian pekerja. Aplikasi tidak menyediakan angka tarif: cek di situs resmi BPJS atau pajak. Dihitung dari upah pokok dan tunjangan tetap yang dibayar di tiap periode; batas upah berlaku per pembayaran.'),
        d.percents.map((p, i) => h('div', { class: 'upah' },
          field('Nama potongan', teks(`p-name-${i}`, p, 'name', { maxlength: '40' })),
          h('div', { class: 'baris-isian' }, field('Persen', teks(`p-pct-${i}`, p, 'pct', { inputmode: 'decimal' })), field('Batas upah (Rp, boleh kosong)', isianUang(`p-cap-${i}`, p, 'cap'))),
          button('Buang potongan ini', () => { d.percents.splice(i, 1); gambar(); }, 'btn--small', { id: `p-buang-${i}` }))),
        button('Tambah potongan persen', () => { d.percents.push({ name: '', pct: '', cap: '' }); gambar(); }, 'btn--small', { id: 'p-tambah' })));
    if (aktifId) document.getElementById(aktifId)?.focus({ preventScroll: true });
  };
  gambar();
  form.append(badan, actions(button('Simpan karyawan', simpan, 'btn--primary btn--besar', { id: 'o-simpan' }),
    button('Batal', () => { buangDraf(kunci); location.hash = '#/karyawan'; }, '', { id: 'o-batal' })));

  return [
    judul(lama ? `Ubah ${lama.name}` : 'Karyawan baru'),
    basi ? h('div', { class: 'problem', role: 'alert' }, 'Data karyawan ini sudah diubah sesudah isian ini dibuka. Isianmu tidak bisa disimpan di atasnya. ',
      button('Buang isianku, muat yang terbaru', () => { gantiDraf(kunci, dariKaryawan(lama)); aksi(async () => {}); }, 'btn--small', { id: 'o-muat' })) : null,
    lama && d.pay !== lama.pay ? peringatan('Cara upah diganti: isi ulang SEMUA baris upah dengan satuan baru. Hari yang sudah tercatat harus digaji dulu.') : null,
    lama ? hint('Perubahan pola, cara upah, atau upah berlaku juga untuk hari lampau yang gajinya belum ditutup: usulan lembur dan hitungan bisa berubah. Periode tertutup tidak berubah.') : null,
    samarkah() ? hint('Angka sedang disembunyikan, isian rupiah ikut tertutup.') : null,
    form,
    lama ? section('Lainnya',
      actions(button(lama.arch ? 'Keluarkan dari arsip' : 'Arsipkan', () => aksi(() => app.repo.arsipKaryawan(lama.id, lama.v, !lama.arch), lama.arch ? 'Dikeluarkan dari arsip.' : 'Diarsipkan.'), '', { id: 'o-arsip' }),
        app.repo.punyaCatatan(s, lama.id) ? null : button('Hapus', () => dialog('Hapus karyawan?', h('p', {}, `${lama.name} belum punya catatan apa pun.`), [['Hapus', () => dalamDialog(async () => { await app.repo.hapusKaryawan(lama.id); buangDraf(kunci); location.hash = '#/karyawan'; }), 'btn--bahaya']]), '', { id: 'o-hapus' }))) : null,
  ];
}
