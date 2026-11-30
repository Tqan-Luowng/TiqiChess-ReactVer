import type { useMatchController } from '../../hooks/useMatchController.ts';
import {
  PIECE_MATERIAL_VALUE,
  getPieceInfo,
  oppositeColor,
  type Color,
  type PieceCode,
} from '../../shared/chess/index.ts';

export function computePlayerStrips(controller: ReturnType<typeof useMatchController>) {
  const { gameState, config, flipped } = controller;
  const bottomSide: Color = flipped ? 'b' : 'w';
  const topSide = oppositeColor(bottomSide);
  const pos = gameState!.position;
  let whiteMat = 0;
  let blackMat = 0;

  for (let sq = 0; sq < 64; sq++) {
    const p = pos.getPiece(sq);
    if (!p) continue;
    const info = getPieceInfo(p);
    if (info.color === 'w') whiteMat += PIECE_MATERIAL_VALUE[info.type];
    else blackMat += PIECE_MATERIAL_VALUE[info.type];
  }

  const whiteCap: PieceCode[] = [];
  const blackCap: PieceCode[] = [];
  for (const pm of gameState!.moves) {
    if (!pm.capturedPiece) continue;
    if (pm.side === 'w') whiteCap.push(pm.capturedPiece);
    else blackCap.push(pm.capturedPiece);
  }

  const byVal = (a: PieceCode, b: PieceCode) =>
    PIECE_MATERIAL_VALUE[getPieceInfo(b).type] - PIECE_MATERIAL_VALUE[getPieceInfo(a).type];
  whiteCap.sort(byVal);
  blackCap.sort(byVal);

  const labelOf = (side: Color) => {
    if (config!.devTwoPlayer) return side === 'w' ? 'Trắng (Dev)' : 'Đen (Dev)';
    return config!.playerColor === side ? 'Bạn' : `Bot ${config!.botLevel.name}`;
  };
  const diff = whiteMat - blackMat;

  return {
    topSide,
    bottomSide,
    topName: labelOf(topSide),
    bottomName: labelOf(bottomSide),
    topCap: topSide === 'w' ? whiteCap : blackCap,
    bottomCap: bottomSide === 'w' ? whiteCap : blackCap,
    topAdv: topSide === 'w' ? diff : -diff,
    botAdv: bottomSide === 'w' ? diff : -diff,
  };
}
