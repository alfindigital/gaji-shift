// Cadangan, hari libur, aturan, ekspor, dan dasar aturan.
import { Ditolak } from './galat.js';
import { h, button, link, hint, note, peringatan, actions, judul, section, field, teks, pilih, centang, dialog, waktu, cekLengkap, unduh, tandaSibuk, gambarDulu } from './ui.js';
import { app, aksi, dalamDialog, draf, buangDraf, buangSemuaIsian, mulaiContoh, tutupContoh, tema } from './ctx.js';
import { tulisHariPanjang, tulisHari } from './tanggal.js';
import { namaBerkas } from './teks.js';
import { BATAS } from './skema.js';
import { DASAR, CUTI_BERSAMA_2027, DIPERIKSA } from './aturan.js';
import { csvHadir, csvLembur, csvRekap, csvKasbon } from './ekspor.js';

export async function unduhCadangan() {
  tandaSibuk(true);
  await gambarDulu();
  let file;
  try { file = await app.repo.cadangan(); } finally { tandaSibuk(false); }
  unduh(namaBerkas(app.contoh ? 'contoh-cadangan' : 'cadangan', app.repo.hariIni(), 'json'), JSON.stringify(file), 'application/json');
}

async function pilihBerkas(input) {
  const f = input.files?.[0];
  input.value = '';
  if (!f) return;
  let obj;
  let p;
  tandaSibuk(true);
  await gambarDulu();
  try {
    if (f.size > BATAS.berkas) throw new Ditolak('Berkas terlalu besar.');
    obj = JSON.parse(await f.text());
    p = app.repo.periksaCadangan(obj);
  } catch (err) {
    tandaSibuk(false);
    dialog('Berkas tidak bisa dipakai', h('p', {}, err instanceof SyntaxError ? 'Isi berkas rusak atau terpotong.' : err.message), [], 'Mengerti');
    return;
  }
  tandaSibuk(false);
  const rusakLama = obj.rusak?.length || 0;
  dialog('Pulihkan cadangan?', h('div', {},
    h('p', {}, `Berkas berisi ${p.jumlah.emp} karyawan, ${p.jumlah.att} catatan hadir, ${p.jumlah.closed} periode tertutup, ${p.jumlah.kasbon} kasbon, ${p.jumlah.thr} daftar THR.`),
    p.rusak.length ? peringatan(`${p.rusak.length} catatan di berkas rusak dan TIDAK ikut dipulihkan: ${[...new Set(p.rusak.map((r) => r.store))].join(', ')}.`) : null,
    rusakLama ? peringatan(`Waktu cadangan dibuat, sudah ada ${rusakLama} catatan rusak yang dipisah. Catatan itu tidak ikut.`) : null,
    peringatan('Semua data di perangkat ini diganti dengan isi berkas.')),
  [['Ganti data saya', () => dalamDialog(async () => { await app.repo.pulihkan(obj); buangSemuaIsian(); }, 'Cadangan dipulihkan.'), 'btn--bahaya']]);
}

function bagianLibur(s) {
  const d = draf('libur', () => ({ tahun: app.repo.hariIni().slice(0, 4), day: '', name: '' }));
  const tahun = /^\d{4}$/.test(d.tahun) ? Number(d.tahun) : Number(app.repo.hariIni().slice(0, 4));
  const daftar = [...s.libur.entries()].filter(([day]) => day.startsWith(`${tahun}-`)).sort();
  const siap = s.liburKv.years.includes(tahun) || tahun === 2027;
  const lampau = (day) => day < app.repo.hariIni();
  const ubah = (act, x, kabar) => aksi(() => app.repo.aturLibur(act, x), kabar);
  const form = h('form', { novalidate: true });
  const tambah = () => aksi(async () => {
    cekLengkap(form);
    await app.repo.aturLibur('tambah', { day: d.day, name: d.name });
    const d2 = d.day;
    d.day = '';
    d.name = '';
    if (lampau(d2)) dialog('Libur di hari yang sudah lewat', h('p', {}, 'Gaji yang belum ditutup akan ikut berubah, dan lembur hari itu diminta diputuskan lagi. Periode tertutup tidak berubah.'), [], 'Mengerti');
  }, 'Hari libur ditambahkan.');
  form.addEventListener('submit', (e) => { e.preventDefault(); tambah(); });
  form.append(h('div', { class: 'baris-isian' }, field('Tanggal libur', waktu('lb-day', d, 'day')), field('Nama', teks('lb-name', d, 'name', { maxlength: '60' }))),
    actions(button('Tambah libur resmi', tambah, '', { id: 'lb-tambah' })));
  const thn = teks('lb-tahun', d, 'tahun', { inputmode: 'numeric', maxlength: '4' });
  thn.addEventListener('change', () => aksi(async () => {}));
  return section('Hari libur',
    field('Tahun yang dilihat', thn),
    tahun === 2027 ? hint('Bawaan: libur nasional 2027 dari SKB 3 Menteri 15 September 2026. Bisa kamu ubah.')
      : siap ? note(`Daftar ${tahun} kamu nyatakan lengkap.`) : peringatan(`Aplikasi tidak punya daftar libur ${tahun}. Isi sendiri dari keputusan resmi, lalu nyatakan lengkap. Selama belum, gaji yang menyentuh tahun itu tidak bisa ditutup.`),
    tahun === 2027 ? null : centang('lb-lengkap', `Daftar libur ${tahun} sudah saya periksa dan lengkap`, siap, (v) => ubah('tahun', { year: tahun, lengkap: v })),
    daftar.length ? h('ul', { class: 'daftar' }, daftar.map(([day, x]) => h('li', {}, h('span', {}, `${tulisHariPanjang(day)}: ${x.name}${x.type === 'bersama' ? ' (cuti bersama diliburkan)' : ''}`),
      button('Hapus', () => dialog('Hapus hari libur?', h('p', {}, `${tulisHari(day)} ${x.name}.${lampau(day) ? ' Hari ini sudah lewat: gaji yang belum ditutup akan ikut berubah.' : ''}`), [['Hapus', () => dalamDialog(() => app.repo.aturLibur('hapus', { day }), 'Dihapus.')]]), 'btn--small', { id: `lb-${day}`, 'aria-label': `Hapus libur ${tulisHari(day)}` })))) : hint('Belum ada di daftar.'),
    form,
    tahun === 2027 ? h('details', {}, h('summary', {}, 'Cuti bersama 2027 (pilihan)'),
      hint('Cuti bersama bukan libur resmi. Perusahaan swasta memutuskan sendiri. Centang hanya kalau usahamu meliburkan: hari itu dibayar penuh seperti cuti. Menurut UU 27/2026 Pasal 118 ayat 6, cuti bersama yang diterapkan perusahaan tidak mengurangi cuti tahunan.'),
      CUTI_BERSAMA_2027.map((x) => centang(`cb-${x.day}`, `${tulisHariPanjang(x.day)}: ${x.name}`, s.libur.get(x.day)?.type === 'bersama', (v) => ubah(v ? 'tambah' : 'hapus', { day: x.day, name: x.name, type: 'bersama' })))) : null);
}

