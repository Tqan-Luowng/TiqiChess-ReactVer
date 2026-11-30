import { Game, START_FEN, type PlayedMove } from '../chess/index.ts';

export interface OpeningContinuation {
  readonly moveSan: string;
  readonly moveUci: string;
  readonly resultingOpeningName: string;
  readonly sampleFollowUp: string;
}

export interface OpeningContext {
  readonly currentOpeningName: string;
  readonly inTheoryNow: boolean;
  readonly strategicSummary: string;
  readonly nextTheoryMoves: readonly OpeningContinuation[];
  readonly switchOptions: readonly OpeningContinuation[];
}

interface EdgeBuilder {
  readonly moveSan: string;
  readonly moveUci: string;
  readonly targetPosKey: string;
  namedOpening: string;
  sampleFollowUp: string;
}

const POSITION_TO_OPENING = new Map<string, string>();
const POSITION_EDGES = new Map<string, Map<string, EdgeBuilder>>();

function positionKey(fen: string): string {
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 3) return fen.trim();
  return `${parts[0]} ${parts[1]} ${parts[2]}`;
}

function register(name: string, ...sanMoves: string[]): void {
  const g = new Game();
  let prevKey = positionKey(g.getStartFen());
  for (let i = 0; i < sanMoves.length; i++) {
    const pm = g.playSan(sanMoves[i]!, 0);
    const afterKey = positionKey(pm.fenAfter);

    if (i === sanMoves.length - 1) {
      POSITION_TO_OPENING.set(afterKey, name);
    } else if (!POSITION_TO_OPENING.has(afterKey)) {
      POSITION_TO_OPENING.set(afterKey, name);
    }

    let outgoing = POSITION_EDGES.get(prevKey);
    if (!outgoing) {
      outgoing = new Map();
      POSITION_EDGES.set(prevKey, outgoing);
    }
    let edge = outgoing.get(pm.uci);
    if (!edge) {
      edge = {
        moveSan: pm.san,
        moveUci: pm.uci,
        targetPosKey: afterKey,
        namedOpening: name,
        sampleFollowUp: '',
      };
      outgoing.set(pm.uci, edge);
    } else if (i === sanMoves.length - 1) {
      edge.namedOpening = name;
    }

    const sampleParts: string[] = [];
    for (let j = i + 1; j < sanMoves.length && j <= i + 3; j++) {
      sampleParts.push(sanMoves[j]!);
    }
    if (sampleParts.length > 0 && !edge.sampleFollowUp) {
      edge.sampleFollowUp = sampleParts.join(' ');
    }

    prevKey = afterKey;
  }
}

