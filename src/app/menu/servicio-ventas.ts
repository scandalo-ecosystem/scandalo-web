import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface PlatoDelDia {
  id: string;
  nombre: string;
  categoria: string;
  activo: boolean;
  conReceta: boolean;
  /** Unidades anotadas ese día. */
  total: number;
}

/** Las fechas van como «2026-12-23», en la hora de Argentina. */
export interface VentasDelDia {
  fecha: string;
  hoy: string;
  /** false si el plan o la fecha no permiten cambiarlas. */
  editable: boolean;
  platos: PlatoDelDia[];
}

export interface TotalDePlato {
  platoId: string;
  total: number;
  /** El que se veía al cargarlo. */
  visto: number;
}

/** Nombres de insumos. */
export interface TrasLasVentas {
  enNegativo: string[];
  /** No se descontaron: no se sabe cuánto había. */
  sinRegistrar: string[];
}

/** Ventas del día (CU-19, IN-5). */
@Injectable({ providedIn: 'root' })
export class ServicioVentas {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/ventas`;

  /** Sin fecha, las de hoy. */
  ver(fecha: string | null): Observable<VentasDelDia> {
    return this.http.get<VentasDelDia>(this.url, { params: fecha ? { fecha } : {} });
  }

  guardar(fecha: string, platos: TotalDePlato[]): Observable<TrasLasVentas> {
    return this.http.post<TrasLasVentas>(this.url, { fecha, platos });
  }
}