export function viewData(s) {
  const atur = draf('atur', () => ({ gap: String(s.atur.gap) }));
  const t = { tema: tema.get() };
  const berkas = h('input', { type: 'file', id: 'berkas', accept: '.json,application/json' });
  berkas.addEventListener('change', () => pilihBerkas(berkas));
  const csvTombol = (label, fn, nama) => button(label, () => unduh(namaBerkas(nama, app.repo.hariIni(), 'csv'), fn(s), 'text/csv'), '', { id: `csv-${nama}` });
  return [
    judul('Data'),
    section('Rahasia',
      peringatan('Data gaji itu rahasia. Siapa pun yang membuka browser ini bisa melihatnya. Berkas cadangan dan CSV tidak dikunci sandi: simpan di tempat yang hanya kamu pegang.'),
      hint('Tombol "Sembunyikan angka" di atas hanya menutupi nominal di layar. Itu bukan pengaman.')),
    section('Cadangan',
      s.kv.backup ? hint(`Cadangan terakhir: ${new Date(s.kv.backup.at).toLocaleString('id')}.`) : hint('Belum pernah dicadangkan.'),
      actions(button('Unduh cadangan', () => aksi(unduhCadangan, 'Cadangan diunduh. Pindahkan ke tempat aman.'), 'btn--primary', { id: 'cadang' })),
      field('Pulihkan dari berkas cadangan', berkas),
      hint(app.persisted ? 'Browser setuju tidak menghapus data ini sendiri. Tetap cadangkan: perangkat bisa rusak atau hilang.' : 'Browser belum menjamin data ini tidak dihapus sendiri saat ruang penuh. Cadangkan secara rutin.'),
      s.rusak.length ? peringatan(`${s.rusak.length} catatan rusak dipisah: ${[...new Set(s.rusak.map((r) => `${r.store} ${r.row?.day || r.row?.from || ''}`.trim()))].slice(0, 10).join(', ')}. Isinya ikut tersimpan di berkas cadangan.`) : null),
    section('Unduh CSV', actions(csvTombol('Kehadiran', csvHadir, 'kehadiran'), csvTombol('Lembur', csvLembur, 'lembur'), csvTombol('Rekap gaji', csvRekap, 'rekap-gaji'), csvTombol('Kasbon', csvKasbon, 'kasbon'))),
    bagianLibur(s),
    section('Aturan jadwal',
      field('Tandai jeda antar shift di bawah (jam)', teks('at-gap', atur, 'gap', { inputmode: 'numeric' }), 'Ini pilihanmu, bukan aturan hukum.'),
      actions(button('Simpan', () => aksi(async () => { await app.repo.aturUmum(atur.gap); buangDraf('atur'); }, 'Tersimpan.'), '', { id: 'at-simpan' }))),
    section('Tampilan', field('Tema', pilih('tema', t, 'tema', [['', 'Ikut perangkat'], ['terang', 'Terang'], ['gelap', 'Gelap']], (v) => tema.set(v)))),
    section('Data contoh',
      app.contoh ? actions(button('Keluar dari contoh', () => aksi(async () => { await tutupContoh(); location.hash = '#/'; }), '', { id: 'keluar-contoh2' }))
        : [hint('Data karangan untuk mencoba. Disimpan terpisah; data aslimu tidak disentuh.'), actions(button('Lihat data contoh', () => aksi(async () => { await mulaiContoh(); location.hash = '#/'; }), '', { id: 'mulai-contoh' }))]),
    section('Dasar aturan',
      note(`Alat bantu hitung, bukan nasihat hukum atau pajak. Diperiksa ${DIPERIKSA}, aturan pelaksana baru bisa mengubahnya. PPh 21 dan tarif BPJS tidak dihitung: cek di situs resmi.`),
      DASAR.map(([j, isi]) => h('details', {}, h('summary', {}, j), h('p', {}, isi)))),
  ];
}
