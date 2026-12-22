import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, shareReplay, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { sinToken } from '../sesion/sesion';

export const CLAVE_ACCESO = 'scandalo.acceso';
export const NO_AUTORIZADO = 'desarrollador_no_autorizado';
export const ERROR_NO_AUTORIZADO = 'Este correo no está autorizado para usar la versión de prueba.';

/**
 * Puerta de la versión de prueba publicada (acceso-desarrolladores). Recordar el paso es solo por
 * comodidad: el backend controla la lista en cada solicitud.
 */
@Injectable({ providedIn: 'root' })
export class ServicioAcceso {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/acceso-desarrolladores`;
  private consulta: Observable<boolean> | null = null;

  /** El backend rechazó la sesión: la puerta muestra el motivo. */
  readonly rechazado = signal(false);

  /** Si hay que pedir el correo. Si el backend no responde, sigue: el control real es suyo. */
  hacePedir(): Observable<boolean> {
    if (localStorage.getItem(CLAVE_ACCESO)) return of(false);
    this.consulta ??= this.http.get<{ activo: boolean }>(this.url, { context: sinToken() }).pipe(
      map((r) => r.activo),
      catchError(() => {
        this.consulta = null;
        return of(false);
      }),
      shareReplay(1),
    );
    return this.consulta;
  }

  pasar(email: string): Observable<void> {
    return this.http.post<void>(this.url, { email }, { context: sinToken() }).pipe(
      tap(() => {
        localStorage.setItem(CLAVE_ACCESO, '1');
        this.rechazado.set(false);
      }),
    );
  }

  rechazar(): void {
    localStorage.removeItem(CLAVE_ACCESO);
    this.consulta = null;
    this.rechazado.set(true);
  }
}
