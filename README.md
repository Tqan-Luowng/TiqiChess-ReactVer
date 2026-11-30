# ♟️ TiqiChess Web

> Web port của **TiqiChess** — ứng dụng JavaFX desktop, được chuyển thể thành progressive web app bằng React 19 + Stockfish 19.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61dafb)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-646cff)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38bdf8)](https://tailwindcss.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

---

## ✨ Tính năng

| Tính năng | Chi tiết |
|---|---|
| 🤖 **13 cấp Bot** | 1 Bot ngẫu nhiên · 6 Bot Classic (heuristic) · 6 Bot Upgraded (Stockfish MultiPV) |
| 🏷️ **Phân loại nước đi trực tiếp** | BRILLIANT / GREAT / BEST / EXCELLENT / GOOD / INACCURACY / MISTAKE / BLUNDER / BOOK theo thuật toán Chess.com V2 |
| 🔬 **Thử biến (What-If Sandbox)** | MultiPV-3: thử nước đi ngoài ván đấu, xem 3 biến hay nhất |
| 📖 **Hướng dẫn Khai cuộc** | ~80 khai cuộc ECO (Ruy López, Sicilian, King's Indian…) + mũi tên gợi ý |
| 📊 **Chấm điểm CAPS2 toàn ván** | Điểm chính xác kiểu Chess.com cho cả hai bên |
| 📄 **Xuất PGN** | Xuất biên bản cờ chuẩn PGN |
| 🎵 **Âm thanh 11 clip** | Web Audio API — không cần `<audio>` element |
| 📱 **Mobile-first** | Tối ưu 390px (iPhone 13 Pro), touch drag-and-drop |
| 🌙 **Giao diện Grandmaster Salon** | Nền tối `#12110f`, vàng `#d49b38`, pixel-art sprites |

---

## 🏗️ Kiến trúc

```
TiqiChess-React/
├── src/
│   ├── shared/
│   │   ├── chess/          # Chess engine (Position, MoveGenerator, Game, PGN…)
│   │   ├── analysis/       # CAPS2, ECO opening book, move classifier, Sandbox
│   │   └── bots/           # Bot catalog (13 cấp)
│   ├── components/
│   │   ├── board/          # ChessBoard, BoardSquareCell, PromotionModal, Annotations
│   │   ├── home/           # HomeScreen, BotCard
│   │   ├── match/          # MatchScreen, MatchBoardPane, Sidebar, SandboxPanel
│   │   ├── review/         # ReviewScreen, ReviewAccuracyCard, ReviewPlyList
│   │   └── ui/             # StateNotice (Loading/Error/Empty), TopHudBar
│   ├── hooks/              # useMatchController, useReviewSession, useSandboxSession…
│   ├── services/           # apiClient (TanStack Query fetch client)
│   └── mocks/              # MSW handlers (OpenAPI contract mock)
├── api/
│   └── _mvcs/
│       ├── models/         # Zod schemas
│       ├── services/       # StockfishRunner, BotEngine, AnalysisService
│       └── controllers/    # health, bots, match, analysis
├── openapi/
│   └── openapi.yaml        # Full OpenAPI 3.1 spec
└── public/assets/          # Pixel-art sprites, WAV sounds, fonts
```

**Luồng dữ liệu:**

```
ChessBoard (UI)
  → useBoardPointer (drag/click/arrows)
  → useMatchController (game logic + bot turn)
      → gameRef (Game class, engine pure TS)
      → useSandboxSession (What-If explorer)
      → TanStack Query → apiClient → /api/* (Node.js serverless)
          → StockfishRunner (stockfish 19 lite-single WASM)
```

---

## 🚀 Cài đặt & Chạy

### Yêu cầu
- Node.js ≥ 20
- npm ≥ 10

### Dev (với MSW mock API)

```bash
git clone https://github.com/Tqan-Luowng/TiqiChess-ReactVer.git
cd TiqiChess-ReactVer
npm install
cp .env.example .env        # bật VITE_USE_MOCK_API=true
npm run dev
```

Mở http://localhost:5173

### Build production

```bash
npm run build               # output: dist/
npm run preview             # xem thử dist/
```

### Test & Kiểm tra

```bash
npm run typecheck           # tsc -b --noEmit
npm run lint                # ESLint
npm test                    # Vitest (chess engine perft + MVCS unit tests)
```

---

## 🌐 Deploy lên Vercel

Dự án đã có [`vercel.json`](vercel.json) cấu hình sẵn serverless functions tại `api/`.

```bash
# Cài Vercel CLI (nếu chưa có)
npm i -g vercel

# Deploy
vercel --prod
```

**Biến môi trường cần set trên Vercel:**
```
VITE_API_BASE_URL=   # để trống = /api (cùng domain)
VITE_USE_MOCK_API=false
```

---

## 🔌 Stack công nghệ

| Layer | Công nghệ |
|---|---|
| **Frontend** | React 19, TypeScript 5.9, Vite 8, Tailwind CSS 4 |
| **State / Fetch** | TanStack Query 5, MSW 3 (mock) |
| **Chess Engine** | Pure TypeScript — Perft-verified, Zobrist hashing |
| **AI Engine** | Stockfish 19.0.1 (`lite-single` WASM) |
| **Backend** | Node.js serverless (Vercel functions), Zod 4 schema validation |
| **Testing** | Vitest 5 |
| **API Contract** | OpenAPI 3.1 (`openapi/openapi.yaml`) |

---

## 🎮 Endpoints API

| Method | Path | Mô tả |
|---|---|---|
| `GET` | `/api/health` | Kiểm tra Stockfish |
| `GET` | `/api/bots` | Danh sách 13 Bot |
| `POST` | `/api/match/bot-move` | Bot tính nước đi |
| `POST` | `/api/match/offer-draw` | Bot xét đề nghị hòa |
| `POST` | `/api/analysis/live-move` | Phân loại nước vừa đi (V2) |
| `POST` | `/api/analysis/sandbox` | Phân tích thế cờ (MultiPV-3) |
| `POST` | `/api/analysis/review` | Chấm điểm toàn ván (CAPS2) |

Xem chi tiết: [`openapi/openapi.yaml`](openapi/openapi.yaml)

---

## 📂 Nguồn gốc

Dự án này chuyển thể từ **TiqiChess JavaFX** (desktop):
- Thuật toán engine cờ: port từ `com.tiqi.tiqichess.*` (Java) sang TypeScript
- Zobrist hashing: seed `0x54495149_43484553n` giống Java (`long`)  
- Bot levels: giữ nguyên 13 cấp từ `BotLevelCatalog.java`
- Phân loại nước đi: triển khai thuật toán Chess.com Classification V2
- CAPS2: triển khai từ công thức win-percentage expected points

**Pixel Art Chess Sprites** © [Devil's Work.shop](https://devwork.shop/) — CC BY 4.0

---

## 📝 License

MIT © 2026 Tqan-Luowng
