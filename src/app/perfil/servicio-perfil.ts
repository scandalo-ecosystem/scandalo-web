import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Rol } from '../negocios/servicio-negocios';

export interface Perfil {
  nombre: string;
  email: string;
  foto: string | null;
  conGoogle: boolean;
  conContrasena: boolean;
  recibeResumen: boolean;
  negocios: { id: string; nombre: string; rol: Rol }[];
  /** Negocios que bloquean la baja, porque es su único Dueño (SG-7). */
  unicoDuenoDe: string[];
}

/** Perfil y baja de la cuenta (CU-06, SG-7). */
@Injectable({ providedIn: 'root' })
export class ServicioPerfil {
  private readonly http = inject(HttpClient);
  private readonly me = `${environment.apiUrl}/me`;

  obtener(): Observable<Perfil> {
    return this.http.get<Perfil>(`${this.me}/perfil`);
  }

  modificar(cambios: { nombre?: string; recibeResumen?: boolean }): Observable<void> {
    return this.http.patch<void>(this.me, cambios);
  }

  cambiarContrasena(actual: string, nueva: string): Observable<void> {
    return this.http.post<void>(`${this.me}/contrasena`, { actual, nueva });
  }

  datos(): Observable<unknown> {
    return this.http.get<unknown>(`${this.me}/datos`);
  }

  eliminar(email: string): Observable<void> {
    return this.http.delete<void>(this.me, { body: { email } });
  }
}
