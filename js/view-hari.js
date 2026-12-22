// Hari Ini, tampilan bulan per karyawan, dan usulan lembur yang menunggu.
import { h, button, link, hint, note, peringatan, actions, judul, section, field, teks, radio, dialog, waktu, cekLengkap } from './ui.js';
import { app, aksi, dalamDialog, draf, buangDraf } from './ctx.js';
import { geser, tulisHari, tulisHariPanjang, tulisBulan, tulisMenit, hariMinggu, akhirBulan, tambahBulan, menit, NAMA_HARI } from './tanggal.js';
import { kunciHari, rencana, infoHari, bekerjaPada, periodeMemuat, periodeKaryawan, telatMenit, tahunSiap } from './hitung.js';
import { STATUS_HADIR } from './skema.js';
import { tingkatLembur } from './aturan.js';

export const karyawanAktif = (s) => [...s.emp.values()].filter((e) => !e.arch).sort((a, b) => a.name.localeCompare(b.name, 'id'));
export const chipShift = (plan) => {
  if (!plan.dijadwalkan) return h('span', { class: 'chip chip--libur' }, 'Libur');
  const sh = plan.shift;
  return h('span', { class: `chip ${sh ? `shift-${sh.color}` : 'chip--pola'}`, title: sh ? sh.name : 'Jam pola' }, h('b', {}, sh ? sh.code : 'Pola'), ` ${plan.start}-${plan.end}`);
};
const tandaLibur = (plan) => (plan.resmi ? h('span', { class: 'cap cap--merah' }, `Libur resmi: ${plan.libur.name}`) : plan.bersama ? h('span', { class: 'cap' }, plan.libur.name) : null);

// ---------- dialog hadir ----------
export function dialogHadir(s, emp, day) {
  const kunci = `hadir|${emp.id}|${day}`;
  const att = s.att.get(kunciHari(emp.id, day));
  const plan = rencana(s, emp, day);
  const v = att?.v || 0;
  if (draf(kunci)?.v !== v) buangDraf(kunci);
  const d = draf(kunci, () => ({
    v, st: att?.st || (day > app.repo.hariIni() ? 'cuti' : plan.dijadwalkan && plan.resmi ? 'libur' : 'hadir'),
    // Catatan yang sudah ada tampil apa adanya, supaya Simpan tanpa mengubah tidak mengisi jam pulang.
    in: att?.in || (!att && day < app.repo.hariIni() && plan.dijadwalkan ? plan.start : ''), out: att ? att.out : day < app.repo.hariIni() && plan.dijadwalkan ? plan.end : '',
    brk: String(att?.out ? att.brk : plan.brk),
  }));
  const jamKotak = h('div', { class: 'baris-isian' },
    field('Jam masuk', waktu('h-in', d, 'in', 'time')),
    field('Jam pulang', waktu('h-out', d, 'out', 'time'), 'Lebih awal dari jam masuk berarti besoknya. Kosong kalau belum pulang.'),
    field('Istirahat (menit)', teks('h-brk', d, 'brk', { inputmode: 'numeric' })));
  jamKotak.hidden = d.st !== 'hadir';
  const pilihan = Object.entries(STATUS_HADIR).filter(([k]) => k !== 'libur' || !plan.dijadwalkan || plan.resmi || plan.ekstra);
  const isi = h('div', {},
    h('p', {}, tulisHariPanjang(day), ' ', chipShift(plan), ' ', tandaLibur(plan)),
    radio('h-st', d, 'st', pilihan, (x) => { jamKotak.hidden = x !== 'hadir'; }),
    jamKotak,
    att ? hint(att.inEdit || att.outEdit ? 'Jam ini pernah diubah tangan.' : 'Jam dicatat dari tombol.', att.ot ? ' Mengubah jam membuat lembur harus diputuskan lagi.' : '') : null);
  const tombol = [['Simpan', () => dalamDialog(async () => {
    cekLengkap(isi);
    await app.repo.simpanHadir({ emp: emp.id, day, v: d.v, st: d.st, in: d.in, out: d.out, brk: d.brk });
    buangDraf(kunci);
  }, 'Tersimpan.')]];
  if (att) tombol.push(['Hapus catatan', () => dalamDialog(async () => { await app.repo.hapusHadir(emp.id, day, v); buangDraf(kunci); }, 'Catatan dihapus, hari ini jadi belum diisi.'), 'btn--bahaya']);
  dialog(`Hadir ${emp.name}`, isi, tombol);
  document.getElementById('dlg').querySelector('.actions .btn').addEventListener('click', () => buangDraf(kunci));
}

