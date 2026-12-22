// Jadwal mingguan dan jenis shift.
import { h, button, link, hint, note, peringatan, actions, judul, section, field, teks, pilih, dialog, waktu, cekLengkap, cetak } from './ui.js';
import { app, aksi, dalamDialog, draf, buangDraf, idBaru } from './ctx.js';
import { geser, senin, tulisHari, hariSah, menit, panjang, tulisMenit, NAMA_HARI } from './tanggal.js';
import { kunciHari, rencana, bekerjaPada, periodeMemuat, tahunSiap } from './hitung.js';
import { STATUS_HADIR } from './skema.js';
import { karyawanAktif, chipShift } from './view-hari.js';
import { dialogSalin } from './cetak.js';

const WARNA = ['Biru', 'Kuning', 'Hijau', 'Merah muda', 'Ungu', 'Abu-abu'];
const hariIsi = (mulai) => Array.from({ length: 7 }, (_, i) => geser(mulai, i));
const absen = (a) => (a && a.st !== 'hadir' && a.st !== 'libur' ? STATUS_HADIR[a.st] : '');

// Tanda per karyawan untuk satu minggu.
function tandaKaryawan(s, emp, days) {
  const out = [];
  const plans = days.map((d) => (bekerjaPada(emp, d) ? rencana(s, emp, d) : null));
  const total = plans.reduce((a, p) => a + (p?.dijadwalkan ? p.menitRencana : 0), 0);
  if (total > 2400) out.push(`${tulisMenit(total)} seminggu, di atas 40 jam`);
  const masuk = (d) => bekerjaPada(emp, d) && rencana(s, emp, d).dijadwalkan;
  let urut = 0;
  for (let d = geser(days[0], -6); d <= days[0]; d = geser(d, 1)) urut = masuk(d) ? urut + 1 : 0;
  let panjangNya = urut;
  for (const d of days.slice(1)) { urut = masuk(d) ? urut + 1 : 0; panjangNya = Math.max(panjangNya, urut); }
  if (panjangNya > 6) out.push(`${panjangNya} hari berturut-turut`);
  // jeda antar shift: dari selesai kemarin ke mulai hari ini
  const batas = s.atur.gap * 60;
  for (let i = 0; i < 7; i += 1) {
    const d = days[i];
    const p = plans[i];
    const sebelum = geser(d, -1);
    if (!p?.dijadwalkan || !bekerjaPada(emp, sebelum)) continue;
    const q = rencana(s, emp, sebelum);
    if (!q.dijadwalkan) continue;
    const jeda = 1440 + menit(p.start) - (menit(q.start) + panjang(q.start, q.end));
    if (jeda < batas) out.push(`Jeda ${tulisMenit(Math.max(0, jeda))} sebelum ${NAMA_HARI[i + 1]}`);
  }
  return out;
}

function dialogSel(s, emp, day) {
  const plan = rencana(s, emp, day);
  const cell = s.sched.get(kunciHari(emp.id, day));
  const lampau = day < app.repo.hariIni();
  const adaCatatan = s.att.has(kunciHari(emp.id, day));
  const set = (nilai) => dalamDialog(() => app.repo.setJadwal(emp.id, day, nilai), 'Jadwal tersimpan.');
  const opsi = [...s.shift.values()].filter((x) => !x.arch).sort((a, b) => (a.start < b.start ? -1 : 1));
  const pil = (label, nilai, cls, aktif) => button(label, async () => {
    try { await set(nilai); document.getElementById('dlg').close(); } catch (err) { dialog('Belum bisa', h('p', {}, err.message), [], 'Mengerti'); }
  }, `pilih-shift ${cls}`, { 'aria-pressed': String(aktif), id: `sel-${nilai || 'libur'}` });
  dialog(`${emp.name}, ${tulisHari(day)}`, h('div', {},
    lampau ? peringatan(`Hari ini sudah lewat${adaCatatan ? ' dan sudah ada catatan hadirnya' : ''}. Mengubah jadwalnya bisa mengubah hitungan gaji yang belum ditutup dan meminta lembur diputuskan lagi.`) : null,
    plan.source === 'pola' ? hint('Minggu ini masih mengikuti pola. Kalau kamu memilih di sini, hari kerja lain di minggu ini disalin dari pola supaya tetap sama.') : null,
    h('div', { class: 'pilihan' },
      opsi.map((x) => pil(`${x.code} ${x.name} ${x.start}-${x.end}`, x.id, `shift-${x.color}`, cell?.shift === x.id)),
      pil(`Jam pola ${emp.pola.in}-${emp.pola.out}`, 'P', '', cell?.shift === 'P'),
      pil('Libur', '', '', !plan.dijadwalkan)),
    hint('Kalau seluruh minggu dibuat libur, tabel dianggap kosong dan pola yang berlaku lagi.'),
    opsi.length ? null : note('Belum ada jenis shift. Buat di "Jenis shift".')), [], 'Tutup');
}

