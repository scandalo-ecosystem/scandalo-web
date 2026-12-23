import { HttpErrorResponse } from '@angular/common/http';
import { RespuestaError } from '../cuenta/servicio-cuenta';

export const ERROR_GENERAL = 'No pudimos completar la acción. Intentá nuevamente en unos minutos.';
export const FALTA_NOMBRE = 'Escribí el nombre del insumo.';
export const FALTA_UNIDAD = 'Elegí la unidad.';
export const PRECIO_INVALIDO = 'El precio tiene que ser mayor que cero.';
export const STOCK_INVALIDO = 'El stock deseado no puede ser menor que el mínimo.';
export const STOCK_ACTUAL_INVALIDO =
  'El stock tiene que ser mayor que cero. Si no hay, dejalo vacío.';
export const FALTA_CANTIDAD = 'Escribí la cantidad.';
export const CANTIDAD_INVALIDA = 'La cantidad tiene que ser mayor que cero.';
export const FALTA_MOTIVO = 'Elegí el motivo.';
export const FALTA_CUAL = 'Escribí el motivo.';
export const DATOS_INVALIDOS = 'Revisá los datos ingresados.';

/** Error con el casillero al que corresponde; sin campo, va al pie del formulario. */
export interface Falla {
  campo: string | null;
  texto: string;
}

export function fallaDe(e: HttpErrorResponse, campos: string[] = []): Falla {
  const cuerpo = (e.error ?? {}) as RespuestaError;
  const campo = cuerpo.detalles?.find((d) => campos.includes(d)) ?? null;
  return { campo, texto: cuerpo.mensaje ?? ERROR_GENERAL };
}
