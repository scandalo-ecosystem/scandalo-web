import { HttpClient, HttpEvent } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export type TipoComprobante = 'FACTURA' | 'REMITO';
export type EstadoComprobante =
  'EN_PROCESO' | 'POR_REVISAR' | 'CONFIRMADO' | 'CON_ERROR' | 'ANULADO';

export interface Comprobante {
  id: string;
  tipo: TipoComprobante;
  numero: string | null;
  proveedor: string | null;
  cuit: string | null;
  rubro: string | null;
  fecha: string | null;
  total: number | null;
  estado: EstadoComprobante;
  /** Por qué quedó con error. */
  motivo: string | null;
  origen: 'PDF' | 'IMAGEN' | 'MANUAL';
  /** Fecha y hora de carga. */
  cargado: string;
}

export interface PaginaComprobantes {
  comprobantes: Comprobante[];
  encontrados: number;
}

export interface OpcionProveedor {
  id: string;
  razonSocial: string;
}

export const POR_PAGINA = 8;

/** Nombres del Manual, 6.2. */
export const ESTADOS: Record<EstadoComprobante, string> = {
  EN_PROCESO: 'En proceso',
  POR_REVISAR: 'Por revisar',
  CONFIRMADO: 'Confirmado',
  CON_ERROR: 'Con error',
  ANULADO: 'Anulado',
};

/** Facturas y remitos del negocio activo (CU-08, ID-1, ID-5). */
@Injectable({ providedIn: 'root' })
export class ServicioComprobantes {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/comprobantes`;

  /** Informa el avance de la subida. */
  cargar(
    tipo: TipoComprobante,
    proveedorId: string,
    archivos: File[],
  ): Observable<HttpEvent<{ ids: string[] }>> {
    const datos = new FormData();
    datos.set('tipo', tipo);
    if (proveedorId) datos.set('proveedorId', proveedorId);
    for (const a of archivos) datos.append('archivos', a, a.name);
    return this.http.post<{ ids: string[] }>(this.url, datos, {
      reportProgress: true,
      observe: 'events',
    });
  }

  listar(c: {
    buscar: string;
    estado: EstadoComprobante | '';
    pagina: number;
  }): Observable<PaginaComprobantes> {
    return this.http.get<PaginaComprobantes>(this.url, { params: c });
  }

  /** Borra uno que está por revisar o con error, con su archivo. */
  descartar(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }

  /** Enlace al original, que vence al minuto. */
  original(id: string): Observable<{ url: string }> {
    return this.http.get<{ url: string }>(`${this.url}/${id}/archivo`);
  }

  proveedores(): Observable<OpcionProveedor[]> {
    return this.http.get<OpcionProveedor[]>(`${environment.apiUrl}/proveedores/activos`);
  }
}
