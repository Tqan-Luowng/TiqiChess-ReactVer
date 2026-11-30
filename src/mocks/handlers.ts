import { http, HttpResponse } from 'msw';
import {
  MOVE_CLASSIFICATION_META,
  classifyMoveV2,
  createEmptyClassificationCounts,
  expectedPointsFromCp,
  expectedPointsLoss,
  gameAccuracyCaps2,
  isMaterialSacrifice,
  lookupOpening,
  moveAccuracyFromEpLoss,
  winPercentFromCp,
  type AnalyzedMove,
  type MoveClassificationCode,
} from '../shared/analysis/index.ts';
import {
  COLOR_VIETNAMESE_NAME,
  PIECE_MATERIAL_VALUE,
  START_FEN,
  findLegalMoveByUci,
  generateLegalMoves,
  getPieceInfo,
  moveToUci,
  oppositeColor,
  parseFen,
  toAlgebraic,
  toSan,
  type Move,
  type Position,
} from '../shared/chess/index.ts';
import { BOT_LEVEL_CATALOG } from '../shared/bots/botCatalog.ts';
import type {
  BotMoveRequestDto,
  FullReviewRequestDto,
  LiveMoveRequestDto,
  SandboxAnalysisRequestDto,
} from '../services/apiClient.ts';

function heuristicWhiteCp(pos: Position): number {
  let score = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = pos.getPiece(sq);
    if (!p) continue;
    const info = getPieceInfo(p);
    const val = PIECE_MATERIAL_VALUE[info.type] * 100;
    score += info.color === 'w' ? val : -val;
  }
  return score;
}

