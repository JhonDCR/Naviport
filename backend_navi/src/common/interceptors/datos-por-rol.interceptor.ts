import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { RolUsuario } from '../enums/rol.enum';
import { JwtPayload } from '../interfaces/api-response.interface';

/** Ingresos y costos del viaje: solo Gerencia y Administración. */
const FINANZAS = ['finanzas'];
/** Lo que el operador no necesita para inspeccionar: quién es el cliente y cuánto paga. */
const COMERCIALES = [
  ...FINANZAS,
  'valorFleteUSD',
  'cotizacionId',
  'clienteId',
  'consignatario',
];

/** Campos que no salen de la API según el rol. Un rol desconocido recibe lo mínimo. */
export function camposOcultos(rol?: string): ReadonlySet<string> {
  if (rol === RolUsuario.GERENTE || rol === RolUsuario.ADMIN) return new Set();
  // El cliente solo recibe sus propias cargas: su flete y sus datos sí son suyos.
  if (rol === RolUsuario.CLIENTE) return new Set(FINANZAS);
  return new Set(COMERCIALES);
}

/**
 * Copia sin los campos indicados, a cualquier profundidad (listas, viaje poblado dentro de la carga…).
 * Los documentos de Mongoose se convierten antes; fechas, ObjectId y demás instancias pasan igual.
 */
export function sinCampos(valor: unknown, ocultos: ReadonlySet<string>): unknown {
  if (Array.isArray(valor)) return valor.map((v) => sinCampos(v, ocultos));
  if (valor === null || typeof valor !== 'object') return valor;

  const documento = valor as { toObject?: () => unknown };
  if (typeof documento.toObject === 'function') {
    return sinCampos(documento.toObject(), ocultos);
  }

  const prototipo: unknown = Object.getPrototypeOf(valor);
  if (prototipo !== Object.prototype && prototipo !== null) return valor;
  return Object.fromEntries(
    Object.entries(valor)
      .filter(([campo]) => !ocultos.has(campo))
      .map(([campo, v]) => [campo, sinCampos(v, ocultos)]),
  );
}

/** Quita de la respuesta los datos comerciales que el rol autenticado no debe recibir. */
@Injectable()
export class DatosPorRolInterceptor implements NestInterceptor {
  intercept(
    context: ExecutionContext,
    next: CallHandler<unknown>,
  ): Observable<unknown> {
    const { user } = context
      .switchToHttp()
      .getRequest<{ user?: JwtPayload }>();
    const ocultos = camposOcultos(user?.rol);
    return next
      .handle()
      .pipe(map((cuerpo) => (ocultos.size ? sinCampos(cuerpo, ocultos) : cuerpo)));
  }
}
