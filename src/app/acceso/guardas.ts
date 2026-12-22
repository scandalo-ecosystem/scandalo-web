import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { ServicioAcceso } from './servicio-acceso';

/** Con el control prendido, primero la puerta de desarrolladores. */
export const conAcceso: CanActivateFn = () => {
  const router = inject(Router);
  return inject(ServicioAcceso)
    .hacePedir()
    .pipe(map((pedir) => !pedir || router.createUrlTree(['/acceso'])));
};

/** La puerta no se muestra si el control está apagado o ya se pasó. */
export const sinAcceso: CanActivateFn = () => {
  const router = inject(Router);
  return inject(ServicioAcceso)
    .hacePedir()
    .pipe(map((pedir) => pedir || router.createUrlTree(['/ingresar'])));
};
