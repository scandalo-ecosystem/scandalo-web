import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { sinToken } from '../sesion/sesion';

export interface SolicitudRegistro {
  nombre: string;
  email: string;
  contrasena: string;
  aceptaDocumentos: boolean;
}

/** Error de la API: mensaje con el texto del requisito y, si corresponde, los detalles. */
export interface RespuestaError {
  mensaje?: string;
  detalles?: string[];
}

/** Llamadas de cuenta al Backend Core (SG). */
@Injectable({ providedIn: 'root' })
export class ServicioCuenta {
  private readonly http = inject(HttpClient);

  registrar(solicitud: SolicitudRegistro): Observable<{ email: string }> {
    return this.http.post<{ email: string }>(`${environment.apiUrl}/auth/registrar`, solicitud);
  }

  /** Pide el correo con el enlace para crear una contraseña nueva (CU-03, SG-4). */
  recuperar(email: string): Observable<void> {
    return this.http.post<void>(
      `${environment.apiUrl}/auth/recuperar`,
      { email },
      { context: sinToken() },
    );
  }

  /** Define la contraseña nueva con el token del enlace del correo (SG-4). */
  nuevaContrasena(tokenAcceso: string, contrasena: string): Observable<void> {
    return this.http.post<void>(
      `${environment.apiUrl}/auth/nueva-contrasena`,
      { tokenAcceso, contrasena },
      { context: sinToken() },
    );
  }
}
