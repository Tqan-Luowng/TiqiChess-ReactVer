import { useCallback, useEffect, useRef, useState } from 'react';
import {
  findLegalMoveByUci,
  parseFen,
  type Move,
  type Position,
} from '../shared/chess/index.ts';
import type { SoundClipId } from './useSoundEffects.ts';

interface PvStep {
  posAfter: Position;
  fromSq: number;
  toSq: number;
}

export interface PvPlaybackOverlayState {
  position: Position;
  lastFrom: number | null;
  lastTo: number | null;
}

export function usePvPlayback(
  reducedMotion: boolean,
  playSound: (id: SoundClipId) => void,
) {
  const [playbackState, setPlaybackState] = useState<PvPlaybackOverlayState | null>(null);
  const timersRef = useRef<number[]>([]);

  const stopPlayback = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
    setPlaybackState(null);
  }, []);

  useEffect(() => stopPlayback, [stopPlayback]);

  const startPlayback = useCallback(
    (originFen: string, uciMoves: readonly string[]) => {
      stopPlayback();
      if (!uciMoves.length) return;

      const sim = parseFen(originFen);
      const steps: PvStep[] = [];
      for (const uci of uciMoves) {
        if (steps.length >= 6) break;
        const m: Move | null = findLegalMoveByUci(sim, uci);
        if (!m) break;
        sim.makeMove(m);
        steps.push({ posAfter: sim.copy(), fromSq: m.from, toSq: m.to });
      }
      if (steps.length === 0) return;

      const stepMs = reducedMotion ? 520 : 800;
      setPlaybackState({
        position: parseFen(originFen),
        lastFrom: null,
        lastTo: null,
      });

      steps.forEach((step, idx) => {
        const tid = window.setTimeout(() => {
          playSound('move-self');
          setPlaybackState({
            position: step.posAfter,
            lastFrom: step.fromSq,
            lastTo: step.toSq,
          });
        }, 180 + idx * stepMs);
        timersRef.current.push(tid);
      });

      const endTid = window.setTimeout(() => {
        stopPlayback();
      }, 180 + steps.length * stepMs + 950);
      timersRef.current.push(endTid);
    },
    [playSound, reducedMotion, stopPlayback],
  );

  return {
    isPlaying: playbackState !== null,
    playbackState,
    startPlayback,
    stopPlayback,
  };
}
