import {
  ArgumentsHost,
  BadRequestException,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { AllExceptionsFilter } from './http-exception.filter';

describe('AllExceptionsFilter', () => {
  let filter: AllExceptionsFilter;
  let loggerErrorSpy: jest.SpyInstance;

  const createHost = (method = 'GET', url = '/api/v1/test') => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ method, url }),
      }),
    } as unknown as ArgumentsHost;
    return { host, status, json };
  };

  beforeEach(() => {
    filter = new AllExceptionsFilter();
    loggerErrorSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('masks uncontrolled Error details with generic message and logs full error server-side', () => {
    const { host, status, json } = createHost('POST', '/api/v1/cargas');
    const internalError = new Error(
      'MongoServerError: ECONNREFUSED mongodb://secret:pass@10.0.0.1:27017',
    );

    filter.catch(internalError, host);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: 500,
        message: 'Error interno del servidor',
        data: null,
      }),
    );
    const body = json.mock.calls[0][0] as { message: string };
    expect(body.message).not.toContain('secret');
    expect(body.message).not.toContain('MongoServerError');
    expect(loggerErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining('POST /api/v1/cargas -> 500'),
      internalError.stack,
    );
  });

  it('masks 5xx HttpException messages with generic message and logs server-side', () => {
    const { host, status, json } = createHost('GET', '/api/v1/kpis');
    const exception = new InternalServerErrorException(
      'SQL/Mongo trace leaked detail',
    );

    filter.catch(exception, host);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: 500,
        message: 'Error interno del servidor',
        data: null,
      }),
    );
    expect(loggerErrorSpy).toHaveBeenCalled();
  });

  it('handles non-Error unknown exceptions safely without leaking details', () => {
    const { host, status, json } = createHost('GET', '/api/v1/unknown');

    filter.catch('raw sensitive string', host);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: 500,
        message: 'Error interno del servidor',
        data: null,
      }),
    );
    expect(loggerErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining('raw sensitive string'),
      undefined,
    );
  });

  it('preserves controlled 4xx HttpException messages (string and array) without calling logger.error', () => {
    const { host, status, json } = createHost('POST', '/api/v1/auth/perfil');
    filter.catch(
      new BadRequestException(['nombre debe ser texto', 'ruc inválido']),
      host,
    );

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: 400,
        message: 'nombre debe ser texto, ruc inválido',
        data: null,
      }),
    );
    expect(loggerErrorSpy).not.toHaveBeenCalled();

    const authCtx = createHost('GET', '/api/v1/cargas');
    filter.catch(new UnauthorizedException('Token inválido'), authCtx.host);
    expect(authCtx.status).toHaveBeenCalledWith(401);
    expect(authCtx.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        message: 'Token inválido',
      }),
    );
    expect(loggerErrorSpy).not.toHaveBeenCalled();
  });
});
