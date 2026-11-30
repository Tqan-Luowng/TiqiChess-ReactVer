---
name: mobile-ios-safari
description: Use when designing, building, or verifying mobile-first web apps and interactive chess boards targeting iPhone Safari (390px viewport, touch drag/tap, safe areas, Web Audio unlock, and viewport stability).
---

# Mobile & iOS Safari Web Engineering

## Core Principle

iOS Safari on iPhone (390×844 CSS px, iPhone 13 Pro baseline) has strict viewport, touch-gesture, audio-autoplay, and font-size constraints. Design **390px-first** so touch gameplay works effortlessly without accidental page scrolling, zoom, or clipped controls.

## Mandatory Rules for iOS Safari & 390px

| Area | Rule | Implementation |
| :--- | :--- | :--- |
| **Viewport & Safe Area** | Account for notch, Dynamic Island, and home indicator; avoid `100vh` jump when Safari address bar collapses. | `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />`; use `min-h-dvh` (`100dvh`), `pb-[env(safe-area-inset-bottom)]`, `pt-[env(safe-area-inset-top)]`. |
| **Board Touch & Scroll Lock** | Dragging or tapping pieces on the 8×8 board must never scroll or rubber-band the page. | Apply `touch-action: none` and `select-none` (`-webkit-user-select: none; -webkit-touch-callout: none`) on the interactive board container; use unified Pointer Events (`onPointerDown`, `onPointerMove`, `onPointerUp`, `setPointerCapture`). |
| **No Auto-Zoom on Inputs** | iOS Safari zooms the page when focusing `<input>`/`<select>`/`<textarea>` with font-size `< 16px`. | Enforce `font-size: 16px` (`text-base`) on all form inputs and selects on mobile viewports. |
| **Touch Targets** | Interactive controls must be comfortably tappable with a thumb. | Minimum `44×44px` hit area for buttons, tabs, promotion choices, and navigation controls (`min-h-11`). |
| **390px Horizontal Budget** | Zero horizontal overflow (`scrollWidth <= 390`) across all screens. | Board size `w-full max-w-[min(100vw-1rem,440px)] aspect-square`; stack HUD/right-panel below the board on `< lg` (`flex-col lg:flex-row`). Use compact labels or horizontal-scroll-free wrapping for action bars. |
| **Hover vs Tap** | iOS Safari triggers sticky `:hover` states after taps and lacks right-click mouse drag. | Never rely on hover-only tooltips for critical info; support tap-to-select + tap-to-move alongside pointer drag. |
| **Web Audio Unlock** | iOS Safari blocks audio playback until triggered inside a user gesture. | Resume/unlock `AudioContext` on the first `pointerdown`/`touchstart` on the board or CTA button; fail silently if audio is blocked. |
| **Pixel-Art Rendering** | Keep pixel-art chess pieces crisp at Retina DPR (2x/3x). | Apply `image-rendering: pixelated` (`[image-rendering:pixelated]`) on sprite `<img>` elements. |

## 390px Verification Checklist

- [ ] `document.documentElement.scrollWidth <= window.innerWidth` at `390×844` on Home, Match, Review, and Settings.
- [ ] Board occupies full available mobile width cleanly with `aspect-square`, readable coordinates, and reachable undo/redo/flip/resign buttons.
- [ ] Piece drag-and-drop AND tap-to-move both work smoothly without scrolling the page (`touch-action: none`).
- [ ] Pawn promotion modal/picker fits inside `390px` with `>= 44px` tap targets.
- [ ] Fixed bottom bars or modals respect `env(safe-area-inset-bottom)`.
- [ ] All inputs/selects use `>= 16px` font size on mobile to prevent Safari focus zoom.
