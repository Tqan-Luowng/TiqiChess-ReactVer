import { useCallback, useEffect, useRef } from 'react';
import type { MoveClassificationCode } from '../shared/analysis/index.ts';
import type { PlayedMove } from '../shared/chess/index.ts';

export type SoundClipId =
  | 'game-start'
  | 'move-self'
  | 'move-opponent'
  | 'capture'
  | 'castle'
  | 'promote'
  | 'move-check'
  | 'game-end'
  | 'illegal'
  | 'premove'
  | 'notify';

const CLIP_IDS: readonly SoundClipId[] = [
  'game-start',
  'move-self',
  'move-opponent',
  'capture',
  'castle',
  'promote',
  'move-check',
  'game-end',
  'illegal',
  'premove',
  'notify',
];

export function resolveMoveSoundSequence(
  pm: Pick<PlayedMove, 'check' | 'promotionChar' | 'castleSide' | 'capturedPiece'> | null,
  isSelfMove: boolean,
  gameOver: boolean,
): SoundClipId[] {
  let primary: SoundClipId;
  if (!pm) {
    primary = isSelfMove ? 'move-self' : 'move-opponent';
  } else if (pm.check) {
    primary = 'move-check';
  } else if (pm.promotionChar !== null) {
    primary = 'promote';
  } else if (pm.castleSide !== null) {
    primary = 'castle';
  } else if (pm.capturedPiece !== null) {
    primary = 'capture';
  } else {
    primary = isSelfMove ? 'move-self' : 'move-opponent';
  }
  return gameOver ? [primary, 'game-end'] : [primary];
}

export function useSoundEffects(enabled: boolean) {
  const ctxRef = useRef<AudioContext | null>(null);
  const buffersRef = useRef<Map<SoundClipId, AudioBuffer>>(new Map());
  const loadingRef = useRef(false);

  const ensureContextAndPreload = useCallback(async () => {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!ctxRef.current) {
      ctxRef.current = new AudioCtx();
    }
    const ctx = ctxRef.current;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // ignore if called outside user gesture
      }
    }

    if (!loadingRef.current && buffersRef.current.size === 0) {
      loadingRef.current = true;
      void Promise.all(
        CLIP_IDS.map(async (id) => {
          try {
            const resp = await fetch(`/assets/sounds/${id}.wav`);
            if (!resp.ok) return;
            const arr = await resp.arrayBuffer();
            const decoded = await ctx.decodeAudioData(arr);
            buffersRef.current.set(id, decoded);
          } catch {
            // ignore missing/blocked audio clip
          }
        }),
      );
    }
    return ctx;
  }, []);

  useEffect(() => {
    const unlock = () => {
      void ensureContextAndPreload();
    };
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, [ensureContextAndPreload]);

  const playClip = useCallback(
    (id: SoundClipId, gain = 1.0, delaySec = 0) => {
      if (!enabled) return;
      void (async () => {
        const ctx = await ensureContextAndPreload();
        if (!ctx) return;
        const buf = buffersRef.current.get(id);
        if (!buf) return;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const gainNode = ctx.createGain();
        gainNode.gain.value = gain;
        src.connect(gainNode);
        gainNode.connect(ctx.destination);
        src.start(ctx.currentTime + delaySec);
      })();
    },
    [enabled, ensureContextAndPreload],
  );

  const playPlayedMove = useCallback(
    (
      pm: Pick<PlayedMove, 'check' | 'promotionChar' | 'castleSide' | 'capturedPiece'> | null,
      isSelfMove: boolean,
      gameOver: boolean,
    ) => {
      const seq = resolveMoveSoundSequence(pm, isSelfMove, gameOver);
      seq.forEach((clip, idx) => {
        playClip(clip, 1.0, idx * 0.135);
      });
    },
    [playClip],
  );

  const playMoveRating = useCallback(
    (cls: MoveClassificationCode) => {
      if (cls === 'BRILLIANT' || cls === 'GREAT') {
        playClip('notify', 0.85);
      }
    },
    [playClip],
  );

  return {
    playClip,
    playPlayedMove,
    playMoveRating,
  };
}
