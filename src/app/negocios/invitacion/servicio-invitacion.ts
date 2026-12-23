import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Observable, map, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { sinToken } from '../../sesion/sesion';
import { Rol, ServicioNegocios } from '../servicio-negocios';

export const CLAVE_INVITACION = 'scandalo.invitacion';

export interface Oferta {
  negocio: string;
  rol: Rol;
  /** En parte tapado. */
  correo: string;
}

/**
 * Invitación que se está por aceptar (CU-05). Se guarda en el navegador para no perderla mientras la
 * persona ingresa, va y vuelve de Google o verifica su correo en otra pestaña. Sola no alcanza para
 * entrar: hace falta la cuenta del correo invitado.
 */
@Injectable({ providedIn: 'root' })
export class ServicioInvitacion {
  private readonly http = inject(HttpClient);
  private readonly negocios = inject(ServicioNegocios);

  token(): string | null {
    return localStorage.getItem(CLAVE_INVITACION);
  }

  recordar(token: string): void {
    localStorage.setItem(CLAVE_INVITACION, token);
  }

  olvidar(): void {
    localStorage.removeItem(CLAVE_INVITACION);
  }

  ver(): Observable<Oferta> {
    return this.http.post<Oferta>(
      `${environment.apiUrl}/invitaciones/ver`,
      { token: this.token() },
      { context: sinToken() },
    );
  }

  /** Al aceptar, se pasa a trabajar en ese negocio. */
  aceptar(): Observable<void> {
    return this.http
      .post<{ negocioId: string }>(`${environment.apiUrl}/invitaciones/aceptar`, {
        token: this.token(),
      })
      .pipe(
        tap((r) => {
          this.olvidar();
          this.negocios.lista.set(null);
          this.negocios.elegir(r.negocioId);
        }),
        map(() => undefined),
      );
  }
}

/**
 * El enlace trae la clave después del «#», que el navegador no manda a ningún servidor. Se guarda y
 * se saca de la dirección, para que no quede en el historial.
 */
export const conInvitacion: CanActivateFn = (ruta) => {
  const invitacion = inject(ServicioInvitacion);
  const router = inject(Router);
  if (ruta.fragment) {
    invitacion.recordar(ruta.fragment);
    return router.createUrlTree(['/invitacion']);
  }
  return invitacion.token() ? true : router.createUrlTree(['/ingresar']);
};
