import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, map, of, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { ServicioSesion } from '../sesion/sesion';

export type Rol = 'DUENO' | 'ENCARGADO' | 'COCINERO';
export type Plan = 'BASICO' | 'AVANZADO';

export interface Negocio {
  id: string;
  nombre: string;
  rubro: string;
  cuit: string | null;
  moneda: string;
  plan: Plan;
  rol: Rol;
}

export interface DatosNegocio {
  nombre: string;
  rubro: string;
  cuit: string;
  moneda: string;
  plan: Plan;
}

export const CLAVE_NEGOCIO = 'scandalo.negocio';

export const NOMBRE_ROL: Record<Rol, string> = {
  DUENO: 'Dueño',
  ENCARGADO: 'Encargado',
  COCINERO: 'Cocinero',
};

/**
 * Negocios del usuario y negocio activo (CU-04, SG-2). El activo viaja en la cabecera X-Negocio-Id y
 * el backend lo valida contra la membresía (CP-12.2); acá solo se recuerda cuál eligió.
 */
@Injectable({ providedIn: 'root' })
export class ServicioNegocios {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;
  private readonly idActivo = signal<string | null>(localStorage.getItem(CLAVE_NEGOCIO));

  /** null mientras no se cargaron. */
  readonly lista = signal<Negocio[] | null>(null);

  readonly activo = computed(() => {
    const lista = this.lista() ?? [];
    return lista.find((n) => n.id === this.idActivo()) ?? lista[0] ?? null;
  });

  constructor() {
    inject(ServicioSesion).cerrada.subscribe(() => {
      localStorage.removeItem(CLAVE_NEGOCIO);
      this.idActivo.set(null);
      this.lista.set(null);
    });
  }

  /** Carga la lista una vez por sesión. */
  cargar(): Observable<Negocio[]> {
    const lista = this.lista();
    if (lista) return of(lista);
    return this.http.get<Negocio[]>(`${this.api}/me/negocios`).pipe(tap((l) => this.lista.set(l)));
  }

  crear(datos: DatosNegocio): Observable<Negocio> {
    const cuerpo = { ...datos, cuit: datos.cuit.trim() || null, nombre: datos.nombre.trim() };
    return this.http.post<Negocio>(`${this.api}/negocios`, cuerpo).pipe(
      tap((n) => {
        this.lista.set([...(this.lista() ?? []), n]);
        this.elegir(n.id);
      }),
    );
  }

  elegir(id: string): void {
    localStorage.setItem(CLAVE_NEGOCIO, id);
    this.idActivo.set(id);
  }

  tieneNegocios(): Observable<boolean> {
    return this.cargar().pipe(map((l) => l.length > 0));
  }
}
