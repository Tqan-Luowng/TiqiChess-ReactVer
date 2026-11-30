import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ZodType } from 'zod';

export interface ServerlessRequest {
  method?: string;
  body?: unknown;
  url?: string;
}

export interface ServerlessResponse {
  status(code: number): ServerlessResponse;
  json(data: unknown): void;
  setHeader(name: string, value: string): void;
}

export async function readJsonBody(req: IncomingMessage | ServerlessRequest): Promise<unknown> {
  if ('body' in req && req.body !== undefined) {
    if (typeof req.body === 'string') {
      return JSON.parse(req.body);
    }
    return req.body;
  }
  const stream = req as IncomingMessage;
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

export function createNodeResponseAdapter(res: ServerResponse): ServerlessResponse {
  let statusCode = 200;
  const adapter: ServerlessResponse = {
    status(code: number) {
      statusCode = code;
      return adapter;
    },
    setHeader(name: string, value: string) {
      res.setHeader(name, value);
    },
    json(data: unknown) {
      if (!res.headersSent) {
        res.statusCode = statusCode;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      res.end(JSON.stringify(data));
    },
  };
  return adapter;
}

export function sendError(
  res: ServerlessResponse,
  status: number,
  code: string,
  error: string,
): void {
  res.status(status).json({ error, code });
}

export async function parseValidatedBody<T>(
  req: IncomingMessage | ServerlessRequest,
  res: ServerlessResponse,
  schema: ZodType<T>,
): Promise<T | null> {
  try {
    const raw = await readJsonBody(req);
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      sendError(
        res,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '),
      );
      return null;
    }
    return parsed.data;
  } catch (err) {
    sendError(
      res,
      400,
      'INVALID_JSON',
      err instanceof Error ? err.message : 'JSON payload không hợp lệ',
    );
    return null;
  }
}

export function withServerlessHandler(
  controller: (req: IncomingMessage | ServerlessRequest, res: ServerlessResponse) => Promise<void>,
) {
  return async function handler(
    req: IncomingMessage | ServerlessRequest,
    res: ServerResponse | ServerlessResponse,
  ): Promise<void> {
    const safeRes =
      typeof (res as ServerlessResponse).status === 'function' &&
      typeof (res as ServerlessResponse).json === 'function'
        ? (res as ServerlessResponse)
        : createNodeResponseAdapter(res as ServerResponse);
    try {
      await controller(req, safeRes);
    } catch (err) {
      sendError(
        safeRes,
        500,
        'INTERNAL_ERROR',
        err instanceof Error ? err.message : 'Internal Server Error',
      );
    }
  };
}

export function handleCorsAndMethod(
  req: { method?: string },
  res: ServerlessResponse,
  allowedMethod: 'GET' | 'POST',
): boolean {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).json({});
    return false;
  }
  if (req.method !== allowedMethod) {
    sendError(res, 405, 'METHOD_NOT_ALLOWED', `Chỉ hỗ trợ ${allowedMethod}`);
    return false;
  }
  return true;
}
