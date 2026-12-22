# Gaji dan Shift

Jadwal shift, catatan hadir, lembur, kasbon, gaji, slip, dan THR untuk usaha kecil (sampai 100 karyawan). Dipegang satu orang di satu perangkat. Tanpa server, tanpa akun, tanpa scan wajah, tanpa GPS.

**Coba langsung:** https://gaji-shift.pages.dev

Ini alat bantu hitung, bukan nasihat hukum atau pajak.

## Yang perlu diketahui dulu

- Data gaji itu rahasia. Siapa pun yang membuka browser ini bisa melihatnya.
- Berkas cadangan dan CSV **tidak dikunci sandi**.
- "Sembunyikan angka" hanya menutupi layar. Itu bukan pengaman.
- Data hanya ada di browser ini. Unduh cadangan secara rutin.
- Aplikasi tidak menyimpan NIK, rekening, agama, alamat, atau foto.
- Aplikasi tidak mengirim apa pun. Teks untuk WhatsApp disalin sendiri.

## Isinya

| Menu | Untuk |
|---|---|
| Hari Ini | Tombol Masuk dan Pulang, sakit, izin, cuti, alpa, usulan lembur, tampilan bulan |
| Jadwal | Shift per minggu, salin minggu lalu, tanda kurang orang, cetak A4, teks untuk grup |
| Gaji | Periode, slip, rekap, kasbon, THR |
| Karyawan | Upah dengan tanggal berlaku, pola 5 atau 6 hari kerja |
| Data | Cadangan, hari libur, CSV, dasar aturan, data contoh |

## Menjalankan di komputer

Butuh Node 22 atau lebih baru. Tidak ada yang perlu diunduh.

```
npm start      # http://localhost:8181
npm test       # semua tes, dua zona waktu
```

## Dasar aturan

Diperiksa 23 Desember 2026. Aturan pelaksana baru bisa mengubahnya.

| Hal | Aturan | Sumber |
|---|---|---|
| Berlakunya | UU baru berlaku 28 Okt 2026 dan mencabut UU 13/2003. Aturan pelaksana lama berlaku sepanjang tidak bertentangan. | UU 27/2026 Pasal 310, 311, 312 |
| Jam normal | 6 hari: 7 jam. 5 hari: 8 jam. Keduanya 40 jam seminggu. | UU 27/2026 Pasal 115 |
| Lembur harian dan mingguan | Di atas 7 atau 8 jam sehari, atau 40 jam seminggu (Senin sampai Minggu), adalah lembur. | UU 27/2026 Pasal 115 ayat 2, Pasal 116 ayat 2 |
| Syarat lembur | Persetujuan pekerja dan perintah tertulis atau digital. Paling lama 4 jam sehari, 18 jam seminggu. | UU 27/2026 Pasal 116 |
| Batas 4 dan 18 jam | Tidak termasuk lembur di hari istirahat dan libur resmi. | PP 35/2021 Pasal 26 ayat 2 |
| Upah lembur hari kerja | Jam pertama 1,5 kali, berikutnya 2 kali. | UU 27/2026 Pasal 116 |
| Lembur hari istirahat dan libur | 6 hari: jam 1-7 = 2x, jam 8 = 3x, jam 9-11 = 4x. Libur di hari terpendek: jam 1-5 = 2x, jam 6 = 3x, jam 7-9 = 4x. 5 hari: jam 1-8 = 2x, jam 9 = 3x, jam 10-12 = 4x. | UU 27/2026 Pasal 125 |
| Upah sejam | (pokok + tunjangan tetap) / 173. | UU 27/2026 Pasal 116 ayat 3 |
| Dasar 75% | Kalau ada tunjangan tidak tetap dan pokok + tetap kurang dari 75% seluruh upah. UU baru tidak menyebutnya; dipakai karena menguntungkan pekerja. | PP 35/2021 Pasal 32 ayat 4 |
| Upah harian sebulan | 25 kali (6 hari) atau 21 kali (5 hari). | PP 35/2021 Pasal 33 |
| Golongan tanpa upah lembur | Harus diatur tertulis; kalau tidak, lembur wajib. | PP 35/2021 Pasal 27 |
| Daftar lembur | Nama dan lamanya. | PP 35/2021 Pasal 28 |
| Slip | Bukti pembayaran dengan rincian. Jangka bayar paling lama 1 bulan. | PP 36/2021 Pasal 53, 55 |
| Potongan | Paling banyak 50% dari tiap pembayaran. Denda hanya kalau diperjanjikan. Utang dan sewa perlu kesepakatan tertulis. | PP 36/2021 Pasal 59, 63, 65 |
| THR | 12 bulan: 1 bulan upah; 1 sampai kurang dari 12: proporsional. Paling lambat 7 hari sebelum hari raya. | Permenaker 6/2016 |
| Upah minimum | Tidak dihitung aplikasi. Usaha mikro dan kecil dikecualikan, tetapi kesepakatan upah paling rendah 50% upah minimum. | UU 27/2026 Pasal 144 |

