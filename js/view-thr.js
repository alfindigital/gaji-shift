// Daftar THR per hari raya.
import { h, button, link, hint, note, peringatan, actions, judul, section, field, teks, dialog, waktu, cekLengkap, cetak } from './ui.js';
import { app, aksi, dalamDialog, draf, buangDraf, idBaru, rp, samar } from './ctx.js';
import { tulisHari, tulisBulan } from './tanggal.js';
import { bacaRupiah, rupiah } from './uang.js';
import { hitungThr, batasBayar } from './thr.js';
import { STATUS_KERJA } from './skema.js';
import { subGaji, isianUang, wajibRupiah, dialogBayar } from './view-gaji.js';
import { slipThr, teksThr, dialogSalin } from './cetak.js';

export function viewThr(s) {
  const d = draf('thr', () => ({ id: idBaru(), name: '', day: '' }));
  const form = h('form', { class: 'block', novalidate: true });
  const simpan = () => aksi(async () => {
    cekLengkap(form);
    await app.repo.buatThr({ id: d.id, name: d.name, day: d.day });
    const id = d.id;
    buangDraf('thr');
    location.hash = `#/hariraya/${id}`;
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); simpan(); });
  const nama = teks('t-name', d, 'name', { maxlength: '40' });
  const hari = waktu('t-day', d, 'day');
  form.append(h('h2', {}, 'Daftar THR baru'),
    field('Nama hari raya', nama), field('Tanggal hari raya', hari),
    actions(button('Pakai Idul Fitri 10 Maret 2027', () => { d.name = 'Idul Fitri 2027'; d.day = '2027-03-10'; nama.value = d.name; hari.value = d.day; }, 'btn--small', { id: 't-cepat' }),
      button('Buat daftar', simpan, 'btn--primary', { id: 't-simpan' })));
  return [
    judul('THR'), subGaji('thr'),
    s.thr.size ? h('ul', { class: 'daftar' }, [...s.thr.values()].sort((a, b) => (a.day < b.day ? 1 : -1)).map((t) => h('li', {},
      h('span', {}, h('b', {}, t.name), ` ${tulisHari(t.day)}. Batas bayar ${tulisHari(batasBayar(t.day))}. `, h('span', { class: 'cap' }, t.paid ? 'Dibayar' : t.closed ? 'Ditutup' : 'Disusun')),
      link('Buka', `#/hariraya/${t.id}`, 'btn--small btn--primary', { 'aria-label': `Buka THR ${t.name}` })))) : null,
    form,
    hint('Aplikasi tidak menyimpan agama. Kamu yang mencentang siapa ikut hari raya yang mana.'),
  ];
}

function dialogAnggota(s, t, emp) {
  const isi0 = t.members[emp.id];
  const h_ = hitungThr(s, emp, t.day, isi0);
  const d = { months: isi0.months ? String(isi0.months) : '', amount: isi0.amount ? String(isi0.amount) : '', hist: Object.fromEntries(Object.entries(isi0.hist).map(([k, v]) => [k, String(v)])) };
  const perlu = [...h_.kurang, ...h_.sumber.filter((x) => x.dari === 'diisi')].sort((a, b) => (a.ym < b.ym ? -1 : 1));
  dialog(`THR ${emp.name}`, h('div', {},
    h('p', {}, samar(h_.alasan)),
    perlu.length ? [h('p', {}, 'Upah yang diterima di bulan yang datanya belum lengkap di aplikasi (isi 0 hanya kalau memang tidak menerima apa-apa):'),
      perlu.map((x) => field(`${tulisBulan(x.ym)}${x.sebagian ? ` (di aplikasi baru ${rp(x.sebagian)})` : ''}`, isianUang(`th-${x.ym}`, d.hist, x.ym)))] : null,
    field(`Masa kerja dalam bulan (hitungan ${h_.hitungBulan})`, teks('th-months', d, 'months', { inputmode: 'numeric' }), 'Kosongkan untuk ikut hitungan. Hanya bisa dinaikkan, paling banyak 12.'),
    field('Jumlah THR (Rp)', isianUang('th-amount', d, 'amount'), 'Kosongkan untuk ikut hitungan. Hanya bisa dinaikkan, misalnya karena perjanjian atau kebiasaan memberi lebih.')),
  [['Simpan', () => dalamDialog(async () => {
    const months = d.months.trim() === '' ? 0 : /^\d{1,2}$/.test(d.months.trim()) ? Number(d.months) : NaN;
    if (Number.isNaN(months)) throw new Error('Angka bulan belum benar.');
    const hist = {};
    for (const [k, v] of Object.entries(d.hist)) if (String(v).trim() !== '') hist[k] = wajibRupiah(v, `Upah ${tulisBulan(k)}`);
    const amount = d.amount.trim() === '' ? 0 : bacaRupiah(d.amount);
    if (amount === null) throw new Error('Jumlah THR belum benar.');
    await app.repo.anggotaThr(t.id, t.v, emp.id, { months, amount, hist });
  }, 'Tersimpan.')]]);
}

