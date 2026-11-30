import { START_FEN } from './position.js';
import { GAME_RESULT_PGN, type GameResult, type PlayedMove, type Termination } from './types.js';

function escapePgnValue(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"');
}

export function exportPgn(params: {
  startFen: string;
  moves: readonly PlayedMove[];
  result: GameResult;
  termination: Termination | null;
  whiteName: string;
  blackName: string;
  eventName?: string;
}): string {
  const { startFen, moves, result, termination, whiteName, blackName, eventName } = params;
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');

  const lines: string[] = [
    `[Event "${escapePgnValue(eventName ?? 'TiqiChess Match')}"]`,
    '[Site "TiqiChess Web"]',
    `[Date "${yyyy}.${mm}.${dd}"]`,
    `[White "${escapePgnValue(whiteName || 'White')}"]`,
    `[Black "${escapePgnValue(blackName || 'Black')}"]`,
    `[Result "${GAME_RESULT_PGN[result]}"]`,
  ];

  if (startFen !== START_FEN) {
    lines.push('[SetUp "1"]');
    lines.push(`[FEN "${startFen}"]`);
  }
  if (termination) {
    lines.push(`[Termination "${termination}"]`);
  }
  lines.push('');

  const bodyLines: string[] = [];
  let currentLine = '';

  for (let i = 0; i < moves.length; i++) {
    const pm = moves[i]!;
    let token: string;
    if (pm.side === 'w') {
      const moveNum = Math.floor(i / 2) + 1;
      token = `${moveNum}. ${pm.san}`;
    } else if (i === 0) {
      token = `1... ${pm.san}`;
    } else {
      token = pm.san;
    }

    if (currentLine.length > 0 && currentLine.length + 1 + token.length > 80) {
      bodyLines.push(currentLine);
      currentLine = token;
    } else if (currentLine.length > 0) {
      currentLine += ` ${token}`;
    } else {
      currentLine = token;
    }
  }

  const resToken = GAME_RESULT_PGN[result];
  if (currentLine.length > 0) {
    currentLine += ` ${resToken}`;
    bodyLines.push(currentLine);
  } else {
    bodyLines.push(resToken);
  }

  return `${lines.join('\n')}\n${bodyLines.join('\n')}\n`;
}
