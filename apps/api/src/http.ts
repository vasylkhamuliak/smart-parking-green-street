import { Catch, Logger } from '@nestjs/common';
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { describeError, notFound, toRequestError } from './errors.ts';

function sendError(error: unknown, response: Response): void {
  const failure = toRequestError(error);
  if (failure !== error && failure.status === 500) new Logger('Http').error(describeError(error));
  response.status(failure.status).json(failure.body);
}

@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost): void {
    sendError(error, host.switchToHttp().getResponse<Response>());
  }
}

/** For errors raised outside Nest handlers, such as by the body parser. */
export function errorMiddleware(error: unknown, _request: Request, response: Response, _next: NextFunction): void {
  sendError(error, response);
}

export function notFoundMiddleware(_request: Request, response: Response): void {
  sendError(notFound(), response);
}