function teksJadwal(s, emps, days) {
  const baris = [`Jadwal ${tulisHari(days[0])} sampai ${tulisHari(days[6])}`];
  days.forEach((d, i) => {
    baris.push('', `${NAMA_HARI[i + 1]} ${tulisHari(d)}${s.libur.get(d)?.type === 'resmi' ? ` (libur resmi: ${s.libur.get(d).name})` : ''}`);
    const grup = new Map();
    for (const e of emps) {
      if (!bekerjaPada(e, d)) continue;
      const p = rencana(s, e, d);
      const k = absen(s.att.get(kunciHari(e.id, d))) || (p.dijadwalkan ? `${p.shift ? p.shift.name : 'Jam pola'} ${p.start}-${p.end}` : 'Libur');
      grup.set(k, [...(grup.get(k) || []), e.name]);
    }
    for (const [k, v] of grup) baris.push(`- ${k}: ${v.join(', ')}`);
  });
  return baris.join('\n');
}

function cetakJadwal(s, emps, days) {
  cetak(h('section', { class: 'p-jadwal' },
    h('h1', {}, `Jadwal ${tulisHari(days[0])} sampai ${tulisHari(days[6])}`),
    h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Nama'), days.map((d, i) => h('th', {}, `${NAMA_HARI[i + 1]} ${Number(d.slice(8))}`, s.libur.get(d)?.type === 'resmi' ? h('div', {}, 'Libur resmi') : null)))),
      h('tbody', {}, emps.map((e) => h('tr', {}, h('th', { scope: 'row' }, e.name), days.map((d) => {
        if (!bekerjaPada(e, d)) return h('td', {}, '');
        const p = rencana(s, e, d);
        const a = absen(s.att.get(kunciHari(e.id, d)));
        return h('td', {}, a || (p.dijadwalkan ? `${p.shift ? p.shift.code : 'Pola'} ${p.start}-${p.end}` : 'Libur'));
      })))))));
}

