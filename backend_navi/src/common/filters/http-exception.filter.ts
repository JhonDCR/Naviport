import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ApiResponse } from '../interfaces/api-response.interface';

interface HttpExceptionResponse {
  message?: string | string[];
  error?: string;
}

const GENERIC_SERVER_ERROR_MESSAGE = 'Error interno del servidor';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request | undefined>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    let message = GENERIC_SERVER_ERROR_MESSAGE;

    if (status >= Number(HttpStatus.INTERNAL_SERVER_ERROR)) {
      const errorDetail =
        exception instanceof Error
          ? exception.message
          : typeof exception === 'string'
            ? exception
            : 'Excepción no controlada';
      const stack = exception instanceof Error ? exception.stack : undefined;
      const routeContext = request
        ? `${request.method ?? 'HTTP'} ${request.url ?? ''}`.trim()
        : 'HTTP';
      this.logger.error(`${routeContext} -> ${status}: ${errorDetail}`, stack);
      message = GENERIC_SERVER_ERROR_MESSAGE;
    } else if (exception instanceof HttpException) {
      const exceptionResponse = exception.getResponse();
      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (
        typeof exceptionResponse === 'object' &&
        exceptionResponse !== null
      ) {
        const resObj = exceptionResponse as HttpExceptionResponse;
        if (Array.isArray(resObj.message)) {
          message = resObj.message.join(', ');
        } else if (typeof resObj.message === 'string') {
          message = resObj.message;
        }
      }
    }

    const body: ApiResponse<null> = {
      success: false,
      statusCode: status,
      message,
      data: null,
      timestamp: new Date().toISOString(),
    };

    response.status(status).json(body);
  }
}
