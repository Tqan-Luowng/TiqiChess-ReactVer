import { useCallback, useMemo, useRef, useState } from 'react';
import type { AppSettings } from '../constants/settings.ts';
import {
  inspectGameOpening,
  type LiveMoveVerdictDto,
  type MoveClassificationCode,
} from '../shared/analysis/index.ts';
import type { BotLevel } from '../shared/bots/botCatalog.ts';
import {
  Game,
  START_FEN,
  findLegalMoveByUci,
  type Color,
  type GameResult,
  type Move,
  type PlayedMove,
  type Position,
  type Termination,
} from '../shared/chess/index.ts';
import {
  useBotMoveMutation,
  useLiveMoveMutation,
  useOfferDrawMutation,
} from './useEngineQueries.ts';
import { usePvPlayback } from './usePvPlayback.ts';
import { useSandboxSession } from './useSandboxSession.ts';
import { useSoundEffects } from './useSoundEffects.ts';

const MIN_BOT_TURN_PACE_MS = 920;

export interface MatchConfig {
  botLevel: BotLevel;
  playerColor: Color;
  devTwoPlayer: boolean;
}

export interface ReviewSessionSeed {
  whiteName: string;
  blackName: string;
  playerColor: Color;
  startFen: string;
  resultText: string;
  moves: readonly PlayedMove[];
}

export interface GameSnapshot {
  position: Position;
  startFen: string;
  moves: readonly PlayedMove[];
  lastMove: PlayedMove | null;
  sideToMove: Color;
  isOver: boolean;
  result: GameResult;
  termination: Termination | null;
  canUndoBase: boolean;
  canRedoBase: boolean;
}

function createGameSnapshot(game: Game, cfg: MatchConfig): GameSnapshot {
  return {
    position: game.getPosition().copy(),
    startFen: game.getStartFen(),
    moves: [...game.getMoves()],
    lastMove: game.getLastMove(),
    sideToMove: game.getSideToMove(),
    isOver: game.isOver(),
    result: game.getResult(),
    termination: game.getTermination(),
    canUndoBase: game.canUndoForPlayer(cfg.playerColor, cfg.devTwoPlayer),
    canRedoBase: game.canRedoTurn(),
  };
}

