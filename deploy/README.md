# Server Dapoer Katendjo (Arch Linux, GTX 1050 4 GB, RAM 8 GB)

```
Browser -> aplikasi web (127.0.0.1:3500) -> layanan AI (127.0.0.1:8000)
```

**Model bahasa (11 Des 2026):** chatbot memakai OpenRouter (`deepseek/deepseek-v4.1-flash-1214`). Sebelum kunci diisi chatbot
berjalan dengan aturan kata kunci. Rekomendasi menu tidak terpengaruh. Isi kunci dari
[openrouter.ai/keys](https://openrouter.ai/keys) dengan `katendjo llm-key` (diketik tersembunyi, tidak masuk
riwayat shell). Atur batas biaya harian di `env` (`OPENROUTER_DAILY_USD`, `OPENROUTER_DAILY_CALLS`).

Aplikasi sengaja hanya bisa dibuka dari komputer ini. **Jangan dibuka ke jaringan sebelum login diperiksa di
server**: `/api/v1/state` masih bisa dibaca dan ditimpa tanpa login, dan `/login` menampilkan PIN.

## Pemasangan

Letakkan ekspor Olsera di `ai-engineering/raw/` (hanya untuk pemasangan pertama), lalu:
```bash
deploy/install.sh        # aman diulang setiap kali kode berubah
```

## Sehari-hari

Perintah ada di `~/deploy/dapoer-katendjo/app/deploy/katendjo`:

| Perintah | Guna |
|---|---|
| `katendjo status` | service, respons, waktu data dan backup |
| `katendjo logs web\|ai` | melihat log |
| `katendjo restart` | memuat ulang |
| `katendjo llm-key` | menyimpan kunci OpenRouter lalu memuat ulang layanan AI |
| `katendjo update-sales [folder]` | membangun ulang data penjualan; folder berisi **semua** `Item Penjualan*.xlsx` (bawaan `data/olsera/`) |
| `katendjo backup` | cadangan manual (otomatis harian, 14 terakhir disimpan) |

## Letak file (`~/deploy/dapoer-katendjo`)

| Folder | Isi |
|---|---|
| `app/` | salinan kode, ditimpa tiap `install.sh` |
| `data/` | `db.json`, `sales.db`, `uploads/` (tidak pernah ditimpa installer) |
| `backups/` | arsip `db.json` dan `uploads/` |
| `env` | `OWNER_CHAT_KEY` (kunci asisten pemilik), kunci internal, `OPENROUTER_API_KEY` dan pengaturan model (izin 600) |

Memulihkan backup: hentikan web (`systemctl --user stop katendjo-web`), ekstrak arsip ke `data/`, jalankan lagi.
Backup ada di disk yang sama, jadi salin berkala ke tempat lain.

## Catatan perangkat

- Baterai rusak: listrik padam berarti server mati. Service hidup sendiri saat komputer menyala lagi (linger aktif).
- Suspend dan tutup layar belum diatur.
