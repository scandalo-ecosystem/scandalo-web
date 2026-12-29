import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { ServicioAlertas } from './servicio-alertas';

/** Guardar o borrar un insumo o un plato, o registrar ventas, puede crear o resolver alertas. */
const RUTA = /^\/(ingredientes|platos|ventas)(\/|$)/;

/** De los comprobantes, solo confirmar, anular y descartar: cargar o guardar no cambia alertas. */
const COMPROBANTE =
  /^(POST \/comprobantes\/[^/]+\/(confirmar|anular)|DELETE \/comprobantes\/[^/]+)$/;

/** Estas usan POST pero solo consultan, y la foto no cambia costos. */
const SIN_EFECTO = /\/(calculo|afectados|foto)$/;

/** Pone al día el número del menú sin esperar a que se cambie de pantalla (AN-2). */
export const interceptorAlertas: HttpInterceptorFn = (req, next) => {
  const ruta = req.url.startsWith(environment.apiUrl)
    ? req.url.slice(environment.apiUrl.length)
    : '';
  const cambia =
    COMPROBANTE.test(`${req.method} ${ruta}`) ||
    (req.method !== 'GET' && RUTA.test(ruta) && !SIN_EFECTO.test(ruta));
  if (!cambia) return next(req);
  const alertas = inject(ServicioAlertas);
  return next(req).pipe(
    tap((e) => {
      if (e instanceof HttpResponse) alertas.actualizar();
    }),
  );
};
