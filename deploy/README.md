# Server Dapoer Katendjo (Arch Linux, GTX 1050 4 GB, RAM 8 GB)

```
Browser -> aplikasi web (127.0.0.1:3500) -> layanan AI (127.0.0.1:8000)
```

**Status model bahasa (7 Des 2026):** model lokal sudah dihapus dari server; chatbot akan dipindah ke API cloud
(OpenRouter) dan sementara berjalan dengan aturan kata kunci. Rekomendasi menu tidak terpengaruh.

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
| `katendjo update-sales [folder]` | membangun ulang data penjualan; folder berisi **semua** `Item Penjualan*.xlsx` (bawaan `data/olsera/`) |
| `katendjo backup` | cadangan manual (otomatis harian, 14 terakhir disimpan) |

## Letak file (`~/deploy/dapoer-katendjo`)

| Folder | Isi |
|---|---|
| `app/` | salinan kode, ditimpa tiap `install.sh` |
| `data/` | `db.json`, `sales.db`, `uploads/` (tidak pernah ditimpa installer) |
| `backups/` | arsip `db.json` dan `uploads/` |
| `env` | `OWNER_CHAT_KEY` (kunci asisten pemilik) dan kunci internal |

Memulihkan backup: hentikan web (`systemctl --user stop katendjo-web`), ekstrak arsip ke `data/`, jalankan lagi.
Backup ada di disk yang sama, jadi salin berkala ke tempat lain.

## Catatan perangkat

- Baterai rusak: listrik padam berarti server mati. Service hidup sendiri saat komputer menyala lagi (linger aktif).
- Suspend dan tutup layar belum diatur.
