import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, switchMap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { NO_AUTORIZADO, ServicioAcceso } from '../acceso/servicio-acceso';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { DatosSesion, SIN_TOKEN, ServicioSesion } from './sesion';

/** Margen para renovar antes del vencimiento del token. */
const MARGEN_MS = 60_000;

/** Detalle del 403 de un negocio al que la persona ya no pertenece. */
const SIN_ACCESO = 'sin_acceso';

/**
 * Adjunta el JWT y el negocio activo (X-Negocio-Id, validado por el backend) a cada solicitud al Backend Core, lo renueva antes de vencer y ante un 401, y lleva
 * al ingreso si la sesión ya no se puede renovar (Diseño 2.3).
 */
export const interceptorSesion: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl) || req.context.get(SIN_TOKEN)) {
    return next(req);
  }
  const sesion = inject(ServicioSesion);
  const router = inject(Router);
  const acceso = inject(ServicioAcceso);
  const negocios = inject(ServicioNegocios);
  const negocio = negocios.activo()?.id;
  const conToken = (d: DatosSesion) =>
    req.clone({
      setHeaders: {
        Authorization: `Bearer ${d.tokenAcceso}`,
        ...(negocio ? { 'X-Negocio-Id': negocio } : {}),
      },
    });
  const vencida = (): Observable<never> => {
    sesion.limpiar();
    void router.navigateByUrl('/ingresar');
    return throwError(() => new HttpErrorResponse({ status: 401, url: req.url }));
  };
  const renovarYEnviar = () =>
    sesion.renovar().pipe(switchMap((d) => (d ? next(conToken(d)) : vencida())));

  const datos = sesion.datos();
  if (!datos) return next(req);
  const inicio =
    Date.parse(datos.vence) - Date.now() < MARGEN_MS ? renovarYEnviar() : next(conToken(datos));
  return inicio.pipe(
    catchError((e: unknown) =>
      e instanceof HttpErrorResponse && e.status === 401 && sesion.datos()
        ? renovarYEnviar()
        : throwError(() => e),
    ),
    catchError((e: unknown) => {
      const detalles =
        e instanceof HttpErrorResponse && e.status === 403
          ? (e.error as { detalles?: string[] } | null)?.detalles
          : null;
      // Versión de prueba: el correo no está en la lista o lo sacaron. Vuelve a la puerta.
      if (detalles?.includes(NO_AUTORIZADO)) {
        sesion.limpiar();
        acceso.rechazar();
        void router.navigateByUrl('/acceso');
      }
      // Le quitaron el acceso mientras trabajaba (CU-05, S-2): se vuelve a pedir la lista de negocios.
      if (negocio && detalles?.includes(SIN_ACCESO) && negocios.activo()?.id === negocio) {
        const nombre = negocios.activo()?.nombre ?? null;
        negocios.olvidarEleccion();
        negocios.sinAcceso.set(nombre);
        void router.navigateByUrl('/dashboard', { onSameUrlNavigation: 'reload' });
      }
      return throwError(() => e);
    }),
  );
};
