import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { ServicioSesion } from '../sesion/sesion';
import { ServicioNegocios } from './servicio-negocios';

/** Pantallas de trabajo: sin negocio, al alta (SG-2); sin sesión, al ingreso. */
export const conNegocio: CanActivateFn = () => {
  const router = inject(Router);
  if (!inject(ServicioSesion).iniciada()) return router.createUrlTree(['/ingresar']);
  return inject(ServicioNegocios)
    .tieneNegocios()
    .pipe(
      map((tiene) => tiene || router.createUrlTree(['/alta-negocio'])),
      catchError(() => of(router.createUrlTree(['/ingresar']))),
    );
};

/** Alta del negocio en el primer ingreso: si ya tiene uno, al Dashboard. */
export const sinNegocio: CanActivateFn = () => {
  const router = inject(Router);
  if (!inject(ServicioSesion).iniciada()) return router.createUrlTree(['/ingresar']);
  return inject(ServicioNegocios)
    .tieneNegocios()
    .pipe(
      map((tiene) => !tiene || router.createUrlTree(['/dashboard'])),
      catchError(() => of(router.createUrlTree(['/ingresar']))),
    );
};
