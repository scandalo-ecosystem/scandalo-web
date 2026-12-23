import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Rol, ServicioNegocios } from '../servicio-negocios';

export interface Persona {
  id: string;
  nombre: string;
  email: string;
  rol: Rol;
  vos: boolean;
}

export interface Invitacion {
  id: string;
  email: string;
  rol: Rol;
  /** Días hasta vencer; 0 si ya venció. */
  dias: number;
}

export interface Equipo {
  personas: Persona[];
  invitaciones: Invitacion[];
  ocupados: number;
  maximo: number;
}

/** Usuarios del negocio activo y sus invitaciones (CU-05, SG-6). */
@Injectable({ providedIn: 'root' })
export class ServicioEquipo {
  private readonly http = inject(HttpClient);
  private readonly negocios = inject(ServicioNegocios);

  private get url(): string {
    return `${environment.apiUrl}/negocios/${this.negocios.activo()?.id}`;
  }

  ver(): Observable<Equipo> {
    return this.http.get<Equipo>(`${this.url}/usuarios`);
  }

  /** false: quedó guardada, pero el correo no salió. */
  invitar(email: string, rol: Rol): Observable<boolean> {
    return this.http
      .post<{ enviado: boolean }>(`${this.url}/invitaciones`, { email, rol })
      .pipe(map((r) => r.enviado));
  }

  reenviar(id: string): Observable<boolean> {
    return this.http
      .post<{ enviado: boolean }>(`${this.url}/invitaciones/${id}/reenviar`, {})
      .pipe(map((r) => r.enviado));
  }

  cancelar(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/invitaciones/${id}`);
  }

  cambiarRolOfrecido(id: string, rol: Rol): Observable<void> {
    return this.http.put<void>(`${this.url}/invitaciones/${id}`, { rol });
  }

  cambiarRol(id: string, rol: Rol): Observable<void> {
    return this.http.put<void>(`${this.url}/usuarios/${id}`, { rol });
  }

  quitar(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/usuarios/${id}`);
  }
}
