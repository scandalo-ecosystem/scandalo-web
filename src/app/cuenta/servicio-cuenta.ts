import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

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
}