Libur nasional 2027 memakai SKB 3 Menteri 15 September 2026. Tahun lain harus diisi sendiri. Selama belum dinyatakan lengkap, gaji yang menyentuh tahun itu tidak bisa ditutup.

**Cuti bersama.** SKB menulis cuti bersama mengurangi cuti tahunan. UU 27/2026 Pasal 118 ayat 6, yang terbit sesudahnya dan lebih tinggi, menyatakan cuti bersama yang diterapkan perusahaan **tidak mengurangi** hak cuti tahunan. Aplikasi mengikuti UU. Cuti bersama bukan libur otomatis.

## Keputusan hitungan

Hal yang tidak diatur jelas, dipilih yang tidak merugikan pekerja.

### Rencana hari dan hadir

- Kalau minggu itu ada minimal satu isian di tabel, tabel berlaku seminggu. Kosong berarti libur.
- Memilih sel di minggu yang masih memakai pola menyalin hari kerja lain dari pola ke tabel.
- Seluruh minggu boleh dibuat libur. Tabelnya tetap berlaku, pola tidak kembali sendiri.
- Isian di tabel lebih banyak dari pola (6 atau 5 hari): kelebihannya dihitung **hari istirahat**. Yang dipilih dulu hari libur mingguan pola, lalu yang paling akhir.
- Satu orang satu shift per hari. Shift dihitung seluruhnya di tanggal mulainya, termasuk bila melewati libur resmi.
- Jam pola di hari terpendek pulang lebih awal (mulai + jam hari terpendek).
- Istirahat dari tombol Pulang hanya dipotong kalau kerja lebih dari 4 jam.
- Hari di luar masa kerja (belum mulai, sudah berhenti) tetap dihitung menurut pola sebagai pembagi, jadi upah bulanan tidak membesar.
- Hari yang tercatat "tidak bekerja (libur)" lalu menjadi hari kerja harus diisi ulang sebelum gaji ditutup.
- Shift malam yang tombol Masuknya ditekan sesudah 00.00 tetap masuk ke tanggal mulai shift.
- Tanggal mulai atau berhenti tidak bisa diubah kalau mengubah hari di periode tertutup. Buka lagi periode itu dulu.
- Hari kosong berarti belum diisi. Shift di libur resmi yang dijadwalkan lewat tabel juga wajib diisi.

### Lembur

- Usulan dihitung per menit, tidak dibulatkan. Kamu boleh menyetujui 0 sampai seluruh menit kerja.
- Menit yang tidak disetujui tidak dibayar sebagai lembur. Aplikasi memberi peringatan.
- **Lembur mingguan.** Minggu dihitung Senin sampai Minggu. Menit kerja biasa di hari kerja (paling banyak 7, 8, atau jam hari terpendek) dijumlahkan. Yang lewat 40 jam masuk usulan lembur hari itu, digabung dengan kelebihan hariannya (UU 27/2026 Pasal 115 ayat 2 dan 116 ayat 2).
- Cuti, sakit, hari istirahat, dan libur resmi tidak ikut dijumlahkan.
- Keputusan lembur diminta lagi hanya di hari yang usulannya berubah.
- Hari di periode yang sudah ditutup ikut dihitung sebagai hari kerja atau libur menurut keadaan saat ditutup.
- Hari di periode yang sudah ditutup tetap ikut menjumlah, tetapi angkanya tidak berubah. Kalau periode yang belakangan ditutup duluan, kelebihannya jatuh ke hari yang belum ditutup.
- Pekerja per jam: menit lembur mingguan tidak dibayar dobel. Menit yang tidak disetujui sebagai lembur tetap dibayar tarif biasa sampai batas jam normal hari itu.
- Jam lembur di atas tabel pengali dihitung 4 kali.
- Jam berubah, jadwal berubah, atau libur berubah: keputusan lembur diminta lagi.
- Per jam: upah sejam lemburnya tarif itu sendiri, tanpa aturan 75%.

