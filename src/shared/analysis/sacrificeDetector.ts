import {
  PIECE_MATERIAL_VALUE,
  generateLegalMoves,
  getPieceInfo,
  oppositeColor,
  type Color,
  type Move,
  type Position,
} from '../chess/index.js';

function maxImmediateCaptureGain(
  posAfter: Position,
  targetSq: number,
  opponentReplies: readonly Move[],
  opponent: Color,
): number {
  const victim = posAfter.getPiece(targetSq);
  if (!victim) return 0;
  const victimVal = PIECE_MATERIAL_VALUE[getPieceInfo(victim).type];
  let bestGain = 0;

  const scratch = posAfter.copy();
  for (const reply of opponentReplies) {
    if (reply.to !== targetSq) continue;
    const attacker = posAfter.getPiece(reply.from);
    if (!attacker) continue;
    const attackerVal = PIECE_MATERIAL_VALUE[getPieceInfo(attacker).type];

    scratch.makeMove(reply);
    const canRecapture = scratch.isSquareAttacked(targetSq, oppositeColor(opponent));
    scratch.unmakeMove(reply);

    const netGain = canRecapture ? victimVal - attackerVal : victimVal;
    if (netGain > bestGain) bestGain = netGain;
  }
  return bestGain;
}

export function isMaterialSacrifice(
  posBefore: Position,
  move: Move,
  posAfter: Position,
): boolean {
  const movingPiece = posBefore.getPiece(move.from);
  if (!movingPiece) return false;
  const movingInfo = getPieceInfo(movingPiece);
  if (movingInfo.type === 'k') return false;

  const mover = movingInfo.color;
  const opponent = oppositeColor(mover);

  let immediateGain = 0;
  if (move.flag === 'EN_PASSANT') {
    immediateGain = PIECE_MATERIAL_VALUE.p;
  } else {
    const captured = posBefore.getPiece(move.to);
    if (captured) {
      immediateGain = PIECE_MATERIAL_VALUE[getPieceInfo(captured).type];
    }
  }

  const opponentReplies = generateLegalMoves(posAfter);
  if (opponentReplies.length === 0) return false;

  const landedPiece = posAfter.getPiece(move.to);
  if (landedPiece && PIECE_MATERIAL_VALUE[getPieceInfo(landedPiece).type] >= 3) {
    const swing = maxImmediateCaptureGain(posAfter, move.to, opponentReplies, opponent);
    if (swing - immediateGain >= 2) return true;
  }

  for (let sq = 0; sq < 64; sq++) {
    if (sq === move.to) continue;
    const ally = posAfter.getPiece(sq);
    if (!ally) continue;
    const allyInfo = getPieceInfo(ally);
    if (allyInfo.color !== mover || PIECE_MATERIAL_VALUE[allyInfo.type] < 3) continue;

    const swingAfter = maxImmediateCaptureGain(posAfter, sq, opponentReplies, opponent);
    if (swingAfter - immediateGain >= 3) {
      const alreadyAttackedBefore = posBefore.isSquareAttacked(sq, opponent);
      const defendedBefore = posBefore.isSquareAttacked(sq, mover);
      if (!alreadyAttackedBefore || defendedBefore) return true;
    }
  }

  return false;
}
