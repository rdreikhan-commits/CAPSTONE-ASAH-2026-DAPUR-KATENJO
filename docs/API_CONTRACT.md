# Kontrak API & Integrasi — Dapoer Katendjo (v1)

Base URL: `/api/v1` (atau `VITE_API_BASE_URL` saat Front-end & Back-end di-deploy terpisah).
Seluruh request `POST` dan `PUT` divalidasi menggunakan **Joi** (`server/validators.js`).

## 1. Core Resource Endpoints
- `GET /api/v1/health` → Status kesehatan server & layanan.
- `GET /api/v1/state` → Mengambil seluruh state outlet dari database persisten (`data/db.json`).
- `PUT /api/v1/state` → Menyimpan state outlet (divalidasi oleh `stateSchema`).
- `GET /api/v1/menus` → Daftar menu katalog & stok mode (`DIRECT_BOM` / `ETALASE_BATCH`).
- `GET /api/v1/orders` → Daftar pesanan POS & Mobile Self-Order.
- `POST /api/v1/uploads/menu-image` → Unggah foto menu base64 PNG/JPG/WebP (divalidasi `uploadImageSchema`).

## 2. Integrasi Gen AI (Akses Eksklusif melalui Backend)
- `POST /api/v1/ai/recommendations`
  - **Request (Joi `aiPromptSchema`)**:
    ```json
    {
      "prompt": "Menu apa yang paling potensial untuk promo minggu ini?",
      "focus": "sales | stock | promo | finance",
      "simulateError": false
    }
    ```
  - **Response (`200 OK`)**:
    ```json
    {
      "ok": true,
      "item": {
        "id": "ai_1796...",
        "createdAt": "2026-12-06T...",
        "focus": "sales",
        "prompt": "...",
        "provider": "Gemini 2.0 Flash / Backend AI Service",
        "answer": "..."
      },
      "history": []
    }
    ```
  - **Error Handling**: `400` jika validasi Joi gagal; `502` / `503` dengan pesan error jelas jika layanan Gen AI gagal/timeout.
- `GET /api/v1/ai/history` → Mengambil riwayat hasil Gen AI yang tersimpan persisten di database (`db.aiHistory`).

### Chatbot (model bahasa lewat OpenRouter; tanpa kunci atau saat anggaran habis memakai kata kunci)
- `POST /api/v1/chat/customer` → `{ "message": "pesan 2 es teh", "history": [], "cart": ["des_7"] }`
- `POST /api/v1/chat/owner` (header `X-Owner-Key`) → `{ "message": "omzet bulan lalu", "history": [] }`
- **Response (`200 OK`)**:
  ```json
  {
    "ok": true,
    "reply": "Ini pesananmu: ...",
    "advice": null,
    "actions": [{ "type": "add_to_cart", "items": [{ "menuId": "tea_1", "name": "Es Teh Manis", "qty": 2, "price": 8000 }] }],
    "tool": "siapkan_pesanan",
    "source": "model | keyword | chat | offer | none"
  }
  ```
- `source`: `model` = model memilih fungsi; `keyword` = aturan kata kunci (model tidak tersedia); `chat` = jawaban obrolan/pertanyaan umum dari model; `offer` = lanjutan dari tawaran sebelumnya ("boleh"); `none` = jawaban bawaan.
- `message` maksimal 300 karakter, `history` maksimal 10 giliran. `401` kunci pemilik salah; `429` terlalu banyak pesan (batas per IP, header `Retry-After`); `503` layanan belum aktif.

## 3. Integrasi Tim Data Science
- `GET /api/v1/analytics/predictions` → Mengambil hasil prediksi permintaan menu 7 hari (`demandForecast`) dan estimasi stok habis (`restockAlerts`).
- `POST /api/v1/analytics/predictions` → Endpoint bagi pipeline/layanan Data Science untuk mengirim output model prediksi terbaru (divalidasi dengan `dsPredictionSchema`):
  ```json
  {
    "modelVersion": "katendjo-ds-forecast-v1.0",
    "demandForecast": [
      {
        "menuId": "cof_1",
        "menuName": "V.60 Lokal",
        "predictedQtyNext7d": 64,
        "confidence": 0.91,
        "trend": "naik"
      }
    ],
    "restockAlerts": [
      {
        "ingId": "ba004",
        "ingName": "Biji Kopi Arabica",
        "daysUntilEmpty": 3.2,
        "recommendedRestockGram": 2000
      }
    ]
  }
  ```
