import { expectedPointsFromCp, clamp } from '../../../src/shared/analysis/accuracyCalculator.ts';
import type { Color } from '../../../src/shared/chess/index.ts';

export const MATE_EQUIVALENT_CP = 10_000;

export interface SearchLimit {
  readonly depth: number;
  readonly moveTimeMs: number;
  readonly multiPv: number;
}

export interface CandidateLine {
  readonly multipvRank: number;
  readonly moveUci: string;
  readonly whiteCp: number;
  readonly whiteMate: number | null;
  readonly whiteExpectedPoints: number | null;
  readonly pv: readonly string[];
}

export interface EngineEvaluation {
  readonly whiteScoreCp: number;
  readonly whiteMateIn: number | null;
  readonly bestMoveUci: string | null;
  readonly pvUci: readonly string[];
  readonly secondWhiteScoreCp: number | null;
  readonly secondWhiteMateIn: number | null;
  readonly whiteExpectedPoints: number | null;
  readonly secondWhiteExpectedPoints: number | null;
  readonly candidateLines: readonly CandidateLine[];
}

export function mateInForPerspective(
  whiteMate: number | null,
  perspective: Color,
): number | null {
  if (whiteMate === null) return null;
  return perspective === 'w' ? whiteMate : -whiteMate;
}

export function effectiveCpForPerspective(
  whiteCp: number,
  whiteMate: number | null,
  perspective: Color,
): number {
  const mate = mateInForPerspective(whiteMate, perspective);
  if (mate !== null) {
    if (mate > 0) return MATE_EQUIVALENT_CP - Math.min(99, mate) * 10;
    if (mate < 0) return -MATE_EQUIVALENT_CP + Math.min(99, -mate) * 10;
  }
  return perspective === 'w' ? whiteCp : -whiteCp;
}

export function expectedPointsForPerspective(
  evalData: EngineEvaluation,
  perspective: Color,
): number {
  const mate = mateInForPerspective(evalData.whiteMateIn, perspective);
  if (mate !== null) {
    if (mate > 0) return 1.0;
    if (mate < 0) return 0.0;
    const sc = perspective === 'w' ? evalData.whiteScoreCp : -evalData.whiteScoreCp;
    return sc > 0 ? 1.0 : sc < 0 ? 0.0 : 0.5;
  }
  if (evalData.whiteExpectedPoints !== null) {
    const ep = perspective === 'w' ? evalData.whiteExpectedPoints : 1.0 - evalData.whiteExpectedPoints;
    return clamp(ep, 0.0, 1.0);
  }
  return expectedPointsFromCp(
    effectiveCpForPerspective(evalData.whiteScoreCp, evalData.whiteMateIn, perspective),
  );
}

export function secondExpectedPointsForPerspective(
  evalData: EngineEvaluation,
  perspective: Color,
): number | null {
  if (evalData.secondWhiteMateIn !== null) {
    const mate = perspective === 'w' ? evalData.secondWhiteMateIn : -evalData.secondWhiteMateIn;
    if (mate > 0) return 1.0;
    if (mate < 0) return 0.0;
  }
  if (evalData.secondWhiteExpectedPoints !== null) {
    const ep =
      perspective === 'w'
        ? evalData.secondWhiteExpectedPoints
        : 1.0 - evalData.secondWhiteExpectedPoints;
    return clamp(ep, 0.0, 1.0);
  }
  if (evalData.secondWhiteScoreCp === null) return null;
  const cp = perspective === 'w' ? evalData.secondWhiteScoreCp : -evalData.secondWhiteScoreCp;
  return expectedPointsFromCp(cp);
}

interface ParsedInfo {
  multiPv: number;
  cp: number | null;
  mate: number | null;
  wdlWin: number | null;
  wdlDraw: number | null;
  wdlLoss: number | null;
  pv: string[];
}

function parseIntSafe(s: string | undefined, fallback: number): number {
  if (!s) return fallback;
  const n = Number.parseInt(s, 10);
  return Number.isNaN(n) ? fallback : n;
}

