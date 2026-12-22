// Uang selalu Rupiah bulat. Pecahan dihitung dengan BigInt dan dibulatkan sekali per baris.
export const MAKS = 999999999; // batas satu isian

export const uangSah = (n, lo = 0, hi = MAKS) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const kelompok = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const angka = (n) => (n < 0 ? '-' : '') + kelompok(Math.abs(n));
export const rupiah = (n) => (n < 0 ? '-Rp ' : 'Rp ') + kelompok(Math.abs(n));

// "15.000", "Rp 15000", "15000" -> 15000. Kosong atau tidak jelas -> null.
export function bacaRupiah(teks) {
  let s = String(teks ?? '').trim().replace(/^rp\.?\s*/i, '').replace(/,(00?|-)$/, '');
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n <= MAKS ? n : null;
}
// "2,5" atau "2.5" -> 250 (seratusan). Paling banyak dua angka di belakang koma.
export function bacaSeratus(teks) {
  const m = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(String(teks ?? '').trim());
  return m ? Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0')) : null;
}
export const tulisSeratus = (n) => (n % 100 ? (n / 100).toFixed(2).replace(/0$/, '').replace('.', ',') : String(n / 100));

// pembilang / penyebut, setengah dibulatkan ke atas. Keduanya tidak negatif.
export function bulat(pembilang, penyebut) {
  const a = BigInt(pembilang);
  const b = BigInt(penyebut);
  return Number((a * 2n + b) / (b * 2n));
}
export const jumlah = (rows) => rows.reduce((a, r) => a + r.amount, 0);
