// Periode gaji, rekap, dan kasbon.
import { Ditolak } from './galat.js';
import { h, button, link, hint, note, peringatan, actions, judul, section, field, teks, pilih, centang, dialog, waktu, cekLengkap, cetak, unduh, table } from './ui.js';
import { app, aksi, dalamDialog, draf, buangDraf, idBaru, rp, samar, samarkah } from './ctx.js';
import { geser, tulisHari, tulisMenit, hariSah } from './tanggal.js';
import { bacaRupiah, bacaSeratus, rupiah } from './uang.js';
import { hitungGaji, rentangPeriode, periodeBerikut, periodeKaryawan, sisaKasbon, cicilanTerpotong, bekukan, drafUntuk, JENIS_POTONGAN, PERLU_SETUJU } from './hitung.js';
import { slip, teksSlip, dialogSalin } from './cetak.js';
import { csvRekap } from './ekspor.js';
import { namaBerkas } from './teks.js';
import { karyawanAktif } from './view-hari.js';

export const subGaji = (aktif) => h('nav', { class: 'sub', 'aria-label': 'Bagian gaji' },
  [['gaji', 'Periode', '#/gaji'], ['kasbon', 'Kasbon', '#/kasbon'], ['thr', 'THR', '#/thr']].map(([k, label, href]) => link(label, href, '', { 'aria-current': k === aktif ? 'page' : null, id: `sub-${k}` })));
// Isian rupiah: tersembunyi seperti kata sandi kalau angka sedang disamarkan.
export const isianUang = (id, d, k) => teks(id, d, k, { inputmode: 'numeric', type: samarkah() ? 'password' : 'text' });
export const wajibRupiah = (t, label) => {
  const n = bacaRupiah(t);
  if (n === null) throw new Ditolak(`${label} belum benar. Contoh: 150000 atau 150.000.`);
  return n;
};