export function viewJadwal(s, [arg]) {
  const mulai = senin(hariSah(arg) ? arg : app.repo.hariIni());
  const days = hariIsi(mulai);
  const emps = karyawanAktif(s).filter((e) => days.some((d) => bekerjaPada(e, d)));
  const shifts = [...s.shift.values()].filter((x) => !x.arch).sort((a, b) => (a.start < b.start ? -1 : 1));
  const tahun = [...new Set(days.map((d) => Number(d.slice(0, 4))))].filter((y) => !tahunSiap(s.liburKv, y));
  const today = app.repo.hariIni();

  const tabel = h('div', { class: 'jadwal-wadah', tabindex: '0', role: 'region', 'aria-label': 'Tabel jadwal, bisa digeser ke samping' },
    h('table', { class: 'jadwal' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Nama'), days.map((d, i) => {
        const l = s.libur.get(d);
        return h('th', { scope: 'col', class: d === today ? 'kini' : '' }, `${NAMA_HARI[i + 1].slice(0, 3)} ${Number(d.slice(8))}`,
          l ? h('span', { class: l.type === 'resmi' ? 'cap cap--merah' : 'cap', title: l.name }, l.type === 'resmi' ? 'Libur resmi' : 'Cuti bersama') : null);
      }))),
      h('tbody', {}, emps.map((e) => {
        const tanda = tandaKaryawan(s, e, days);
        const tabelNya = days.some((d) => s.sched.has(kunciHari(e.id, d)));
        return h('tr', {},
          h('th', { scope: 'row' }, h('span', { class: 'nm' }, e.name), h('span', { class: 'sumber' }, tabelNya ? 'dari tabel' : 'dari pola'),
            tanda.map((t) => h('span', { class: 'tanda' }, t))),
          days.map((d, i) => {
            if (!bekerjaPada(e, d)) return h('td', { class: 'luar' }, '-');
            const p = rencana(s, e, d);
            const a = absen(s.att.get(kunciHari(e.id, d)));
            const tandaSel = p.dijadwalkan && a ? `Dijadwalkan saat ${a.toLowerCase()}` : p.dijadwalkan && p.resmi ? 'Dijadwalkan saat libur resmi' : p.ekstra ? 'Hari tambahan: dihitung hari istirahat' : '';
            const isi = p.dijadwalkan
              ? [h('b', {}, p.shift ? p.shift.code : 'Pola'), h('small', {}, `${p.start}`), h('small', {}, `${p.end}`)]
              : [h('b', {}, a ? a.split(' ')[0] : 'Libur')];
            const label = `${e.name} ${NAMA_HARI[i + 1]} ${tulisHari(d)}: ${p.dijadwalkan ? `${p.shift ? p.shift.name : 'jam pola'} ${p.start} sampai ${p.end}` : 'libur'}${tandaSel ? `. ${tandaSel}` : ''}`;
            const cls = `sel ${p.dijadwalkan ? (p.shift ? `shift-${p.shift.color}` : 'chip--pola') : 'sel--libur'} ${tandaSel ? 'sel--tanda' : ''}`;
            if (periodeMemuat(s, e.id, d)) return h('td', {}, h('div', { class: `${cls} sel--kunci`, title: 'Gaji ditutup' }, isi));
            return h('td', {}, h('button', { type: 'button', class: cls, id: `j-${e.id}-${d}`, 'aria-label': label, title: tandaSel || null, onclick: () => dialogSel(s, e, d) }, isi, tandaSel ? h('i', { 'aria-hidden': 'true' }, '!') : null));
          }));
      })),
      shifts.length ? h('tfoot', {}, shifts.map((x) => h('tr', {}, h('th', { scope: 'row' }, `${x.code} orang${x.min ? ` (min ${x.min})` : ''}`), days.map((d) => {
        const n = emps.filter((e) => {
          if (!bekerjaPada(e, d) || absen(s.att.get(kunciHari(e.id, d)))) return false;
          const p = rencana(s, e, d);
          return p.dijadwalkan && p.shift?.id === x.id;
        }).length;
        return h('td', { class: x.min && n < x.min ? 'kurang' : '' }, x.min && n < x.min ? `${n}, kurang ${x.min - n}` : String(n));
      })))) : null));

  return [
    judul('Jadwal', h('p', { class: 'tanggal' }, `${tulisHari(days[0])} sampai ${tulisHari(days[6])}`)),
    actions(link('Minggu lalu', `#/jadwal/${geser(mulai, -7)}`, '', { id: 'mg-lalu' }), link('Minggu depan', `#/jadwal/${geser(mulai, 7)}`, '', { id: 'mg-depan' }), link('Jenis shift', '#/shift', '', { id: 'ke-shift' })),
    tahun.length ? peringatan(`Daftar libur ${tahun.join(', ')} belum diisi, jadi libur resmi belum ditandai. `, link('Isi', '#/data', 'btn--small')) : null,
    emps.length ? [
      tabel,
      hint(`Ketuk kotak untuk memilih shift atau libur. Tanda ! artinya perlu dicek. Jeda pendek dihitung di bawah ${s.atur.gap} jam; itu pengaturanmu, bukan aturan hukum.`),
      actions(
        button('Salin minggu lalu', () => dialog('Salin minggu lalu', h('p', {}, `Isi tabel minggu ${tulisHari(geser(mulai, -7))} disalin ke minggu ini, menimpa isi minggu ini untuk karyawan yang punya tabel minggu lalu. Hari yang gajinya sudah ditutup tidak diubah.${mulai <= today ? ' Ada hari yang sudah lewat: hitungan gaji yang belum ditutup bisa berubah.' : ''}`),
          [['Salin', () => dalamDialog(() => app.repo.salinMinggu(mulai), 'Minggu lalu disalin.')]]), '', { id: 'salin-minggu' }),
        button('Cetak jadwal', () => cetakJadwal(s, emps, days), '', { id: 'cetak-jadwal' }),
        button('Teks untuk grup', () => dialogSalin('Teks jadwal', teksJadwal(s, emps, days)), '', { id: 'teks-jadwal' })),
    ] : note('Belum ada karyawan untuk minggu ini. ', link('Tambah karyawan', '#/orang/baru', 'btn--small')),
  ];
}

