// Angka yang berasal dari naskah aturan, dan penjelasan yang ditampilkan di aplikasi.
export const DIPERIKSA = '23 Desember 2026';

// Pengali lembur per menit, ditulis dua kali lipat supaya tetap bilangan bulat (3 = 1,5 kali).
// Tiap tingkat: [sampai jam ke, pengali x2]. Jam di atas batas tabel tetap 4 kali.
const TINGKAT = {
  kerja: [[1, 3], [Infinity, 4]],
  libur6: [[7, 4], [8, 6], [Infinity, 8]],
  pendek: [[5, 4], [6, 6], [Infinity, 8]],
  libur5: [[8, 4], [9, 6], [Infinity, 8]],
};
export const tingkatLembur = (kind, days) => (kind === 'kerja' ? TINGKAT.kerja
  : days === 5 ? TINGKAT.libur5 : kind === 'pendek' ? TINGKAT.pendek : TINGKAT.libur6);
export const PEMBAGI_SEJAM = 173;
export const hariSebulan = (days) => (days === 5 ? 21 : 25);
export const BATAS_LEMBUR_HARI = 4 * 60;
export const BATAS_LEMBUR_MINGGU = 18 * 60;

const L = (day, name) => ({ day: `2027-${day}`, name });
export const LIBUR_2027 = [
  L('01-01', 'Tahun Baru Masehi'), L('01-05', 'Isra Mikraj Nabi Muhammad SAW'), L('02-06', 'Tahun Baru Imlek'), L('03-08', 'Hari Suci Nyepi'),
  L('03-10', 'Idul Fitri'), L('03-11', 'Idul Fitri'), L('03-26', 'Wafat Yesus Kristus'), L('03-28', 'Paskah'), L('05-01', 'Hari Buruh'),
  L('05-06', 'Kenaikan Yesus Kristus'), L('05-17', 'Idul Adha'), L('05-20', 'Hari Raya Waisak'), L('06-01', 'Hari Lahir Pancasila'),
  L('06-06', 'Tahun Baru Islam'), L('08-15', 'Maulid Nabi Muhammad SAW'), L('08-17', 'Proklamasi Kemerdekaan'), L('12-25', 'Natal'), L('12-26', 'Isra Mikraj Nabi Muhammad SAW'),
];
export const CUTI_BERSAMA_2027 = [
  L('02-05', 'Cuti bersama Imlek'), L('03-09', 'Cuti bersama Idul Fitri'), L('03-12', 'Cuti bersama Idul Fitri'), L('03-15', 'Cuti bersama Idul Fitri'),
  L('03-25', 'Cuti bersama Wafat Yesus Kristus'), L('05-18', 'Cuti bersama Idul Adha'), L('05-19', 'Cuti bersama Waisak'), L('12-24', 'Cuti bersama Natal'),
];