export function useMatchController(settings: AppSettings) {
  const gameRef = useRef<Game | null>(null);
  const turnStartMsRef = useRef<number>(0);
  const sessionIdRef = useRef<number>(0);

  const [config, setConfig] = useState<MatchConfig | null>(null);
  const [gameState, setGameState] = useState<GameSnapshot | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [botThinking, setBotThinking] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [drawNotice, setDrawNotice] = useState<string | null>(null);
  const [liveVerdict, setLiveVerdict] = useState<{
    targetSq: number;
    verdict: LiveMoveVerdictDto;
  } | null>(null);
  const [lastOppClass, setLastOppClass] = useState<MoveClassificationCode | null>(null);
  const [openingArrow, setOpeningArrow] = useState<{ from: string; to: string; primary: boolean } | null>(
    null,
  );

  const sound = useSoundEffects(settings.soundEnabled);
  const botMutation = useBotMoveMutation();
  const drawMutation = useOfferDrawMutation();
  const liveMutation = useLiveMoveMutation();
  const sandbox = useSandboxSession(sound.playClip);
  const pvPlayback = usePvPlayback(settings.reducedMotion, sound.playClip);

  const syncGame = useCallback((matchCfg: MatchConfig | null) => {
    const g = gameRef.current;
    setGameState(g && matchCfg ? createGameSnapshot(g, matchCfg) : null);
  }, []);

  const triggerBotTurn = useCallback(
    async (expectedSessionId: number, matchCfg: MatchConfig) => {
      const game = gameRef.current;
      if (!game || matchCfg.devTwoPlayer || game.isOver()) return;

      setBotThinking(true);
      setEngineError(null);
      const startedAt = Date.now();

      try {
        const resp = await botMutation.mutateAsync({
          fen: game.getPosition().toFen(),
          startFen: game.getStartFen(),
          movesUci: game.getMoves().map((m) => m.uci),
          botLevelId: matchCfg.botLevel.levelId,
        });

        const elapsed = Date.now() - startedAt;
        if (!settings.reducedMotion && elapsed < MIN_BOT_TURN_PACE_MS) {
          await new Promise((r) => window.setTimeout(r, MIN_BOT_TURN_PACE_MS - elapsed));
        }

        if (sessionIdRef.current !== expectedSessionId || game.isOver()) {
          return;
        }
        const move = findLegalMoveByUci(game.getPosition(), resp.moveUci);
        if (!move) {
          throw new Error(`Nước đi từ Bot không hợp lệ: ${resp.moveUci}`);
        }
        const pm = game.playMove(move, elapsed);
        turnStartMsRef.current = Date.now();
        setBotThinking(false);
        sound.playPlayedMove(pm, false, game.isOver());
        syncGame(matchCfg);

        const openingCtx = inspectGameOpening(game.getStartFen(), game.getMoves());
        liveMutation.mutate(
          {
            fenBefore: pm.fenBefore,
            fenAfter: pm.fenAfter,
            moveUci: pm.uci,
            san: pm.san,
            ply: pm.ply,
            legalMovesCountBefore: pm.legalMovesCountBefore,
            stillInOpeningTheory: openingCtx.inTheoryNow,
            isMate: pm.mate,
            prevOpponentClassification: null,
          },
          {
            onSuccess(v) {
              if (sessionIdRef.current === expectedSessionId) {
                setLastOppClass(v.classification);
              }
            },
          },
        );
      } catch (err) {
        if (sessionIdRef.current === expectedSessionId) {
          setBotThinking(false);
          setEngineError(err instanceof Error ? err.message : 'Lỗi kết nối Engine Bot');
        }
      }
    },
    [botMutation, liveMutation, settings.reducedMotion, sound, syncGame],
  );

  const startNewMatch = useCallback(
    (nextCfg: MatchConfig) => {
      sessionIdRef.current++;
      const sid = sessionIdRef.current;
      pvPlayback.stopPlayback();
      sandbox.exitSandbox();

      const game = new Game(START_FEN);
      gameRef.current = game;
      turnStartMsRef.current = Date.now();

      setConfig(nextCfg);
      setFlipped(!nextCfg.devTwoPlayer && nextCfg.playerColor === 'b');
      setBotThinking(false);
      setEngineError(null);
      setDrawNotice(null);
      setLiveVerdict(null);
      setLastOppClass(null);
      setOpeningArrow(null);
      syncGame(nextCfg);
      sound.playClip('game-start');

      if (!nextCfg.devTwoPlayer && game.getSideToMove() !== nextCfg.playerColor) {
        void triggerBotTurn(sid, nextCfg);
      }
    },
    [pvPlayback, sandbox, sound, syncGame, triggerBotTurn],
  );

  const playHumanMove = useCallback(
    (move: Move) => {
      if (pvPlayback.isPlaying) {
        pvPlayback.stopPlayback();
        return;
      }
      if (sandbox.active) {
        sandbox.playMove(move);
        return;
      }
      const game = gameRef.current;
      if (!game || !config || botThinking || game.isOver()) return;

      setOpeningArrow(null);
      setDrawNotice(null);
      setEngineError(null);

      const prevOpening = inspectGameOpening(game.getStartFen(), game.getMoves());
      const thinkMs = Date.now() - turnStartMsRef.current;
      const pm = game.playMove(move, thinkMs);
      turnStartMsRef.current = Date.now();

      const isSelf = !config.devTwoPlayer || pm.side === 'w';
      sound.playPlayedMove(pm, isSelf, game.isOver());
      syncGame(config);

      const sid = sessionIdRef.current;
      liveMutation.mutate(
        {
          fenBefore: pm.fenBefore,
          fenAfter: pm.fenAfter,
          moveUci: pm.uci,
          san: pm.san,
          ply: pm.ply,
          legalMovesCountBefore: pm.legalMovesCountBefore,
          stillInOpeningTheory: prevOpening.inTheoryNow,
          isMate: pm.mate,
          prevOpponentClassification: lastOppClass,
        },
        {
          onSuccess(verdict) {
            if (sessionIdRef.current !== sid || sandbox.active) return;
            setLiveVerdict({ targetSq: pm.move.to, verdict });
            sound.playMoveRating(verdict.classification);
          },
        },
      );

      if (!game.isOver() && !config.devTwoPlayer) {
        void triggerBotTurn(sid, config);
      }
    },
    [botThinking, config, lastOppClass, liveMutation, pvPlayback, sandbox, sound, syncGame, triggerBotTurn],
  );

  const undoTurn = useCallback(() => {
    if (sandbox.active) {
      sandbox.stepBack();
      return;
    }
    const game = gameRef.current;
    if (!game || !config || botThinking) return;
    if (!game.canUndoForPlayer(config.playerColor, config.devTwoPlayer)) return;
    const undone = game.undoTurnForPlayer(config.playerColor, config.devTwoPlayer);
    if (undone.length === 0) return;

    turnStartMsRef.current = Date.now();
    setLiveVerdict(null);
    setLastOppClass(null);
    setEngineError(null);
    setDrawNotice(null);
    setOpeningArrow(null);
    sound.playClip('move-self');
    syncGame(config);
  }, [botThinking, config, sandbox, sound, syncGame]);

  const redoTurn = useCallback(() => {
    if (sandbox.active) {
      sandbox.stepForward();
      return;
    }
    const game = gameRef.current;
    if (!game || !config || botThinking || !game.canRedoTurn()) return;
    const redone = game.redoLastTurn();
    if (redone.length === 0) return;

    const last = redone[redone.length - 1]!;
    const isSelf = !config.devTwoPlayer ? last.side === config.playerColor : last.side === 'w';
    sound.playPlayedMove(last, isSelf, game.isOver());
    setLiveVerdict(null);
    setOpeningArrow(null);
    syncGame(config);
  }, [botThinking, config, sandbox, sound, syncGame]);

  const resignMatch = useCallback(() => {
    const game = gameRef.current;
    if (!game || !config || game.isOver()) return;
    const loser = config.devTwoPlayer ? game.getSideToMove() : config.playerColor;
    game.resign(loser);
    sound.playClip('game-end');
    syncGame(config);
  }, [config, sound, syncGame]);

  const offerDraw = useCallback(async () => {
    const game = gameRef.current;
    if (!game || !config || botThinking || sandbox.active || game.isOver()) return;
    if (config.devTwoPlayer) {
      game.agreeDraw();
      sound.playClip('game-end');
      syncGame(config);
      return;
    }
    setDrawNotice('Đang gửi lời đề nghị hòa cho Bot...');
    try {
      const resp = await drawMutation.mutateAsync({
        fen: game.getPosition().toFen(),
        movesCount: game.getMoves().length,
      });
      if (resp.accepted) {
        game.agreeDraw();
        sound.playClip('game-end');
        setDrawNotice(null);
        syncGame(config);
      } else {
        setDrawNotice(resp.reason);
      }
    } catch (err) {
      setDrawNotice(err instanceof Error ? err.message : 'Không xét được đề nghị hòa');
    }
  }, [botThinking, config, drawMutation, sandbox.active, sound, syncGame]);

  const toggleSandbox = useCallback(
    (beforeBotMove = false) => {
      const game = gameRef.current;
      if (!game || !config || botThinking) return;
      pvPlayback.stopPlayback();

      if (sandbox.active && !beforeBotMove) {
        sandbox.exitSandbox();
        return;
      }

      const moves = game.getMoves();
      const lastOppMove = config.devTwoPlayer
        ? moves[moves.length - 1]
        : [...moves].reverse().find((m) => m.side !== config.playerColor);

      if (beforeBotMove && lastOppMove) {
        sandbox.enterSandbox(
          lastOppMove.fenBefore,
          `Mốc: Trước nước ${lastOppMove.side === 'w' ? 'Trắng' : 'Đen'} (${lastOppMove.san})`,
          true,
        );
      } else {
        sandbox.enterSandbox(
          game.getPosition().copy(),
          `Mốc: Thế cờ hiện tại (nước ${Math.floor(moves.length / 2) + 1})`,
          false,
        );
      }
    },
    [botThinking, config, pvPlayback, sandbox],
  );

  const exportSessionReviewSeed = useCallback((): ReviewSessionSeed | null => {
    const game = gameRef.current;
    if (!game || !config) return null;
    const whiteName = config.devTwoPlayer
      ? 'Người chơi Trắng (Dev)'
      : config.playerColor === 'w'
        ? 'Bạn'
        : `Bot ${config.botLevel.name}`;
    const blackName = config.devTwoPlayer
      ? 'Người chơi Đen (Dev)'
      : config.playerColor === 'b'
        ? 'Bạn'
        : `Bot ${config.botLevel.name}`;
    const term = game.getTermination();
    const resToken =
      game.getResult() === 'WHITE_WIN'
        ? '1-0'
        : game.getResult() === 'BLACK_WIN'
          ? '0-1'
          : game.getResult() === 'DRAW'
            ? '1/2-1/2'
            : '*';
    return {
      whiteName,
      blackName,
      playerColor: config.playerColor,
      startFen: game.getStartFen(),
      resultText: term ? `${resToken} (${term})` : resToken,
      moves: [...game.getMoves()],
    };
  }, [config]);

  const openingContext = useMemo(() => {
    if (!gameState) return inspectGameOpening(START_FEN, []);
    return inspectGameOpening(gameState.startFen, gameState.moves);
  }, [gameState]);

  const canUndo =
    !!gameState && !!config && !botThinking && !sandbox.active && gameState.canUndoBase;
  const canRedo = !!gameState && !!config && !botThinking && !sandbox.active && gameState.canRedoBase;

  return {
    config,
    gameState,
    flipped,
    setFlipped,
    botThinking,
    engineError,
    drawNotice,
    liveVerdict,
    openingContext,
    openingArrow,
    setOpeningArrow,
    canUndo,
    canRedo,
    isDrawPending: drawMutation.isPending,
    isLiveEvalPending: liveMutation.isPending,
    sandbox,
    pvPlayback,
    sound,
    startNewMatch,
    playHumanMove,
    undoTurn,
    redoTurn,
    resignMatch,
    offerDraw,
    toggleSandbox,
    retryBotTurn: () => {
      if (config) void triggerBotTurn(sessionIdRef.current, config);
    },
    exportSessionReviewSeed,
  };
}