export function viewShift(s, [id]) {
  const lama = id && id !== 'baru' ? s.shift.get(id) : null;
  const kunci = `shift|${lama?.id || 'baru'}`;
  if (lama && draf(kunci) && draf(kunci).v !== lama.v) buangDraf(kunci);
  const d = draf(kunci, () => (lama ? { ...lama, brk: String(lama.brk), min: String(lama.min), color: String(lama.color) }
    : { id: idBaru(), name: '', code: '', color: String(s.shift.size % 6), start: '', end: '', brk: '60', min: '0' }));
  const form = h('form', { class: 'block', novalidate: true });
  const simpan = () => aksi(async () => {
    cekLengkap(form);
    await app.repo.simpanShift({ ...d, color: Number(d.color) });
    buangDraf(kunci);
    if (location.hash !== '#/shift') location.hash = '#/shift';
  }, 'Shift tersimpan.');
  form.addEventListener('submit', (e) => { e.preventDefault(); simpan(); });
  form.append(
    h('h2', {}, lama ? `Ubah ${lama.name}` : 'Shift baru'),
    field('Nama shift', teks('s-name', d, 'name', { maxlength: '30' })),
    field('Huruf singkat (1 sampai 3 huruf)', teks('s-code', d, 'code', { maxlength: '3' })),
    h('div', { class: 'baris-isian' },
      field('Jam mulai', waktu('s-start', d, 'start', 'time')),
      field('Jam selesai', waktu('s-end', d, 'end', 'time'), 'Boleh lewat tengah malam.')),
    h('div', { class: 'baris-isian' },
      field('Istirahat (menit)', teks('s-brk', d, 'brk', { inputmode: 'numeric' })),
      field('Minimum orang per hari', teks('s-min', d, 'min', { inputmode: 'numeric' }), '0 kalau tidak perlu.')),
    field('Warna', pilih('s-color', d, 'color', WARNA.map((w, i) => [String(i), w]))),
    actions(button('Simpan shift', simpan, 'btn--primary', { id: 's-simpan' }), lama ? link('Batal', '#/shift', '') : null));
  return [
    judul('Jenis shift'),
    s.shift.size ? h('ul', { class: 'daftar' }, [...s.shift.values()].sort((a, b) => (a.start < b.start ? -1 : 1)).map((x) => h('li', {},
      h('span', {}, chipShift({ dijadwalkan: true, shift: x, start: x.start, end: x.end }), ` ${x.name}, istirahat ${x.brk} mnt${x.arch ? ' (diarsipkan)' : ''}`),
      h('span', { class: 'actions' }, link('Ubah', `#/shift/${x.id}`, 'btn--small', { 'aria-label': `Ubah shift ${x.name}` }),
        button(x.arch ? 'Pakai lagi' : 'Arsipkan', () => aksi(() => app.repo.arsipShift(x.id, x.v, !x.arch)), 'btn--small', { id: `arsip-${x.id}` }))))) : null,
    lama ? hint('Mengubah jam shift mengubah semua hari yang memakainya yang gajinya belum ditutup, termasuk hari yang sudah lewat. Periode tertutup tidak berubah.') : null,
    form,
    section(null, link('Kembali ke jadwal', '#/jadwal', '')),
  ];
}