export const DASAR = [
  ['Berlakunya aturan', `UU 27/2026 Pelindungan Ketenagakerjaan berlaku 28 Oktober 2026 dan mencabut UU 13/2003. Peraturan pelaksana lama tetap berlaku sepanjang tidak bertentangan (Pasal 310). Aturan pelaksana baru paling lama 1 tahun (Pasal 312). Diperiksa ${DIPERIKSA}, aturan pelaksana baru bisa mengubahnya.`],
  ['Jam normal', '6 hari kerja: 7 jam sehari. 5 hari kerja: 8 jam sehari. Keduanya 40 jam seminggu (UU 27/2026 Pasal 115). Kerja di atas 7 atau 8 jam sehari, atau di atas 40 jam seminggu, adalah lembur (Pasal 116 ayat 2). Seminggu dihitung Senin sampai Minggu: menit kerja biasa di hari kerja dijumlahkan, dan yang lewat 40 jam masuk usulan lembur hari itu. Cuti dan sakit tidak ikut dijumlahkan. Hari istirahat dan libur resmi tidak ikut karena sudah lembur penuh.'],
  ['Syarat lembur', 'Perlu persetujuan pekerja dan perintah tertulis atau digital. Paling lama 4 jam sehari dan 18 jam seminggu (UU 27/2026 Pasal 116). Batas itu tidak termasuk lembur di hari istirahat dan libur resmi (PP 35/2021 Pasal 26 ayat 2). Yang kelebihan tetap dibayar di aplikasi ini.'],
  ['Upah lembur hari kerja', 'Jam pertama 1,5 kali upah sejam, jam berikutnya 2 kali (UU 27/2026 Pasal 116; PP 35/2021 Pasal 31).'],
  ['Lembur di hari istirahat dan libur resmi', 'Pola 6 hari: jam 1 sampai 7 = 2 kali, jam 8 = 3 kali, jam 9 sampai 11 = 4 kali. Libur resmi di hari kerja terpendek: jam 1 sampai 5 = 2 kali, jam 6 = 3 kali, jam 7 sampai 9 = 4 kali. Pola 5 hari: jam 1 sampai 8 = 2 kali, jam 9 = 3 kali, jam 10 sampai 12 = 4 kali (UU 27/2026 Pasal 125). Jam di atas tabel dihitung 4 kali.'],
  ['Upah sejam', 'Upah pokok ditambah tunjangan tetap, dibagi 173 (UU 27/2026 Pasal 116 ayat 3 dan Pasal 125 ayat 5). Kalau ada tunjangan tidak tetap dan pokok ditambah tetap kurang dari 75% seluruh upah, dasarnya 75% seluruh upah (PP 35/2021 Pasal 32 ayat 4). UU baru tidak menyebut aturan 75% ini; dipakai karena menguntungkan pekerja.'],
  ['Upah harian', 'Upah sebulan = upah sehari kali 25 (6 hari kerja) atau 21 (5 hari kerja) (PP 35/2021 Pasal 33).'],
  ['Golongan tanpa upah lembur', 'Hanya golongan jabatan tertentu: bertanggung jawab sebagai pemikir, perencana, pelaksana, dan/atau pengendali jalannya perusahaan, dengan waktu kerja tidak dapat dibatasi dan mendapat upah lebih tinggi. Harus diatur tertulis di perjanjian kerja, peraturan perusahaan, atau perjanjian kerja bersama. Kalau tidak diatur, lembur tetap wajib dibayar (PP 35/2021 Pasal 27 ayat 3 sampai 5).'],
  ['Daftar lembur', 'Pengusaha membuat daftar pelaksanaan lembur berisi nama dan lamanya (PP 35/2021 Pasal 28).'],
  ['Slip dan jangka bayar', 'Pengusaha wajib memberi bukti pembayaran berisi rincian upah (PP 36/2021 Pasal 53). Jangka pembayaran tidak boleh lebih dari 1 bulan (Pasal 55).'],
  ['Potongan', 'Denda, ganti rugi, uang muka atau kasbon, sewa, utang, dan kelebihan bayar paling banyak 50% dari tiap pembayaran upah (PP 36/2021 Pasal 63 dan 65). Denda hanya kalau diatur di perjanjian (Pasal 59). Cicilan utang dan sewa perlu kesepakatan tertulis.'],
  ['THR', 'Masa kerja 12 bulan atau lebih: 1 bulan upah. 1 sampai kurang dari 12 bulan: masa kerja dibagi 12 kali 1 bulan upah. Harian lepas: rata-rata upah 12 bulan terakhir atau selama masa kerja. Paling lambat 7 hari sebelum hari raya. Karyawan tetap yang diberhentikan pengusaha dalam 30 hari sebelum hari raya tetap berhak; kontrak yang berakhir sebelum hari raya tidak. Kalau perjanjian atau kebiasaan memberi lebih besar, pakai yang lebih besar (Permenaker 6/2016).'],
  ['Upah minimum', 'Aplikasi ini tidak menghitung upah minimum. Usaha mikro dan kecil dikecualikan dari upah minimum, tetapi kesepakatan upah paling rendah 50% upah minimum (UU 27/2026 Pasal 144).'],
  ['Libur dan cuti bersama', 'Libur nasional 2027 mengikuti SKB 3 Menteri 15 September 2026. Cuti bersama untuk swasta diatur pimpinan masing-masing. SKB itu menulis cuti bersama mengurangi cuti tahunan, tetapi UU 27/2026 Pasal 118 ayat 6, yang terbit sesudahnya dan lebih tinggi, menyatakan cuti bersama yang diterapkan perusahaan tidak mengurangi hak cuti tahunan. Aplikasi mengikuti UU.'],
];
