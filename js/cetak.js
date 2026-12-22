// Slip untuk dicetak dan teks siap salin.
import { h, dialog } from './ui.js';
import { tulisHari, tulisMenit } from './tanggal.js';
import { rupiah } from './uang.js';
import { samar, hooks } from './ctx.js';
import { CARA_UPAH, STATUS_HADIR } from './skema.js';
import { sisaDiSlip } from './hitung.js';

export function dialogSalin(judulNya, isi) {
  const area = h('textarea', { id: 'salin-area', rows: '12', readonly: true, value: samar(isi), 'aria-label': judulNya });
  const salin = async () => {
    try { await navigator.clipboard.writeText(isi); } catch { area.value = isi; area.select(); throw new Error('Browser menolak menyalin. Teksnya sudah dipilih, salin manual.'); }
    hooks.kabar('Teks disalin.');
  };
  salin.langsung = true; // Safari hanya mengizinkan menyalin tepat saat tombol ditekan
  dialog(judulNya, h('div', {}, area), [['Salin', salin]], 'Tutup');
}

const hadirRingkas = (snap) => {
  const n = {};
  for (const d of snap.days) if (d.st) n[d.st] = (n[d.st] || 0) + 1;
  return Object.entries(n).map(([k, v]) => `${STATUS_HADIR[k]} ${v}`).join(', ') || 'tidak ada catatan';
};

export function teksSlip(c) {
  const s = c.snap;
  const out = [`SLIP GAJI ${s.name}`, `Periode ${tulisHari(c.from)} sampai ${tulisHari(c.to)} (${CARA_UPAH[s.pay]})`, `Kehadiran: ${hadirRingkas(s)}`, ''];
  for (const x of s.upah) out.push(`${x.label}: ${rupiah(x.amount)}${x.detail ? ` (${x.detail})` : ''}`);
  if (s.lembur.length) {
    out.push('', 'Rincian lembur:');
    for (const x of s.lembur) out.push(`- ${tulisHari(x.day)}: ${tulisMenit(x.min)}, ${x.pengali}, dasar ${x.dasar} = ${rupiah(x.amount)}`);
  }
  out.push('', `Jumlah upah: ${rupiah(s.gross)}`);
  if (s.cuts.length) {
    out.push('', 'Potongan:');
    for (const x of s.cuts) out.push(`- ${x.label}: ${rupiah(x.amount)}${x.detail ? ` (${x.detail})` : ''}`);
  }
  out.push('', `DITERIMA: ${rupiah(s.net)}`);
  if (s.kasbon.length) out.push(`Sisa kasbon: ${rupiah(sisaDiSlip(s))}`);
  if (c.paid) out.push(`Dibayar ${tulisHari(c.paid)}`);
  return out.join('\n');
}

const tabel = (rows) => h('table', {}, h('tbody', {}, rows.map(([a, b, cls]) => h('tr', { class: cls || '' }, h('td', {}, a), h('td', { class: 'angka' }, b)))));
// uang: fungsi penampil (disamarkan di layar, asli di kertas).
export function slip(c, uang = rupiah, tanda = true) {
  const s = c.snap;
  const teks = (t) => (uang === rupiah ? t : samar(t));
  return h('article', { class: 'slip' },
    h('h2', {}, `Slip gaji: ${s.name}`),
    h('p', {}, `${s.role ? `${s.role}. ` : ''}Periode ${tulisHari(c.from)} sampai ${tulisHari(c.to)}, ${CARA_UPAH[s.pay].toLowerCase()}. ${hadirRingkas(s)}.`),
    tabel([
      ...s.upah.map((x) => [[x.label, x.detail ? h('small', {}, teks(x.detail)) : null], uang(x.amount)]),
      ['Jumlah upah', uang(s.gross), 'jumlah'],
      ...s.cuts.map((x) => [[x.label, x.detail ? h('small', {}, teks(x.detail)) : null], `- ${uang(x.amount)}`]),
      ['Diterima', uang(s.net), 'total'],
    ]),
    s.lembur.length ? h('table', { class: 'rinci' }, h('caption', {}, 'Rincian lembur'), h('thead', {}, h('tr', {}, ['Tanggal', 'Lama', 'Pengali', 'Jumlah'].map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, s.lembur.map((x) => h('tr', {}, h('td', {}, tulisHari(x.day)), h('td', {}, tulisMenit(x.min)), h('td', {}, x.pengali, h('small', {}, teks(`dasar ${x.dasar}`))), h('td', { class: 'angka' }, uang(x.amount)))))) : null,
    s.kasbon.length ? h('p', {}, `Sisa kasbon: ${uang(sisaDiSlip(s))}`) : null,
    c.paid ? h('p', {}, `Dibayar ${tulisHari(c.paid)}.`) : null,
    tanda ? h('div', { class: 'ttd' }, h('div', {}, 'Pemberi kerja'), h('div', {}, 'Penerima')) : null);
}

export function slipThr(t, r, uang = rupiah) {
  return h('article', { class: 'slip' },
    h('h2', {}, `Slip THR: ${r.name}`),
    h('p', {}, `${r.role ? `${r.role}. ` : ''}${t.name}, ${tulisHari(t.day)}. Masa kerja ${r.months} bulan.`),
    tabel([[['THR', h('small', {}, uang === rupiah ? r.dasar : samar(r.dasar))], uang(r.hitung)], ...(r.amount > r.hitung ? [['Tambahan', uang(r.amount - r.hitung)]] : []), ['Diterima', uang(r.amount), 'total']]),
    t.paid ? h('p', {}, `Dibayar ${tulisHari(t.paid)}.`) : null,
    h('div', { class: 'ttd' }, h('div', {}, 'Pemberi kerja'), h('div', {}, 'Penerima')));
}
export const teksThr = (t, r) => [`SLIP THR ${r.name}`, `${t.name}, ${tulisHari(t.day)}`, `Masa kerja ${r.months} bulan`, `Dasar: ${r.dasar}`, `DITERIMA: ${rupiah(r.amount)}`, ...(t.paid ? [`Dibayar ${tulisHari(t.paid)}`] : [])].join('\n');
