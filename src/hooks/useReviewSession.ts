import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppSettings } from '../constants/settings.ts';
import {
  MOVE_CLASSIFICATION_META,
  detectOpeningName,
  type AnalyzedMove,
  type GameAnalysisResult,
  type SandboxAnalysisDto,
} from '../shared/analysis/index.ts';
import {
  Game,
  START_FEN,
  exportPgn,
  parseFen,
  type Move,
  type PlayedMove,
  type Position,
} from '../shared/chess/index.ts';
import { useFullReviewMutation, useSandboxAnalysisMutation } from './useEngineQueries.ts';
import { usePvPlayback } from './usePvPlayback.ts';
import { useSandboxSession } from './useSandboxSession.ts';
import { useSoundEffects } from './useSoundEffects.ts';
import type { ReviewSessionSeed } from './useMatchController.ts';

const OPERA_SAN = [
  'e4', 'e5', 'Nf3', 'd6', 'd4', 'Bg4', 'dxe5', 'Bxf3', 'Qxf3', 'dxe5',
  'Bc4', 'Nf6', 'Qb3', 'Qe7', 'Nc3', 'c6', 'Bg5', 'b5', 'Nxb5', 'cxb5',
  'Bxb5+', 'Nbd7', 'O-O-O', 'Rd8', 'Rxd7', 'Rxd7', 'Rd1', 'Qe6',
  'Bxd7+', 'Nxd7', 'Qb8+', 'Nxb8', 'Rd8#',
];

export function createOperaGameSeed(): ReviewSessionSeed {
  const g = new Game(START_FEN);
  for (const san of OPERA_SAN) {
    g.playSan(san, 0);
  }
  return {
    whiteName: 'Paul Morphy',
    blackName: 'Công tước Brunswick',
    playerColor: 'w',
    startFen: START_FEN,
    resultText: '1-0 (CHECKMATE)',
    moves: [...g.getMoves()],
  };
}

