<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/design/icon/mark/lockup-horizontal-dark.svg">
    <img src="../../docs/design/icon/mark/lockup-horizontal.svg" alt="Open ticket" height="40">
  </picture>
</p>

[English](../../README.md) · [简体中文](README_zh-Hans.md) · [繁體中文](README_zh-Hant.md) · [Español](README_es.md) · [Français](README_fr.md) · **Bahasa Indonesia** · [日本語](README_ja.md) · [한국어](README_ko.md) · [Русский](README_ru.md) · [Tiếng Việt](README_vi.md) <!-- synced with README.md blob ff96eea59813ae06f8ea35e035d191b8c7a94b0b -->

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](../../LICENSE) [![Node 24 or newer](https://img.shields.io/badge/node-%3E%3D24-339933)](../../package.json) [![Tests](https://github.com/scv-c/openticket/actions/workflows/test.yml/badge.svg)](https://github.com/scv-c/openticket/actions/workflows/test.yml)

> Open ticket, Manage projects with AI!

Open ticket adalah papan tugas yang Anda pantau bersama AI, di panel pratinjau aplikasi desktop Claude atau di browser. Apa yang Anda lakukan di papan, seperti menulis komentar, memindahkan kartu, atau mengubah tenggat, sampai ke percakapan AI yang **sudah Anda buka** dalam waktu kurang dari satu detik, selama percakapan itu sedang mendengarkan. AI bekerja di papan dengan memanggil perintah yang dijelaskan file skill-nya, dan hasilnya langsung muncul di layar Anda. Setiap tiket adalah file teks biasa di dalam proyek Anda sendiri.

<p align="center"><img src="../../docs/images/how-it-works.svg" width="560" alt="Satu putaran: apa yang Anda lakukan di papan melewati server lokal ke percakapan AI yang dituju, AI menjawab dengan perintah yang langsung muncul di papan Anda, dan setiap tiket tetap berupa file teks biasa di proyek Anda"></p>

**Tiket dan riwayat Anda adalah file teks biasa di komputer Anda sendiri.** Tanpa akun, tanpa cloud, tanpa pelacakan, dan Open ticket cukup berjalan dengan Node tanpa paket yang perlu diinstal. Servernya hanya menerima koneksi di `127.0.0.1` dan tidak mengirim apa pun keluar dengan sendirinya. Server hanya meneruskan peristiwa di papan ke perintah atau alamat yang diatur di `openticket/config.local.json` jika Anda menjalankannya dengan `openticket serve --allow-delivery` atau mengatur `OPENTICKET_ALLOW_DELIVERY=1`, jadi perintah di dalam folder papan pemberian orang lain tidak akan pernah berjalan sendiri. Antarmukanya juga tidak pernah mengakses internet, dan font-nya sudah disertakan bersama kode. Saat AI Anda membaca papan, isi yang dibacanya ikut terkirim ke layanan AI yang Anda pakai, sama seperti isi percakapan lainnya.

![Papan: empat kolom kartu. Kartu yang sedang Anda lihat berbingkai biru, kartu yang sedang dilihat AI pengembang server berbingkai hijau](../../docs/images/board.png)

## Mulai cepat

Anda memerlukan Node 24 atau yang lebih baru.

```bash
git clone https://github.com/scv-c/openticket
cd openticket
npm run demo
```

**Biarkan terminal ini tetap berjalan.** Terminal ini menjalankan server papan, dan Ctrl+C akan menghentikannya. Buka <http://127.0.0.1:4519>. **Berhasil** jika Anda melihat enam kartu dalam empat kolom: "할 일", "진행 중", "확인 필요", dan "끝남", yang berarti perlu dikerjakan, sedang dikerjakan, perlu dicek, dan selesai.

### Hubungkan AI Anda

1. Buka terminal **kedua** dan jalankan Claude Code di folder demo yang dibuat oleh `npm run demo`: `cd openticket/demo`, lalu `claude`. Di aplikasi desktop Claude, buka saja folder `demo`.
2. Tempelkan baris ini. Mendengarkan berarti AI menjalankan sebuah perintah di latar belakang yang menunggu apa pun yang terjadi di papan.

   ```
   Buka papan dan mulai mendengarkan sebagai perencana
   ```

3. AI mengikuti file skill yang sudah diletakkan demo di folder itu. Karena server sudah berjalan, AI tersambung ke server itu alih-alih menjalankan yang baru, mulai mendengarkan, lalu memberi Anda tautan yang berakhiran `?session=…`. Sesi adalah satu percakapan AI yang sedang terbuka, dan tautan ini mengikat layar Anda ke percakapan itu.
   - Di aplikasi desktop Claude, panel pratinjau membuka tautan itu untuk Anda.
   - Jika memakai terminal, tempelkan tautan itu ke bilah alamat browser. Kalau tautannya hilang, minta AI menjalankan `openticket url` lagi.
4. Di kartu T-12 "로그인 화면 기획", klik pin komentar, pilih opsi "기획자에게 묻기" yang bertanya kepada perencana, lalu kirim `Tolong buat teks tombolnya lebih pendek`. Kurang dari satu detik kemudian, percakapan itu terbangun, lalu menjawab di kartu tersebut.

**Berhasil** jika di kanan atas papan tertulis "AI가 듣는 중", yang berarti ada AI yang sedang mendengarkan, dan jawabannya muncul di bawah komentar Anda.

Buntu? Buka Claude Code atau agen coding lain di folder teratas `openticket` hasil clone, lalu tempelkan:

```
Baca docs/readme/README_id.md dan skills/openticket/SKILL.md, jalankan demo Open ticket, sambungkan dirimu dengan skill-nya, lalu beri tahu saya apa yang harus saya klik.
```

Versi asli skill ada di `skills/openticket/`. `init` dan demo menyalinnya ke `.claude/skills/openticket/` di setiap proyek, tempat Claude Code mencari skill.

## Cara kerja satu putaran

```
Anda bertindak di layar → server mencatatnya → percakapan AI yang Anda buka terbangun → AI menjawab dengan perintah → Anda melihatnya di layar
```

- Saat mulai mendengarkan, AI membiarkan `openticket wait` berjalan di latar belakang. Saat Anda melakukan sesuatu, server mengakhiri perintah itu dengan satu baris yang menjelaskan apa yang terjadi, dan Claude Code membangunkan percakapan karena perintah latar belakangnya selesai.
- Tidak ada apa pun di antara papan dan percakapan Anda, tanpa cloud dan tanpa konektor MCP. Open ticket sengaja tidak memakai MCP: yang terpenting adalah agar tindakan Anda di layar sampai ke AI, dan MCP tidak memberi server cara untuk membangunkan percakapan yang terbuka atau memulai percakapan baru. Server Open ticket menyimpan setiap kejadian secara berurutan, jadi AI yang sempat berhenti mendengarkan akan membaca apa yang terlewat begitu ia mendengarkan lagi.
- Perubahan yang dibuat AI sendiri tidak membangunkan siapa pun, sehingga para AI tidak bisa saling memicu dalam putaran tanpa akhir.

## Mengapa kami membuatnya

- **Langsung diteruskan ke percakapan yang sudah Anda buka**, tanpa memulai agen baru untuk setiap kartu.
- **Lebih dari sekadar memindahkan kartu.** Komentar, perubahan tanggal, pilihan, dan persetujuan semuanya sampai ke percakapan.
- **Anda menunjuk, ia paham "ini".** Anda dan AI sama-sama melihat kartu mana yang sedang dilihat pihak lain, jadi "undur ini ke Jumat" langsung jalan.
- **"Giliran saya" memberi tahu apa yang harus dilakukan.** Label "내 차례" di bagian atas layar membuka apa yang menunggu Anda: pilihan dan pertanyaan yang perlu dijawab, ditambah persetujuan jika Anda memeriksa sendiri pekerjaan yang selesai.
- **Tiket adalah file.** Markdown di `openticket/tickets/` dan gambar WebP di `openticket/images/` tetap bisa dibaca tanpa aplikasinya.
- **Tangkapan layar ringan, tanpa instal apa pun.** Open ticket sendiri mengubah gambar PNG yang ditempel atau dilampirkan menjadi WebP, biasanya kurang dari separuh ukurannya, dan memperkecil yang akan melebihi 1 MB. Gambar WebP yang masih dalam batas disimpan apa adanya, sedangkan format lain seperti JPEG ditolak beserta alasannya.
- **Kecil dan cepat.** Tanpa dependensi, dan tindakan di layar sampai ke percakapan yang terbuka dalam waktu kurang dari satu detik.

## Empat halaman

| Halaman | Yang Anda lihat | |
|---|---|---|
| Papan `/` | Kartu per kolom. "Giliran saya" memungkinkan Anda memilih, menyetujui, dan menjawab di tempat | <img src="../../docs/images/turn.png" width="320" alt="Panel Giliran saya terbuka di papan"> |
| Tiket `/detail.html?id=T-12` | Ringkasan, langkah, yang sudah dan belum dicek, keputusan yang perlu diambil, gambar, komentar | <img src="../../docs/images/detail.png" width="320" alt="Detail tiket"> |
| Jadwal `/gantt.html` | Batang tanggal dari milestone sampai setiap task, hanya untuk dilihat | <img src="../../docs/images/gantt.png" width="320" alt="Jadwal"> |
| Anggota `/people.html` | Setiap orang dan peran AI beserta kartunya, dan apakah AI itu sedang mendengarkan | <img src="../../docs/images/people.png" width="320" alt="Anggota"> |

## Bicara dengan AI Anda seperti ini

| Anda bilang | Yang terjadi |
|---|---|
| "Buka papan dan mulai mendengarkan" | Menjalankan server bila perlu, membuka papan, dan terus mendengarkan |
| "Undur ini ke Jumat" | Membaca kartu yang sedang Anda lihat, memindahkan tenggatnya, dan memberi tahu tanggal induk mana yang ikut bergeser |
| "Apa giliran saya?" | Menampilkan apa yang menunggu Anda: memilih, menyetujui, menjawab |
| "Tunjukkan papannya" | Menggambar papan langsung di chat, dalam bentuk apa pun yang bisa ditampilkan chat |
| "Buat task untuk teks pesan error di bawah T-10" | Membuat tiket di bawah induk yang tepat |
| "Periksa papan" | Menampilkan apa yang salah: file rusak, induk dan tanggal yang melanggar aturan, gambar yang bukan WebP, file yang melebihi batas ukuran |
| "Tambahkan kolom QA" | Menambah atau mengganti nama kolom di papan. Satu papan punya tiga sampai tujuh kolom |
| "Pekerjaan yang selesai akan saya setujui sendiri" | Pekerjaan yang selesai menunggu persetujuan Anda di kolom "perlu dicek". Ucapkan "Tutup pekerjaan yang selesai secara otomatis" untuk kembali seperti semula |
| Komentar kartu yang bertanya kepada AI | AI menjawab di kartu itu, bukan di chat |

Kalau sebuah perubahan juga akan memendekkan tiket lain, AI bertanya dulu, misalnya "Memindahkan tenggat T-10 ke 8 Desember juga memendekkan task T-13 di bawahnya dari 10 Desember ke 8 Desember. Lanjutkan?"

## Pakai di proyek Anda

```bash
cd my-project
node <path-to-openticket>/src/cli/main.js init
```

`init` memasang empat hal dan tidak pernah menimpa yang sudah ada, jadi aman dijalankan lagi:

- `openticket/`, folder papan
- `.claude/skills/openticket/`, file skill yang diikuti AI
- satu entri `openticket` di `.claude/launch.json`, agar aplikasi desktop Claude bisa membuka papan di panel pratinjaunya. Entri lain tetap seperti semula
- satu hook di `.claude/settings.json`. Setiap kali Anda berbicara, AI juga menerima aturan papan dan keadaannya saat ini, sehingga pekerjaan yang Anda minta tercatat di sebuah tiket beserta progresnya dan, di akhir, bukti untuk diperiksa. Pengaturan lain tetap seperti semula

Matikan sebagian dengan `--no-skill`, `--no-preview`, atau `--no-hook`, dan tambahkan tiket demo dengan `--sample`.

**Proyek Anda sudah berjalan jauh?** Katakan kepada AI "Pindahkan yang sudah kita kerjakan sejauh ini ke papan". AI membaca dokumen dan riwayat git Anda dengan `openticket survey`, menampilkan pohon draf untuk pekerjaan yang sudah selesai, yang sedang berjalan, dan yang berikutnya, lalu setelah Anda setuju, menambahkan semuanya sekaligus dengan `openticket import`. File proyek Anda hanya dibaca, tidak pernah diubah. Setelah itu, buka Claude Code di proyek tersebut dan katakan "Buka papan dan mulai mendengarkan". Untuk mendapatkan skill yang lebih baru nanti, hapus `.claude/skills/openticket/` lalu jalankan `init` lagi.

**Git:** `openticket/run/` dan `openticket/config.local.json` tidak masuk ke git, karena `.gitignore` milik folder papan itu sendiri sudah mengecualikannya. Commit pengaturan, tiket, komentar, gambar, dan riwayat kalau Anda mau. Open ticket tidak pernah melakukan commit atau push untuk Anda; ia hanya membaca riwayat git untuk `openticket survey`.

**Gambar dan pemeriksaan papan:** Gambar yang ditempel di layar atau dilampirkan dengan `openticket attach` disimpan sebagai WebP. Open ticket mengonversi file PNG sendiri dan memperkecil yang melebihi batas 1 MB agar muat, sedangkan JPEG, GIF, atau WebP yang melebihi batas ditolak beserta alasannya. Setiap 10 perubahan, server memeriksa papan dan memberi tahu antarmuka serta AI yang sedang mendengarkan jika ada yang salah. `openticket doctor` menjalankan pemeriksaan yang sama kapan pun Anda mau, dan `openticket webp --all` mengubah gambar PNG lama di sebuah papan menjadi WebP sekaligus. Angka 10 perubahan dan batas 1 MB itu ada di `openticket/config.json`: `check.everyEdits`, yang mematikan pemeriksaan jika diisi 0, dan `content.maxBytes`.

<details>
<summary>Susunan folder</summary>

```
my-project/
├─ .claude/
│  ├─ skills/openticket/   skill, disalin oleh init
│  ├─ launch.json          pengaturan pratinjau, init menambahkan entri openticket
│  └─ settings.json        pengaturan hook, init menambahkan satu hook
└─ openticket/              semua untuk papan ada di sini
   ├─ config.json           level, kolom, anggota, peringatan mana yang ditanyakan, cara pekerjaan selesai disetujui, pemeriksaan papan, batas ukuran
   ├─ config.local.json     khusus komputer ini: percakapan AI bawaan, perintah atau alamat tujuan peristiwa, port. Tidak masuk git
   ├─ events.jsonl          riwayat: siapa melakukan apa dan kapan, satu baris per kejadian
   ├─ tickets/
   │  ├─ M-1.md             sebuah milestone
   │  ├─ T-12.md            satu tiket = satu file teks
   │  └─ T-12.comments.md   komentarnya
   ├─ images/T-12/1.webp    gambar WebP per nomor tiket
   └─ run/                  catatan selama berjalan: siapa melihat apa, AI mana yang mendengarkan. Tidak masuk git
```
</details>

## Tiga aturan yang perlu diketahui

- **Level** berurutan milestone › epic › feature › task: tujuan dengan tanggal target seperti rilis pertama, potongan besar seperti fitur akun, satu fitur seperti login, dan satu pekerjaan seperti rencana layar login. Task tidak bisa memuat tiket lain.
- **Tanggal.** Tanggal induk selalu mencakup anak-anaknya. Kalau anak diperpanjang, induknya ikut diperpanjang. Kalau suntingan Anda akan mengubah tanggal tiket lain, layar memberi peringatan lebih dulu.
- **Manusia yang memutuskan, pekerjaan selesai ditutup sendiri.** Saat AI menyerahkan pekerjaan beserta buktinya, kartu langsung masuk ke kolom "selesai" dan Anda diberi tahu bahwa pekerjaan itu baru saja selesai. Yang masuk ke "Giliran saya" adalah memilih di antara opsi dan menjawab pertanyaan, dan pekerjaan yang masih menunggu salah satunya tetap di kolom "perlu dicek". AI menyajikan opsi beserta risiko dan rekomendasinya, dan hanya mencatat pilihan yang Anda sampaikan secara langsung. Kalau Anda lebih suka menyetujui setiap pekerjaan yang selesai, beri tahu AI, dan persetujuan juga akan masuk ke "Giliran saya". Papan demo sudah diatur begitu sejak awal, jadi T-15 menunggu persetujuan Anda di sana.

## Perintah

`openticket` dijalankan sebagai `node <path-to-openticket>/src/cli/main.js`. Jalankan `npm link` sekali di repositori agar bisa dipanggil dengan nama pendeknya.

| Perintah | Fungsinya |
|---|---|
| `openticket init [--sample]` | Membuat papan, memasang skill, pengaturan pratinjau, dan hook |
| `openticket survey` | Mengumpulkan isi dokumen dan riwayat git proyek yang sedang berjalan, siap dipindahkan ke papan |
| `openticket import --from drafts.json --dry-run` | Melihat pratinjau banyak draf tiket sebagai pohon. Hilangkan `--dry-run` untuk menambahkannya sekaligus |
| `openticket serve` | Menjalankan server lokal, secara bawaan di `127.0.0.1:4519`. Dengan `--allow-delivery`, server meneruskan peristiwa ke perintah atau alamat di `openticket/config.local.json` |
| `openticket list` · `show <id>` | Menampilkan daftar tiket · menampilkan satu tiket beserta komentarnya |
| `openticket new task "<title>" --parent T-10` | Membuat tiket |
| `openticket set <id> --due 2026-12-11` | Mengubah isian: tanggal, penanggung jawab, ringkasan, dan lainnya |
| `openticket move <id> review` | Memindahkan kartu ke kolom lain |
| `openticket config` | Melihat dan mengubah kolom papan serta cara pekerjaan selesai disetujui |
| `openticket people` | Melihat, menambah, mengganti nama, atau menghapus peran AI, atau menyerahkan pesan sebuah peran ke percakapan peran lain |
| `openticket comment <id> "<text>" --ask --to me` | Berkomentar sebagai pertanyaan dengan `--ask` atau sebagai catatan dengan `--note` |
| `openticket attach <id> shot.png` | Melampirkan gambar. PNG diubah menjadi WebP dan diperkecil agar muat dalam batas ukuran |
| `openticket doctor` | Memeriksa papan: bentuk file, induk, level dan tanggal, gambar yang bukan WebP, file yang melebihi batas |
| `openticket webp shot.png` · `webp --all` | Mengubah PNG menjadi WebP di samping aslinya · mengubah semua PNG lama di papan menjadi WebP |
| `openticket turn --as me` | Apa yang menunggu Anda |
| `openticket draw board --format md` | Menggambar papan untuk jendela chat |
| `openticket wait --as <role>` | Menunggu sekali sampai sesuatu terjadi. Ini yang dipakai AI |

Semua perintah dan keluarannya: [skills/openticket/references/commands.md](../../skills/openticket/references/commands.md).

## Kebutuhan

Node 24 atau yang lebih baru, git untuk mengambil kode, dan Claude Code untuk sisi AI. Open ticket sendiri tidak memerlukan akun, kunci API, Docker, atau layanan berbayar.

## Lingkungan yang didukung

- macOS dengan Node 24 atau yang lebih baru
- Membangunkan percakapan yang terbuka: Claude Code, di terminal atau di aplikasi desktop Claude
- Membaca dan menulis tiket: alat apa pun yang bisa menjalankan perintah shell

## Rencana ke depan

- Instal dari npm
- Seret kartu dengan sentuhan
- Satu papan dipakai bersama di beberapa komputer
- Antarmuka berbahasa Inggris
- Membangunkan percakapan di alat AI selain Claude Code

## Pertanyaan umum

<details><summary>Apakah saya perlu akun?</summary>

Tidak. Open ticket tidak punya pendaftaran dan tidak memakai kunci. Claude Code tetap perlu login sendiri seperti biasa.
</details>

<details><summary>Di mana data saya?</summary>

Di folder `openticket/` di proyek Anda: file Markdown dan JSON, ditambah gambar WebP. Open ticket tidak menyimpan apa pun di tempat lain, dan isi papan yang dibaca AI Anda ikut terkirim ke layanan AI yang Anda pakai bersama percakapan itu.
</details>

<details><summary>Apa yang seharusnya saya lihat setelah <code>init</code>?</summary>

Papan kosong dengan empat kolom: "할 일", "진행 중", "확인 필요", dan "끝남", yang berarti perlu dikerjakan, sedang dikerjakan, perlu dicek, dan selesai. Minta AI mengganti nama kolom atau mengubah jumlahnya. Buat tiket pertama dengan mengatakan "buat tiket" kepada AI, atau dengan `openticket new task "<title>"`.
</details>

<details><summary>Bagaimana cara mengganti port?</summary>

`npm run demo -- --port 4600` untuk demo, `openticket serve --port 4600` untuk lainnya. Kalau port itu sudah dipakai, server pindah ke port kosong berikutnya dan menampilkan alamat yang didapatnya.
</details>

<details><summary>Bagaimana cara menghentikan server?</summary>

Kalau Anda yang menjalankannya, tekan Ctrl+C di terminalnya. Kalau AI yang menjalankannya, minta AI menghentikannya, atau akhiri proses yang `pid`-nya tercatat di `openticket/run/server.json`.
</details>

<details><summary>Bagaimana cara mulai dari awal, atau menghapusnya?</summary>

Demo: hapus `demo/` lalu jalankan `npm run demo` lagi. Proyek Anda: hapus `openticket/`, `.claude/skills/openticket/`, entri `openticket` di `.claude/launch.json`, dan hook `hook.js` di `.claude/settings.json`.
</details>

<details><summary>Bisakah saya menjalankan beberapa papan sekaligus?</summary>

Bisa, satu papan dan satu server per proyek. Server kedua di papan yang sama akan ditolak dengan pesan "서버가 이미 떠 있음", yang berarti server sudah berjalan. Dua proyek yang meminta port yang sama akan mendapat port yang bersebelahan.
</details>

<details><summary>Bagaimana kalau tidak ada AI yang mendengarkan?</summary>

Tindakan Anda tetap tersimpan, dan papan menampilkan "듣는 AI 없음", yang berarti tidak ada AI yang mendengarkan. Tindakan itu menunggu peran yang dituju, dan percakapan yang mulai mendengarkan sebagai peran itu, meskipun percakapan baru, langsung menerimanya.
</details>

<details><summary>Bisakah beberapa peran AI bekerja bersamaan?</summary>

Bisa. Papan baru dimulai dengan Anda dan satu peran AI. Tambahkan peran lain dengan `openticket people add`, dan jika sebuah peran tidak perlu punya percakapan sendiri, serahkan pesannya ke percakapan peran lain dengan `openticket people host`. Setiap percakapan mendengarkan sebagai satu peran dan menerima apa yang ditujukan ke peran itu. Papan demo sudah berisi empat peran: perencana, pengembang web, pengembang server, dan peninjau hukum.
</details>

<details><summary>Bisakah saya mengimpor dari Notion atau Jira?</summary>

Belum bisa.
</details>

<details><summary>Apakah ini bisa dipakai dengan alat AI selain Claude?</summary>

Perintah tiket adalah perintah shell biasa, jadi alat apa pun yang bisa menjalankan perintah shell dapat membaca dan menulis tiket. Membangunkan percakapan yang terbuka didukung di Claude Code.
</details>

## Dokumentasi

Dokumen di bawah ini berbahasa Korea.

| Saya ingin | Baca |
|---|---|
| Memahami folder, file, dan format data | [docs/specs/data-spec.md](../../docs/specs/data-spec.md) |
| Melihat apa yang diperintahkan kepada AI | [skills/openticket/SKILL.md](../../skills/openticket/SKILL.md) |

## Berkontribusi

Ubah [spesifikasi](../../docs/specs/data-spec.md) lebih dulu, lalu tes, lalu kodenya. Jalankan `npm test` sebelum mengirim apa pun, dan mohon jangan menambahkan dependensi.

## Kontributor

[![Kontributor](https://contrib.rocks/image?repo=scv-c/openticket)](https://github.com/scv-c/openticket/graphs/contributors)

## Lisensi

Copyright © 2026 scv-c

Apache-2.0

## Font

Antarmukanya memakai [Pretendard 1.3.9](https://github.com/orioncactus/pretendard).
Copyright (c) 2021 Kil Hyung-jin, with Reserved Font Name 'Pretendard'.
File font di `web/fonts/` berlisensi SIL Open Font License 1.1, dan teks lisensinya ada di `web/fonts/LICENSE.txt`. Lisensi kode proyek ini tidak berlaku untuk file-file tersebut.
