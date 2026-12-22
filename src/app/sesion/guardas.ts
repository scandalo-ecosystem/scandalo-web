import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ServicioSesion } from './sesion';

/** Pantallas con sesión: sin sesión, al ingreso (Diseño 2.3). */
export const conSesion: CanActivateFn = () =>
  inject(ServicioSesion).iniciada() || inject(Router).createUrlTree(['/ingresar']);

/** Ingreso y registro: con la sesión iniciada, directo al Dashboard (SG-3). */
export const sinSesion: CanActivateFn = () =>
  !inject(ServicioSesion).iniciada() || inject(Router).createUrlTree(['/dashboard']);