// ---------- dialog lembur ----------
const keteranganKali = (kind, days) => {
  let dari = 1;
  return tingkatLembur(kind, days).map(([sampai, x2]) => {
    const t = sampai === Infinity ? `jam ke-${dari} dan seterusnya` : sampai === dari ? `jam ke-${dari}` : `jam ke-${dari} sampai ${sampai}`;
    dari = sampai + 1;
    return `${t} ${String(x2 / 2).replace('.', ',')} kali`;
  }).join(', ');
};
const NAMA_KIND = { kerja: 'Hari kerja', istirahat: 'Hari istirahat', resmi: 'Libur resmi', pendek: 'Libur resmi di hari terpendek' };
export function dialogLembur(s, emp, day) {
  const info = infoHari(s, emp, day);
  const { att, plan, work, usul, minggu } = info;
  const d = { min: String(info.diputus ? att.ot.min : usul) };
  const lihat = { work, kind: plan.kind, normal: plan.normal, minggu };
  const simpan = (min) => dalamDialog(() => app.repo.putusLembur(emp.id, day, att.v, min, lihat), 'Lembur diputuskan.');
  dialog(`Lembur ${emp.name}`, h('div', {},
    h('p', {}, `${tulisHariPanjang(day)}. ${NAMA_KIND[plan.kind]}.`),
    h('p', {}, `Bekerja ${tulisMenit(work)} (${att.in} sampai ${att.out}, istirahat ${att.brk} mnt).${plan.kind === 'kerja' ? ` Jam normal ${tulisMenit(plan.normal)}.` : ' Semua jam kerja hari ini dihitung lembur.'}`),
    minggu ? note(`Asal usulan: ${usul > minggu ? `di atas jam normal hari ini ${tulisMenit(usul - minggu)}, ` : ''}lewat 40 jam minggu ini: ${tulisMenit(minggu)}.`) : null,
    field(`Menit lembur yang disetujui (usulan ${usul})`, teks('l-min', d, 'min', { inputmode: 'numeric' }), `Boleh 0. Pengali: ${keteranganKali(plan.kind, emp.pola.days)}.`),
    usul > 240 && plan.kind === 'kerja' ? peringatan('Lewat batas 4 jam sehari. Tetap dibayar kalau disetujui.') : null,
    hint(plan.kind === 'kerja' ? 'Menit yang tidak disetujui tidak dibayar sebagai lembur.' : 'Menit yang tidak disetujui di hari istirahat atau libur TIDAK dibayar sebagai lembur.'),
    att.out < att.in ? hint('Shift ini dihitung seluruhnya di tanggal mulainya, termasuk bila melewati libur resmi.') : null,
    hint('Lembur perlu persetujuan pekerja dan perintah tertulis atau digital.')),
  [['Simpan', () => {
    const t = d.min.trim();
    if (!/^\d+$/.test(t)) throw new Error('Isi menit lembur dengan angka, boleh 0.');
    return simpan(Number(t));
  }]]);
}

const barisJam = (att) => h('div', { class: 'ceklok' },
  h('div', {}, h('span', {}, 'Masuk'), h('b', {}, att?.in || '--:--'), att?.inEdit ? h('i', {}, 'diubah') : null),
  h('div', {}, h('span', {}, 'Pulang'), h('b', {}, att?.out || '--:--'), att?.outEdit ? h('i', {}, 'diubah') : null));