function pickBestHeuristicMove(pos: Position): Move {
  const legal = generateLegalMoves(pos);
  if (legal.length === 0) throw new Error('Không còn nước đi hợp lệ');
  let best = legal[0]!;
  let bestScore = -Infinity;
  const mover = pos.getSideToMove();
  const enemy = oppositeColor(mover);

  for (const m of legal) {
    let score = 0;
    const cap = pos.getPiece(m.to);
    if (cap) score += PIECE_MATERIAL_VALUE[getPieceInfo(cap).type] * 120;
    if (m.promotion) score += PIECE_MATERIAL_VALUE[m.promotion] * 100;
    const copy = pos.copy();
    copy.makeMove(m);
    if (copy.isInCheck(enemy)) score += 45;
    if (copy.isSquareAttacked(m.to, enemy)) score -= 60;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

export const handlers = [
  http.get('/api/health', () => {
    return HttpResponse.json({
      status: 'degraded',
      stockfishAvailable: false,
      engineName: 'MSW Mock Engine',
      message: 'Đang chạy chế độ Mock OpenAPI (MSW) — dùng bộ ước lượng nội bộ.',
    });
  }),

  http.get('/api/bots', () => {
    return HttpResponse.json({
      stockfishAvailable: false,
      bots: BOT_LEVEL_CATALOG,
    });
  }),

  http.post('/api/match/bot-move', async ({ request }) => {
    const body = (await request.json()) as BotMoveRequestDto;
    const pos = parseFen(body.fen);
    const legal = generateLegalMoves(pos);
    if (legal.length === 0) {
      return HttpResponse.json(
        { error: 'Không còn nước đi hợp lệ', code: 'NO_LEGAL_MOVES' },
        { status: 400 },
      );
    }
    const chosen =
      body.botLevelId === 0
        ? legal[Math.floor(Math.random() * legal.length)]!
        : pickBestHeuristicMove(pos);
    return HttpResponse.json({
      moveUci: moveToUci(chosen),
      san: toSan(pos, chosen, legal),
      thinkTimeMs: 45,
      engineMode: 'heuristic-fallback',
    });
  }),

  http.post('/api/match/offer-draw', async ({ request }) => {
    const body = (await request.json()) as { fen: string; movesCount: number };
    if (body.movesCount < 60) {
      return HttpResponse.json({
        accepted: false,
        cpWhite: 0,
        reason: 'Bot từ chối hòa (chỉ xét hòa từ sau nước 30 / 60 ply).',
      });
    }
    const pos = parseFen(body.fen);
    const cpWhite = heuristicWhiteCp(pos);
    const accepted = Math.abs(cpWhite) <= 50;
    return HttpResponse.json({
      accepted,
      cpWhite,
      reason: accepted
        ? 'Bot đồng ý hòa (thế cờ cân bằng trong ±0.5 tốt).'
        : 'Bot từ chối hòa (thế cờ hiện chưa cân bằng trong ±0.5 tốt).',
    });
  }),

  http.post('/api/analysis/live-move', async ({ request }) => {
    const body = (await request.json()) as LiveMoveRequestDto;
    const openingName = body.stillInOpeningTheory ? lookupOpening(body.fenAfter, body.ply) : null;
    if (openingName) {
      const meta = MOVE_CLASSIFICATION_META.BOOK;
      return HttpResponse.json({
        classification: 'BOOK',
        symbol: meta.symbol,
        vietnameseLabel: meta.vietnameseLabel,
        badgeColorHex: meta.badgeColorHex,
        bestMoveUci: body.moveUci,
        bestMoveSan: body.san,
        openingName,
        feedbackLine: `${body.san} — Nước lý thuyết chuẩn (${openingName})`,
      });
    }

    const posBefore = parseFen(body.fenBefore);
    const posAfter = parseFen(body.fenAfter);
    const mover = posBefore.getSideToMove();
    const bestMove = pickBestHeuristicMove(posBefore);
    const bestUci = moveToUci(bestMove);
    const bestSan = toSan(posBefore, bestMove);

    const cpBefore = mover === 'w' ? heuristicWhiteCp(posBefore) : -heuristicWhiteCp(posBefore);
    const cpAfter = mover === 'w' ? heuristicWhiteCp(posAfter) : -heuristicWhiteCp(posAfter);
    const playedMove = findLegalMoveByUci(posBefore, body.moveUci);
    const isSac = playedMove ? isMaterialSacrifice(posBefore, playedMove, posAfter) : false;

    const cls = classifyMoveV2({
      playedUci: body.moveUci,
      bestMoveUci: bestUci,
      legalMovesCountBefore: body.legalMovesCountBefore,
      epBeforeForMover: expectedPointsFromCp(cpBefore),
      epAfterForMover: expectedPointsFromCp(cpAfter),
      secondBestEpBeforeMover: null,
      mateBeforeForMover: null,
      mateAfterForMover: body.isMate ? 0 : null,
      isBookMove: false,
      isMaterialSacrifice: isSac,
      opponentPrevClass: body.prevOpponentClassification,
    });
    const meta = MOVE_CLASSIFICATION_META[cls];
    return HttpResponse.json({
      classification: cls,
      symbol: meta.symbol,
      vietnameseLabel: meta.vietnameseLabel,
      badgeColorHex: meta.badgeColorHex,
      bestMoveUci: bestUci,
      bestMoveSan: bestSan,
      openingName: null,
      feedbackLine: `${body.san} (${meta.symbol}) — ${meta.vietnameseLabel}.`,
    });
  }),

  http.post('/api/analysis/sandbox', async ({ request }) => {
    const body = (await request.json()) as SandboxAnalysisRequestDto;
    const pos = parseFen(body.targetFen);
    const stm = pos.getSideToMove();
    const legal = generateLegalMoves(pos);
    const whiteCp = heuristicWhiteCp(pos);
    const pawns = (whiteCp / 100).toFixed(1);
    const evalBadge = Math.abs(whiteCp) < 5 ? '0.0' : `${whiteCp >= 0 ? '+' : ''}${pawns}`;

    const lines = legal.slice(0, 3).map((m, idx) => {
      const san = toSan(pos, m, legal);
      const uci = moveToUci(m);
      return {
        rank: idx + 1,
        whiteCp,
        whiteMateIn: null,
        evalBadge,
        firstMoveUci: uci,
        firstMoveSan: san,
        firstFrom: toAlgebraic(m.from),
        firstTo: toAlgebraic(m.to),
        uciMoves: [uci],
        sanMoves: [san],
        formattedLine: `${pos.getFullmoveNumber()}${stm === 'w' ? '. ' : '... '}${san}`,
      };
    });

    return HttpResponse.json({
      targetFen: body.targetFen,
      sideToMove: stm,
      whiteCp,
      whiteMateIn: null,
      evalBadge,
      whiteWinPct: winPercentFromCp(whiteCp),
      testedMoveClass: body.lastStep ? 'GOOD' : null,
      verdictTitle: body.lastStep
        ? `${COLOR_VIETNAMESE_NAME[body.lastStep.mover]} đi thử ${body.lastStep.san}`
        : `Đang đứng ở mốc phân tích (${COLOR_VIETNAMESE_NAME[stm]} đi)`,
      tacticalSummary: 'Đang dùng phân tích dự phòng (MSW OpenAPI Mock).',
      detailNote: '',
      lines,
      engineAvailable: false,
    });
  }),

  http.post('/api/analysis/review', async ({ request }) => {
    const body = (await request.json()) as FullReviewRequestDto;
    const whiteCounts = createEmptyClassificationCounts();
    const blackCounts = createEmptyClassificationCounts();
    const analyzedMoves: AnalyzedMove[] = [];
    const whiteAccList: number[] = [];
    const whiteEpList: number[] = [];
    const blackAccList: number[] = [];
    const blackEpList: number[] = [];

    let detectedOpening: string | null = null;
    let stillInBook = body.startFen === START_FEN;

    for (const m of body.moves) {
      const posBefore = parseFen(m.fenBefore);
      const posAfter = parseFen(m.fenAfter);
      const mover = posBefore.getSideToMove();
      const cpBeforeWhite = heuristicWhiteCp(posBefore);
      const cpAfterWhite = heuristicWhiteCp(posAfter);
      const cpBeforeMover = mover === 'w' ? cpBeforeWhite : -cpBeforeWhite;
      const cpAfterMover = mover === 'w' ? cpAfterWhite : -cpAfterWhite;
      const epBefore = expectedPointsFromCp(cpBeforeMover);
      const epAfter = expectedPointsFromCp(cpAfterMover);
      const bestMove = pickBestHeuristicMove(posBefore);
      const bestUci = moveToUci(bestMove);

      let isBookMove = false;
      if (stillInBook) {
        const book = lookupOpening(m.fenAfter, m.ply);
        if (book) {
          isBookMove = true;
          detectedOpening = book;
        } else {
          stillInBook = false;
        }
      }

      const cls: MoveClassificationCode = classifyMoveV2({
        playedUci: m.uci,
        bestMoveUci: bestUci,
        legalMovesCountBefore: m.legalMovesCountBefore,
        epBeforeForMover: epBefore,
        epAfterForMover: epAfter,
        secondBestEpBeforeMover: null,
        mateBeforeForMover: null,
        mateAfterForMover: m.isMate ? 0 : null,
        isBookMove,
        isMaterialSacrifice: false,
        opponentPrevClass: null,
      });

      const epLoss = expectedPointsLoss(epBefore, epAfter, cls === 'BOOK' || cls === 'BEST');
      const acc = moveAccuracyFromEpLoss(epLoss);

      analyzedMoves.push({
        ply: m.ply,
        evalBeforeWhiteCp: cpBeforeWhite,
        evalAfterWhiteCp: cpAfterWhite,
        whiteMateInAfter: null,
        bestMoveUci: bestUci,
        winPctLoss: epLoss * 100,
        moveAccuracy: acc,
        classification: cls,
      });

      if (mover === 'w') {
        whiteAccList.push(acc);
        whiteEpList.push(expectedPointsFromCp(cpBeforeWhite));
        whiteCounts[cls] = (whiteCounts[cls] ?? 0) + 1;
      } else {
        blackAccList.push(acc);
        blackEpList.push(expectedPointsFromCp(cpBeforeWhite));
        blackCounts[cls] = (blackCounts[cls] ?? 0) + 1;
      }
    }

    return HttpResponse.json({
      openingName: detectedOpening,
      whiteAccuracy: gameAccuracyCaps2(whiteAccList, whiteEpList),
      blackAccuracy: gameAccuracyCaps2(blackAccList, blackEpList),
      whiteCounts,
      blackCounts,
      analyzedMoves,
      engineAvailable: false,
    });
  }),
];
