import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  generateLegalMovesFrom,
  getPieceInfo,
  squareIndex,
  type Color,
  type Move,
  type PieceCode,
  type PieceType,
  type Position,
} from '../shared/chess/index.ts';
import type { SoundClipId } from './useSoundEffects.ts';

export interface UserArrow {
  from: number;
  to: number;
  color: string;
}

export interface PendingPromotion {
  from: number;
  to: number;
  color: Color;
  candidates: Move[];
}

export interface DragState {
  originSq: number;
  piece: PieceCode;
  clientX: number;
  clientY: number;
  hoverSq: number | null;
}

interface UseBoardPointerParams {
  position: Position;
  flipped: boolean;
  interactive: boolean;
  allowedColor: Color | null;
  onMoveChosen: (move: Move) => void;
  playSound: (id: SoundClipId, gain?: number) => void;
}

const ARROW_AMBER = 'rgba(232, 168, 56, 0.86)';
const ARROW_GREEN = 'rgba(39, 194, 120, 0.86)';
const ARROW_RED = 'rgba(229, 77, 77, 0.86)';
const ARROW_BLUE = 'rgba(77, 166, 232, 0.86)';

export function useBoardPointer({
  position,
  flipped,
  interactive,
  allowedColor,
  onMoveChosen,
  playSound,
}: UseBoardPointerParams) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [selectedSq, setSelectedSq] = useState<number | null>(null);
  const [legalMoves, setLegalMoves] = useState<Move[]>([]);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const [userArrows, setUserArrows] = useState<UserArrow[]>([]);
  const [userHighlights, setUserHighlights] = useState<Record<number, string>>({});

  const pressOriginRef = useRef<{ sq: number; x: number; y: number; button: number } | null>(null);
  const rightOriginRef = useRef<{ sq: number; color: string } | null>(null);

  const clearSelection = useCallback(() => {
    setSelectedSq(null);
    setLegalMoves([]);
  }, []);

  const clearAnnotations = useCallback(() => {
    setUserArrows([]);
    setUserHighlights({});
  }, []);

  const clientPointToSquare = useCallback(
    (clientX: number, clientY: number): number | null => {
      const boardEl = boardRef.current;
      if (!boardEl) return null;
      const rect = boardEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const rx = clientX - rect.left;
      const ry = clientY - rect.top;
      if (rx < 0 || ry < 0 || rx >= rect.width || ry >= rect.height) return null;
      const col = Math.min(7, Math.max(0, Math.floor((rx / rect.width) * 8)));
      const row = Math.min(7, Math.max(0, Math.floor((ry / rect.height) * 8)));
      const file = flipped ? 7 - col : col;
      const rank = flipped ? row : 7 - row;
      return squareIndex(file, rank);
    },
    [flipped],
  );

  const canSelectSquare = useCallback(
    (sq: number): boolean => {
      if (!interactive) return false;
      const piece = position.getPiece(sq);
      if (!piece) return false;
      const info = getPieceInfo(piece);
      if (info.color !== position.getSideToMove()) return false;
      if (allowedColor !== null && info.color !== allowedColor) return false;
      return true;
    },
    [allowedColor, interactive, position],
  );

  const submitDestinationMove = useCallback(
    (fromSq: number, toSq: number, movesFromOrigin: Move[]) => {
      const matching = movesFromOrigin.filter((m) => m.to === toSq);
      if (matching.length === 0) return false;
      if (matching.length === 1) {
        clearSelection();
        onMoveChosen(matching[0]!);
        return true;
      }
      setPendingPromotion({
        from: fromSq,
        to: toSq,
        color: position.getSideToMove(),
        candidates: matching,
      });
      return true;
    },
    [clearSelection, onMoveChosen, position],
  );

  const pickPromotion = useCallback(
    (pieceType: PieceType) => {
      if (!pendingPromotion) return;
      const chosen =
        pendingPromotion.candidates.find((c) => c.promotion === pieceType) ??
        pendingPromotion.candidates[0]!;
      setPendingPromotion(null);
      clearSelection();
      onMoveChosen(chosen);
    },
    [clearSelection, onMoveChosen, pendingPromotion],
  );

  const cancelPromotion = useCallback(() => {
    setPendingPromotion(null);
    clearSelection();
  }, [clearSelection]);

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const sq = clientPointToSquare(e.clientX, e.clientY);
      if (sq === null) return;

      if (e.button === 2) {
        const color = e.ctrlKey
          ? ARROW_GREEN
          : e.shiftKey
            ? ARROW_RED
            : e.altKey
              ? ARROW_BLUE
              : ARROW_AMBER;
        rightOriginRef.current = { sq, color };
        return;
      }

      if (e.button !== 0) return;
      clearAnnotations();
      pressOriginRef.current = { sq, x: e.clientX, y: e.clientY, button: 0 };

      if (canSelectSquare(sq)) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore if capture unsupported
        }
        const piece = position.getPiece(sq);
        const moves = generateLegalMovesFrom(position, sq);
        setSelectedSq(sq);
        setLegalMoves(moves);
        if (piece) {
          playSound('premove', 0.45);
          setDragState({
            originSq: sq,
            piece,
            clientX: e.clientX,
            clientY: e.clientY,
            hoverSq: sq,
          });
        }
      }
    },
    [canSelectSquare, clearAnnotations, clientPointToSquare, playSound, position],
  );

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!dragState) return;
      const hoverSq = clientPointToSquare(e.clientX, e.clientY);
      setDragState((prev) =>
        prev
          ? {
              ...prev,
              clientX: e.clientX,
              clientY: e.clientY,
              hoverSq,
            }
          : null,
      );
    },
    [clientPointToSquare, dragState],
  );

  const onPointerUp = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const sq = clientPointToSquare(e.clientX, e.clientY);

      if (e.button === 2 && rightOriginRef.current) {
        const origin = rightOriginRef.current;
        rightOriginRef.current = null;
        if (sq !== null) {
          if (sq === origin.sq) {
            setUserHighlights((prev) => {
              const next = { ...prev };
              if (next[sq] === origin.color) delete next[sq];
              else next[sq] = origin.color;
              return next;
            });
          } else {
            setUserArrows((prev) => {
              const exists = prev.some((a) => a.from === origin.sq && a.to === sq && a.color === origin.color);
              return exists
                ? prev.filter((a) => !(a.from === origin.sq && a.to === sq && a.color === origin.color))
                : [...prev, { from: origin.sq, to: sq, color: origin.color }];
            });
          }
        }
        return;
      }

      const press = pressOriginRef.current;
      pressOriginRef.current = null;

      if (dragState) {
        const movedDist = press ? Math.hypot(e.clientX - press.x, e.clientY - press.y) : 0;
        const origin = dragState.originSq;
        setDragState(null);

        if (movedDist > 6) {
          if (sq !== null && sq !== origin) {
            const ok = submitDestinationMove(origin, sq, legalMoves);
            if (!ok) {
              playSound('illegal', 0.8);
              clearSelection();
            }
          }
          return;
        }
      }

      if (sq === null || !interactive) return;

      if (selectedSq !== null && sq !== selectedSq) {
        const ok = submitDestinationMove(selectedSq, sq, legalMoves);
        if (ok) return;
      }

      if (canSelectSquare(sq)) {
        const moves = generateLegalMovesFrom(position, sq);
        setSelectedSq(sq);
        setLegalMoves(moves);
        playSound('premove', 0.45);
      } else {
        if (selectedSq !== null) playSound('illegal', 0.7);
        clearSelection();
      }
    },
    [
      canSelectSquare,
      clearSelection,
      clientPointToSquare,
      dragState,
      interactive,
      legalMoves,
      playSound,
      position,
      selectedSq,
      submitDestinationMove,
    ],
  );

  return {
    boardRef,
    selectedSq,
    legalMoves,
    dragState,
    pendingPromotion,
    userArrows,
    userHighlights,
    clearSelection,
    clearAnnotations,
    pickPromotion,
    cancelPromotion,
    onPointerDown,
    onPointerMove,
    onPointerUp,
  };
}
