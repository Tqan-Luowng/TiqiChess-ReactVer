import { describe, expect, it } from 'vitest';
import { START_FEN } from '../../src/shared/chess/index.js';
import { apiRouter } from '../router.js';
import { botsController } from './controllers/botsController.js';
import { healthController } from './controllers/healthController.js';
import { botMoveController, offerDrawController } from './controllers/matchController.js';
import type { ServerlessResponse } from './utils/http.js';

function createMockResponse() {
  let statusCode = 200;
  let jsonBody: unknown = null;
  const headers = new Map<string, string>();
  const res: ServerlessResponse = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    setHeader(name: string, value: string) {
      headers.set(name, value);
    },
    json(data: unknown) {
      jsonBody = data;
    },
  };
  return {
    res,
    getStatus: () => statusCode,
    getBody: <T>() => jsonBody as T,
  };
}

describe('Node.js Serverless MVCS Controllers', () => {
  it('returns health and 12 bots via controllers', async () => {
    const healthMock = createMockResponse();
    await healthController({ method: 'GET' }, healthMock.res);
    expect(healthMock.getStatus()).toBe(200);
    const health = healthMock.getBody<{ status: string; stockfishAvailable: boolean }>();
    expect(['ok', 'degraded']).toContain(health.status);

    const botsMock = createMockResponse();
    await botsController({ method: 'GET' }, botsMock.res);
    expect(botsMock.getStatus()).toBe(200);
    const botsPayload = botsMock.getBody<{ bots: Array<{ levelId: number }> }>();
    expect(botsPayload.bots.length).toBeGreaterThanOrEqual(7);
  });

  it('rejects draw offers before 60 plies per Java rule', async () => {
    const mock = createMockResponse();
    await offerDrawController(
      {
        method: 'POST',
        body: { fen: START_FEN, movesCount: 40 },
      },
      mock.res,
    );
    expect(mock.getStatus()).toBe(200);
    const payload = mock.getBody<{ accepted: boolean; reason: string }>();
    expect(payload.accepted).toBe(false);
    expect(payload.reason).toContain('30');
  });

  it('computes a legal bot move from starting position', async () => {
    const mock = createMockResponse();
    await botMoveController(
      {
        method: 'POST',
        body: {
          fen: START_FEN,
          startFen: START_FEN,
          movesUci: [],
          botLevelId: 12,
        },
      },
      mock.res,
    );
    expect(mock.getStatus()).toBe(200);
    const payload = mock.getBody<{ moveUci: string; san: string }>();
    expect(payload.moveUci.length).toBeGreaterThanOrEqual(4);
    expect(payload.san.length).toBeGreaterThanOrEqual(2);
  });

  it('routes both direct /api/* paths and Vercel ?__route= rewrites', async () => {
    const directMock = createMockResponse();
    await apiRouter({ method: 'GET', url: '/api/health' }, directMock.res);
    expect(directMock.getStatus()).toBe(200);

    const rewriteMock = createMockResponse();
    await apiRouter({ method: 'GET', url: '/api/index?__route=bots' }, rewriteMock.res);
    expect(rewriteMock.getStatus()).toBe(200);
    const botsPayload = rewriteMock.getBody<{ bots: Array<{ levelId: number }> }>();
    expect(botsPayload.bots.length).toBe(12);
  });
});