function kartu(s, emp, day, today) {
  const info = infoHari(s, emp, day);
  const { att, plan } = info;
  const kunciId = `${emp.id}-${day}`;
  const terkunci = periodeMemuat(s, emp.id, day);
  const telat = att ? telatMenit(att, plan) : 0;
  const tombol = [];
  if (!terkunci) {
    if (!att) tombol.push(button('Masuk', () => aksi(() => app.repo.masuk(emp.id, day), `${emp.name} masuk.`), 'btn--primary btn--besar', { id: `masuk-${kunciId}`, 'aria-label': `Masuk ${emp.name}` }));
    else if (att.st === 'hadir' && !att.out) tombol.push(button('Pulang', () => aksi(() => app.repo.pulang(emp.id, day), `${emp.name} pulang.`), 'btn--primary btn--besar', { id: `pulang-${kunciId}`, 'aria-label': `Pulang ${emp.name}` }));
    if (info.putus) tombol.push(button(`Putuskan lembur ${tulisMenit(info.usul)}`, () => dialogLembur(s, emp, day), 'btn--primary', { id: `lembur-${kunciId}` }));
    tombol.push(button(att ? 'Ubah' : 'Sakit, izin, atau jam lain', () => dialogHadir(s, emp, day), '', { id: `ubah-${kunciId}`, 'aria-label': `${att ? 'Ubah' : 'Sakit, izin, cuti, alpa, atau jam lain untuk'} ${emp.name}` }));
  }
  return h('article', { class: 'kartu' },
    h('header', {}, h('h3', {}, link(emp.name, `#/bulan/${emp.id}/${day.slice(0, 7)}`, 'nama')), chipShift(plan)),
    day !== today ? h('p', { class: 'cap' }, `Shift semalam, ${tulisHari(day)}`) : null,
    tandaLibur(plan),
    att && att.st !== 'hadir' ? h('p', { class: 'stempel' }, STATUS_HADIR[att.st]) : barisJam(att),
    telat ? h('p', { class: 'hint' }, `Terlambat ${telat} menit (tidak memotong gaji).`) : null,
    info.putus && info.minggu ? h('p', { class: 'hint' }, `Termasuk lewat 40 jam minggu ini: ${tulisMenit(info.minggu)}.`) : null,
    info.diputus ? h('p', { class: 'hint' }, `Lembur disetujui ${tulisMenit(att.ot.min)}.`) : null,
    terkunci ? h('p', { class: 'hint' }, 'Gaji periode ini sudah ditutup.') : null,
    actions(tombol));
}

// Hadir yang lupa dicatat pulang, dan usulan lembur yang belum diputuskan.
export function menunggu(s) {
  const akhir = new Map();
  for (const c of s.closed.values()) akhir.set(c.emp, [...(akhir.get(c.emp) || []), c]);
  const lembur = [];
  const lupa = [];
  const kemarin = geser(app.repo.hariIni(), -1);
  for (const a of s.att.values()) {
    if (a.st !== 'hadir' || akhir.get(a.emp)?.some((c) => c.from <= a.day && a.day <= c.to)) continue;
    const emp = s.emp.get(a.emp);
    if (!emp || !bekerjaPada(emp, a.day)) continue;
    if (!a.out) { if (a.day < kemarin) lupa.push({ emp, day: a.day }); continue; }
    if (infoHari(s, emp, a.day).putus) lembur.push({ emp, day: a.day });
  }
  const urut = (x, y) => (x.day + x.emp.name < y.day + y.emp.name ? -1 : 1);
  return { lembur: lembur.sort(urut), lupa: lupa.sort(urut) };
}

