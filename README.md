# TRY TO GUESS — Multiplayer Deduction Card Game

Game kartu deduksi multiplayer real-time berbasis web (React + TypeScript + Vite + PeerJS WebRTC P2P) yang dapat langsung dimainkan secara online melalui **GitHub Pages** tanpa server backend terpisah.

**Live Play (GitHub Pages):** https://ikanberapi12.github.io/try-to-guess/

## Fitur Utama

- **Serverless Multiplayer Real-Time (2–6 Pemain via PeerJS):** Host membuat room langsung di browser dan membagikan **Kode Room** atau **Link Undangan** (`?room=XXXXX`).
- **Privasi Kartu Terjamin:** Host menyaring state per pemain (`sanitizeStateForPlayer`), sehingga kartu rahasia milik pemain lain dan isi Draw Pile tidak dikirim ke perangkat lawan.
- **Deduction Bot AI:** Host dapat menambahkan AI Bot di lobby untuk bermain solo atau mengisi kursi kosong. Bot mengingat riwayat pertanyaan publik di meja untuk menebak kartu secara cerdas.
- **Aturan Lengkap:**
  - Dek standar **52 kartu** tanpa Joker (4 simbol: Love, Diamond, Clover, Spade; 13 nilai: As, 2–10, J, Q, K).
  - Setiap pemain mendapat **4 kartu awal**.
  - **Dilarang Bluffing:** UI dan engine memvalidasi bahwa pemain hanya bisa menebak simbol yang belum dimiliki untuk angka di tangannya.
  - **Tebakan Benar:** Ambil kartu target dan berhak menebak lagi hingga salah.
  - **Tebakan Salah:** Ambil 1 kartu dari Draw Pile dan giliran berpindah (jika Draw Pile habis, permainan lanjut tanpa mengambil kartu).
  - **Set & Skor:** 4 simbol lengkap = 1 set. Nilai poin: As = **11**, J/Q/K = **10**, 2–10 = **sesuai angka**.
  - **Spectator & Last Survivor:** Pemain yang kehabisan kartu menjadi penonton hingga akhir permainan. Jika tersisa 1 pemain aktif sementara Draw Pile masih ada, ia berhak mengambil seluruh sisa Draw Pile untuk menuntaskan set terakhir hingga 13 set lengkap.

## Cara Menjalankan Lokal

```bash
npm install
npm run dev       # Jalankan Vite dev server
npm run typecheck # Cek tipe TypeScript
npm test          # Jalankan automated unit tests
npm run build     # Build static bundle ke ./dist
```

## Struktur Proyek

- `shared/` — Tipe data (`types.ts`), definisi dek & poin (`cards.ts`), rules engine (`engine/gameEngine.ts`), dan deduction bot AI (`engine/botAi.ts`)
- `client/src/` — Antarmuka meja kartu, komponen playing card, PeerJS P2P transport (`socket.ts`), Lobby, dan Web Audio SFX (`sound.ts`)
- `tests/` — Automated test suite dengan `tsx --test`
- `.github/workflows/deploy.yml` — Workflow otomatis typecheck, test, build, dan deploy ke GitHub Pages
