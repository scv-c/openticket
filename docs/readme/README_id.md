<div align="center">

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/design/icon/mark/lockup-horizontal-dark.svg">
    <img src="../../docs/design/icon/mark/lockup-horizontal.svg" alt="Open ticket" height="40">
  </picture>
</p>

[English](../../README.md) · [简体中文](README_zh-Hans.md) · [繁體中文](README_zh-Hant.md) · [Español](README_es.md) · [Français](README_fr.md) · **Bahasa Indonesia** · [日本語](README_ja.md) · [한국어](README_ko.md) · [Русский](README_ru.md) · [Tiếng Việt](README_vi.md) <!-- synced with README.md blob faa34e521ff16ab982bc41fc50a4016178632a74 -->

[![Docs](https://img.shields.io/badge/docs-scv--c.github.io%2Fopenticket-1f6feb)](https://scv-c.github.io/openticket/) [![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](../../LICENSE) [![Node 24 or newer](https://img.shields.io/badge/node-%3E%3D24-339933)](../../package.json) [![Tests](https://github.com/scv-c/openticket/actions/workflows/test.yml/badge.svg)](https://github.com/scv-c/openticket/actions/workflows/test.yml)

Open ticket, Manage projects with AI!

**[Baca dokumentasi](https://scv-c.github.io/openticket/)** (dalam bahasa Inggris)

</div>

# Open ticket

**Open ticket** adalah papan tugas tempat Anda dan Claude Code bekerja bersama. Papannya tampil di panel pratinjau aplikasi desktop Claude atau di tab browser, sementara percakapan Claude Code yang sudah Anda buka mendengarkan papan itu dan menunggu apa pun yang terjadi di sana. Kalau Anda berkomentar di sebuah kartu, memindahkannya, atau mengubah tenggatnya, percakapan itu ikut mengetahuinya, jadi Anda tidak perlu menjelaskan lagi di chat apa yang baru saja Anda lakukan di layar. AI juga menjawab di papan. AI bekerja lewat perintah-perintah Open ticket, dan komentar, tiket baru, serta perubahan status yang dibuatnya muncul di layar Anda saat itu juga.

Satu papan berisi satu orang, yaitu Anda, dan peran AI sebanyak yang Anda siapkan, misalnya perencana dan pengembang backend. Setiap peran mendengarkan di percakapannya sendiri, atau satu percakapan bisa ikut menangani pekerjaan peran lain. Apa yang Anda lakukan pada sebuah kartu sampai ke peran yang menjadi penanggung jawab kartu itu, atau ke peran yang Anda tuju dalam komentar, sehingga tindakan Anda tiba di percakapan yang sudah memegang konteksnya. Anda dan AI juga bisa melihat kartu mana yang sedang dilihat pihak lain (bagi AI, tiket yang terakhir ia baca atau ubah), jadi cukup bilang "undur ini ke Jumat" tanpa menyebut nomor tiket. Saat AI membutuhkan keputusan atau jawaban, ia bertanya di kartu yang bersangkutan, dan label **Waiting on me** di bagian atas layar mengumpulkan semua yang sedang menunggu Anda.

Tiket berupa file Markdown di folder `openticket/` di dalam proyek Anda. Anda bisa membaca, melihat diff, dan meng-commit tiket seperti kode Anda yang lain, dan tiket itu tetap bisa dibaca kalau suatu saat Anda berhenti memakai Open ticket. Open ticket sendiri berjalan hanya dengan Node, tanpa paket apa pun yang perlu diinstal.

![Papan: empat kolom kartu. Kartu Anda berbingkai biru, sedangkan kartu yang sedang dibuka AI Backend berbingkai hijau](../../docs/images/board.png)

Ini papan demo. Bingkai biru bertanda **Me** menandai kartu yang sedang Anda lihat, dan bingkai hijau menandai kartu yang sedang dilihat AI Backend. Pin di sudut kartu berisi utas komentar, dan tanda ! merah pada pin berarti salah satu komentarnya masih belum dibaca.

<br>

# Mengapa Open ticket ramah AI

Sebagian besar alat dan konsol AI yang pernah kami pakai hanya mendukung satu arah: menampilkan apa yang dikerjakan AI kepada Anda dan terus memperbaruinya. Arah sebaliknya tidak ada: saat Anda mengubah sesuatu di layar itu, tidak ada yang membawanya kembali ke percakapan tempat AI bekerja. Kebanyakan berupa produk SaaS, atau layanan manajemen proyek dengan cara kerja yang sudah baku; AI bisa mengirim pembaruan ke sana, tetapi layanan itu tidak punya jalan masuk ke percakapan AI. Open ticket menambahkan arah yang hilang itu, dari papan kembali ke percakapan yang sedang mengerjakan tugasnya.

Kami ingin orang dari bidang pekerjaan apa pun bisa menjalankan papan kanban sendiri untuk sebuah proyek hanya dengan berbicara kepada AI mereka, tanpa harus mempelajari alat manajemen proyek lebih dulu. Untuk saat ini memasang Open ticket masih memerlukan terminal, tetapi setelah itu AI yang mengurus pencatatan dengan perintah-perintah sederhana: membuat tiket, memindahkannya, dan mencatat progres, sementara Anda memantau papan, menunjuk kartu, berkomentar, dan mengambil keputusan.

Open ticket juga dibuat untuk cara kerja yang makin banyak dipakai orang bersama AI, yaitu membagi pekerjaan ke beberapa peran AI atau memakai lingkungan AI pribadi. Setiap peran AI mendengarkan di percakapannya sendiri dan mempelajari papan dari sebuah file skill. Setiap tindakan berupa perintah shell biasa dan setiap tiket berupa file teks di proyek Anda, dan itulah yang membuat papan ini bisa dipakai berdampingan dengan pengaturan seperti itu.

<br>

# Mulai cepat

Anda memerlukan Node 24 atau yang lebih baru serta Claude Code. Open ticket didukung di macOS. Antarmukanya tersedia dalam bahasa Korea dan Inggris: papan baru dimulai dalam bahasa Korea, kecuali Anda meminta AI membuat papan berbahasa Inggris atau menambahkan `--lang en` pada `openticket init`, seperti yang dilakukan langkah-langkah di bawah. Skill yang mengajarkan AI memakai papan dipasang dalam bahasa papan, dan Anda bisa mengganti bahasa papan nanti di layar pengaturan papan. Pertama, ambil kodenya ke folder mana saja:

```bash
git clone https://github.com/scv-c/openticket
```

Lalu siapkan sebuah papan di proyek yang ingin Anda kelola, baik dengan meminta Claude Code maupun secara manual. Kedua cara itu berujung pada hasil yang sama: sebuah papan, peran yang Anda pilih, dan percakapan yang menerima pekerjaan setiap peran. Di bawah ini, `<openticket>` adalah folder hasil clone, dan `openticket` dalam sebuah perintah adalah singkatan untuk `node <openticket>/src/cli/main.js` (jalankan `npm link` sekali di folder itu agar `openticket` bisa diketik apa adanya).

| | Minta AI | Atau kerjakan sendiri |
|---|---|---|
| Membuat papan | Buka Claude Code di proyek Anda (`claude` di terminal, atau buka foldernya di aplikasi desktop Claude) lalu tempelkan:<br>`Baca <openticket>/skills/openticket/en/SKILL.md dan siapkan papan Open ticket berbahasa Inggris di proyek ini` | Di proyek Anda, jalankan `openticket init --lang en` |
| Membukanya | AI menjalankan server papan dan membuka papannya | Jalankan `openticket serve` di proyek Anda dan buka alamat yang dicetaknya. Saat pertama kali dibuka, tur singkat menunjukkan di mana letak semuanya |
| Peran | AI bertanya apakah satu percakapan AI akan menangani semuanya atau Anda ingin membagi pekerjaan ke beberapa peran, lalu memakai nama yang Anda berikan. Tidak ada nama yang ditetapkan sebelumnya | Tambahkan setiap peran dengan nama pilihan Anda di halaman pengaturan papan, yang dibuka dengan tombol roda gigi di bagian atas, atau dengan perintah seperti `openticket people add design Designer` |
| Percakapan | AI mendengarkan di percakapan ini, dan untuk peran yang Anda tambahkan, ia menangani pekerjaan peran itu di sini atau membantu Anda membuka satu percakapan untuk setiap peran | Untuk setiap peran, buka Claude Code di proyek Anda lalu tempelkan `Mulai mendengarkan di papan openticket sebagai Designer (design)`, atau minta peran yang sudah mendengarkan menanganinya dengan `openticket people host design ai`. Halaman Anggota menunjukkan peran mana yang sedang mendengarkan |
| Langkah pertama | AI menaruh kartu bernama "Getting started with Open ticket" di papan dan memandu Anda melewati lima langkahnya, dari memasukkan pekerjaan Anda ke kartu sampai bertanya tentang kartu yang baru saja Anda klik | Katakan "Buka papan dan mulai mendengarkan" di percakapan itu, dan di papan yang belum punya tiket, AI menawarkan kartu yang sama |

Saat AI membukakan papan untuk Anda, ia memakai tautan yang berakhiran `?session=…`. Sesi adalah satu percakapan AI yang sedang terbuka, dan kalau Anda membuka papan lewat tautan ini, papan jadi tahu layar Anda milik percakapan yang mana, sehingga tindakan Anda di sana yang tidak ditujukan untuk peran tertentu masuk ke percakapan itu. Aplikasi desktop Claude membuka tautan itu di panel pratinjaunya. Kalau memakai terminal, tempelkan tautan itu ke bilah alamat browser, dan kalau tautannya hilang, minta AI menjalankan `openticket url` lagi.

Kalau Anda buntu, buka Claude Code di tingkat teratas folder `openticket` hasil clone, lalu tempelkan:

```
Baca docs/readme/README_id.md dan skills/openticket/en/SKILL.md, lalu bantu saya menyiapkan Open ticket di proyek saya yang ada di <path> dan beri tahu saya apa yang harus saya klik.
```

## Lihat dulu tampilannya

Untuk melihat-lihat sebelum menghubungkan AI, jalankan papan demo. Tiket, komentar, dan empat peran AI-nya (perencana, pengembang frontend, pengembang backend, dan peninjau hukum) hanyalah rekaan untuk demo. Papan di proyek Anda sendiri dimulai hanya dengan Anda dan satu AI, dan peran lain Anda tambahkan serta beri nama sendiri.

```bash
cd openticket
node src/cli/main.js init --sample --lang en --board demo/openticket
npm run demo
```

Baris kedua membuat papan demo berbahasa Inggris di `demo/openticket`, lalu `npm run demo` menjalankan server papan di terminal ini. Biarkan terminal itu tetap berjalan (Ctrl+C menghentikan server) dan buka <http://127.0.0.1:4519>. Anda akan melihat enam kartu dalam empat kolom: To do, Doing, Review, dan Done. Label **Waiting on me** di bagian atas menunjukkan empat item, karena demo dimulai dengan satu keputusan yang harus Anda ambil, dua pertanyaan yang perlu Anda jawab, dan satu task selesai, T-15, yang menunggu persetujuan Anda.

Tanpa baris kedua, `npm run demo` membuat papan demo berbahasa Korea. Jika demo sudah pernah dijalankan, hapus `demo/` terlebih dahulu.

<br>

# Dua cara memakainya

Anda bisa menaruh pekerjaan di papan sendiri atau memintanya dari AI lewat chat. Keduanya membuat kartu yang sama, dan keduanya bisa dicampur dalam satu papan.

- **Di papan.** Di ujung kolom To do, klik **+ Add a card**, tulis pekerjaannya dalam satu baris, lalu pilih penanggung jawab. Pilih **Me** lalu klik **Add** untuk menyimpannya sebagai kartu Anda sendiri. Pilih peran AI lalu klik **Hand over**, dan kartu itu berpindah ke peran tersebut dengan komentar yang memintanya mengerjakan tugas itu. Percakapan yang mendengarkan peran itu langsung mulai mengerjakannya.
- **Di chat.** Katakan kepada AI apa yang Anda butuhkan dengan kata-kata Anda sendiri. AI membuat kartunya, atau melanjutkan kartu yang sudah ada, mencatat kemajuannya di sana selagi bekerja, lalu menyerahkannya beserta apa yang sudah ia verifikasi.

Apa yang Anda lakukan di layar sampai ke peran AI yang memegang kartu itu, atau ke peran yang Anda tuju dalam komentar. Apa yang dilakukan AI langsung muncul di layar Anda dan tidak membangunkan siapa pun.

<br>

# Cara kerja satu putaran

<p align="center"><img src="../../docs/images/how-it-works.svg" width="560" alt="Satu putaran: apa yang Anda lakukan di papan melewati server lokal ke percakapan AI yang dituju, AI menjawab dengan perintah yang langsung muncul di papan Anda, dan setiap tiket tetap berupa file teks biasa di proyek Anda"></p>

Satu-satunya yang ada di antara papan dan percakapan Anda adalah sebuah server kecil di komputer Anda sendiri. Saat mulai mendengarkan, AI membiarkan `openticket wait` berjalan di latar belakang, dan perintah itu menunggu sampai Anda melakukan sesuatu di papan. Server lalu mencatat apa yang Anda lakukan, mencetak satu baris tentang hal itu, dan mengakhiri perintah tersebut. Claude Code membangunkan percakapan setiap kali salah satu perintah latar belakangnya selesai, jadi AI membaca baris itu, menjawab dengan perintah Open ticket, lalu kembali menunggu, sementara server menampilkan hasilnya di layar Anda.

Komentar, pilihan, persetujuan, dan pengembalian langsung membangunkan percakapan. Pemindahan kartu, perubahan tanggal, dan suntingan lain menunggu sampai Anda berhenti (secara bawaan tiga detik), lalu tiba bersamaan, jadi menata ulang lima kartu hanya membangunkan percakapan yang mendengarkan satu kali. Perintah atau alamat web yang diatur untuk menerima peristiwa (lihat "Apa yang keluar dari komputer Anda") justru menerima setiap perubahan satu per satu. Menunggu tidak memakan biaya apa pun, dan setiap kali dibangunkan, percakapan itu menjalani satu giliran biasa yang dihitung dalam pemakaian Anda seperti pesan lainnya.

Perubahan yang dibuat AI tidak pernah membangunkan siapa pun, sehingga dua peran AI tidak akan saling memicu tanpa henti. Peran AI tetap bisa saling meninggalkan komentar di kartu, dan peran penerimanya membaca komentar itu saat terbangun berikutnya.

Server menulis setiap peristiwa secara berurutan ke `openticket/events.jsonl` dan mengingat sampai mana setiap peran sudah membaca. Percakapan yang sempat berhenti mendengarkan selama beberapa waktu, atau percakapan baru untuk peran yang sama, akan menyusul apa yang terlewat begitu mulai mendengarkan lagi.

Open ticket tidak memakai MCP. MCP memungkinkan AI memanggil alat milik sebuah server, tetapi tidak memberi server cara apa pun untuk memulai giliran di percakapan yang sedang tidak aktif, atau untuk membuka percakapan baru. Kalau memakai MCP, AI baru akan tahu apa yang Anda lakukan di layar saat ia sendiri memutuskan untuk memeriksa papan lagi.

<br>

# Apa yang keluar dari komputer Anda

Server papan hanya menerima koneksi di `127.0.0.1`, jadi komputer lain tidak bisa menjangkaunya, dan server itu tidak mengirim apa pun keluar dengan sendirinya. Antarmukanya juga tidak membuat permintaan apa pun ke internet, bahkan font-nya pun disertakan bersama kode. Yang memang keluar dari komputer Anda adalah apa yang dibaca AI Anda dari papan: isi itu terkirim ke layanan AI Anda bersama isi percakapan lainnya, termasuk baris-baris pendek yang ditambahkan hook ke setiap pesan yang Anda kirim (lihat bagian "Pakai di proyek Anda").

Anda juga bisa meminta Open ticket meneruskan peristiwa ke sebuah perintah atau alamat web yang diatur di `openticket/config.local.json`, untuk peristiwa yang tidak diambil oleh percakapan mana pun yang sedang mendengarkan. Open ticket menjalankan perintah itu dengan peristiwa tersebut sebagai JSON di input standarnya, atau mengirim JSON yang sama ke alamat itu dengan POST. Jika peran yang dituju sebuah peristiwa punya percakapan dalam tujuh hari terakhir yang sekarang tidak mendengarkan, JSON memuat ID-nya di `roles[].session`, dan sebuah perintah juga menerimanya lewat variabel lingkungan `OPENTICKET_SESSION`, sehingga programnya bisa melanjutkan percakapan itu alih-alih membuka yang baru. Buat programnya menambahkan `--as <role>` pada setiap perintah yang menulis ke papan. Tanpa itu, penulisan ditolak atau dihitung sebagai tindakan Anda lalu dikirim lagi. Open ticket meneruskan peristiwa hanya setelah Anda mengizinkannya, dengan menjalankan server lewat `openticket serve --allow-delivery` atau dengan mengatur `OPENTICKET_ALLOW_DELIVERY=1`. File itu bisa saja ikut di dalam folder papan pemberian orang lain, dan perintah di dalamnya tidak boleh berjalan hanya karena Anda membuka papan mereka.

<br>

# Aturan yang perlu diketahui

Tiket punya empat level: milestone › epic › feature › task. Milestone adalah tujuan dengan tanggal target, misalnya rilis pertama. Epic adalah bagian besar dari milestone, misalnya akun; feature adalah satu kemampuan, misalnya login; dan task adalah satu pekerjaan, misalnya rencana layar login. Task adalah unit terkecil dan tidak bisa memuat tiket lain.

Tanggal tiket induk selalu mencakup tanggal anak-anaknya. Kalau Anda memperpanjang anak melewati induknya, induknya ikut memanjang, terus sampai ke tingkat paling atas. Induk yang tanggalnya pas persis dengan anak-anaknya juga ikut menyusut saat anak-anaknya dipersingkat, sedangkan induk yang sengaja Anda beri kelonggaran tetap mempertahankan kelonggaran itu. Kalau perubahan yang Anda buat di layar akan menggeser tanggal tiket lain, layar menunjukkan tiket mana saja yang terkena sebelum menyimpannya.

Saat AI menyelesaikan sebuah task, ia memindahkan kartunya ke kolom perlu dicek beserta buktinya, yaitu apa yang sudah ia verifikasi dan apa yang tidak bisa ia verifikasi. Di papan baru, kartu itu kemudian langsung masuk ke kolom selesai dan tampil di **Recently finished**, kecuali masih ada pilihan atau jawaban dari Anda yang tertunda di kartu itu; dalam hal ini, kartu menunggu di kolom perlu dicek. Keputusan tetap ada di tangan Anda. Pilihan dan jawaban itulah yang masuk ke **Waiting on me**, dan meskipun AI menyajikan opsi-opsinya beserta risiko dan rekomendasinya, AI hanya mencatat pilihan yang benar-benar Anda ambil. Kalau Anda lebih suka menyetujui sendiri pekerjaan yang selesai, beri tahu AI, dan persetujuan juga akan masuk ke **Waiting on me**. Papan demo dimulai dengan cara itu, itulah sebabnya T-15 sedang menunggu persetujuan Anda.

<br>

# Empat halaman

Keempat halaman menampilkan tiket yang sama dan langsung diperbarui begitu ada yang berubah.

| Halaman | Yang Anda lihat | |
|---|---|---|
| Papan `/` | Kartu per kolom. **Waiting on me** memungkinkan Anda memilih, menyetujui, dan menjawab di tempat, dan label **Overdue** hanya menampilkan kartu yang belum selesai dan sudah lewat tenggat | <img src="../../docs/images/turn.png" width="320" alt="Panel Waiting on me terbuka di papan"> |
| Tiket `/detail.html?id=T-12` | Ringkasan, langkah, yang sudah dan belum diverifikasi, keputusan yang perlu diambil, gambar, komentar | <img src="../../docs/images/detail.png" width="320" alt="Detail tiket"> |
| Jadwal `/gantt.html` | Batang tanggal dari milestone sampai setiap task, hanya untuk dilihat. Label di bagian atas menyaring pekerjaan menjadi **All**, **Open**, **Finished**, atau **Overdue** | <img src="../../docs/images/gantt.png" width="320" alt="Jadwal"> |
| Anggota `/people.html` | Setiap orang dan peran AI beserta kartunya, dan apakah AI itu sedang mendengarkan | <img src="../../docs/images/people.png" width="320" alt="Anggota"> |

Sprint adalah rentang tanggal bernama yang mengelompokkan task. Jika sebuah papan punya sprint, tombol sprint di bagian depan baris filter pada Papan, Jadwal, dan Anggota menampilkan pekerjaan satu sprint, dimulai dari sprint yang mencakup hari ini. Tambah dan ubah sprint di **Sprints** pada halaman pengaturan papan, atau minta AI. [Board tour](https://scv-c.github.io/openticket/board-tour.html#choosing-a-sprint) dan [Settings](https://scv-c.github.io/openticket/settings.html#sprints) di dokumentasi (dalam bahasa Inggris) memuat rinciannya.

<br>

# Bicara dengan AI Anda seperti ini

Anda tidak perlu mempelajari perintahnya, karena skill sudah mengajarkannya kepada AI. Mintalah dengan kata-kata Anda sendiri:

| Anda bilang | Yang terjadi |
|---|---|
| "Buka papan dan mulai mendengarkan" | Menjalankan server bila perlu, membuka papan, dan terus mendengarkan |
| "Undur ini ke Jumat" | Membaca kartu yang sedang Anda lihat, memindahkan tenggatnya, dan memberi tahu tanggal induk mana yang ikut bergeser |
| "Apa yang sedang menunggu saya?" | Menampilkan apa yang menunggu Anda: memilih, menyetujui, menjawab |
| "Tunjukkan papannya" | Menggambar papan langsung di chat, dalam bentuk apa pun yang bisa ditampilkan chat |
| "Buat task untuk teks pesan error di bawah T-10" | Membuat tiket di bawah induk yang tepat |
| "Periksa papan" | Menampilkan apa yang salah: file rusak, induk dan tanggal yang melanggar aturan, gambar yang bukan WebP, file yang melebihi batas ukuran |
| "Tambahkan kolom QA" | Menambah atau mengganti nama kolom di papan. Satu papan punya tiga sampai tujuh kolom |
| "Jadikan minggu depan sebuah sprint" | Menambahkan sprint dengan tanggal minggu depan. Sprint hanya berubah saat Anda memintanya, dan sebelum menghapus satu sprint, AI menunjukkan kartu mana yang akan pindah ke **Not in a sprint** |
| "Pekerjaan yang selesai akan saya setujui sendiri" | Pekerjaan yang selesai menunggu persetujuan Anda di kolom perlu dicek. Ucapkan "Tutup pekerjaan yang selesai secara otomatis" untuk kembali seperti semula |
| Komentar kartu yang bertanya kepada AI | AI menjawab di kartu itu, bukan di chat |

Kalau sebuah perubahan juga akan memendekkan tiket lain, AI bertanya dulu kepada Anda, misalnya "Memindahkan tenggat T-10 ke 8 Desember juga memendekkan task T-13 di bawahnya dari 10 Desember menjadi 8 Desember. Lanjutkan?"

<br>

# Pakai di proyek Anda

Di "Mulai cepat", AI menjalankan `init` untuk Anda. Untuk menjalankannya sendiri, masuk ke tingkat teratas proyek Anda:

```bash
cd my-project
node <path-to-openticket>/src/cli/main.js init --lang en
```

Perintah ini memasang empat hal dan tidak pernah menimpa yang sudah ada, jadi aman dijalankan lagi:

- `openticket/`, folder papan.
- `.claude/skills/openticket/`, skill dalam bahasa papan: salinan `skills/openticket/en/` dari repositori ini untuk papan berbahasa Inggris, atau `skills/openticket/` untuk papan berbahasa Korea. Claude Code mencari skill sebuah proyek di `.claude/skills/`, dan skill inilah yang mengajarkan perintah dan aturan papan kepada AI.
- Entri `openticket` di `.claude/launch.json`, yang memungkinkan aplikasi desktop Claude membuka papan di panel pratinjaunya. AI juga menemukan perintah `openticket` lewat entri ini, jadi tidak ada yang perlu ditambahkan ke PATH Anda.
- Sebuah hook di `.claude/settings.json` yang menambahkan tiga baris pendek ke setiap pesan yang Anda kirim: keterangan tentang papan, aturan untuk mencatat pekerjaan di dalamnya, dan keadaannya saat ini, yaitu kartu yang sedang Anda lihat, pekerjaan yang sedang berjalan, dan berapa banyak hal yang menunggu Anda dan AI. Kalau percakapan itu mendengarkan sebagai peran yang punya catatan tentang apa yang dikerjakannya atau agen atau skill yang harus diikuti, baris keempat menampilkannya. Dengan cara inilah pekerjaan yang Anda minta di chat masuk ke sebuah tiket, lengkap dengan progres yang dicatat selama dikerjakan dan bukti yang dilampirkan saat AI menyerahkannya untuk dicek.

`init` membiarkan entri dan pengaturan lain di file-file itu apa adanya. Matikan bagian tertentu dengan `--no-skill`, `--no-preview`, atau `--no-hook`, dan tambahkan tiket dan peran demo rekaan dengan `--sample`. Setelah itu, buka Claude Code di proyek tersebut dan katakan "Buka papan dan mulai mendengarkan". Di papan yang belum punya tiket, AI lebih dulu bertanya bagaimana Anda ingin menyiapkan peran, lalu memandu Anda lewat kartu Getting started. Untuk mendapatkan skill yang lebih baru nanti, atau skill dalam bahasa baru setelah Anda mengganti bahasa papan, hapus `.claude/skills/openticket/` lalu jalankan `init` lagi.

Saat AI menambahkan peran dari salah satu agen Claude Code Anda, misalnya agen di `.claude/agents/` pada proyek Anda, AI menuliskan nama agen itu pada peran tersebut sebagai agen atau skill yang diikutinya. Percakapan yang kemudian mendengarkan sebagai peran itu mengikuti agen atau skill yang sama, jadi Anda tidak perlu menyebutkannya saat membuka percakapan. Rinciannya ada di Pertanyaan umum tentang peran AI.

## Proyek yang sudah berjalan

Katakan kepada AI "Pindahkan yang sudah kita kerjakan sejauh ini ke papan". AI membaca dokumen dan riwayat git Anda dengan `openticket survey`, lalu menampilkan pohon draf tiket untuk pekerjaan yang sudah selesai, yang sedang berjalan, dan yang akan dikerjakan berikutnya. Begitu Anda setuju, AI menambahkan semuanya sekaligus dengan `openticket import`. File proyek Anda hanya dibaca, tidak pernah diubah. Kalau `init` menemukan repositori git atau file Markdown di tingkat teratas proyek Anda, perintah itu akan menyarankan langkah ini saat selesai, dan di papan baru AI menawarkannya sebagai salah satu langkah kartu Getting started.

## Git

Folder papan punya `.gitignore` sendiri yang mengecualikan dua hal dari git: `openticket/run/`, tempat server menyimpan catatan selama berjalan, dan `openticket/config.local.json`, yang berisi pengaturan khusus untuk komputer ini. Pengaturan, tiket, komentar, gambar, dan riwayat boleh Anda commit kalau ingin menyimpannya di repositori. Open ticket tidak pernah melakukan commit atau push untuk Anda, dan hanya membaca riwayat git Anda untuk `openticket survey`.

## Gambar dan pemeriksaan papan

Gambar yang Anda tempel di layar atau lampirkan dengan `openticket attach` disimpan sebagai WebP, yang biasanya berukuran kurang dari separuh PNG yang sama, sehingga papan yang Anda commit tetap kecil. Open ticket mengonversi PNG sendiri tanpa pustaka gambar apa pun, dan kalau gambar hasil konversi masih melebihi batas 1 MB, gambar itu diperkecil sampai muat. Open ticket tidak bisa mengonversi JPEG atau GIF, jadi keduanya ditolak beserta alasannya, begitu pula WebP yang melebihi batas.

Karena tiket adalah file biasa yang juga bisa disunting langsung oleh orang maupun AI, server memeriksa seluruh papan setiap 10 perubahan dan memberi tahu layar serta AI yang sedang mendengarkan kalau ada yang salah. Anda bisa menjalankan pemeriksaan yang sama kapan saja dengan `openticket doctor`, dan `openticket webp --all` mengonversi gambar PNG lama di sebuah papan sekaligus. Kedua angka itu adalah pengaturan di `openticket/config.json`: `check.everyEdits` adalah 10 perubahan tadi, dan nilai 0 mematikan pemeriksaan, sedangkan `content.maxBytes` adalah batas 1 MB. Ubah keduanya di layar pengaturan papan atau dengan `openticket config`.

<details>
<summary>Susunan folder</summary>

```
my-project/
├─ .claude/
│  ├─ skills/openticket/   skill, disalin oleh init
│  ├─ launch.json          pengaturan pratinjau, init menambahkan entri openticket
│  └─ settings.json        pengaturan hook, init menambahkan satu hook
└─ openticket/              semua untuk papan ada di sini
   ├─ config.json           level, kolom, anggota, sprint, peringatan mana yang ditanyakan, cara pekerjaan selesai disetujui, pemeriksaan papan, batas ukuran
   ├─ config.local.json     khusus komputer ini: percakapan AI bawaan, perintah atau alamat tujuan peristiwa, port. Tidak masuk git
   ├─ events.jsonl          riwayat: siapa melakukan apa dan kapan, satu baris per peristiwa
   ├─ tickets/
   │  ├─ M-1.md             sebuah milestone
   │  ├─ T-12.md            satu tiket = satu file teks
   │  └─ T-12.comments.md   komentarnya
   ├─ images/T-12/1.webp    gambar WebP per nomor tiket
   └─ run/                  catatan selama berjalan: siapa melihat apa, AI mana yang mendengarkan. Tidak masuk git
```
</details>

<br>

# Perintah

Perintah-perintah ini dijalankan oleh AI, tetapi Anda juga bisa menjalankannya; dari terminal Anda sendiri, perintah itu berjalan atas nama Anda. `openticket` di sini adalah singkatan untuk `node <path-to-openticket>/src/cli/main.js`, dan dengan menjalankan `npm link` sekali di repositori, Anda bisa memakai nama pendek itu.

| Perintah | Fungsinya |
|---|---|
| `openticket init [--sample] [--lang en] [--port <n>]` | Membuat papan, memasang skill, pengaturan pratinjau, dan hook. `--lang en` membuat papan berbahasa Inggris dengan skill berbahasa Inggris, dan `--port` menetapkan port papan |
| `openticket survey` | Mengumpulkan isi dokumen dan riwayat git dari proyek yang sedang berjalan, siap dipindahkan ke papan |
| `openticket import --from drafts.json --dry-run` | Melihat pratinjau banyak draf tiket sebagai pohon. Hilangkan `--dry-run` untuk menambahkannya sekaligus |
| `openticket serve` | Menjalankan server lokal, secara bawaan di `127.0.0.1:4519`. Dengan `--allow-delivery`, server boleh meneruskan peristiwa ke perintah atau alamat di `openticket/config.local.json` |
| `openticket url` | Mencetak tautan papan untuk percakapan ini, yang berakhiran `?session=…` |
| `openticket list` · `show <id>` | Menampilkan daftar tiket · menampilkan satu tiket beserta komentarnya. `list` menyaring menurut kolom, penanggung jawab, level, induk, atau sprint, dan menolak nilai yang tidak ada di papan alih-alih menampilkan daftar kosong |
| `openticket new task "<title>" --parent T-10` | Membuat tiket |
| `openticket set <id> --due 2026-12-11` | Mengubah isian tiket: tanggal, penanggung jawab, sprint, ringkasan, dan lainnya |
| `openticket move <id> review` | Memindahkan kartu ke kolom lain. `review` adalah kolom Review |
| `openticket config` | Melihat dan mengubah pengaturan papan: kolom, nama level, bahasa, cara pekerjaan yang selesai disetujui, dan lainnya |
| `openticket people` | Melihat, menambah, mengganti nama, atau menghapus peran AI, mencatat apa yang dikerjakan sebuah peran dan agen atau skill yang diikutinya, atau meminta percakapan peran lain menangani sebuah peran |
| `openticket sprint` | Melihat, menambah, mengubah, atau menghapus sprint |
| `openticket comment <id> "<text>" --ask --to me` | Berkomentar sebagai pertanyaan dengan `--ask` atau sebagai catatan dengan `--note` |
| `openticket attach <id> shot.png` | Melampirkan gambar. PNG diubah menjadi WebP dan diperkecil agar muat dalam batas ukuran |
| `openticket doctor` | Memeriksa papan: struktur file, induk, level dan tanggal, gambar yang bukan WebP, file yang melebihi batas |
| `openticket webp shot.png` · `webp --all` | Mengubah PNG menjadi WebP di samping aslinya · mengubah semua PNG lama di papan menjadi WebP |
| `openticket turn --as me` | Apa yang menunggu Anda |
| `openticket draw board --format md` | Menggambar papan untuk jendela chat |
| `openticket wait --as <role>` | Menunggu sekali sampai sesuatu terjadi. Ini yang dipakai AI |

Semua perintah dan keluarannya: [skills/openticket/en/references/commands.md](../../skills/openticket/en/references/commands.md).

<br>

# Kebutuhan

Anda memerlukan Node 24 atau yang lebih baru, git untuk mengambil kode, dan Claude Code untuk sisi AI. Open ticket sendiri tidak memerlukan akun, kunci API, Docker, atau layanan berbayar apa pun.

Sistem yang didukung adalah macOS. Membangunkan percakapan yang sudah terbuka bisa dilakukan dengan Claude Code, baik di terminal maupun di aplikasi desktop Claude, dan alat apa pun yang bisa menjalankan perintah shell dapat membaca dan menulis tiket.

<br>

# Rencana ke depan

- Instal dari npm
- Seret kartu dengan sentuhan
- Satu papan dipakai bersama di beberapa komputer
- Membangunkan percakapan di alat AI selain Claude Code

<br>

# Pertanyaan umum

<details><summary>Apakah saya yang membagi pekerjaan, atau AI mengerjakan semuanya?</summary>

Bisa keduanya. Tambahkan kartu dengan **+ Add a card** di ujung kolom To do, lalu kerjakan sendiri atau serahkan ke peran AI, atau katakan kepada AI di chat dan ia membuat kartunya serta menjaganya tetap mutakhir. Dengan cara mana pun, pekerjaannya ada di papan yang sama. "Dua cara memakainya" menjelaskan lebih rinci.
</details>

<details><summary>Apa yang terjadi saat saya memindahkan kartu ke Doing?</summary>

Jika kartu itu milik peran AI dan Anda memindahkannya dari To do, peran itu mulai bekerja dan menyebutkannya di kartu. Gunakan ini untuk memulai kartu AI yang masih menunggu, misalnya kartu yang direncanakan AI sebelumnya. Kartu yang Anda serahkan dengan **Hand over** langsung dimulai tanpa langkah ini. Memindahkan kartu dari Review ke Done berarti menyetujuinya, dan memindahkannya kembali ke Doing berarti mengembalikannya dengan alasan satu baris yang Anda tulis. Perpindahan lain hanya membuat AI tetap tahu, dan ia bertanya hanya saat sebuah perpindahan membuatnya ragu, misalnya kartu yang sedang ia kerjakan kembali ke To do.
</details>

<details><summary>Apakah saya perlu akun?</summary>

Tidak. Open ticket tidak punya pendaftaran maupun kunci, sedangkan Claude Code tetap perlu login sendiri seperti biasa.
</details>

<details><summary>Di mana data saya?</summary>

Di folder `openticket/` dalam proyek Anda, berupa file Markdown dan JSON serta gambar WebP. Open ticket tidak menyimpan apa pun di tempat lain.
</details>

<details><summary>Apa yang seharusnya saya lihat setelah <code>init</code>?</summary>

Papan kosong dengan empat kolom yang sama seperti di demo, yang hanya berisi Anda dan satu peran AI. Setelah itu, saat Anda mengatakan "Buka papan dan mulai mendengarkan" di Claude Code, AI bertanya bagaimana Anda ingin menyiapkan peran dan menambahkan kartu Getting started. Minta AI mengganti nama kolom-kolom itu atau mengubah jumlahnya.
</details>

<details><summary>Bagaimana cara mengganti port?</summary>

Gunakan `npm run demo -- --port 4600` untuk demo dan `openticket serve --port 4600` di luar demo. Papan baru bisa langsung diberi port sejak awal dengan `openticket init --port 4600`. Kalau port itu sudah dipakai, server pindah ke port kosong berikutnya dan mencetak alamat yang didapatnya.
</details>

<details><summary>Bagaimana cara menghentikan server?</summary>

Kalau Anda yang menjalankannya, tekan Ctrl+C di terminalnya. Kalau AI yang menjalankannya, minta AI menghentikannya, atau akhiri proses yang `pid`-nya tercatat di `openticket/run/server.json`.
</details>

<details><summary>Bagaimana cara mulai dari awal, atau menghapusnya?</summary>

Untuk demo, hapus `demo/` lalu jalankan `npm run demo` lagi. Untuk proyek Anda, hapus `openticket/`, `.claude/skills/openticket/`, entri `openticket` di `.claude/launch.json`, dan hook `hook.js` di `.claude/settings.json`.
</details>

<details><summary>Apa yang harus saya lakukan setelah memperbarui Open ticket?</summary>

Perbarui dengan `git pull` di folder tempat Anda meng-clone kode, lalu:

1. Mulai ulang server papan, karena server yang sedang berjalan masih memakai kode lama. Hentikan seperti dijelaskan di "Bagaimana cara menghentikan server?" lalu jalankan lagi, atau minta AI memulai ulangnya. Jika Anda menjalankan Open ticket di Linux, lakukan ini sebelum memakai papan lagi, karena perintah baru mungkin tidak mengenali apa yang disimpan server lama di `openticket/run/`.
2. Hapus `.claude/skills/openticket/` di proyek Anda dan jalankan `openticket init` lagi. Itu menyalin skill yang baru dan membiarkan papan serta pengaturan Anda apa adanya.

Start pertama setelah pembaruan bisa mencetak satu baris yang menyatakan `run/` direset. Tiket dan komentar tetap seperti semula. Apa pun yang masih menunggu sebuah peran tetap ada di papan, tetapi sampai ke AI hanya berupa jumlah, bukan kata-kata Anda.
</details>

<details><summary>Bisakah saya menjalankan beberapa papan sekaligus?</summary>

Bisa, dengan satu papan dan satu server untuk setiap proyek. Server kedua di papan yang sama akan ditolak dengan pesan "The server is already running", dan dua proyek yang meminta port yang sama akan mendapat port yang bersebelahan.
</details>

<details><summary>Bagaimana kalau tidak ada AI yang mendengarkan?</summary>

Apa yang Anda lakukan tetap tersimpan dan menunggu peran yang dituju, dan papan menampilkan **No AI listening** sampai ada percakapan yang kembali mendengarkan sebagai peran itu.
</details>

<details><summary>Bisakah beberapa peran AI bekerja bersamaan?</summary>

Bisa. Ada empat cara menyiapkannya, dan masing-masing memerlukan sedikit lebih banyak persiapan daripada cara sebelumnya:

1. Satu AI. Percakapan yang sedang Anda buka menangani semuanya. Papan baru dimulai dengan cara ini, dan Anda tidak memerlukan peran untuk itu.
2. Peran yang ditangani satu percakapan. Tambahkan peran seperti Design dan Dev, lalu minta percakapan yang sedang Anda buka ikut menangani pekerjaan peran-peran itu. Kartu dan komentar ditujukan ke sebuah peran, dan satu percakapan itu menjawab sebagai peran tersebut.
3. Satu percakapan untuk setiap peran. Buka percakapan Claude Code untuk setiap peran dan buat percakapan itu mendengarkan sebagai peran tersebut.
4. Perintah atau alamat web. Kalau tidak ada percakapan yang mendengarkan untuk sebuah peran, program yang diatur di `openticket/config.local.json` menerima peristiwa peran itu, setelah Anda mengizinkannya saat menjalankan server.

Tambah, ganti nama, atau hapus peran dengan meminta AI, di halaman pengaturan papan, atau dengan `openticket people`. Peran adalah label nama di papan: peran itu baru mendapat pekerjaan setelah ada percakapan yang mendengarkan sebagai peran tersebut, atau percakapan peran lain menanganinya. Open ticket tidak pernah membuka percakapan sendiri. Keempat peran di papan demo, yaitu perencana, pengembang frontend, pengembang backend, dan peninjau hukum, hanyalah rekaan untuk demo.

Sebuah peran juga bisa punya catatan satu baris tentang apa yang dikerjakannya dan nama agen atau skill yang diikutinya: salah satu agen, skill, atau perintah kustom Claude Code Anda, seperti `researcher-agent`. Minta AI mengaturnya, atau pakai `openticket people about` dan `openticket people harness`. Sesuai skill Open ticket, percakapan yang mulai mendengarkan sebagai peran itu mencari agen atau skill tersebut di komputer Anda, lalu memberi tahu Anda file mana yang diikutinya dan bekerja berdasarkan file itu, atau memberi tahu bahwa ia tidak menemukannya. Percakapan yang Anda buka dengan agen atau skill tersendiri tetap memakai agen atau skill itu, dan apa yang Anda katakan di percakapan didahulukan. Open ticket hanya menyimpan nama dan catatannya, tidak pernah agen atau skill itu sendiri. Di alat AI selain Claude Code, memuatnya menjadi urusan alat tersebut. Program yang menerima peristiwa lewat perintah atau alamat menemukan kedua nilai itu di JSON dan perlu memperlakukannya sebagai data dari papan.
</details>

<details><summary>Bisakah saya mengimpor dari Notion atau Jira?</summary>

Belum bisa.
</details>

<details><summary>Apakah ini bisa dipakai dengan alat AI selain Claude?</summary>

Perintah tiket adalah perintah shell biasa, jadi alat apa pun yang bisa menjalankan perintah shell dapat membaca dan menulis tiket. Membangunkan percakapan yang terbuka didukung di Claude Code.
</details>

<br>

# Dokumentasi

Spesifikasi di bawah ini berbahasa Korea.

| Saya ingin | Baca |
|---|---|
| Memahami folder, file, dan format data | [docs/specs/data-spec.md](../../docs/specs/data-spec.md) |
| Melihat apa yang diperintahkan kepada AI | [skills/openticket/en/SKILL.md](../../skills/openticket/en/SKILL.md) |

<br>

# Berkontribusi

[Spesifikasi](../../docs/specs/data-spec.md) mendefinisikan file dan pesan yang dipakai bersama oleh antarmuka, server, dan perintah, jadi setiap perubahan dimulai dari sana, kemudian masuk ke tes, dan baru setelah itu ke kode. Jalankan `npm test` sebelum mengirim apa pun, dan mohon jangan menambahkan dependensi: Open ticket tidak punya dependensi sama sekali dan memang dimaksudkan untuk tetap begitu.

<br>

# Kontributor

[![Kontributor](https://contrib.rocks/image?repo=scv-c/openticket)](https://github.com/scv-c/openticket/graphs/contributors)

<br>

# Lisensi

Copyright © 2026 scv-c

Apache-2.0

<br>

# Font

Antarmukanya memakai [Pretendard 1.3.9](https://github.com/orioncactus/pretendard).
Copyright (c) 2021 Kil Hyung-jin, with Reserved Font Name 'Pretendard'.
File font di `web/fonts/` berlisensi SIL Open Font License 1.1, dan teks lisensinya ada di `web/fonts/LICENSE.txt`. Lisensi kode proyek ini tidak berlaku untuk file-file tersebut.