export function viewHari(s) {
  const today = app.repo.hariIni();
  const kemarin = geser(today, -1);
  const kini = menit(app.repo.jamKini());
  const emps = karyawanAktif(s);
  if (!emps.length) {
    return [
      judul('Hari Ini'),
      h('p', { class: 'lead' }, 'Jadwal shift, catatan hadir, lembur, kasbon, gaji, slip, dan THR untuk usaha kecil. Semua disimpan di perangkat ini.'),
      actions(link('Tambah karyawan pertama', '#/orang/baru', 'btn--primary'), link('Lihat data contoh', '#/data', '')),
      note('Alat bantu hitung, bukan nasihat hukum atau pajak.'),
    ];
  }
  const kartuHari = [];
  const lain = [];
  for (const emp of emps) {
    const semalam = s.att.get(kunciHari(emp.id, kemarin));
    const p0 = rencana(s, emp, kemarin);
    const malam = bekerjaPada(emp, kemarin) && ((semalam?.st === 'hadir' && !semalam.out && (kini < menit(semalam.in)))
      || (!semalam && p0.wajibIsi && p0.end < p0.start && kini <= menit(p0.end) && !periodeMemuat(s, emp.id, kemarin)));
    if (malam) kartuHari.push(kartu(s, emp, kemarin, today));
    if (!bekerjaPada(emp, today)) continue;
    const plan = rencana(s, emp, today);
    if (plan.wajibIsi || s.att.has(kunciHari(emp.id, today))) kartuHari.push(kartu(s, emp, today, today));
    else lain.push({ emp, plan });
  }
  const m = menunggu(s);
  return [
    judul('Hari Ini', h('p', { class: 'tanggal' }, tulisHariPanjang(today))),
    tahunSiap(s.liburKv, Number(today.slice(0, 4))) ? null : peringatan(`Daftar libur resmi ${today.slice(0, 4)} belum diisi, jadi libur belum dikenali. `, link('Isi daftar libur', '#/data', 'btn--small')),
    m.lembur.length ? note(`${m.lembur.length} usulan lembur menunggu keputusan. `, link('Putuskan', '#/lembur', 'btn--small', { id: 'ke-lembur' })) : null,
    m.lupa.length ? note(`${m.lupa.length} catatan belum ada jam pulang: `, m.lupa.slice(0, 5).map((x) => link(`${x.emp.name} ${tulisHari(x.day)}`, `#/bulan/${x.emp.id}/${x.day.slice(0, 7)}`, 'btn--small'))) : null,
    kartuHari.length ? h('div', { class: 'kartu-grid' }, kartuHari) : note('Tidak ada yang dijadwalkan hari ini.'),
    lain.length ? h('details', { class: 'block' }, h('summary', {}, `Tidak dijadwalkan hari ini (${lain.length})`),
      h('ul', { class: 'daftar' }, lain.map(({ emp, plan }) => h('li', {}, h('span', {}, emp.name, ' ', tandaLibur(plan)),
        button('Catat hadir', () => dialogHadir(s, emp, today), 'btn--small', { id: `lain-${emp.id}`, 'aria-label': `Catat hadir ${emp.name}` }))))) : null,
  ];
}

