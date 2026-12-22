import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface Proveedor {
  id: string;
  razonSocial: string;
  cuit: string;
  /** «+54 11 5555-1234». */
  telefono: string | null;
  email: string | null;
  activo: boolean;
}

export interface RenglonProveedor extends Proveedor {
  insumos: number;
  ultimaCompra: string | null;
}

export interface PaginaProveedores {
  proveedores: RenglonProveedor[];
  /** Los del filtro; `total` y `activos` son los del negocio. */
  encontrados: number;
  total: number;
  activos: number;
}

export interface ComprobanteProveedor {
  tipo: 'FACTURA' | 'REMITO';
  numero: string;
  fecha: string;
  total: number;
}

export interface DetalleProveedor extends Proveedor {
  rubro: string | null;
  observaciones: string | null;
  insumos: { id: string; nombre: string }[];
  comprobantes: ComprobanteProveedor[];
  /** Sin comprobantes ni pedidos (PP-1). */
  eliminable: boolean;
}

export interface CompraProveedor {
  id: string;
  razonSocial: string;
  total: number;
}

export interface DatosProveedor {
  razonSocial: string;
  cuit: string;
  telefono: string;
  email: string;
  rubro: string;
  observaciones: string;
}

export type EstadoProveedor = 'ACTIVOS' | 'INACTIVOS' | '';

export const POR_PAGINA = 20;

/** El teléfono sin el código del país, como se escribe en Argentina. */
export function telefonoLocal(telefono: string | null): string {
  return telefono?.replace(/^\+54 /, '') ?? '';
}

/** Proveedores del negocio activo (CU-13, PP-1, PP-2). */
@Injectable({ providedIn: 'root' })
export class ServicioProveedores {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/proveedores`;

  listar(c: {
    buscar: string;
    estado: EstadoProveedor;
    pagina: number;
  }): Observable<PaginaProveedores> {
    return this.http.get<PaginaProveedores>(this.url, { params: c });
  }

  compras(): Observable<CompraProveedor[]> {
    return this.http.get<CompraProveedor[]>(`${this.url}/compras`);
  }

  ver(id: string): Observable<DetalleProveedor> {
    return this.http.get<DetalleProveedor>(`${this.url}/${id}`);
  }

  crear(datos: DatosProveedor): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(this.url, datos);
  }

  modificar(id: string, datos: DatosProveedor): Observable<void> {
    return this.http.put<void>(`${this.url}/${id}`, datos);
  }

  cambiarEstado(id: string, activo: boolean): Observable<void> {
    return this.http.put<void>(`${this.url}/${id}/estado`, { activo });
  }

  guardarInsumos(id: string, insumos: string[]): Observable<void> {
    return this.http.put<void>(`${this.url}/${id}/ingredientes`, insumos);
  }

  eliminar(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}
