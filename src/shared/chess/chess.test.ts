import { describe, expect, it } from 'vitest';
import {
  Game,
  Position,
  START_FEN,
  exportPgn,
  parseFen,
  perft,
} from './index.js';
import {
  classifyFromCp,
  gameAccuracyCaps2,
  inspectGameOpening,
  moveAccuracyFromEpLoss,
} from '../analysis/index.js';

describe('TiqiChess Core Perft & Rules', () => {
  it('matches standard Perft counts from initial position (depth 1..3)', () => {
    const pos = Position.initial();
    const initialZobrist = pos.getZobristKey();

    expect(perft(pos, 1)).toBe(20);
    expect(perft(pos, 2)).toBe(400);
    expect(perft(pos, 3)).toBe(8_902);
    expect(pos.toFen()).toBe(START_FEN);
    expect(pos.getZobristKey()).toBe(initialZobrist);
    expect(pos.computeZobristKey()).toBe(initialZobrist);
  });

  it('matches Kiwipete Perft depth 1..2 (castling, en passant, promotions)', () => {
    const kiwipete = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
    const pos = parseFen(kiwipete);

    expect(perft(pos, 1)).toBe(48);
    expect(perft(pos, 2)).toBe(2_039);
    expect(pos.toFen()).toBe(kiwipete);
  });

  it('matches Position 3 (horizontal pin en-passant) Perft depth 1..3', () => {
    const pos3 = '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1';
    const pos = parseFen(pos3);
    expect(perft(pos, 1)).toBe(14);
    expect(perft(pos, 2)).toBe(191);
    expect(perft(pos, 3)).toBe(2_812);
  });

  it('supports Fool’s Mate checkmate, SAN, PGN, and Bot Undo/Redo turn semantics', () => {
    const game = new Game();
    game.playSan('f3');
    game.playSan('e5');
    game.playSan('g4');
    const mateMove = game.playSan('Qh4');

    expect(mateMove.san).toBe('Qh4#');
    expect(mateMove.mate).toBe(true);
    expect(game.isOver()).toBe(true);
    expect(game.getResult()).toBe('BLACK_WIN');
    expect(game.getTermination()).toBe('CHECKMATE');

    // Undo as White against Bot reverts 2 plies (Qh4# + g4)
    const undone = game.undoTurnForPlayer('w', false);
    expect(undone).toHaveLength(2);
    expect(game.isOver()).toBe(false);
    expect(game.getSideToMove()).toBe('w');

    // Redo restores the undone turn
    const redone = game.redoLastTurn();
    expect(redone).toHaveLength(2);
    expect(game.isOver()).toBe(true);

    const pgn = exportPgn({
      startFen: game.getStartFen(),
      moves: game.getMoves(),
      result: game.getResult(),
      termination: game.getTermination(),
      whiteName: 'Người chơi',
      blackName: 'Bot',
    });
    expect(pgn).toContain('[Result "0-1"]');
    expect(pgn).toContain('1. f3 e5 2. g4 Qh4# 0-1');
  });

  it('detects threefold repetition and insufficient material draws', () => {
    const repGame = new Game();
    const cycle = ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8'];
    for (const san of cycle) {
      repGame.playSan(san);
    }
    expect(repGame.isOver()).toBe(true);
    expect(repGame.getResult()).toBe('DRAW');
    expect(repGame.getTermination()).toBe('THREEFOLD');

    const kvk = new Game('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
    expect(kvk.isOver()).toBe(true);
    expect(kvk.getTermination()).toBe('INSUFFICIENT');
  });
});

describe('TiqiChess Analysis & OpeningBook Parity', () => {
  it('recognizes Italian Game in OpeningBook', () => {
    const g = new Game();
    for (const san of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']) {
      g.playSan(san);
    }
    const ctx = inspectGameOpening(g.getStartFen(), g.getMoves());
    expect(ctx.inTheoryNow).toBe(true);
    expect(ctx.currentOpeningName).toBe('Italian Game');
    expect(ctx.nextTheoryMoves.length).toBeGreaterThan(0);
  });

  it('computes CAPS2 accuracy and Chess.com V2 move classifications', () => {
    expect(moveAccuracyFromEpLoss(0)).toBe(100);
    expect(gameAccuracyCaps2([100, 95, 80], [0.5, 0.55, 0.52])).toBeGreaterThan(85);
    expect(
      classifyFromCp({
        playedUci: 'e2e4',
        bestMoveUci: 'e2e4',
        legalMovesCountBefore: 20,
        cpBeforeForMover: 30,
        cpAfterForMover: 30,
        secondBestCpBeforeMover: 10,
        opponentPrevClass: null,
      }),
    ).toBe('BEST');

    expect(
      classifyFromCp({
        playedUci: 'g2g4',
        bestMoveUci: 'e2e4',
        legalMovesCountBefore: 20,
        cpBeforeForMover: 30,
        cpAfterForMover: -350,
        secondBestCpBeforeMover: 20,
        opponentPrevClass: null,
      }),
    ).toBe('BLUNDER');
  });
});