export function viewGaji(s) {
  const today = app.repo.hariIni();
  const emps = karyawanAktif(s);
  const rows = emps.map((e) => {
    const r = periodeBerikut(s, e, today);
    const beku = s.closed.get(`${e.id}|${r.from}`);
    let status;
    if (beku) status = h('span', { class: 'cap' }, beku.paid ? `Dibayar ${tulisHari(beku.paid)}` : 'Ditutup, belum dibayar');
    else {
      const x = hitungGaji(s, e, r, today);
      status = h('span', { class: x.tahan.length ? 'cap cap--merah' : 'cap' }, x.tahan.length ? (r.to > today ? 'Sedang berjalan' : 'Ada yang perlu dilengkapi') : 'Siap ditutup');
    }
    return h('li', {}, h('span', {}, h('b', {}, e.name), ` ${tulisHari(r.from)} sampai ${tulisHari(r.to)} `, status),
      link('Buka', `#/periode/${e.id}/${r.from}`, 'btn--small btn--primary', { id: `gj-${e.id}`, 'aria-label': `Buka gaji ${e.name}` }));
  });
  const grup = new Map();
  for (const c of s.closed.values()) grup.set(`${c.from}/${c.to}`, [...(grup.get(`${c.from}/${c.to}`) || []), c]);
  const rekap = [...grup.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  const arsip = [...s.emp.values()].filter((e) => e.arch);
  return [
    judul('Gaji'), subGaji('gaji'),
    emps.length ? h('ul', { class: 'daftar' }, rows) : note('Belum ada karyawan. ', link('Tambah karyawan', '#/orang/baru', 'btn--small')),
    arsip.length ? h('details', { class: 'block' }, h('summary', {}, `Karyawan diarsipkan (${arsip.length})`), h('ul', { class: 'daftar' }, arsip.map((e) => h('li', {}, e.name, link('Buka gaji', `#/periode/${e.id}`, 'btn--small'))))) : null,
    rekap.length ? section('Rekap periode tertutup', h('ul', { class: 'daftar' }, rekap.slice(0, 40).map(([k, list]) => h('li', {},
      h('span', {}, `${tulisHari(list[0].from)} sampai ${tulisHari(list[0].to)}, ${list.length} orang`), link('Rekap', `#/rekap/${k}`, 'btn--small', { 'aria-label': `Rekap ${tulisHari(list[0].from)}` }))))) : null,
    s.log.size ? h('details', { class: 'block' }, h('summary', {}, `Jejak periode yang dibuka lagi (${s.log.size})`), h('ul', { class: 'daftar' }, [...s.log.values()].sort((a, b) => b.at - a.at).map((l) => h('li', {}, `${l.name}, ${tulisHari(l.from)} sampai ${tulisHari(l.to)}. Dibuka ${new Date(l.at).toLocaleString('id')}. Alasan: ${l.reason}. Diterima sebelumnya ${rp(l.net)}.`)))) : null,
    note('Alat bantu hitung, bukan nasihat hukum atau pajak. Upah dibayar paling lama sebulan sekali.'),
  ];
}

// ---------- tambah baris ----------
const JENIS_BARIS = [['bonus', 'Bonus'], ['komisi', 'Komisi'], ['borongan', 'Borongan (jumlah x tarif)'], ...Object.entries(JENIS_POTONGAN).map(([k, v]) => [k, `Potongan: ${v}`])];
function formBaris(emp, from) {
  const kunci = `baris|${emp.id}|${from}`;
  const d = draf(kunci, () => ({ id: idBaru(), type: 'bonus', name: '', amount: '', qty: '', rate: '', ok: false }));
  const badan = h('div', {});
  const gambar = () => {
    const bor = d.type === 'borongan';
    badan.replaceChildren(
      field(Object.hasOwn(JENIS_POTONGAN, d.type) ? 'Nama potongan' : 'Keterangan', teks('b-name', d, 'name', { maxlength: '60' })),
      ...(bor ? [h('div', { class: 'baris-isian' }, field('Jumlah', teks('b-qty', d, 'qty', { inputmode: 'decimal' })), field('Tarif per satuan (Rp)', isianUang('b-rate', d, 'rate')))]
        : [field('Jumlah (Rp)', isianUang('b-amount', d, 'amount'))]),
      ...(PERLU_SETUJU[d.type] ? [centang('b-ok', PERLU_SETUJU[d.type], d.ok, (v) => { d.ok = v; })] : []));
  };
  gambar();
  const simpan = () => aksi(async () => {
    const b = { id: d.id, type: d.type, name: d.name, ok: d.ok };
    if (d.type === 'borongan') {
      b.qty = bacaSeratus(d.qty);
      if (b.qty === null) throw new Ditolak('Jumlah borongan belum benar.');
      b.rate = wajibRupiah(d.rate, 'Tarif');
    } else b.amount = wajibRupiah(d.amount, 'Jumlah');
    await app.repo.tambahBaris(emp.id, from, b);
    buangDraf(kunci);
  }, 'Baris ditambahkan.');
  const form = h('form', { novalidate: true },
    field('Jenis baris', pilih('b-type', d, 'type', JENIS_BARIS, () => { d.ok = false; gambar(); })),
    badan, actions(button('Tambah baris', simpan, 'btn--primary', { id: 'b-simpan' })));
  form.addEventListener('submit', (e) => { e.preventDefault(); simpan(); });
  return h('details', { class: 'block', open: d.name || d.amount ? true : null }, h('summary', {}, 'Tambah bonus, komisi, borongan, atau potongan'), form);
}

function dialogCicilan(emp, from, k) {
  const d = { amount: String(k.amount) };
  dialog('Potongan kasbon gajian ini', h('div', {}, field('Dipotong sekarang (Rp)', isianUang('c-amount', d, 'amount'), `Paling banyak ${rp(k.biasa)}. Isi 0 untuk tidak memotong.`)),
    [['Simpan', () => dalamDialog(() => app.repo.aturCicilan(emp.id, from, k.id, wajibRupiah(d.amount, 'Potongan')))],
      ['Kembali ke cicilan biasa', () => dalamDialog(() => app.repo.aturCicilan(emp.id, from, k.id, null)), '']]);
}

function dialogTutup(emp, h_) {
  let lompatOk = false;
  dialog(`Tutup gaji ${emp.name}`, h('div', {},
    h('p', {}, `${tulisHari(h_.from)} sampai ${tulisHari(h_.to)}, diterima ${rp(h_.net)}. Sesudah ditutup, hari di periode ini tidak bisa diubah dan cicilan kasbon dicatat.`),
    h_.lompat ? centang('t-lompat', `Ada ${h_.lompat} hari kerja sebelum periode ini yang belum digaji. Saya sengaja melewatinya.`, false, (v) => { lompatOk = v; }) : null),
  [['Tutup periode', () => dalamDialog(() => app.repo.tutup(emp.id, h_.from, { net: h_.net, gross: h_.gross, to: h_.to }, { lompatOk }), 'Periode ditutup.')]]);
}

export const dialogBayar = (simpan) => {
  const d = { day: app.repo.hariIni() };
  const isi = h('div', {}, field('Tanggal dibayar', waktu('bayar-day', d, 'day')));
  dialog('Tandai sudah dibayar', isi, [['Simpan', () => dalamDialog(async () => {
    cekLengkap(isi);
    if (!d.day) throw new Ditolak('Tanggal bayar belum diisi.');
    await simpan(d.day);
  }, 'Ditandai dibayar.')]]);
};

export function viewPeriode(s, [empId, awal]) {
  const emp = s.emp.get(empId);
  if (!emp) return [judul('Karyawan tidak ada'), link('Ke Gaji', '#/gaji', 'btn--primary')];
  const today = app.repo.hariIni();
  const r = hariSah(awal) ? rentangPeriode(s, emp, awal) : periodeBerikut(s, emp, today);
  const c = s.closed.get(`${emp.id}|${r.from}`);
  const sebelum = r.from > emp.start ? rentangPeriode(s, emp, geser(r.from, -1)) : null;
  const sesudah = !emp.end || r.to < emp.end ? rentangPeriode(s, emp, geser(r.to, 1)) : null;
  const kepala = [
    judul(`Gaji ${emp.name}`, h('p', { class: 'tanggal' }, `${tulisHari(r.from)} sampai ${tulisHari(r.to)}`)),
    actions(sebelum ? link('Periode sebelumnya', `#/periode/${emp.id}/${sebelum.from}`, '', { id: 'pr-lalu' }) : null,
      sesudah && sesudah.from <= today ? link('Periode berikutnya', `#/periode/${emp.id}/${sesudah.from}`, '', { id: 'pr-depan' }) : null),
  ];

  if (c) {
    const terakhir = !periodeKaryawan(s, emp.id).some((x) => x.from > c.from);
    return [
      ...kepala,
      note(c.paid ? `Sudah ditutup dan dibayar ${tulisHari(c.paid)}.` : 'Sudah ditutup, belum ditandai dibayar.'),
      actions(
        button('Cetak slip', () => cetak(h('div', { class: 'p-slip' }, slip(c))), 'btn--primary', { id: 'cetak-slip' }),
        button('Teks slip', () => dialogSalin('Teks slip gaji', teksSlip(c)), '', { id: 'teks-slip' }),
        c.paid ? button('Batalkan tanda bayar', () => aksi(() => app.repo.tandaiBayar(c.id, c.v, ''), 'Tanda bayar dibatalkan.'), '', { id: 'batal-bayar' })
          : button('Tandai dibayar', () => dialogBayar((day) => app.repo.tandaiBayar(c.id, c.v, day)), '', { id: 'tandai-bayar' }),
        terakhir && !c.paid ? button('Buka lagi', () => {
          const d = { reason: '' };
          dialog('Buka lagi periode', h('div', {}, h('p', {}, 'Cicilan kasbon periode ini dikembalikan. Pembukaan dicatat beserta alasannya.'), field('Alasan', teks('buka-alasan', d, 'reason', { maxlength: '200' }))),
            [['Buka lagi', () => dalamDialog(() => app.repo.bukaLagi(c.id, c.v, d.reason), 'Periode dibuka lagi.')]]);
        }, '', { id: 'buka-lagi' }) : null),
      h('div', { class: 'layar-slip' }, slip(c, rp, false)),
    ];
  }

  const x = hitungGaji(s, emp, r, today);
  const lihat = { ...c, emp: emp.id, from: x.from, to: x.to, paid: '', snap: bekukan(s, emp, x) };
  return [
    ...kepala,
    x.from !== x.cycle[0] || x.to !== x.cycle[1] ? note('Periode ini dipangkas supaya tidak menimpa periode yang sudah ditutup.') : null,
    x.lompat ? peringatan(`Ada ${x.lompat} hari kerja sebelum periode ini yang belum masuk gaji mana pun.`) : null,
    x.tahan.length ? h('div', { class: 'problem', role: 'status' }, h('b', {}, 'Belum bisa ditutup:'), h('ul', {}, x.tahan.map((t) => h('li', {}, samar(t))))) : null,
    x.kosong.length || x.belumPutus.length ? actions(link('Lengkapi kehadiran', `#/bulan/${emp.id}/${(x.kosong[0] || x.belumPutus[0]).slice(0, 7)}`, 'btn--primary', { id: 'lengkapi' }),
      x.belumPutus.length ? link('Putuskan lembur', '#/lembur', '') : null) : null,
    x.awas.length ? h('ul', { class: 'note' }, x.awas.map((t) => h('li', {}, samar(t)))) : null,
    h('div', { class: 'layar-slip' }, slip(lihat, rp, false)),
    hint('Angka di atas masih sementara sampai periode ditutup.'),
    x.kasbon.length ? section('Kasbon', h('ul', { class: 'daftar' }, x.kasbon.map((k) => h('li', {},
      h('span', {}, `${tulisHari(k.day)}: sisa ${rp(k.sisa)}, dipotong sekarang ${rp(k.amount)}`),
      button('Ubah potongan', () => dialogCicilan(emp, x.from, k), 'btn--small', { id: `cic-${k.id}` }))))) : null,
    (() => {
      const d = drafUntuk(s, emp.id, x.from, x.to);
      const list = [...d.extra, ...d.cuts];
      return list.length ? section('Baris tambahan', h('ul', { class: 'daftar' }, list.map((b) => h('li', {}, h('span', {}, b.name),
        button('Buang', () => aksi(() => app.repo.hapusBaris(emp.id, x.from, b.id), 'Baris dibuang.'), 'btn--small', { id: `buang-${b.id}`, 'aria-label': `Buang baris ${b.name}` }))))) : null;
    })(),
    formBaris(emp, x.from),
    actions(button('Tutup periode', () => dialogTutup(emp, x), 'btn--primary btn--besar', { id: 'tutup', disabled: x.tahan.length ? true : null })),
  ];
}

// ---------- rekap ----------
function cetakLembur(list, from, to) {
  const rows = list.flatMap((c) => c.snap.lembur.map((x) => [c.snap.name, x.day, x.min])).sort((a, b) => (a[0] + a[1] < b[0] + b[1] ? -1 : 1));
  cetak(h('section', { class: 'p-daftar' }, h('h1', {}, 'Daftar pelaksanaan kerja lembur'), h('p', {}, `Periode ${tulisHari(from)} sampai ${tulisHari(to)}`),
    h('table', { class: 'garis' }, h('thead', {}, h('tr', {}, ['Nama', 'Tanggal', 'Lama lembur', 'Tanda tangan pekerja'].map((x) => h('th', {}, x)))),
      h('tbody', {}, rows.map(([n, day, m]) => h('tr', {}, h('td', {}, n), h('td', {}, tulisHari(day)), h('td', {}, tulisMenit(m)), h('td', { class: 'ttd-sel' }, ''))))),
    h('div', { class: 'ttd' }, h('div', {}, 'Pemberi kerja'))));
}

export function viewRekap(s, [from, to]) {
  const list = [...s.closed.values()].filter((c) => c.from === from && c.to === to).sort((a, b) => a.snap.name.localeCompare(b.snap.name, 'id'));
  if (!list.length) return [judul('Rekap kosong'), link('Ke Gaji', '#/gaji', 'btn--primary')];
  const total = (f) => list.reduce((a, c) => a + f(c.snap), 0);
  const isi = (uang) => [
    ...list.map((c) => [c.snap.name, uang(c.snap.gross), uang(c.snap.gross - c.snap.net), uang(c.snap.net), c.paid ? tulisHari(c.paid) : 'Belum']),
    ['Jumlah', uang(total((x) => x.gross)), uang(total((x) => x.gross - x.net)), uang(total((x) => x.net)), ''],
  ];
  const kepala = ['Nama', 'Jumlah upah', 'Potongan', 'Diterima', 'Dibayar'];
  const kelas = ['', 'angka', 'angka', 'angka', ''];
  const judulNya = `Rekap gaji ${tulisHari(from)} sampai ${tulisHari(to)}`;
  return [
    judul('Rekap gaji', h('p', { class: 'tanggal' }, `${tulisHari(from)} sampai ${tulisHari(to)}`)),
    table(judulNya, kepala, isi(rp), kelas),
    actions(
      button('Cetak rekap', () => cetak(h('section', { class: 'p-daftar' }, table(judulNya, kepala, isi(rupiah), kelas))), 'btn--primary', { id: 'cetak-rekap' }),
      button('Cetak semua slip', () => cetak(h('div', { class: 'p-slip' }, list.map((c) => slip(c)))), '', { id: 'cetak-semua' }),
      button('Unduh CSV', () => unduh(namaBerkas('rekap', to, 'csv'), csvRekap(s, list), 'text/csv'), '', { id: 'csv-rekap' }),
      button('Cetak daftar lembur', () => cetakLembur(list, from, to), '', { id: 'cetak-lembur', disabled: list.some((c) => c.snap.lembur.length) ? null : true })),
    section('Per orang', h('ul', { class: 'daftar' }, list.map((c) => h('li', {}, c.snap.name, link('Slip', `#/periode/${c.emp}/${c.from}`, 'btn--small', { 'aria-label': `Slip ${c.snap.name}` }))))),
  ];
}

// ---------- kasbon ----------
function dialogBayarTunai(k, sisa) {
  const d = { day: app.repo.hariIni(), amount: '', id: idBaru() };
  const isi = h('div', {}, hint(`Sisa ${rp(sisa)}.`), field('Tanggal bayar', waktu('kt-day', d, 'day')), field('Jumlah (Rp)', isianUang('kt-amount', d, 'amount')));
  dialog('Bayar kasbon tunai', isi, [['Simpan', () => dalamDialog(async () => {
    cekLengkap(isi);
    await app.repo.bayarKasbon(k.id, k.v, { id: d.id, day: d.day, amount: wajibRupiah(d.amount, 'Jumlah') });
  }, 'Pembayaran dicatat.')]]);
}

export function viewKasbon(s) {
  const d = draf('kasbon', () => ({ id: idBaru(), emp: '', day: app.repo.hariIni(), amount: '', inst: '', note: '' }));
  const emps = karyawanAktif(s);
  const form = h('form', { class: 'block', novalidate: true });
  const simpan = () => aksi(async () => {
    cekLengkap(form);
    await app.repo.tambahKasbon({ id: d.id, emp: d.emp, day: d.day, amount: wajibRupiah(d.amount, 'Jumlah kasbon'), inst: wajibRupiah(d.inst, 'Cicilan'), note: d.note });
    buangDraf('kasbon');
  }, 'Kasbon tersimpan.');
  form.addEventListener('submit', (e) => { e.preventDefault(); simpan(); });
  form.append(h('h2', {}, 'Kasbon baru'),
    field('Karyawan', pilih('k-emp', d, 'emp', emps.map((e) => [e.id, e.name]))),
    field('Tanggal', waktu('k-day', d, 'day')),
    h('div', { class: 'baris-isian' }, field('Jumlah (Rp)', isianUang('k-amount', d, 'amount')), field('Cicilan per gajian (Rp)', isianUang('k-inst', d, 'inst'))),
    field('Catatan', teks('k-note', d, 'note', { maxlength: '100' })),
    actions(button('Simpan kasbon', simpan, 'btn--primary', { id: 'k-simpan' })));

  const semua = [...s.kasbon.values()].map((k) => ({ k, sisa: sisaKasbon(s, k), emp: s.emp.get(k.emp) })).sort((a, b) => (a.k.day < b.k.day ? 1 : -1));
  const baris = ({ k, sisa, emp }) => {
    const potong = cicilanTerpotong(s, k.id);
    return h('li', {},
      h('span', {}, h('b', {}, emp.name), ` ${tulisHari(k.day)}: ${rp(k.amount)}, sisa ${rp(sisa)}. Cicilan ${rp(k.inst)}. Dipotong gaji ${rp(potong)}, tunai ${rp(k.amount - sisa - potong)}.${k.note ? ` ${k.note}` : ''}`,
        k.cash.length ? h('small', {}, ` Tunai: ${k.cash.map((c) => `${tulisHari(c.day)} ${rp(c.amount)}`).join(', ')}`) : null),
      h('span', { class: 'actions' },
        sisa ? button('Bayar tunai', () => dialogBayarTunai(k, sisa), 'btn--small', { id: `kt-${k.id}`, 'aria-label': `Bayar tunai kasbon ${emp.name}` }) : null,
        sisa ? button('Ubah cicilan', () => {
          const c = { inst: String(k.inst) };
          dialog('Ubah cicilan', h('div', {}, field('Cicilan per gajian (Rp)', isianUang('kc-inst', c, 'inst'))), [['Simpan', () => dalamDialog(() => app.repo.ubahCicilan(k.id, k.v, wajibRupiah(c.inst, 'Cicilan')), 'Tersimpan.')]]);
        }, 'btn--small', { id: `kc-${k.id}`, 'aria-label': `Ubah cicilan kasbon ${emp.name}` }) : null,
        sisa === k.amount ? button('Hapus', () => dialog('Hapus kasbon ini?', h('p', {}, 'Untuk kasbon yang salah catat dan belum pernah dicicil.'), [['Hapus', () => dalamDialog(() => app.repo.hapusKasbon(k.id, k.v), 'Dihapus.'), 'btn--bahaya']]), 'btn--small', { id: `kh-${k.id}`, 'aria-label': `Hapus kasbon ${emp.name}` }) : null));
  };
  const jalan = semua.filter((x) => x.sisa > 0);
  const lunas = semua.filter((x) => x.sisa <= 0);
  return [
    judul('Kasbon'), subGaji('kasbon'),
    emps.length ? form : note('Tambah karyawan dulu. ', link('Tambah karyawan', '#/orang/baru', 'btn--small')),
    section(`Belum lunas (${jalan.length})`, jalan.length ? [h('p', {}, `Jumlah sisa: ${rp(jalan.reduce((a, x) => a + x.sisa, 0))}`), h('ul', { class: 'daftar' }, jalan.map(baris))] : hint('Tidak ada.')),
    lunas.length ? h('details', { class: 'block' }, h('summary', {}, `Lunas (${lunas.length})`), h('ul', { class: 'daftar' }, lunas.slice(0, 100).map(baris))) : null,
    hint('Cicilan dipotong saat gaji ditutup dan tidak pernah melebihi sisanya.'),
  ];
}