export function viewBulan(s, [empId, ym]) {
  const emp = s.emp.get(empId);
  const today = app.repo.hariIni();
  if (!emp || !/^\d{4}-(0[1-9]|1[0-2])$/.test(ym || '')) return [judul('Karyawan tidak ada'), link('Ke daftar karyawan', '#/karyawan', 'btn--primary')];
  const from = `${ym}-01`;
  const to = `${ym}-${String(akhirBulan(Number(ym.slice(0, 4)), Number(ym.slice(5)))).padStart(2, '0')}`;
  const kosong = app.repo.kosongSesuaiJadwal(s, emp.id, from, to);
  const pindah = (n) => `#/bulan/${emp.id}/${tambahBulan(from, n).slice(0, 7)}`;
  const rows = [];
  for (let day = from; day <= to; day = geser(day, 1)) {
    if (!bekerjaPada(emp, day)) continue;
    const info = infoHari(s, emp, day);
    const { att, plan } = info;
    const terkunci = periodeMemuat(s, emp.id, day);
    const ket = !att ? (plan.wajibIsi && day <= today ? h('b', { class: 'kosong' }, 'Belum diisi') : null)
      : att.st !== 'hadir' ? STATUS_HADIR[att.st] : `${att.in} - ${att.out || 'belum pulang'}${att.inEdit || att.outEdit ? ' (diubah)' : ''}`;
    rows.push(h('li', { class: plan.dijadwalkan ? '' : 'redup' },
      h('div', {}, h('b', {}, `${NAMA_HARI[hariMinggu(day)].slice(0, 3)} ${Number(day.slice(8))}`), ' ', chipShift(plan), ' ', tandaLibur(plan)),
      h('div', {}, ket, info.diputus ? `, lembur ${tulisMenit(att.ot.min)}` : ''),
      h('div', { class: 'actions' },
        terkunci ? h('span', { class: 'hint' }, 'Gaji ditutup') : [
          info.putus ? button('Lembur?', () => dialogLembur(s, emp, day), 'btn--small btn--primary', { id: `l-${day}`, 'aria-label': `Putuskan lembur ${tulisHari(day)}` }) : null,
          !info.putus && info.work && !emp.noOT ? button('Lembur', () => dialogLembur(s, emp, day), 'btn--small', { id: `l-${day}`, 'aria-label': `Ubah lembur ${tulisHari(day)}` }) : null,
          button(att ? 'Ubah' : 'Isi', () => dialogHadir(s, emp, day), 'btn--small', { id: `d-${day}`, 'aria-label': `${att ? 'Ubah' : 'Isi'} ${tulisHari(day)}` }),
        ])));
  }
  const terakhir = periodeKaryawan(s, emp.id).at(-1);
  return [
    judul(emp.name, h('p', { class: 'tanggal' }, tulisBulan(ym))),
    actions(link('Bulan sebelumnya', pindah(-1), '', { id: 'bln-lalu' }), link('Bulan berikutnya', pindah(1), '', { id: 'bln-depan' })),
    terakhir ? hint(`Gaji terakhir ditutup sampai ${tulisHari(terakhir.to)}.`) : null,
    kosong.length ? actions(button(`Isi sesuai jadwal (${kosong.length} hari)`, () => dialog('Isi sesuai jadwal', h('p', {}, `${kosong.length} hari kosong yang sudah lewat akan diisi hadir dengan jam jadwal (libur resmi diisi tidak bekerja). Hari yang sudah ada isinya tidak diubah. Periksa lagi kalau ada yang sebenarnya tidak masuk.`),
      [[`Isi ${kosong.length} hari`, () => dalamDialog(() => app.repo.isiSesuaiJadwal(emp.id, from, to, kosong.length), `${kosong.length} hari diisi.`)]]), 'btn--primary', { id: 'isi-jadwal' })) : null,
    rows.length ? h('ul', { class: 'daftar daftar--hari' }, rows) : note('Belum atau sudah tidak bekerja di bulan ini.'),
    actions(link('Gaji karyawan ini', `#/periode/${emp.id}`, ''), link('Data karyawan', `#/orang/${emp.id}`, '')),
  ];
}

export function viewLembur(s) {
  const m = menunggu(s);
  return [
    judul('Usulan lembur'),
    hint('Gaji tidak bisa ditutup selama ada usulan yang belum diputuskan.'),
    m.lembur.length ? h('ul', { class: 'daftar' }, m.lembur.slice(0, 100).map(({ emp, day }) => {
      const info = infoHari(s, emp, day);
      return h('li', {}, h('span', {}, h('b', {}, emp.name), ` ${tulisHari(day)}, usulan ${tulisMenit(info.usul)}`, info.plan.kind === 'kerja' ? '' : ' (hari libur)', info.minggu ? `, lewat 40 jam minggu ini: ${tulisMenit(info.minggu)}` : ''),
        button('Putuskan', () => dialogLembur(s, emp, day), 'btn--small btn--primary', { id: `p-${emp.id}-${day}`, 'aria-label': `Putuskan lembur ${emp.name} ${tulisHari(day)}` }));
    })) : note('Tidak ada yang menunggu.'),
    m.lembur.length > 100 ? hint(`Menampilkan 100 dari ${m.lembur.length}. Sisanya muncul sesudah ini diputuskan.`) : null,
    section(null, link('Kembali ke Hari Ini', '#/', '')),
  ];
}