(() => {
  // Khai cuộc cánh Vua (1. e4)
  register("King's Pawn Opening", 'e4');
  register('Open Game', 'e4', 'e5');
  register("King's Knight Opening", 'e4', 'e5', 'Nf3');
  register('Italian Game', 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4');
  register('Italian Game: Giuoco Piano', 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5');
  register('Italian Game: Giuoco Pianissimo', 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6', 'O-O');
  register('Italian Game: Center Attack', 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4', 'Bb4+');
  register('Italian Game: Evans Gambit', 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bxb4', 'c3', 'Ba5', 'd4');
  register('Italian Game: Two Knights Defense', 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6');
  register('Italian Game: Quiet d3 System', 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'Be7', 'O-O', 'O-O');
  register('Italian Game: Fried Liver Attack', 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7');
  register('Italian Game: Polerio Defense', 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Na5', 'Bb5+', 'c6');
  register('Ruy Lopez (Spanish Opening)', 'e4', 'e5', 'Nf3', 'Nc6', 'Bb5');
  register('Ruy Lopez: Morphy Defense', 'e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3');
  register('Ruy Lopez: Berlin Defense', 'e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4', 'd4', 'Nd6');
  register('Ruy Lopez: Exchange Variation', 'e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6', 'O-O');
  register('Scotch Game', 'e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nxc6', 'bxc6');
  register('Scotch Gambit', 'e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Bc4', 'Bc5', 'c3');
  register('Four Knights Game', 'e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'Bb5', 'Bb4', 'O-O', 'O-O');
  register("Petroff's Defense", 'e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4', 'd4', 'd5');
  register('Philidor Defense', 'e4', 'e5', 'Nf3', 'd6', 'd4', 'Nf6', 'Nc3', 'Nbd7');
  register('Vienna Game', 'e4', 'e5', 'Nc3', 'Nf6', 'f4', 'd5', 'fxe5', 'Nxe4');
  register("Bishop's Opening", 'e4', 'e5', 'Bc4', 'Nf6', 'd3', 'c6', 'Nf3', 'd5');
  register("King's Gambit", 'e4', 'e5', 'f4', 'exf4', 'Nf3', 'g5', 'Bc4');
  register("King's Gambit Declined", 'e4', 'e5', 'f4', 'Bc5', 'Nf3', 'd6');

  // Sicilian (1. e4 c5)
  register('Sicilian Defense', 'e4', 'c5');
  register('Sicilian Defense: Open', 'e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3');
  register('Sicilian Defense: Najdorf', 'e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5');
  register('Sicilian Defense: Dragon', 'e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3');
  register('Sicilian Defense: Classical', 'e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'Nc6', 'Bg5');
  register('Sicilian Defense: Sveshnikov', 'e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5', 'Ndb5', 'd6');
  register('Sicilian Defense: Rossolimo', 'e4', 'c5', 'Nf3', 'Nc6', 'Bb5', 'g6', 'O-O', 'Bg7');
  register('Sicilian Defense: Alapin', 'e4', 'c5', 'c3', 'Nf6', 'e5', 'Nd5', 'd4', 'cxd4', 'Nf3');
  register('Sicilian Defense: Closed', 'e4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'd3');
  register('Sicilian Defense: Grand Prix Attack', 'e4', 'c5', 'Nc3', 'Nc6', 'f4', 'g6', 'Nf3', 'Bg7');
  register('Sicilian Defense: Smith-Morra Gambit', 'e4', 'c5', 'd4', 'cxd4', 'c3', 'dxc3', 'Nxc3');

  // French, Caro-Kann, Scandinavian, Pirc
  register('French Defense', 'e4', 'e6', 'd4', 'd5');
  register('French Defense: Advance', 'e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6');
  register('French Defense: Exchange', 'e4', 'e6', 'd4', 'd5', 'exd5', 'exd5', 'Nf3', 'Bd6');
  register('French Defense: Classical', 'e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e5');
  register('French Defense: Winawer', 'e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5', 'a3');
  register('French Defense: Tarrasch', 'e4', 'e6', 'd4', 'd5', 'Nd2', 'Nf6', 'e5', 'Nfd7');
  register('Caro-Kann Defense', 'e4', 'c6', 'd4', 'd5');
  register('Caro-Kann Defense: Advance', 'e4', 'c6', 'd4', 'd5', 'e5', 'Bf5', 'Nf3', 'e6');
  register('Caro-Kann Defense: Classical', 'e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6');
  register('Caro-Kann Defense: Exchange', 'e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'Bd3', 'Nc6');
  register('Caro-Kann Defense: Fantasy Variation', 'e4', 'c6', 'd4', 'd5', 'f3', 'dxe4', 'fxe4');
  register('Scandinavian Defense', 'e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6');
  register('Scandinavian Defense: Modern', 'e4', 'd5', 'exd5', 'Nf6', 'd4', 'Nxd5', 'Nf3');
  register('Pirc Defense', 'e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'Nf3', 'Bg7');
  register('Austrian Attack (vs Pirc)', 'e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'f4', 'Bg7', 'Nf3');
  register("Alekhine's Defense", 'e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6', 'Nf3');
  register('Modern Defense', 'e4', 'g6', 'd4', 'Bg7', 'Nc3', 'd6');

  // Khai cuộc cánh Hậu (1. d4)
  register("Queen's Pawn Opening", 'd4');
  register('Closed Game', 'd4', 'd5');
  register("Queen's Gambit", 'd4', 'd5', 'c4');
  register("Queen's Gambit Declined", 'd4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O');
  register("Queen's Gambit: Exchange Variation", 'd4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'cxd5', 'exd5', 'Bg5');
  register("Queen's Gambit Accepted", 'd4', 'd5', 'c4', 'dxc4', 'Nf3', 'Nf6', 'e3', 'e6', 'Bxc4');
  register('Slav Defense', 'd4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4');
  register('Semi-Slav Defense', 'd4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6', 'Bg5');
  register('London System', 'd4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3', 'c5', 'c3');
  register('London System (vs Nf6)', 'd4', 'Nf6', 'Bf4', 'd5', 'e3', 'c5', 'c3', 'Nc6', 'Nd2');
  register('Jobava London System', 'd4', 'd5', 'Nc3', 'Nf6', 'Bf4', 'e6', 'Nb5');
  register('Trompowsky Attack', 'd4', 'Nf6', 'Bg5', 'Ne4', 'Bf4', 'd5');
  register('Indian Defense', 'd4', 'Nf6', 'c4');
  register("King's Indian Defense", 'd4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5');
  register('Grünfeld Defense', 'd4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3', 'bxc3');
  register('Nimzo-Indian Defense', 'd4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3');
  register("Queen's Indian Defense", 'd4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6', 'g3', 'Bb7', 'Bg2');
  register('Catalan Opening', 'd4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'Be7', 'Nf3', 'O-O', 'O-O');
  register('Benoni Defense', 'd4', 'Nf6', 'c4', 'c5', 'd5', 'e6', 'Nc3', 'exd5', 'cxd5', 'd6');
  register('Benko Gambit', 'd4', 'Nf6', 'c4', 'c5', 'd5', 'b5', 'cxb5', 'a6');
  register('Dutch Defense', 'd4', 'f5', 'g3', 'Nf6', 'Bg2', 'e6', 'Nf3', 'Be7');

  // Khai cuộc cánh
  register('English Opening', 'c4', 'e5', 'Nc3', 'Nf6', 'Nf3', 'Nc6', 'g3');
  register('English Opening: Symmetrical', 'c4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7');
  register('Réti Opening', 'Nf3', 'd5', 'c4', 'e6', 'g3', 'Nf6', 'Bg2', 'Be7');
  register("King's Indian Attack", 'Nf3', 'd5', 'g3', 'Nf6', 'Bg2', 'e6', 'O-O', 'Be7', 'd3');
  register("Bird's Opening", 'f4', 'd5', 'Nf3', 'Nf6', 'e3', 'g6');
  register('Nimzo-Larsen Attack', 'b3', 'e5', 'Bb2', 'Nc6', 'e3', 'Nf6');

  // Biến sắc sảo
  register('Wayward Queen Attack', 'e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'g6', 'Qf3', 'Nf6');
  register("Scholar's Mate Setup", 'e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'g6', 'Qf3', 'Nf6');
  register('Two Knights: Traxler Counterattack', 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'Bc5');
  register('Albin Countergambit', 'd4', 'd5', 'c4', 'e5', 'dxe5', 'd4');
})();

function continuationsFromKey(posKey: string): OpeningContinuation[] {
  const map = POSITION_EDGES.get(posKey);
  if (!map || map.size === 0) return [];
  const list: OpeningContinuation[] = [];
  for (const edge of map.values()) {
    const targetName = POSITION_TO_OPENING.get(edge.targetPosKey) ?? edge.namedOpening;
    list.push({
      moveSan: edge.moveSan,
      moveUci: edge.moveUci,
      resultingOpeningName: targetName,
      sampleFollowUp: edge.sampleFollowUp,
    });
  }
  return list;
}

function describeOpeningStrategy(openingName: string, inTheoryNow: boolean): string {
  const lower = openingName.toLowerCase();
  let idea: string;
  if (lower.includes('evans gambit')) {
    idea = 'Thí Tốt cánh b4 để chiếm trung tâm thần tốc bằng c3 + d4 và mở đường chéo tấn công thẳng vào f7.';
  } else if (lower.includes('fried liver')) {
    idea = 'Đòn tấn công sắc bén nhắm thẳng vào điểm yếu f7 buộc Vua đối phương phải bước ra giữa bàn cờ.';
  } else if (lower.includes('italian')) {
    idea = 'Phát triển Tượng c4 nhắm vào ô yếu f7, chuẩn bị c3–d4 xây trung tâm vững hoặc d3–O-O đánh vị trí bền bỉ.';
  } else if (lower.includes('ruy lopez')) {
    idea = 'Gây sức ép gián tiếp lên trung tâm e5 qua Mã c6, nhập thành sớm rồi đưa Xe ra e1 và củng cố c3–d4.';
  } else if (lower.includes('scotch')) {
    idea = 'Đập vỡ trung tâm ngay ở nước thứ 3 bằng d4 để mở thoáng đường cho Tượng và Hậu hoạt động sớm.';
  } else if (lower.includes('sicilian')) {
    idea = 'Thế trận bất đối xứng giàu tính đối kháng: Trắng thường tấn công cánh Vua (Be3, f3, g4), Đen phản công mạnh dọc cột nửa mở c.';
  } else if (lower.includes('french')) {
    idea = 'Đen dựng tường Tốt e6–d5 chắc chắn rồi dùng c5 và Qb6 công phá gốc dây xích Tốt d4 của Trắng.';
  } else if (lower.includes('caro-kann')) {
    idea = 'Cấu trúc phòng thủ siêu bền e6–d5–c6 mà vẫn đưa được Tượng ô sáng ra ngoài dây xích Tốt trước khi đóng e6.';
  } else if (lower.includes("queen's gambit") || lower.includes('slav')) {
    idea = 'Tranh chấp quyền kiểm soát trung tâm d5 bằng Tốt c4, phát triển Mã c3/f3 và đặt Xe lên cột c/d.';
  } else if (lower.includes('london')) {
    idea = 'Hệ thống tam giác Tốt c3–d4–e3 cực kỳ vững chắc kết hợp Tượng f4 kiểm soát đường chéo h2–b8 và ô e5.';
  } else if (lower.includes("king's indian") || lower.includes('pirc') || lower.includes('modern')) {
    idea = 'Nhường trung tâm tạm thời để Tượng kiểm soát từ xa trên đường chéo lớn g7, sau đó phản kích bằng e5 hoặc c5.';
  } else if (lower.includes('nimzo') || lower.includes('catalan') || lower.includes('indian')) {
    idea = 'Kiểm soát các ô trung tâm bằng lực lượng quân nhẹ và áp lực đường chéo thay vì dâng Tốt cố định sớm.';
  } else if (lower.includes('english') || lower.includes('réti')) {
    idea = 'Khai cuộc cánh linh hoạt kiểm soát ô d5 từ xa, rất dễ chuyển thế (transpose) sang Gambit Hậu hoặc Catalan.';
  } else {
    idea = 'Ưu tiên đưa Mã và Tượng ra trung tâm, nhập thành sớm an toàn cho Vua rồi nối thông hai Xe.';
  }
  return inTheoryNow ? idea : `Đã rẽ khỏi sách lý thuyết (${openingName}). ${idea}`;
}

export function lookupOpening(fenAfter: string | null | undefined, ply: number): string | null {
  if (!fenAfter || ply > 28) return null;
  return POSITION_TO_OPENING.get(positionKey(fenAfter)) ?? null;
}

export function continuationsAtFen(fen: string): OpeningContinuation[] {
  return continuationsFromKey(positionKey(fen));
}

export function continuationsAtGame(startFen: string, moves: readonly PlayedMove[]): OpeningContinuation[] {
  if (startFen !== START_FEN) return [];
  const key =
    moves.length === 0
      ? positionKey(START_FEN)
      : positionKey(moves[moves.length - 1]!.fenAfter);
  return continuationsFromKey(key);
}

export function detectOpeningName(startFen: string, moves: readonly PlayedMove[]): string | null {
  if (startFen !== START_FEN || moves.length === 0) return null;
  let opening: string | null = null;
  for (const pm of moves) {
    const opt = lookupOpening(pm.fenAfter, pm.ply);
    if (opt) opening = opt;
    else break;
  }
  return opening;
}

export function inspectGameOpening(startFen: string, moves: readonly PlayedMove[]): OpeningContext {
  if (startFen !== START_FEN) {
    return {
      currentOpeningName: 'Thế cờ tùy chỉnh',
      inTheoryNow: false,
      strategicSummary: 'Ván đấu bắt đầu từ thế cờ FEN tùy chỉnh.',
      nextTheoryMoves: [],
      switchOptions: [],
    };
  }

  if (moves.length === 0) {
    const starters = continuationsFromKey(positionKey(START_FEN));
    const main = starters.length > 0 ? [starters[0]!] : [];
    const switches = starters.length > 1 ? starters.slice(1, 5) : [];
    return {
      currentOpeningName: 'Thế khởi đầu chuẩn',
      inTheoryNow: true,
      strategicSummary:
        'Chưa đi nước mở màn — bạn có thể chiếm trung tâm trực diện bằng 1.e4, chơi chắc chắn với 1.d4, hoặc đánh linh hoạt 1.c4 / 1.Nf3.',
      nextTheoryMoves: main,
      switchOptions: switches,
    };
  }

  let lastKnownName: string | null = null;
  let stillInBook = true;
  let lastBookParentKey = positionKey(START_FEN);
  let lastBookChosenUci: string | null = null;

  for (let i = 0; i < moves.length; i++) {
    const pm = moves[i]!;
    const opt = lookupOpening(pm.fenAfter, pm.ply);
    if (stillInBook && opt) {
      lastKnownName = opt;
      lastBookParentKey = i === 0 ? positionKey(START_FEN) : positionKey(moves[i - 1]!.fenAfter);
      lastBookChosenUci = pm.uci;
    } else {
      stillInBook = false;
    }
  }

  const currentKey = positionKey(moves[moves.length - 1]!.fenAfter);
  const currentOutgoing = continuationsFromKey(currentKey);
  const displayOpening = lastKnownName ?? 'Khai cuộc tự do';
  const summary = describeOpeningStrategy(displayOpening, stillInBook);

  const mainMoves: OpeningContinuation[] = [];
  const switchMoves: OpeningContinuation[] = [];

  if (currentOutgoing.length > 0) {
    mainMoves.push(currentOutgoing[0]!);
    for (let i = 1; i < currentOutgoing.length && switchMoves.length < 4; i++) {
      switchMoves.push(currentOutgoing[i]!);
    }
  }

  if (switchMoves.length === 0 && lastBookChosenUci) {
    for (const sibling of continuationsFromKey(lastBookParentKey)) {
      if (sibling.moveUci.toLowerCase() !== lastBookChosenUci.toLowerCase() && switchMoves.length < 3) {
        switchMoves.push(sibling);
      }
    }
  }

  return {
    currentOpeningName: displayOpening,
    inTheoryNow: stillInBook,
    strategicSummary: summary,
    nextTheoryMoves: mainMoves,
    switchOptions: switchMoves,
  };
}
