import {
  COLOR_VIETNAMESE_NAME,
  START_FEN,
  findLegalMoveByUci,
  generateLegalMoves,
  moveToUci,
  oppositeColor,
  parseFen,
  toAlgebraic,
  toSan,
  type Color,
  type PlayedMove,
  type Position,
} from '../../../src/shared/chess/index.js';
import {
  expectedPointsLoss,
  gameAccuracyCaps2,
  moveAccuracyFromEpLoss,
  winPercentFromCp,
  clamp,
} from '../../../src/shared/analysis/accuracyCalculator.js';
import { classifyMoveV2 } from '../../../src/shared/analysis/moveClassifier.js';
import { lookupOpening } from '../../../src/shared/analysis/openingBook.js';
import { extractControlDelta } from '../../../src/shared/analysis/positionInsights.js';
import { isMaterialSacrifice } from '../../../src/shared/analysis/sacrificeDetector.js';
import {
  MOVE_CLASSIFICATION_META,
  createEmptyClassificationCounts,
  type AnalyzedMove,
  type GameAnalysisResult,
  type LiveMoveVerdictDto,
  type MoveClassificationCode,
  type PvLineDto,
  type SandboxAnalysisDto,
} from '../../../src/shared/analysis/types.js';
import {
  MATE_EQUIVALENT_CP,
  effectiveCpForPerspective,
  expectedPointsForPerspective,
  mateInForPerspective,
  secondExpectedPointsForPerspective,
  type EngineEvaluation,
} from '../models/evaluation.js';
import type {
  FullReviewRequest,
  LiveMoveRequest,
  SandboxAnalysisRequest,
} from '../models/schemas.js';
import { stockfishRunner } from './stockfishRunner.js';

const MAX_CACHE = 180;
const sandboxEvalCache = new Map<string, { evaluation: EngineEvaluation; usedStockfish: boolean }>();

async function analyseCached(fen: string, depth: number, moveTimeMs: number, multiPv: number) {
  const key = `${fen}|${depth}|${moveTimeMs}|${multiPv}`;
  const existing = sandboxEvalCache.get(key);
  if (existing) {
    sandboxEvalCache.delete(key);
    sandboxEvalCache.set(key, existing);
    return existing;
  }
  const computed = await stockfishRunner.analyseFen(fen, { depth, moveTimeMs, multiPv });
  sandboxEvalCache.set(key, computed);
  if (sandboxEvalCache.size > MAX_CACHE) {
    const oldestKey = sandboxEvalCache.keys().next().value;
    if (oldestKey) sandboxEvalCache.delete(oldestKey);
  }
  return computed;
}

