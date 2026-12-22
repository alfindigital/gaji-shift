// CSV kehadiran, lembur, rekap gaji, dan kasbon.
import { csv } from './teks.js';
import { infoHari, sisaKasbon, cicilanTerpotong } from './hitung.js';
import { STATUS_HADIR } from './skema.js';

const nama = (s, id) => s.emp.get(id)?.name || '(tidak dikenal)';
const urut = (a, b) => (a[0] + a[1] < b[0] + b[1] ? -1 : 1);
const tertutup = (s) => [...s.closed.values()].sort((a, b) => (a.from + a.snap.name < b.from + b.snap.name ? -1 : 1));

export function csvHadir(s) {
  const rows = [...s.att.values()].map((a) => [a.day, nama(s, a.emp), STATUS_HADIR[a.st], a.in, a.out, a.st === 'hadir' ? a.brk : '', a.inEdit || a.outEdit ? 'ya' : '']).sort(urut);
  return csv([['Tanggal', 'Nama', 'Keterangan', 'Masuk', 'Pulang', 'Istirahat (menit)', 'Jam diubah'], ...rows]);
}

export function csvLembur(s) {
  const rows = [];
  const beku = new Set();
  for (const c of tertutup(s)) {
    for (const d of c.snap.days) beku.add(`${c.emp}|${d.day}`);
    for (const x of c.snap.lembur) rows.push([x.day, c.snap.name, x.min, x.pengali, x.amount, 'gaji ditutup']);
  }
  for (const a of s.att.values()) {
    const emp = s.emp.get(a.emp);
    if (!emp || beku.has(a.id) || a.st !== 'hadir') continue;
    const i = infoHari(s, emp, a.day);
    if (i.ot) rows.push([a.day, emp.name, i.ot, '', '', 'disetujui, belum digaji']);
    else if (i.putus) rows.push([a.day, emp.name, i.usul, '', '', 'usulan belum diputuskan']);
  }
  return csv([['Tanggal', 'Nama', 'Menit', 'Pengali', 'Rupiah', 'Status'], ...rows.sort(urut)]);
}

export function csvRekap(s, daftar = tertutup(s)) {
  return csv([['Dari', 'Sampai', 'Nama', 'Jumlah upah', 'Potongan', 'Diterima', 'Tanggal bayar'],
    ...daftar.map((c) => [c.from, c.to, c.snap.name, c.snap.gross, c.snap.gross - c.snap.net, c.snap.net, c.paid])]);
}

export function csvKasbon(s) {
  return csv([['Tanggal', 'Nama', 'Jumlah', 'Cicilan per gajian', 'Dipotong dari gaji', 'Bayar tunai', 'Sisa', 'Catatan'],
    ...[...s.kasbon.values()].sort((a, b) => (a.day < b.day ? -1 : 1)).map((k) => [k.day, nama(s, k.emp), k.amount, k.inst, cicilanTerpotong(s, k.id), k.cash.reduce((n, c) => n + c.amount, 0), sisaKasbon(s, k), k.note])]);
}
