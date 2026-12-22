// Teks bersama: rapikan isian, CSV aman, nama berkas. Murni.
export const utuh = (s) => String(s).replace(/[\uD800-\uDFFF]/gu, '');
export const potong = (s, n) => Array.from(String(s)).slice(0, n).join('');
export const rapikan = (s, n = 200) => potong(utuh(s ?? '').replace(/\s+/g, ' ').trim(), n).trim();

// Teks yang bisa dibaca spreadsheet sebagai rumus diberi kutip tunggal. Angka asli dibiarkan.
export function selCsv(v) {
  if (typeof v === 'number') return String(v);
  let s = String(v ?? '');
  if (/^'*(\s*[=+\-@]|[\t\r\n])/.test(s)) s = "'" + s;
  // Excel berbahasa Indonesia memisah kolom di titik koma, jadi awal potongannya ikut dijaga.
  s = s.replace(/[;\t\r\n](?=[\s"]*[=+\-@])/g, "$&'");
  return /[",;\r\n\t]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
export const csv = (rows) => '\uFEFF' + rows.map((r) => r.map(selCsv).join(',')).join('\r\n') + '\r\n';
export const namaBerkas = (awal, hari, akhiran) => `gaji-shift-${awal}-${hari}.${akhiran}`;