export function useReviewSession(settings: AppSettings) {
  const [seed, setSeed] = useState<ReviewSessionSeed | null>(null);
  const [currentPly, setCurrentPly] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [arrowsVisible, setArrowsVisible] = useState(true);
  const [fullAnalysis, setFullAnalysis] = useState<GameAnalysisResult | null>(null);
  const [fullReviewError, setFullReviewError] = useState<string | null>(null);
  const [plyAnalysis, setPlyAnalysis] = useState<SandboxAnalysisDto | null>(null);
  const [plyError, setPlyError] = useState<string | null>(null);
  const plyReqRef = useRef(0);

  const sound = useSoundEffects(settings.soundEnabled);
  const fullReviewMutation = useFullReviewMutation();
  const plyMutation = useSandboxAnalysisMutation();
  const sandbox = useSandboxSession(sound.playClip);
  const pvPlayback = usePvPlayback(settings.reducedMotion, sound.playClip);

  const requestPlyAnalysis = useCallback(
    (pos: Position, pm: PlayedMove | null) => {
      const seq = ++plyReqRef.current;
      setPlyError(null);
      plyMutation.mutate(
        {
          targetFen: pos.toFen(),
          lastStep: pm
            ? {
                uci: pm.uci,
                san: pm.san,
                mover: pm.side,
                fenBefore: pm.fenBefore,
                fenAfter: pm.fenAfter,
                legalMovesBefore: pm.legalMovesCountBefore,
              }
            : null,
        },
        {
          onSuccess(data) {
            if (seq === plyReqRef.current) setPlyAnalysis(data);
          },
          onError(err) {
            if (seq === plyReqRef.current) {
              setPlyError(err instanceof Error ? err.message : 'Lỗi phân tích thế cờ');
            }
          },
        },
      );
    },
    [plyMutation],
  );

  const runFullAnalysis = useCallback(
    (targetSeed: ReviewSessionSeed) => {
      if (targetSeed.moves.length === 0) return;
      setFullReviewError(null);
      fullReviewMutation.mutate(
        {
          startFen: targetSeed.startFen,
          moves: targetSeed.moves.map((m) => ({
            ply: m.ply,
            uci: m.uci,
            san: m.san,
            fenBefore: m.fenBefore,
            fenAfter: m.fenAfter,
            legalMovesCountBefore: m.legalMovesCountBefore,
            isMate: m.mate,
          })),
        },
        {
          onSuccess(res) {
            setFullAnalysis(res);
          },
          onError(err) {
            setFullReviewError(err instanceof Error ? err.message : 'Không phân tích được toàn ván');
          },
        },
      );
    },
    [fullReviewMutation],
  );

  const loadSeed = useCallback(
    (nextSeed: ReviewSessionSeed, autoAnalyze = true) => {
      pvPlayback.stopPlayback();
      sandbox.exitSandbox();
      setSeed(nextSeed);
      setFlipped(nextSeed.playerColor === 'b');
      setFullAnalysis(null);
      setFullReviewError(null);
      setPlyAnalysis(null);
      setPlyError(null);

      const initialPly = nextSeed.moves.length > 0 ? 1 : 0;
      setCurrentPly(initialPly);

      const pos =
        initialPly > 0
          ? parseFen(nextSeed.moves[initialPly - 1]!.fenAfter)
          : parseFen(nextSeed.startFen);
      const pm = initialPly > 0 ? (nextSeed.moves[initialPly - 1] ?? null) : null;
      requestPlyAnalysis(pos, pm);

      if (autoAnalyze && nextSeed.moves.length > 0) {
        runFullAnalysis(nextSeed);
      }
    },
    [pvPlayback, requestPlyAnalysis, runFullAnalysis, sandbox],
  );

  const jumpToPly = useCallback(
    (targetPly: number) => {
      if (!seed) return;
      pvPlayback.stopPlayback();
      if (sandbox.active) sandbox.exitSandbox();

      const clamped = Math.max(0, Math.min(seed.moves.length, targetPly));
      setCurrentPly(clamped);

      if (clamped === 0) {
        requestPlyAnalysis(parseFen(seed.startFen), null);
        return;
      }
      const pm = seed.moves[clamped - 1]!;
      const isSelf = pm.side === seed.playerColor;
      const isFinalMate = clamped === seed.moves.length && pm.mate;
      sound.playPlayedMove(pm, isSelf, isFinalMate);
      requestPlyAnalysis(parseFen(pm.fenAfter), pm);
    },
    [pvPlayback, requestPlyAnalysis, sandbox, seed, sound],
  );

  const toggleSandboxHere = useCallback(
    (beforeCurrentMove = false) => {
      if (!seed) return;
      pvPlayback.stopPlayback();
      if (sandbox.active && !beforeCurrentMove) {
        sandbox.exitSandbox();
        return;
      }
      if (beforeCurrentMove && currentPly > 0) {
        const pm = seed.moves[currentPly - 1]!;
        sandbox.enterSandbox(pm.fenBefore, `Thử lại trước nước ${pm.san}`, true);
        return;
      }
      const pos =
        currentPly > 0
          ? parseFen(seed.moves[currentPly - 1]!.fenAfter)
          : parseFen(seed.startFen);
      sandbox.enterSandbox(pos, `Thử biến tại ply ${currentPly}`, false);
    },
    [currentPly, pvPlayback, sandbox, seed],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!seed) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (sandbox.active) sandbox.stepBack();
        else jumpToPly(currentPly - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (sandbox.active) sandbox.stepForward();
        else jumpToPly(currentPly + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPly, jumpToPly, sandbox, seed]);

  const currentBoardState = useMemo(() => {
    if (pvPlayback.playbackState) {
      return {
        position: pvPlayback.playbackState.position,
        lastFrom: pvPlayback.playbackState.lastFrom,
        lastTo: pvPlayback.playbackState.lastTo,
      };
    }
    if (sandbox.active && sandbox.currentPosition) {
      return {
        position: sandbox.currentPosition,
        lastFrom: sandbox.lastStep ? sandbox.lastStep.move.from : null,
        lastTo: sandbox.lastStep ? sandbox.lastStep.move.to : null,
      };
    }
    if (!seed) {
      return { position: parseFen(START_FEN), lastFrom: null, lastTo: null };
    }
    if (currentPly === 0) {
      return { position: parseFen(seed.startFen), lastFrom: null, lastTo: null };
    }
    const pm = seed.moves[currentPly - 1]!;
    return {
      position: parseFen(pm.fenAfter),
      lastFrom: pm.move.from,
      lastTo: pm.move.to,
    };
  }, [currentPly, pvPlayback.playbackState, sandbox.active, sandbox.currentPosition, sandbox.lastStep, seed]);

  const activeAnalyzedMove: AnalyzedMove | null = useMemo(() => {
    if (!fullAnalysis || currentPly <= 0) return null;
    return fullAnalysis.analyzedMoves.find((a) => a.ply === currentPly) ?? null;
  }, [currentPly, fullAnalysis]);

  const activeBadge = useMemo(() => {
    if (pvPlayback.isPlaying) return null;
    if (sandbox.active && sandbox.analysis?.testedMoveClass && sandbox.lastStep) {
      return {
        sq: sandbox.lastStep.move.to,
        meta: MOVE_CLASSIFICATION_META[sandbox.analysis.testedMoveClass],
      };
    }
    if (!sandbox.active && activeAnalyzedMove && seed && currentPly > 0) {
      const pm = seed.moves[currentPly - 1]!;
      return {
        sq: pm.move.to,
        meta: MOVE_CLASSIFICATION_META[activeAnalyzedMove.classification],
      };
    }
    return null;
  }, [activeAnalyzedMove, currentPly, pvPlayback.isPlaying, sandbox.active, sandbox.analysis, sandbox.lastStep, seed]);

  const activeAnalysis = sandbox.active ? sandbox.analysis : plyAnalysis;
  const openingName = useMemo(() => {
    if (fullAnalysis?.openingName) return fullAnalysis.openingName;
    if (!seed) return null;
    return detectOpeningName(seed.startFen, seed.moves);
  }, [fullAnalysis?.openingName, seed]);

  const exportSeedPgn = useCallback(() => {
    if (!seed) return '';
    return exportPgn({
      startFen: seed.startFen,
      moves: seed.moves,
      result: seed.resultText.startsWith('1-0')
        ? 'WHITE_WIN'
        : seed.resultText.startsWith('0-1')
          ? 'BLACK_WIN'
          : seed.resultText.startsWith('1/2')
            ? 'DRAW'
            : 'IN_PROGRESS',
      termination: null,
      whiteName: seed.whiteName,
      blackName: seed.blackName,
    });
  }, [seed]);

  const handleBoardMove = useCallback(
    (move: Move) => {
      if (pvPlayback.isPlaying) {
        pvPlayback.stopPlayback();
        return;
      }
      if (sandbox.active) {
        sandbox.playMove(move);
      }
    },
    [pvPlayback, sandbox],
  );

  return {
    seed,
    currentPly,
    flipped,
    setFlipped,
    arrowsVisible,
    setArrowsVisible,
    fullAnalysis,
    isFullAnalyzing: fullReviewMutation.isPending,
    fullReviewError,
    activeAnalysis,
    isPlyAnalyzing: sandbox.active ? sandbox.isAnalyzing : plyMutation.isPending,
    plyError: sandbox.active ? sandbox.analysisError : plyError,
    activeAnalyzedMove,
    activeBadge,
    openingName,
    currentBoardState,
    sandbox,
    pvPlayback,
    loadSeed,
    jumpToPly,
    toggleSandboxHere,
    handleBoardMove,
    runFullAnalysis: () => seed && runFullAnalysis(seed),
    retryPlyAnalysis: () => {
      if (sandbox.active) {
        sandbox.retryAnalysis();
      } else if (seed) {
        const pm = currentPly > 0 ? (seed.moves[currentPly - 1] ?? null) : null;
        const pos = pm ? parseFen(pm.fenAfter) : parseFen(seed.startFen);
        requestPlyAnalysis(pos, pm);
      }
    },
    exportSeedPgn,
  };
}