### Gaji

- Bulanan, upah berubah di tengah periode: tiap hari kerja terencana memakai upah hari itu, dibagi jumlah hari kerja terencana sebulan.
- Potongan hari tidak masuk untuk bulanan hanya sebanding hari kerja terencana. Angka 25 atau 21 hanya untuk mengubah upah harian menjadi sebulan (lembur dan THR).
- Sakit selalu dibayar penuh. Aturan penurunan untuk sakit lebih dari 4 bulan tidak dihitung.
- Cuti bersama yang diliburkan dibayar seperti cuti.
- Harian dan per jam: pertanyaan "libur resmi tetap dibayar?" wajib dijawab. Berlaku untuk libur di hari kerja pola atau tabel.
- Per jam: cuti, sakit, dan izin dibayar memakai jam rencana hari itu (paling banyak jam normal).
- Golongan tanpa upah lembur yang harian dan masuk di hari istirahat: dapat satu upah harian.
- Harian dan per jam tidak punya tunjangan tetap bulanan. Masukkan ke upah harian atau tarif.
- Dasar 75% memakai tunjangan tidak tetap yang benar-benar diterima di periode itu. Untuk periode mingguan atau tidak penuh, dipakai yang lebih besar: yang diterima, atau tarif x 25 (21).
- Potongan persen dihitung dari upah pokok dan tunjangan tetap yang dibayar di periode itu. Batas upah berlaku per pembayaran.
- Batas 50% dihitung dari upah tanpa bonus, sesudah dikurangi potongan persen. Semua potongan bernama dan kasbon ikut.
- Kasbon bertanggal sampai akhir periode ikut dipotong.
- Tiap baris dibulatkan sekali ke rupiah terdekat, setengah ke atas.
- Periode ditutup paling cepat di hari terakhirnya. Yang berhenti boleh digaji sejak hari terakhir kerjanya.
- Ganti cara upah hanya bisa kalau semua catatan hadirnya sudah digaji, dan semua angka upah diisi ulang.
- Hari yang terlompat (belum masuk gaji mana pun) harus dicentang sebelum menutup.
- Bonus atau potongan yang belum ditutup menempel ke orangnya. Kalau tanggal mulai periode diubah, baris itu pindah ke periode yang memuat titik tengah periode lamanya.

### THR

- Masa kerja bulan penuh sampai tanggal hari raya. Yang dipakai menghitung paling banyak 12 bulan.
- THR satu kali setahun per orang (Permenaker 6/2016 Pasal 5). Daftar ditolak kalau orang itu punya THR tertutup lain berjarak kurang dari 330 hari.
- Karyawan yang diarsipkan tetap muncul kalau berhenti 30 hari atau kurang sebelum hari raya.
- Karyawan tetap yang diberhentikan 30 hari atau kurang sebelum hari raya tetap berhak. Yang berhenti sendiri tidak wajib.
- Rata-rata (harian lepas dan per jam): bulan kalender penuh sebelum bulan hari raya, paling banyak 12. Kalau sudah berhenti, bulan sebelum berhenti. Bulan pertama yang tidak penuh tidak ikut, kecuali hanya itu yang ada.
- Upah sebulan = jumlah upah (tanpa bonus) dari periode tertutup yang **berakhir** di bulan itu. Dianggap lengkap hanya kalau semua siklus gaji yang berakhir di bulan itu sudah ditutup (misalnya kelima minggunya). Bulan lain wajib diisi.
- THR harian bukan lepas = 25 atau 21 kali upah harian. Ini pendekatan.

## Batas

100 karyawan aktif, 150.000 catatan hadir (sekitar 4 tahun untuk 100 orang), 150.000 isian jadwal, 30 jenis shift. Aplikasi memperingatkan sebelum penuh.

Berkas cadangan boleh sampai sekitar 360 MB, dihitung dari batas catatan di atas. Uji 100 orang dan 3 tahun: berkas 69 MB, muat halaman 4 sampai 7 detik, pulihkan 33 sampai 44 detik, di satu PC desktop. HP bisa jauh lebih lambat.

## Di luar lingkup

Server, sinkron, login karyawan, GPS, foto, transfer bank, PPh 21, tarif BPJS, pesangon, kompensasi kontrak, cek upah minimum, hak cuti tahunan otomatis, sektor dengan waktu kerja khusus.

## Lisensi

MIT.
