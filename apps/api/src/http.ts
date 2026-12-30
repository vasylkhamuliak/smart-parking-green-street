import { randomUUID } from 'node:crypto';
import { Catch, ConsoleLogger } from '@nestjs/common';
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { describeError, notFound, toRequestError, RequestError } from './errors.ts';

function sendError(error: unknown, response: Response): void {
  const failure = toRequestError(error);
  if (failure !== error && failure.status === 500)
    logger.error({ requestId: response.getHeader('X-Request-ID'), error: describeError(error) });
  response.status(failure.status).json(failure.body);
}

@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost): void {
    sendError(error, host.switchToHttp().getResponse<Response>());
  }
}

/** Responses are data: a browser must not guess another type, show them as a page or keep them in a cache. */
export function securityHeaders(_request: Request, response: Response, next: NextFunction): void {
  response.set({
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'Cache-Control': 'no-store',
  });
  next();
}

/** For errors raised outside Nest handlers, such as by the body parser. */
export function errorMiddleware(error: unknown, _request: Request, response: Response, _next: NextFunction): void {
  sendError(error, response);
}

export function notFoundMiddleware(_request: Request, response: Response): void {
  sendError(notFound(), response);
}

const logger = new ConsoleLogger('Http', { json: true });

export function requestLog(request: Request, response: Response, next: NextFunction): void {
  const requestId = randomUUID();
  const started = performance.now();
  response.set('X-Request-ID', requestId);
  response.on('finish', () => {
    logger.log({
      requestId,
      method: request.method,
      status: response.statusCode,
      durationMs: Math.round(performance.now() - started),
    });
  });
  next();
}

const port = process.env.SPGS_PORT ?? '3080';
const allowedOrigins = new Set(
  process.env.SPGS_ORIGIN
    ? [process.env.SPGS_ORIGIN]
    : [
        'http://localhost:' + port,
        'http://127.0.0.1:' + port,
        ...(process.env.SPGS_ENV === 'test' ? ['http://127.0.0.1:3090'] : []),
      ],
);
const authentication = /^\/api\/auth\/(?:sign-in|join|register)\/?$/i;
let windowEnds = 0;
let attempts = 0;

export function protectWrites(request: Request, _response: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return next();
  const origin = request.get('Origin');
  if (!origin || !allowedOrigins.has(origin)) return next(new RequestError(403, 'forbidden', 'Forbidden origin'));
  if (['POST', 'PUT', 'PATCH'].includes(request.method) && !request.is('application/json')) {
    return next(new RequestError(400, 'invalid_request', 'JSON body required'));
  }
  // A process-wide budget prevents bypass by cycling usernames or spoofing forwarded addresses.
  if (authentication.test(request.path)) {
    const now = Date.now();
    if (now >= windowEnds) {
      windowEnds = now + 60_000;
      attempts = 0;
    }
    if (++attempts > 60) return next(new RequestError(429, 'rate_limited', 'Try again in a minute'));
  }
  next();
}