export function formatWhiteEvalBadge(whiteCp: number, whiteMateIn: number | null): string {
  if (whiteMateIn !== null) {
    if (whiteMateIn === 0) return whiteCp >= 0 ? '+#' : '-#';
    return `${whiteMateIn > 0 ? '+M' : '-M'}${Math.abs(whiteMateIn)}`;
  }
  const pawns = whiteCp / 100.0;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns >= 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

function formatPvNotation(startPos: Position, sans: readonly string[]): string {
  if (sans.length === 0) return '';
  const parts: string[] = [];
  let moveNo = Math.max(1, startPos.getFullmoveNumber());
  let side = startPos.getSideToMove();

  for (let i = 0; i < sans.length; i++) {
    const san = sans[i]!;
    if (side === 'w') {
      parts.push(`${moveNo}. ${san}`);
    } else {
      if (i === 0) parts.push(`${moveNo}... ${san}`);
      else parts.push(san);
      moveNo++;
    }
    side = oppositeColor(side);
  }
  return parts.join(' ');
}

function buildPvLines(pos: Position, evalData: EngineEvaluation): PvLineDto[] {
  const out: PvLineDto[] = [];
  const source =
    evalData.candidateLines.length > 0
      ? evalData.candidateLines
      : evalData.bestMoveUci
        ? [
            {
              multipvRank: 1,
              moveUci: evalData.bestMoveUci,
              whiteCp: evalData.whiteScoreCp,
              whiteMate: evalData.whiteMateIn,
              whiteExpectedPoints: evalData.whiteExpectedPoints,
              pv: evalData.pvUci.length > 0 ? evalData.pvUci : [evalData.bestMoveUci],
            },
          ]
        : [];

  for (const cand of source) {
    if (out.length >= 3) break;
    const rawPv = cand.pv.length > 0 ? cand.pv : [cand.moveUci];
    const sim = pos.copy();
    const ucis: string[] = [];
    const sans: string[] = [];
    let firstFrom = '';
    let firstTo = '';

    for (const uci of rawPv) {
      if (ucis.length >= 6) break;
      const m = findLegalMoveByUci(sim, uci);
      if (!m) break;
      if (!firstFrom) {
        firstFrom = toAlgebraic(m.from);
        firstTo = toAlgebraic(m.to);
      }
      ucis.push(moveToUci(m));
      sans.push(toSan(sim, m));
      sim.makeMove(m);
    }
    if (ucis.length === 0) continue;

    out.push({
      rank: out.length + 1,
      whiteCp: cand.whiteCp,
      whiteMateIn: cand.whiteMate,
      evalBadge: formatWhiteEvalBadge(cand.whiteCp, cand.whiteMate),
      firstMoveUci: ucis[0]!,
      firstMoveSan: sans[0]!,
      firstFrom,
      firstTo,
      uciMoves: ucis,
      sanMoves: sans,
      formattedLine: formatPvNotation(pos, sans),
    });
  }
  return out;
}

function buildLiveFeedbackLine(playedSan: string, cls: MoveClassificationCode, bestSan: string): string {
  const sameAsBest = playedSan === bestSan;
  switch (cls) {
    case 'BRILLIANT':
      return `${playedSan} (!!) — Nước thí quân thiên tài! Mở toang thế trận đối phương.`;
    case 'GREAT':
      return `${playedSan} (!) — Nước đi sắc sảo duy nhất giữ ưu thế then chốt.`;
    case 'BEST':
      return `${playedSan} (★) — Nước đi tối ưu nhất của thế cờ!`;
    case 'EXCELLENT':
      return `${playedSan} (✓) — Nước đi rất chuẩn xác, duy trì tốt thế trận.`;
    case 'GOOD':
      return `${playedSan} — Nước đi ổn định${sameAsBest ? '.' : ` (${bestSan} nhỉnh hơn nhẹ).`}`;
    case 'BOOK':
      return `${playedSan} — Nước lý thuyết khai cuộc chuẩn.`;
    case 'FORCED':
      return `${playedSan} — Nước đi bắt buộc duy nhất.`;
    case 'INACCURACY':
      return `${playedSan} (?!) — Hơi thiếu chính xác; nước ${bestSan} chủ động hơn.`;
    case 'MISTAKE':
      return `${playedSan} (?) — Nước đi sai lầm chiến thuật; nên đi ${bestSan}.`;
    case 'MISS':
      return `${playedSan} (✕) — Bỏ lỡ thời cơ quan trọng! Đáng ra nên đi ${bestSan}.`;
    case 'BLUNDER':
      return `${playedSan} (??) — Sai lầm nghiêm trọng làm tụt thế cờ! Nên đi ${bestSan}.`;
  }
}

export async function evaluateDrawOffer(fen: string, movesCount: number) {
  if (movesCount < 60) {
    return {
      accepted: false,
      cpWhite: 0,
      reason: 'Bot từ chối hòa (chỉ xét hòa từ sau nước 30 / 60 ply).',
    };
  }
  const { evaluation } = await analyseCached(fen, 10, 220, 1);
  const cp = effectiveCpForPerspective(evaluation.whiteScoreCp, evaluation.whiteMateIn, 'w');
  const accepted = Math.abs(cp) <= 50;
  return {
    accepted,
    cpWhite: cp,
    reason: accepted
      ? 'Bot đồng ý hòa (thế cờ cân bằng trong ±0.5 tốt).'
      : 'Bot từ chối hòa (thế cờ hiện chưa cân bằng trong ±0.5 tốt).',
  };
}

export async function evaluateLiveMove(req: LiveMoveRequest): Promise<LiveMoveVerdictDto> {
  const openingName = req.stillInOpeningTheory ? lookupOpening(req.fenAfter, req.ply) : null;
  if (openingName) {
    const meta = MOVE_CLASSIFICATION_META.BOOK;
    return {
      classification: 'BOOK',
      symbol: meta.symbol,
      vietnameseLabel: meta.vietnameseLabel,
      badgeColorHex: meta.badgeColorHex,
      bestMoveUci: req.moveUci,
      bestMoveSan: req.san,
      openingName,
      feedbackLine: `${req.san} — Nước lý thuyết chuẩn (${openingName})`,
    };
  }

  const posBefore = parseFen(req.fenBefore);
  const posAfter = parseFen(req.fenAfter);
  const mover: Color = posBefore.getSideToMove();
  const move = findLegalMoveByUci(posBefore, req.moveUci);

  const beforeRes = await analyseCached(req.fenBefore, 12, 210, 2);
  const afterEval: EngineEvaluation = req.isMate
    ? {
        whiteScoreCp: mover === 'w' ? MATE_EQUIVALENT_CP : -MATE_EQUIVALENT_CP,
        whiteMateIn: 0,
        bestMoveUci: null,
        pvUci: [],
        secondWhiteScoreCp: null,
        secondWhiteMateIn: null,
        whiteExpectedPoints: mover === 'w' ? 1.0 : 0.0,
        secondWhiteExpectedPoints: null,
        candidateLines: [],
      }
    : (await analyseCached(req.fenAfter, 12, 150, 1)).evaluation;

  const epBefore = expectedPointsForPerspective(beforeRes.evaluation, mover);
  const epAfter = expectedPointsForPerspective(afterEval, mover);
  const secondEp = secondExpectedPointsForPerspective(beforeRes.evaluation, mover);
  const mateBefore = mateInForPerspective(beforeRes.evaluation.whiteMateIn, mover);
  const mateAfter = mateInForPerspective(afterEval.whiteMateIn, mover);
  const isSacrifice = move ? isMaterialSacrifice(posBefore, move, posAfter) : false;

  const cls = classifyMoveV2({
    playedUci: req.moveUci,
    bestMoveUci: beforeRes.evaluation.bestMoveUci,
    legalMovesCountBefore: req.legalMovesCountBefore,
    epBeforeForMover: epBefore,
    epAfterForMover: epAfter,
    secondBestEpBeforeMover: secondEp,
    mateBeforeForMover: mateBefore,
    mateAfterForMover: mateAfter,
    isBookMove: false,
    isMaterialSacrifice: isSacrifice,
    opponentPrevClass: req.prevOpponentClassification,
  });

  const bestUci = beforeRes.evaluation.bestMoveUci ?? req.moveUci;
  let bestSan = req.san;
  const bestMove = findLegalMoveByUci(posBefore, bestUci);
  if (bestMove) {
    bestSan = toSan(posBefore, bestMove);
  }

  const meta = MOVE_CLASSIFICATION_META[cls];
  return {
    classification: cls,
    symbol: meta.symbol,
    vietnameseLabel: meta.vietnameseLabel,
    badgeColorHex: meta.badgeColorHex,
    bestMoveUci: bestUci,
    bestMoveSan: bestSan,
    openingName: null,
    feedbackLine: buildLiveFeedbackLine(req.san, cls, bestSan),
  };
}

export async function analyzeSandboxPosition(req: SandboxAnalysisRequest): Promise<SandboxAnalysisDto> {
  const pos = parseFen(req.targetFen);
  const stm = pos.getSideToMove();
  const legal = generateLegalMoves(pos);

  if (legal.length === 0) {
    const inCheck = pos.isInCheck(stm);
    const whiteCp = inCheck ? (stm === 'w' ? -MATE_EQUIVALENT_CP : MATE_EQUIVALENT_CP) : 0;
    const mate = inCheck ? 0 : null;
    const badge = inCheck ? (stm === 'w' ? '-#' : '+#') : '0.0';
    const title = inCheck
      ? `Chiếu hết! ${COLOR_VIETNAMESE_NAME[oppositeColor(stm)]} giành chiến thắng.`
      : 'Hòa cờ (Hết nước đi hợp lệ).';
    return {
      targetFen: req.targetFen,
      sideToMove: stm,
      whiteCp,
      whiteMateIn: mate,
      evalBadge: badge,
      whiteWinPct: inCheck ? (stm === 'w' ? 0.0 : 100.0) : 50.0,
      testedMoveClass: null,
      verdictTitle: title,
      tacticalSummary: 'Thế cờ giả định đã kết thúc. Bạn có thể bấm Lùi để kiểm tra phương án khác.',
      detailNote: '',
      lines: [],
      engineAvailable: true,
    };
  }

  const { evaluation: currentEval, usedStockfish } = await analyseCached(req.targetFen, 13, 300, 3);
  const pvLines = buildPvLines(pos, currentEval);

  const whiteCp = currentEval.whiteScoreCp;
  const whiteMate = currentEval.whiteMateIn;
  const evalBadge = formatWhiteEvalBadge(whiteCp, whiteMate);
  const whiteWinPct =
    whiteMate !== null
      ? whiteMate > 0
        ? 100.0
        : whiteMate < 0
          ? 0.0
          : 50.0
      : winPercentFromCp(whiteCp);

  const step = req.lastStep;
  if (!step) {
    const top = pvLines[0] ?? null;
    const title = `Đang đứng ở mốc phân tích (${COLOR_VIETNAMESE_NAME[stm]} đi)`;
    const summary = top
      ? `${usedStockfish ? 'Stockfish 19' : 'Phân tích dự phòng'} đề xuất mạnh nhất: ${top.firstMoveSan} (${top.evalBadge}). Bấm Xem trên từng biến hoặc kéo thử bất kỳ quân nào!`
      : 'Kéo thử bất kỳ quân nào trên bàn cờ để xem phản hồi.';
    const detail = top && top.formattedLine ? `Biến chính: ${top.formattedLine}` : '';
    return {
      targetFen: req.targetFen,
      sideToMove: stm,
      whiteCp,
      whiteMateIn: whiteMate,
      evalBadge,
      whiteWinPct,
      testedMoveClass: null,
      verdictTitle: title,
      tacticalSummary: summary,
      detailNote: detail,
      lines: pvLines,
      engineAvailable: usedStockfish,
    };
  }

  const posBefore = parseFen(step.fenBefore);
  const { evaluation: evalBefore } = await analyseCached(step.fenBefore, 13, 300, 3);
  const mover = step.mover;
  const playedMove = findLegalMoveByUci(posBefore, step.uci);

  const epBefore = expectedPointsForPerspective(evalBefore, mover);
  const epAfter = expectedPointsForPerspective(currentEval, mover);
  const secondEp = secondExpectedPointsForPerspective(evalBefore, mover);
  const mateBefore = mateInForPerspective(evalBefore.whiteMateIn, mover);
  const mateAfter = mateInForPerspective(currentEval.whiteMateIn, mover);
  const isSacrifice = playedMove ? isMaterialSacrifice(posBefore, playedMove, pos) : false;

  const cls = classifyMoveV2({
    playedUci: step.uci,
    bestMoveUci: evalBefore.bestMoveUci,
    legalMovesCountBefore: step.legalMovesBefore,
    epBeforeForMover: epBefore,
    epAfterForMover: epAfter,
    secondBestEpBeforeMover: secondEp,
    mateBeforeForMover: mateBefore,
    mateAfterForMover: mateAfter,
    isBookMove: false,
    isMaterialSacrifice: isSacrifice,
    opponentPrevClass: null,
  });

  let bestBeforeSan = step.san;
  if (evalBefore.bestMoveUci) {
    const bm = findLegalMoveByUci(posBefore, evalBefore.bestMoveUci);
    if (bm) bestBeforeSan = toSan(posBefore, bm);
  }

  const moverCpBefore = mover === 'w' ? evalBefore.whiteScoreCp : -evalBefore.whiteScoreCp;
  const moverCpAfter = mover === 'w' ? whiteCp : -whiteCp;
  const cpLoss = Math.max(0, moverCpBefore - moverCpAfter);

  const replyLine = pvLines[0] ?? null;
  const delta = playedMove ? extractControlDelta(posBefore, playedMove) : null;
  const meta = MOVE_CLASSIFICATION_META[cls];
  const oppName = COLOR_VIETNAMESE_NAME[oppositeColor(mover)];
  const refutation = replyLine ? replyLine.firstMoveSan : '';

  let tacticalSummary: string;
  if (mateAfter !== null && mateAfter < 0) {
    tacticalSummary = `Nguy hiểm! Nước ${step.san} để ${oppName} ép chiếu hết trong ${Math.abs(mateAfter)} nước${
      refutation ? ` bắt đầu bằng ${refutation}.` : '.'
    }`;
  } else if (mateBefore !== null && mateBefore > 0 && (mateAfter === null || mateAfter <= 0)) {
    tacticalSummary = `Bỏ lỡ đòn chiếu hết trong ${mateBefore} nước! Đáng ra nên đi ${bestBeforeSan}.`;
  } else if (cls === 'BLUNDER' || cls === 'MISTAKE' || cls === 'MISS') {
    const lossStr = (cpLoss / 100.0).toFixed(1);
    tacticalSummary = `Thế cờ tụt khoảng -${lossStr} tốt${
      refutation ? ` vì ${oppName} phản đòn ngay bằng ${refutation}` : ''
    }${
      delta && delta.undefendedFriendlyPieces.length > 0
        ? ` (lộ điểm yếu ở ${delta.undefendedFriendlyPieces[0]})`
        : ''
    }. Phương án tốt nhất trước đó là ${bestBeforeSan}.`;
  } else if (cls === 'INACCURACY') {
    tacticalSummary = `Hơi kém sắc hơn ${bestBeforeSan} (~-${(cpLoss / 100.0).toFixed(1)} tốt). Đối phương đáp trả tốt nhất bằng ${refutation || 'nước phòng thủ'}.`;
  } else if (cls === 'BRILLIANT' || cls === 'GREAT' || cls === 'BEST') {
    const pressure =
      delta && delta.newlyThreatenedPieces.length > 0
        ? `Tạo sức ép trực tiếp lên ${delta.newlyThreatenedPieces.join(', ')}. `
        : '';
    const replyText = refutation ? `${oppName} buộc phải đối phó bằng ${refutation}.` : '';
    tacticalSummary = `Chuẩn xác! ${pressure}${replyText}`.trim();
  } else {
    tacticalSummary = `Nước đi ổn định${bestBeforeSan === step.san ? '' : ` (${bestBeforeSan} nhỉnh hơn nhẹ)`}${
      refutation ? `. Đối phương đáp trả tốt nhất bằng ${refutation}.` : '.'
    }`;
  }

  const detailParts: string[] = [];
  if (delta && delta.newlyControlled.length > 0) {
    detailParts.push(`Chiếm thêm ô: ${delta.newlyControlled.join(', ')}`);
  }
  if (delta && delta.undefendedFriendlyPieces.length > 0) {
    detailParts.push(`Quân bị mỏng bảo vệ: ${delta.undefendedFriendlyPieces.join(', ')}`);
  }
  if (replyLine && replyLine.formattedLine) {
    detailParts.push(`Phản đòn dự kiến: ${replyLine.formattedLine}`);
  } else if (bestBeforeSan !== step.san) {
    detailParts.push(`Gợi ý thay thế: ${bestBeforeSan}`);
  }

  return {
    targetFen: req.targetFen,
    sideToMove: stm,
    whiteCp,
    whiteMateIn: whiteMate,
    evalBadge,
    whiteWinPct: clamp(whiteWinPct, 0, 100),
    testedMoveClass: cls,
    verdictTitle: `${COLOR_VIETNAMESE_NAME[mover]} đi thử ${step.san}  —  ${meta.symbol} ${meta.vietnameseLabel}`,
    tacticalSummary,
    detailNote: detailParts.join('  ·  '),
    lines: pvLines,
    engineAvailable: usedStockfish,
  };
}

export async function analyzeFullReview(req: FullReviewRequest): Promise<GameAnalysisResult> {
  const total = req.moves.length;
  const whiteCounts = createEmptyClassificationCounts();
  const blackCounts = createEmptyClassificationCounts();

  if (total === 0) {
    return {
      openingName: null,
      whiteAccuracy: 100.0,
      blackAccuracy: 100.0,
      whiteCounts,
      blackCounts,
      analyzedMoves: [],
      engineAvailable: true,
    };
  }

  const positionsBefore: Position[] = [];
  const evals: EngineEvaluation[] = [];
  let anyStockfish = false;

  for (const m of req.moves) {
    positionsBefore.push(parseFen(m.fenBefore));
    const res = await analyseCached(m.fenBefore, 12, 160, 2);
    if (res.usedStockfish) anyStockfish = true;
    evals.push(res.evaluation);
  }
  const finalFen = req.moves[total - 1]!.fenAfter;
  positionsBefore.push(parseFen(finalFen));
  const finalRes = await analyseCached(finalFen, 12, 140, 1);
  if (finalRes.usedStockfish) anyStockfish = true;
  evals.push(finalRes.evaluation);

  const analyzedMoves: AnalyzedMove[] = [];
  const whiteAccList: number[] = [];
  const whiteEpList: number[] = [];
  const blackAccList: number[] = [];
  const blackEpList: number[] = [];

  let detectedOpening: string | null = null;
  let stillInBook = req.startFen === START_FEN;
  let prevClass: MoveClassificationCode | null = null;

  for (let i = 0; i < total; i++) {
    const m = req.moves[i]!;
    const posBefore = positionsBefore[i]!;
    const posAfter = positionsBefore[i + 1]!;
    const evalBefore = evals[i]!;
    const evalAfter = evals[i + 1]!;
    const mover = posBefore.getSideToMove();

    const epBefore = expectedPointsForPerspective(evalBefore, mover);
    const epAfter = expectedPointsForPerspective(evalAfter, mover);
    const secondEp = secondExpectedPointsForPerspective(evalBefore, mover);
    const mateBefore = mateInForPerspective(evalBefore.whiteMateIn, mover);
    const mateAfter = mateInForPerspective(evalAfter.whiteMateIn, mover);

    let isBookMove = false;
    if (stillInBook) {
      const bookName = lookupOpening(m.fenAfter, m.ply);
      if (bookName) {
        isBookMove = true;
        detectedOpening = bookName;
      } else {
        stillInBook = false;
      }
    }

    const isBestMove =
      evalBefore.bestMoveUci !== null &&
      m.uci.toLowerCase() === evalBefore.bestMoveUci.toLowerCase();

    const parsedMove = findLegalMoveByUci(posBefore, m.uci);
    const isSacrifice =
      !isBookMove && parsedMove !== null && isMaterialSacrifice(posBefore, parsedMove, posAfter);

    const cls = classifyMoveV2({
      playedUci: m.uci,
      bestMoveUci: evalBefore.bestMoveUci,
      legalMovesCountBefore: m.legalMovesCountBefore,
      epBeforeForMover: epBefore,
      epAfterForMover: epAfter,
      secondBestEpBeforeMover: secondEp,
      mateBeforeForMover: mateBefore,
      mateAfterForMover: mateAfter,
      isBookMove,
      isMaterialSacrifice: isSacrifice,
      opponentPrevClass: prevClass,
    });
    prevClass = cls;

    const zeroLossCredit = isBestMove || cls === 'BOOK' || cls === 'FORCED';
    const epLoss = expectedPointsLoss(epBefore, epAfter, zeroLossCredit);
    const moveAcc = moveAccuracyFromEpLoss(epLoss);

    analyzedMoves.push({
      ply: m.ply,
      evalBeforeWhiteCp: effectiveCpForPerspective(evalBefore.whiteScoreCp, evalBefore.whiteMateIn, 'w'),
      evalAfterWhiteCp: effectiveCpForPerspective(evalAfter.whiteScoreCp, evalAfter.whiteMateIn, 'w'),
      whiteMateInAfter: evalAfter.whiteMateIn,
      bestMoveUci: evalBefore.bestMoveUci,
      winPctLoss: epLoss * 100.0,
      moveAccuracy: moveAcc,
      classification: cls,
    });

    if (mover === 'w') {
      whiteAccList.push(moveAcc);
      whiteEpList.push(expectedPointsForPerspective(evalBefore, 'w'));
      whiteCounts[cls] = (whiteCounts[cls] ?? 0) + 1;
    } else {
      blackAccList.push(moveAcc);
      blackEpList.push(expectedPointsForPerspective(evalBefore, 'w'));
      blackCounts[cls] = (blackCounts[cls] ?? 0) + 1;
    }
  }

  return {
    openingName: detectedOpening,
    whiteAccuracy: gameAccuracyCaps2(whiteAccList, whiteEpList),
    blackAccuracy: gameAccuracyCaps2(blackAccList, blackEpList),
    whiteCounts,
    blackCounts,
    analyzedMoves,
    engineAvailable: anyStockfish,
  };
}

export type { PlayedMove };