export function viewThrDaftar(s, [id]) {
  const t = s.thr.get(id);
  if (!t) return [judul('Daftar THR tidak ada'), link('Ke THR', '#/thr', 'btn--primary')];
  const kepala = [judul(t.name, h('p', { class: 'tanggal' }, `${tulisHari(t.day)}. Paling lambat dibayar ${tulisHari(batasBayar(t.day))}.`)), subGaji('thr')];
  const today = app.repo.hariIni();
  const telat = !t.paid && today > batasBayar(t.day) ? peringatan('Sudah lewat batas bayar (7 hari sebelum hari raya).') : null;

  if (t.closed) {
    const rows = t.closed.rows;
    return [
      ...kepala, telat,
      note(t.paid ? `Sudah dibayar ${tulisHari(t.paid)}.` : 'Sudah ditutup, belum ditandai dibayar.'),
      h('p', { class: 'besar' }, `Jumlah: ${rp(rows.reduce((a, r) => a + r.amount, 0))}`),
      h('ul', { class: 'daftar' }, rows.map((r) => h('li', {}, h('span', {}, h('b', {}, r.name), ` ${rp(r.amount)}. ${r.months} bulan.`, h('small', {}, ` ${samar(r.dasar)}`)),
        button('Teks', () => dialogSalin('Teks slip THR', teksThr(t, r)), 'btn--small', { id: `tt-${r.emp}`, 'aria-label': `Teks slip THR ${r.name}` })))),
      actions(
        button('Cetak slip THR', () => cetak(h('div', { class: 'p-slip' }, rows.map((r) => slipThr(t, r, rupiah)))), 'btn--primary', { id: 'cetak-thr' }),
        t.paid ? button('Batalkan tanda bayar', () => aksi(() => app.repo.bayarThr(t.id, t.v, ''), 'Tanda bayar dibatalkan.'), '', { id: 'thr-batal' })
          : button('Tandai dibayar', () => dialogBayar((day) => app.repo.bayarThr(t.id, t.v, day)), '', { id: 'thr-bayar' }),
        t.paid ? null : button('Buka lagi', () => aksi(() => app.repo.bukaThr(t.id, t.v), 'Daftar dibuka lagi.'), '', { id: 'thr-buka' })),
    ];
  }

  const rows = app.repo.barisThr(s, t);
  const total = rows.reduce((a, r) => a + r.amount, 0);
  const calon = [...s.emp.values()].filter((e) => !e.arch || t.members[e.id]).sort((a, b) => a.name.localeCompare(b.name, 'id'));
  return [
    ...kepala, telat,
    h('ul', { class: 'daftar' }, calon.map((e) => {
      const ikut = t.members[e.id];
      const x = hitungThr(s, e, t.day, ikut || {});
      const input = h('input', { type: 'checkbox', id: `ikut-${e.id}`, checked: !!ikut });
      input.addEventListener('change', () => aksi(() => app.repo.anggotaThr(t.id, t.v, e.id, input.checked ? {} : null)));
      return h('li', {},
        h('label', { class: 'centang' }, input, h('span', {}, h('b', {}, e.name), ` ${STATUS_KERJA[e.status].toLowerCase()}`)),
        h('div', { class: 'thr-ket' },
          h('p', { class: x.wajib ? 'hint' : 'problem' }, x.wajib ? x.alasan : `Tidak wajib. ${x.alasan}${ikut ? ' Karena dicentang, dicatat sebagai pemberian sukarela.' : ''}`),
          x.kurang.length ? h('p', { class: 'problem' }, `Upah ${x.kurang.length} bulan belum ada datanya. Isi dulu lewat Ubah.`) : h('p', {}, `${x.months} bulan: ${rp(x.amount)}`, h('small', {}, ` ${samar(x.dasar)}${x.amount > x.hitung ? `, dinaikkan dari ${rupiah(x.hitung)}` : ''}`))),
        ikut ? button('Ubah', () => dialogAnggota(s, t, e), 'btn--small', { id: `ua-${e.id}`, 'aria-label': `Ubah THR ${e.name}` }) : null);
    })),
    h('p', { class: 'besar' }, `${rows.length} orang, jumlah ${rp(total)}`),
    rows.some((r) => r.kurang.length) ? peringatan(`Jumlah ini BELUM termasuk ${rows.filter((r) => r.kurang.length).map((r) => r.emp.name).join(', ')}: upah bulanannya belum lengkap.`) : null,
    actions(
      button('Tutup daftar', () => dialog('Tutup daftar THR', h('p', {}, `${rows.length} orang, jumlah ${rp(total)}. Sesudah ditutup angkanya tidak berubah walau upah diubah.`), [['Tutup', () => dalamDialog(() => app.repo.tutupThr(t.id, t.v, total), 'Daftar THR ditutup.')]]), 'btn--primary', { id: 'thr-tutup', disabled: rows.length ? null : true }),
      button('Hapus daftar', () => dialog('Hapus daftar ini?', h('p', {}, 'Daftar yang belum ditutup akan dibuang.'), [['Hapus', () => dalamDialog(async () => { await app.repo.hapusThr(t.id, t.v); location.hash = '#/thr'; }), 'btn--bahaya']]), '', { id: 'thr-hapus' })),
    section(null, hint('Kalau satu orang sudah dapat THR di daftar lain pada tahun yang sama, periksa lagi: THR diberikan sekali setahun sesuai hari raya masing-masing.'),
      [...s.thr.values()].filter((o) => o.id !== t.id && o.day.slice(0, 4) === t.day.slice(0, 4)).flatMap((o) => rows.filter((r) => o.members[r.emp.id]).map((r) => peringatan(`${r.emp.name} juga ada di daftar ${o.name}.`)))),
  ];
}
