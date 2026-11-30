---
name: migration-from-javafx
description: Use when migrating a JavaFX desktop application (such as TiqiChess) to a React + TypeScript web app with a Node.js serverless MVCS backend, preserving exact domain rules while dropping desktop-only/DB dependencies.
---

# Migration from JavaFX to React + Node.js Serverless MVCS

## Core Principle

Preserve **100% of verified domain business rules** from the Java codebase without guessing or inventing behavior, while cleanly translating desktop JavaFX constructs (mutable state, `Platform.runLater`, `Timeline`, `Task`, JDBC/Swing/AWT) into idiomatic React hooks, TanStack Query, Web Audio/CSS motion, and stateless Node.js MVCS endpoints.

## Layer Mapping (Java -> Web MVCS)

| JavaFX Layer | Web / Node.js Target | Migration Rule |
| :--- | :--- | :--- |
| `core.*` (pure Java rules, FEN/SAN/PGN/MoveGen) | `src/shared/chess/*` (pure TypeScript) | Port pure domain types & rules deterministically; share types/logic between client and serverless API. Keep Perft & rule parity tests. |
| `engine.*` (`BotLevel`, `AdvancedBotProfile`, `UpgradedBotEngine`) | `api/_mvcs/services/*` + `api/_mvcs/models/*` | Keep exact level IDs, Elo ratings, MultiPV counts, temperatures, caps, oversight probabilities, and opening book cutoffs from Java. |
| `analysis.*` (`AccuracyCalculator`, `MoveClassifier`, `OpeningBook`, `SandboxAnalyzer`) | `src/shared/analysis/*` + MVCS Analysis Service | Port exact CAPS2 / ΔEP formulas, thresholds, and Vietnamese classification labels/symbols. |
| `app.GameService` / `ReviewService` | TanStack Query hooks (`useMatchEngine`, `useReviewAnalysis`) + MVCS Controllers | Replace `ExecutorService` / `CompletableFuture` / `Task` with stateless REST requests (`POST /api/...`) + TanStack Query mutations/queries + MSW mocks when offline. |
| `ui.*` (`BoardView`, `MatchScreen`, `HomeScreen`, `ReviewScreen`, `SettingsScreen`) | Small React components (`<150` lines) + custom hooks + Tailwind | Split monolithic JavaFX screen classes (500–2100 lines) into focused presentational components and `use*` hooks. |
| `AppSettings` (`~/.tiqichess/settings.properties`) | `localStorage` hook (`useSettings`) | Persist theme, sprite set, sound, reduced motion, dev 2P flag locally without DB. |
| `SoundEffects` (`javax.sound.sampled`) | Web Audio API / `<audio>` preloaded `.wav` buffers | Unlock AudioContext on first user gesture (required on iOS Safari). Preserve sound priority: Check > Promote > Castle > Capture > Self/Opponent (+ GameEnd). |
| `TactileMotion` / `Timeline` / `TranslateTransition` | CSS transforms (`translate3d`, `scale`) + `requestAnimationFrame` / Web Animations | Respect `reducedMotion` (`prefers-reduced-motion` + user setting). Never animate layout properties (`top/left/width/height`). |

## Anti-Patterns to Avoid

- **Monolithic Screen Ports:** Never port a 1,500-line JavaFX `BorderPane` class into one React component. Extract hooks for game state, sandbox state, PV playback, and engine mutations; keep every JSX component `< 150` lines.
- **Desktop Assumptions on Web:** Never assume synchronous `Thread.sleep`, local filesystem paths (`FileChooser`, `engines/stockfish.exe`), or persistent stateful server memory across serverless invocations. Pass `fen`, `startFen`, `moves`, and `botLevelId` explicitly in stateless API payloads.
- **Guessing Business Logic:** Always inspect the Java source for exact constants (e.g., draw offer requires `>= 60` plies and `|cp| <= 50`; `MIN_BOT_TURN_PACE_MS = 920`; CAPS2 `0.55 * weighted + 0.45 * harmonic`).
- **Missing Web States:** Every screen/async panel must explicitly render `loading`, `error` (with retry), and `empty` states.

## Migration Checklist

- [ ] Audit Java `core`, `engine`, `analysis`, and `ui` files for exact constants and edge cases.
- [ ] Define OpenAPI contract (`openapi/openapi.yaml`) before wiring endpoints or MSW handlers.
- [ ] Port pure chess core + analysis math with unit tests (including Perft and classifier parity).
- [ ] Implement Node.js serverless MVCS (`models/`, `services/`, `controllers/`, `routes` / Vercel-style handlers) with Zod validation.
- [ ] Add MSW handlers matching the exact OpenAPI contract for offline/frontend-only mode.
- [ ] Build mobile-first React components (`<150` lines) + custom hooks + strict TypeScript.
- [ ] Verify `tsc --noEmit`, `eslint`, `vitest`, and `vite build` pass cleanly.
