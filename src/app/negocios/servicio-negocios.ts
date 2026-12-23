import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, of, tap } from 'rxjs';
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

export const NOMBRE_PLAN: Record<Plan, string> = {
  BASICO: 'Plan básico',
  AVANZADO: 'Plan avanzado',
};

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

  /**
   * El elegido, si sigue siendo suyo; con un solo negocio, ese. Con varios y ninguno elegido es null
   * y la guarda lleva a «Elegí el negocio» (SG-5).
   */
  readonly activo = computed(() => {
    const lista = this.lista() ?? [];
    return lista.find((n) => n.id === this.idActivo()) ?? (lista.length === 1 ? lista[0] : null);
  });

  /** Nombre del negocio al que se le acaba de quitar el acceso, hasta que la persona lo lee (CU-05). */
  readonly sinAcceso = signal<string | null>(null);

  constructor() {
    inject(ServicioSesion).cerrada.subscribe(() => {
      localStorage.removeItem(CLAVE_NEGOCIO);
      this.idActivo.set(null);
      this.lista.set(null);
      this.sinAcceso.set(null);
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

  /** Datos del negocio activo (SG-2). */
  guardar(datos: Omit<DatosNegocio, 'plan'>): Observable<void> {
    const cambios = { ...datos, cuit: datos.cuit.trim() || null, nombre: datos.nombre.trim() };
    const id = this.activo()?.id;
    return this.http
      .put<void>(`${this.api}/negocios/${id}`, cambios)
      .pipe(tap(() => this.actualizar(id, cambios)));
  }

  /** @param quitar personas e invitaciones que se avisó que pierden el acceso (SG-8) */
  cambiarPlan(plan: Plan, quitar: string[]): Observable<void> {
    const id = this.activo()?.id;
    return this.http
      .put<void>(`${this.api}/negocios/${id}/plan`, { plan, quitar })
      .pipe(tap(() => this.actualizar(id, { plan })));
  }

  descargar(): Observable<Blob> {
    return this.http.get(`${this.api}/negocios/${this.activo()?.id}/descarga`, {
      responseType: 'blob',
    });
  }

  /** Borra el negocio activo; después no queda ninguno elegido (SG-7). */
  eliminar(nombre: string): Observable<void> {
    const id = this.activo()?.id;
    return this.http.delete<void>(`${this.api}/negocios/${id}`, { body: { nombre } }).pipe(
      tap(() => {
        const quedan = (this.lista() ?? []).filter((n) => n.id !== id);
        this.olvidarEleccion();
        this.lista.set(quedan);
      }),
    );
  }

  elegir(id: string): void {
    localStorage.setItem(CLAVE_NEGOCIO, id);
    this.idActivo.set(id);
    this.sinAcceso.set(null);
  }

  /** Cambia de negocio y vuelve a pedir la lista, por si cambió el rol o el plan (SG-5, SG-8). */
  cambiar(id: string): void {
    this.elegir(id);
    this.http.get<Negocio[]>(`${this.api}/me/negocios`).subscribe({
      next: (l) => this.lista.set(l),
      error: () => undefined,
    });
  }

  private actualizar(id: string | undefined, cambios: Partial<Negocio>): void {
    this.lista.update((l) => l && l.map((n) => (n.id === id ? { ...n, ...cambios } : n)));
  }

  /** Al ingresar se vuelve a preguntar con qué negocio trabajar (CU-02, S-2). */
  olvidarEleccion(): void {
    localStorage.removeItem(CLAVE_NEGOCIO);
    this.idActivo.set(null);
    this.lista.set(null);
  }
}
