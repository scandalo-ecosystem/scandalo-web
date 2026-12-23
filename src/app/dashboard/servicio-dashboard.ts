import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Alerta } from '../alertas/servicio-alertas';
import { Margen } from '../menu/servicio-platos';

/** `valor` es null sin platos analizados; `variacion`, si hace 30 días no había ninguno. */
export interface Indicador {
  valor: number | null;
  variacion: number | null;
}

/** Costo y precio varían en porcentaje; el food cost, en puntos, y los platos, en unidades. */
export interface Indicadores {
  costo: Indicador;
  foodCost: Indicador;
  precio: Indicador;
  platos: Indicador;
}

/** Aumento promedio de los insumos ese día, en porcentaje, desde el comienzo del período. */
export interface PuntoEvolucion {
  /** «2026-06-10». */
  dia: string;
  variacion: number;
}

export interface MejorPlato {
  id: string;
  nombre: string;
  foto: string | null;
  costo: number;
  precio: number;
  margen: Margen;
}

export interface PrecioRecomendado {
  id: string;
  nombre: string;
  foto: string | null;
  margenObjetivo: number;
  precioSugerido: number;
}

export interface Aumento {
  id: string;
  nombre: string;
  variacion: number;
  platos: number;
}

export interface Dashboard {
  conInsumos: boolean;
  conPlatos: boolean;
  indicadores: Indicadores;
  evolucion: PuntoEvolucion[];
  alertas: Alerta[];
  mejores: MejorPlato[];
  /** Vacío para el Encargado. */
  precios: PrecioRecomendado[];
  aumentos: Aumento[];
  /** Cuántos insumos; null en el plan básico. */
  stockBajo: number | null;
}

/** Indicadores, evolución, alertas y recomendaciones del negocio activo (CU-29, RD-1). */
@Injectable({ providedIn: 'root' })
export class ServicioDashboard {
  private readonly http = inject(HttpClient);

  /** `dias` es el período del gráfico. */
  ver(dias: number): Observable<Dashboard> {
    return this.http.get<Dashboard>(`${environment.apiUrl}/dashboard`, { params: { dias } });
  }
}
