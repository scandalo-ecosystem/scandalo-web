import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ServicioSesion } from '../../sesion/sesion';

export const CLAVE_VERIFICADOR = 'scandalo.google';
export const ERROR_GOOGLE = 'No pudimos ingresar con Google. Intentá nuevamente.';

interface RespuestaSupabase {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  expires_at?: number;
}

/**
 * Ingreso con Google directo contra Supabase Auth, con la clave pública y PKCE (Arquitectura,
 * seguridad; CU-01 S-2, CU-02 S-1). El verificador no sale de esta pestaña: un código robado o
 * iniciado en otro navegador no sirve.
 */
@Injectable({ providedIn: 'root' })
export class ServicioGoogle {
  private readonly http = inject(HttpClient);
  private readonly sesion = inject(ServicioSesion);
  private readonly documento = inject(DOCUMENT);

  /** Va a la pantalla de Google, que vuelve a /ingreso-google. */
  async ir(): Promise<void> {
    const verificador = base64url(crypto.getRandomValues(new Uint8Array(32)));
    const resumen = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verificador));
    sessionStorage.setItem(CLAVE_VERIFICADOR, verificador);
    const consulta = new URLSearchParams({
      provider: 'google',
      redirect_to: `${this.documento.location.origin}/ingreso-google`,
      code_challenge: base64url(new Uint8Array(resumen)),
      code_challenge_method: 's256',
      // En una computadora compartida, Google no entra solo con la última cuenta usada.
      prompt: 'select_account',
    });
    this.navegar(`${environment.supabaseUrl}/auth/v1/authorize?${consulta}`);
  }

  /** Canjea el código por la sesión. El verificador se usa una sola vez. */
  completar(codigo: string | null): Observable<void> {
    const verificador = sessionStorage.getItem(CLAVE_VERIFICADOR);
    sessionStorage.removeItem(CLAVE_VERIFICADOR);
    if (!codigo || !verificador) return throwError(() => new Error('sin código o verificador'));
    return this.http
      .post<RespuestaSupabase>(
        `${environment.supabaseUrl}/auth/v1/token?grant_type=pkce`,
        { auth_code: codigo, code_verifier: verificador },
        { headers: { apikey: environment.supabaseClavePublica } },
      )
      .pipe(
        map((r) => {
          const vence = r.expires_at ? r.expires_at * 1000 : Date.now() + r.expires_in * 1000;
          this.sesion.iniciar({
            tokenAcceso: r.access_token,
            tokenRenovacion: r.refresh_token,
            vence: new Date(vence).toISOString(),
          });
        }),
      );
  }

  navegar(url: string): void {
    this.documento.location.assign(url);
  }
}

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
