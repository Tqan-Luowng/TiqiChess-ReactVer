import { generateLegalMoves } from './moveGenerator.js';
import type { Position } from './position.js';
import { fileChar, fileOf, rankChar, rankOf, toAlgebraic } from './square.js';
import { PIECE_SAN_SYMBOL, getPieceInfo, isCaptureMove, type Move } from './types.js';

export function toSan(posBefore: Position, move: Move, precomputedLegal?: Move[]): string {
  const legalMoves = precomputedLegal ?? generateLegalMoves(posBefore);
  let san = '';

  if (move.flag === 'CASTLE_KING_SIDE') {
    san = 'O-O';
  } else if (move.flag === 'CASTLE_QUEEN_SIDE') {
    san = 'O-O-O';
  } else {
    const moving = posBefore.getPiece(move.from);
    if (!moving) {
      throw new Error(`Không có quân ở ô ${toAlgebraic(move.from)}`);
    }
    const type = getPieceInfo(moving).type;

    if (type === 'p') {
      if (isCaptureMove(move)) {
        san += `${fileChar(move.from)}x`;
      }
      san += toAlgebraic(move.to);
      if (move.promotion) {
        san += `=${PIECE_SAN_SYMBOL[move.promotion]}`;
      }
    } else {
      san += PIECE_SAN_SYMBOL[type];
      let ambiguous = false;
      let sameFile = false;
      let sameRank = false;

      for (const candidate of legalMoves) {
        if (candidate.from === move.from && candidate.to === move.to) continue;
        if (candidate.to !== move.to) continue;
        const other = posBefore.getPiece(candidate.from);
        if (other && getPieceInfo(other).type === type) {
          ambiguous = true;
          if (fileOf(candidate.from) === fileOf(move.from)) sameFile = true;
          if (rankOf(candidate.from) === rankOf(move.from)) sameRank = true;
        }
      }

      if (ambiguous) {
        if (!sameFile) san += fileChar(move.from);
        else if (!sameRank) san += rankChar(move.from);
        else san += toAlgebraic(move.from);
      }

      if (isCaptureMove(move)) san += 'x';
      san += toAlgebraic(move.to);
    }
  }

  posBefore.makeMove(move);
  const opponent = posBefore.getSideToMove();
  if (posBefore.isInCheck(opponent)) {
    const replies = generateLegalMoves(posBefore);
    san += replies.length === 0 ? '#' : '+';
  }
  posBefore.unmakeMove(move);

  return san;
}

function normalizeSan(s: string): string {
  return s
    .trim()
    .replaceAll('0-0-0', 'O-O-O')
    .replaceAll('0-0', 'O-O')
    .replace(/[+#!?]+$/g, '');
}

export function parseSan(pos: Position, san: string): Move {
  if (!san.trim()) {
    throw new Error('Chuỗi SAN rỗng');
  }
  const normalized = normalizeSan(san);
  const legal = generateLegalMoves(pos);
  for (const candidate of legal) {
    const candidateSan = normalizeSan(toSan(pos, candidate, legal));
    if (candidateSan === normalized) return candidate;
  }
  throw new Error(`Không tìm thấy nước hợp lệ cho SAN: ${san}`);
}
