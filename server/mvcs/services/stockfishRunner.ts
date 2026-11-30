import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFen, type Color } from '../../../src/shared/chess/index.js';
import {
  parseUciSearchOutput,
  type EngineEvaluation,
  type SearchLimit,
} from '../models/evaluation.js';
import { evaluateHeuristic } from './heuristicEngine.js';

interface StockfishInstance {
  listener?: (line: string) => void;
  processCommand: (cmd: string) => void;
  terminate?: () => void;
}

type LiteSingleFactory = () => StockfishInstance;

function resolveLiteSingleEnginePath(): string | null {
  const candidates: string[] = [];
  try {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    candidates.push(
      path.resolve(currentDir, '../server/stockfish-lite/stockfish-19-lite-single.cjs'),
      path.resolve(currentDir, '../../stockfish-lite/stockfish-19-lite-single.cjs'),
    );
  } catch {
    // Ignore fileURLToPath errors in non-file environments
  }
  candidates.push(
    path.join(process.cwd(), 'server', 'stockfish-lite', 'stockfish-19-lite-single.cjs'),
    path.join(process.cwd(), 'node_modules', 'stockfish', 'bin', 'stockfish-19-lite-single.js'),
  );

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function loadLiteSingleStockfish(onMessage: (line: string) => void): StockfishInstance {
  const enginePath = resolveLiteSingleEnginePath();
  if (!enginePath) {
    throw new Error('Không tìm thấy tệp Stockfish WASM lite-single');
  }
  const req = createRequire(import.meta.url);
  const createEngine = req(enginePath) as LiteSingleFactory;
  const sf = createEngine();
  sf.listener = onMessage;
  return sf;
}

class StockfishRunner {
  private instance: StockfishInstance | null = null;
  private initialized = false;
  private available = false;
  private engineName = 'Heuristic Fallback';
  private initPromise: Promise<boolean> | null = null;
  private queue: Promise<void> = Promise.resolve();
  private lineWaiters: Array<(line: string) => void> = [];

  async ensureReady(): Promise<boolean> {
    if (this.initialized) return this.available;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        const sf = loadLiteSingleStockfish((line: string) => {
          const waiters = [...this.lineWaiters];
          for (const w of waiters) w(line);
        });
        this.instance = sf;

        const uciLines = await this.sendAndWaitForPrefix('uci', 'uciok', 8000);
        for (const l of uciLines) {
          if (l.startsWith('id name ')) {
            this.engineName = l.slice('id name '.length).trim();
          }
        }
        await this.sendRaw('setoption name Hash value 32');
        await this.sendRaw('setoption name UCI_ShowWDL value true');
        await this.sendAndWaitForPrefix('isready', 'readyok', 5000);
        this.available = true;
      } catch {
        this.available = false;
        this.engineName = 'Heuristic Fallback';
        this.instance = null;
      } finally {
        this.initialized = true;
      }
      return this.available;
    })();

    return this.initPromise;
  }

  async getStatus(): Promise<{ available: boolean; engineName: string }> {
    const ok = await this.ensureReady();
    return { available: ok, engineName: this.engineName };
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private sendRaw(cmd: string): void {
    this.instance?.processCommand(cmd);
  }

  private sendAndWaitForPrefix(
    cmd: string,
    prefix: string,
    timeoutMs: number,
  ): Promise<string[]> {
    return new Promise((resolve, reject) => {
      if (!this.instance) {
        reject(new Error('Stockfish chưa khởi tạo'));
        return;
      }
      const collected: string[] = [];
      let timer: ReturnType<typeof setTimeout> | null = null;

      const onLine = (raw: string) => {
        const line = String(raw).trim();
        collected.push(line);
        if (line.startsWith(prefix)) {
          cleanup();
          resolve(collected);
        }
      };

      const cleanup = () => {
        if (timer) clearTimeout(timer);
        this.lineWaiters = this.lineWaiters.filter((w) => w !== onLine);
      };

      timer = setTimeout(() => {
        cleanup();
        resolve(collected);
      }, timeoutMs);

      this.lineWaiters.push(onLine);
      this.instance.processCommand(cmd);
    });
  }

  async analyseFen(
    fen: string,
    limit: SearchLimit,
    options?: string,
  ): Promise<{ evaluation: EngineEvaluation; usedStockfish: boolean }> {
    const ready = await this.ensureReady();
    const pos = parseFen(fen);
    const stm: Color = pos.getSideToMove();

    if (!ready || !this.instance) {
      return {
        evaluation: evaluateHeuristic(pos, limit.multiPv),
        usedStockfish: false,
      };
    }

    return this.enqueue(async () => {
      try {
        this.sendRaw('setoption name MultiPV value 1');
        this.sendRaw('setoption name UCI_LimitStrength value false');
        this.sendRaw('setoption name Skill Level value 20');

        if (options) {
          for (const pair of options.split(';')) {
            const eq = pair.indexOf('=');
            if (eq > 0) {
              const name = pair.slice(0, eq).trim();
              const val = pair.slice(eq + 1).trim();
              this.sendRaw(`setoption name ${name} value ${val}`);
            }
          }
        }

        const multiPv = Math.max(1, limit.multiPv);
        if (multiPv > 1) {
          this.sendRaw(`setoption name MultiPV value ${multiPv}`);
        }

        this.sendRaw(`position fen ${fen}`);

        const parts = ['go'];
        if (limit.depth > 0) parts.push('depth', String(limit.depth));
        if (limit.moveTimeMs > 0) parts.push('movetime', String(limit.moveTimeMs));
        if (limit.depth <= 0 && limit.moveTimeMs <= 0) parts.push('movetime', '250');

        const timeout = Math.max(3000, limit.moveTimeMs + 3500);
        const lines = await this.sendAndWaitForPrefix(parts.join(' '), 'bestmove ', timeout);

        if (multiPv > 1) {
          this.sendRaw('setoption name MultiPV value 1');
        }

        const parsed = parseUciSearchOutput(lines, stm);
        if (!parsed.bestMoveUci && parsed.candidateLines.length === 0) {
          return {
            evaluation: evaluateHeuristic(pos, multiPv),
            usedStockfish: false,
          };
        }
        return { evaluation: parsed, usedStockfish: true };
      } catch {
        return {
          evaluation: evaluateHeuristic(pos, limit.multiPv),
          usedStockfish: false,
        };
      }
    });
  }
}

export const stockfishRunner = new StockfishRunner();
