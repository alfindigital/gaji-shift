// Tanggal setempat berbentuk YYYY-MM-DD dan jam HH:MM. Hitungan tanggal memakai UTC supaya tidak bergeser.
const p = (n) => String(n).padStart(2, '0');
// Tanggal yang sama diubah berulang kali (ratusan ribu kali pada data besar), jadi hasilnya diingat.
const ingat = (f, maks = 20000) => { const m = new Map(); return (k) => { let v = m.get(k); if (v === undefined) { v = f(k); if (m.size >= maks) m.clear(); m.set(k, v); } return v; }; };
const utc = ingat((s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); });
const dariUtc = ingat((ms) => new Date(ms).toISOString().slice(0, 10));
export function hariSah(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const y = Number(s.slice(0, 4));
  return y >= 1950 && y <= 2150 && dariUtc(utc(s)) === s;
}
export const hariDari = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
export const jamDari = (ms) => { const d = new Date(ms); return `${p(d.getHours())}:${p(d.getMinutes())}`; };
export const geser = (s, n) => dariUtc(utc(s) + n * 86400000);
export const selisih = (a, b) => Math.round((utc(b) - utc(a)) / 86400000); // b - a, dalam hari
export const hariMinggu = (s) => ((Math.floor(utc(s) / 86400000) + 3) % 7 + 7) % 7 + 1; // 1 = Senin ... 7 = Minggu
export const senin = (s) => geser(s, 1 - hariMinggu(s));
export function* rentang(a, b) { for (let d = a; d <= b; d = geser(d, 1)) yield d; }
export const akhirBulan = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m = 1..12
// Tanggal yang sama n bulan kemudian; kalau tanggal itu tidak ada, hari terakhir bulannya.
export function tambahBulan(s, n, tanggal = Number(s.slice(8))) {
  const x = new Date(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1 + n, 1));
  const y = x.getUTCFullYear();
  const m = x.getUTCMonth() + 1;
  return `${y}-${p(m)}-${p(Math.min(tanggal, akhirBulan(y, m)))}`;
}
export const NAMA_HARI = ['', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
export const NAMA_BULAN = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const BLN = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export const tulisHari = (s) => (hariSah(s) ? `${Number(s.slice(8))} ${BLN[Number(s.slice(5, 7))]} ${s.slice(0, 4)}` : '');
export const tulisHariPanjang = (s) => (hariSah(s) ? `${NAMA_HARI[hariMinggu(s)]}, ${Number(s.slice(8))} ${NAMA_BULAN[Number(s.slice(5, 7))]} ${s.slice(0, 4)}` : '');
export const tulisBulan = (ym) => `${NAMA_BULAN[Number(ym.slice(5, 7))]} ${ym.slice(0, 4)}`;

export const jamSah = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const menit = (jam) => Number(jam.slice(0, 2)) * 60 + Number(jam.slice(3));
// Panjang dari jam mulai ke jam selesai. Selesai yang lebih awal berarti besoknya.
export const panjang = (a, b) => (menit(b) - menit(a) + 1440) % 1440;
export const tulisMenit = (m) => (m < 60 ? `${m} mnt` : `${Math.floor(m / 60)} j${m % 60 ? ` ${m % 60} mnt` : ''}`);
