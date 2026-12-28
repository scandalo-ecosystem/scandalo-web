import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';
import { Unidad } from '../insumos/servicio-insumos';
import { guardarArchivo } from '../marco/guardar-archivo';

export type TipoReporte = 'costos-margenes' | 'precios-insumos' | 'compras-proveedor';
export type Periodo = 'mes-actual' | 'mes-anterior' | '6-meses' | '12-meses';

export const NOMBRE_REPORTE: Record<TipoReporte, string> = {
  'costos-margenes': 'Costos y márgenes por plato',
  'precios-insumos': 'Evolución de precios de insumos',
  'compras-proveedor': 'Compras por proveedor',
};

export const NOMBRE_PERIODO: Record<Periodo, string> = {
  'mes-actual': 'Mes actual',
  'mes-anterior': 'Mes anterior',
  '6-meses': 'Últimos 6 meses',
  '12-meses': 'Últimos 12 meses',
};

export const NO_SE_DESCARGO = 'No pudimos descargar el reporte. Probá de nuevo.';

/** `desde` y `hasta` son días, «2026-06-10», los dos incluidos. */
export interface Reporte<T> {
  desde: string;
  hasta: string;
  filas: T[];
}

/** `desde` es null si ya tenía costo al empezar el período; los márgenes, si no tenía precio de carta. */
export interface CambioDePlato {
  id: string;
  nombre: string;
  activo: boolean;
  desde: string | null;
  costoInicial: number;
  costoFinal: number;
  variacionCosto: number | null;
  margenInicial: number | null;
  margenFinal: number | null;
  /** En puntos. */
  variacionMargen: number | null;
}

export interface CambioDeInsumo {
  id: string;
  nombre: string;
  unidad: Unidad;
  desde: string | null;
  inicial: number;
  ultimo: number;
  variacion: number | null;
}

export interface ComprasAProveedor {
  id: string;
  nombre: string;
  facturas: number;
  monto: number;
  insumos: number;
  variacion: number | null;
}

export interface Compras extends Reporte<ComprasAProveedor> {
  total: number;
  /** Las mayores; el resto viene sumado en «Otros». */
  barras: { nombre: string; monto: number }[];
}

export interface DetallePlato {
  nombre: string;
  puntos: { fecha: string; costo: number; margen: number | null }[];
}

export interface DetalleInsumo {
  nombre: string;
  puntos: { fecha: string; precio: number }[];
}

export interface DetalleProveedor {
  nombre: string;
  total: number;
  insumos: {
    id: string;
    nombre: string;
    unidad: Unidad;
    cantidad: number;
    monto: number;
    variacion: number | null;
  }[];
  otrosConceptos: number;
}

/** Evolución y compras del negocio activo; plan avanzado (CU-30, CU-31, RD-2 a RD-4). */
@Injectable({ providedIn: 'root' })
export class ServicioReportes {
  private readonly http = inject(HttpClient);

  ver<T>(tipo: TipoReporte, periodo: Periodo): Observable<T> {
    return this.http.get<T>(`${environment.apiUrl}/reportes/${tipo}`, { params: { periodo } });
  }

  detalle<T>(tipo: TipoReporte, id: string, periodo: Periodo): Observable<T> {
    return this.http.get<T>(`${environment.apiUrl}/reportes/${tipo}/${id}`, {
      params: { periodo },
    });
  }

  /** Guarda la planilla con el nombre que le puso el backend. */
  descargar(tipo: TipoReporte, periodo: Periodo): Observable<void> {
    return this.http
      .get(`${environment.apiUrl}/reportes/${tipo}`, {
        params: { periodo, formato: 'xlsx' },
        observe: 'response',
        responseType: 'blob',
      })
      .pipe(
        map((r) => {
          const nombre = /filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') ?? '')?.[1];
          guardarArchivo(r.body!, nombre ?? `${tipo}.xlsx`);
        }),
      );
  }
}