function parseInfoLine(line: string): ParsedInfo | null {
  if (line.includes('upperbound') || line.includes('lowerbound')) {
    return null;
  }
  const tokens = line.split(/\s+/);
  let multiPv = 1;
  let cp: number | null = null;
  let mate: number | null = null;
  let wdlWin: number | null = null;
  let wdlDraw: number | null = null;
  let wdlLoss: number | null = null;
  let pv: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === 'multipv' && i + 1 < tokens.length) {
      multiPv = parseIntSafe(tokens[++i], 1);
    } else if (tok === 'score' && i + 2 < tokens.length) {
      const kind = tokens[++i];
      const val = parseIntSafe(tokens[++i], 0);
      if (kind === 'cp') cp = val;
      else if (kind === 'mate') mate = val;
    } else if (tok === 'wdl' && i + 3 < tokens.length) {
      wdlWin = parseIntSafe(tokens[++i], 0);
      wdlDraw = parseIntSafe(tokens[++i], 0);
      wdlLoss = parseIntSafe(tokens[++i], 0);
    } else if (tok === 'pv' && i + 1 < tokens.length) {
      pv = tokens.slice(i + 1);
      break;
    }
  }

  return { multiPv, cp, mate, wdlWin, wdlDraw, wdlLoss, pv };
}

function computeWhiteEp(info: ParsedInfo, stm: Color): number | null {
  if (info.wdlWin === null || info.wdlDraw === null || info.wdlLoss === null) return null;
  const total = info.wdlWin + info.wdlDraw + info.wdlLoss;
  if (total <= 0) return null;
  const stmEp = (info.wdlWin + 0.5 * info.wdlDraw) / total;
  return stm === 'w' ? stmEp : 1.0 - stmEp;
}

export function parseUciSearchOutput(rawLines: readonly string[], stm: Color): EngineEvaluation {
  const signForWhite = stm === 'w' ? 1 : -1;
  let line1WhiteCp = 0;
  let line1WhiteMate: number | null = null;
  let line1WhiteEp: number | null = null;
  let line1Pv: string[] = [];

  let line2WhiteCp: number | null = null;
  let line2WhiteMate: number | null = null;
  let line2WhiteEp: number | null = null;
  let bestMoveUci: string | null = null;

  const byRank = new Map<number, CandidateLine>();

  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (trimmed.startsWith('info ') && trimmed.includes(' score ')) {
      const info = parseInfoLine(trimmed);
      if (!info) continue;

      let whiteEp = computeWhiteEp(info, stm);
      let whiteCp = 0;
      let whiteMate: number | null = null;

      if (info.mate !== null) {
        whiteMate = info.mate * signForWhite;
        whiteCp = (whiteMate > 0 ? 1 : -1) * MATE_EQUIVALENT_CP;
        whiteEp = whiteMate > 0 ? 1.0 : 0.0;
      } else if (info.cp !== null) {
        whiteCp = info.cp * signForWhite;
      }

      if (info.multiPv === 1) {
        if (info.mate !== null || info.cp !== null) {
          line1WhiteCp = whiteCp;
          line1WhiteMate = whiteMate;
          if (whiteEp !== null) line1WhiteEp = whiteEp;
        }
        if (info.pv.length > 0) line1Pv = info.pv;
      } else if (info.multiPv === 2) {
        if (info.mate !== null || info.cp !== null) {
          line2WhiteCp = whiteCp;
          line2WhiteMate = whiteMate;
          if (whiteEp !== null) line2WhiteEp = whiteEp;
        }
      }

      if (info.pv.length > 0 && (info.mate !== null || info.cp !== null)) {
        byRank.set(info.multiPv, {
          multipvRank: info.multiPv,
          moveUci: info.pv[0]!,
          whiteCp,
          whiteMate,
          whiteExpectedPoints: whiteEp,
          pv: [...info.pv],
        });
      }
    } else if (trimmed.startsWith('bestmove ')) {
      const tokens = trimmed.split(/\s+/);
      if (tokens[1] && tokens[1] !== '(none)') {
        bestMoveUci = tokens[1];
      }
      break;
    }
  }

  if (!bestMoveUci && line1Pv.length > 0) {
    bestMoveUci = line1Pv[0] ?? null;
  }

  const sortedCandidates: CandidateLine[] = [];
  const seenMoves = new Set<string>();
  const ranks = [...byRank.values()].sort((a, b) => a.multipvRank - b.multipvRank);
  for (const cand of ranks) {
    if (!seenMoves.has(cand.moveUci)) {
      seenMoves.add(cand.moveUci);
      sortedCandidates.push(cand);
    }
  }

  return {
    whiteScoreCp: line1WhiteCp,
    whiteMateIn: line1WhiteMate,
    bestMoveUci,
    pvUci: line1Pv,
    secondWhiteScoreCp: line2WhiteCp,
    secondWhiteMateIn: line2WhiteMate,
    whiteExpectedPoints: line1WhiteEp,
    secondWhiteExpectedPoints: line2WhiteEp,
    candidateLines: sortedCandidates,
  };
}
