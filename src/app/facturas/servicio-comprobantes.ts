import { HttpClient, HttpErrorResponse, HttpEvent } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { fallaDe } from '../insumos/errores';
import { Unidad } from '../insumos/servicio-insumos';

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
  cuit: string;
}

export interface InsumoVinculable {
  id: string;
  nombre: string;
  unidad: Unidad;
  precio: number | null;
  /** Fecha de su última factura confirmada. */
  ultimaFactura: string | null;
}

export interface ItemRevision {
  descripcion: string;
  cantidad: number | null;
  unidad: Unidad | null;
  precio: number | null;
  subtotal: number | null;
  dudoso: boolean;
  excluido: boolean;
  ingredienteId: string | null;
  /** Insumo propuesto si todavía no está vinculado. */
  sugerido: string | null;
}

/** Un comprobante por revisar, con todo lo que muestra la pantalla (ID-3). */
export interface Revision {
  tipo: TipoComprobante;
  origen: Comprobante['origen'];
  cargado: string;
  proveedorId: string | null;
  proveedorLeido: string | null;
  cuitLeido: string | null;
  /** Está en la lista, pero desactivado. */
  inactivo: { id: string; razonSocial: string } | null;
  numero: string | null;
  fecha: string | null;
  total: number | null;
  impuestos: number | null;
  /** Campos del encabezado que se leyeron con dudas. */
  dudas: string[];
  /** Día en que ya se había cargado el mismo comprobante (ID-3.1). */
  repetido: string | null;
  items: ItemRevision[];
  insumos: InsumoVinculable[];
  /** No hay datos leídos: los completa el usuario (ID-4). */
  aMano: boolean;
  /** El pedido elegido la última vez que se guardó (PP-5). */
  pedidoId: string | null;
}

/** Los números van como texto con punto decimal. */
export interface DatosRevision {
  tipo: TipoComprobante;
  proveedorId: string | null;
  numero: string | null;
  fecha: string | null;
  total: string | null;
  dudas: string[];
  items: {
    descripcion: string;
    cantidad: string | null;
    unidad: string | null;
    precio: string | null;
    subtotal: string | null;
    dudoso: boolean;
    excluido: boolean;
    ingredienteId: string | null;
  }[];
  /** Si la mercadería ya sumó stock con otro comprobante; se pregunta solo si hace falta (IN-4). */
  yaEntro?: boolean;
  /** El pedido que completa, o null. */
  pedidoId: string | null;
}

/** Quién confirmó o anuló y cuándo. */
export interface Autor {
  nombre: string | null;
  momento: string;
}

/** Precio que dejó el comprobante; `null` en los otros dos es «sin precio». */
export interface PrecioDeCompra {
  insumoId: string;
  insumo: string;
  unidad: Unidad;
  registrado: number;
  vigente: number | null;
  /** El que quedaría si se anula. */
  alAnular: number | null;
}

/** Lo que sumó el comprobante al stock de un insumo, lo que hay y lo que quedaría si se anula. */
export interface StockDeCompra {
  insumoId: string;
  insumo: string;
  unidad: Unidad;
  sumado: number;
  vigente: number;
  alAnular: number;
}

/** Un comprobante confirmado o anulado (ID-5). */
export interface DetalleComprobante {
  estado: 'CONFIRMADO' | 'ANULADO';
  tipo: TipoComprobante;
  origen: Comprobante['origen'];
  cargado: string;
  proveedor: string | null;
  cuit: string | null;
  numero: string | null;
  fecha: string | null;
  total: number | null;
  confirmado: Autor | null;
  anulado: Autor | null;
  items: {
    descripcion: string;
    cantidad: number | null;
    unidad: Unidad | null;
    precio: number | null;
    subtotal: number | null;
    excluido: boolean;
    insumo: string | null;
  }[];
  precios: PrecioDeCompra[];
  /** Vacío si no movió el stock. */
  stock: StockDeCompra[];
  /** El pedido que completó. */
  pedido: { id: string; enviado: string } | null;
}

export interface GastoDelMes {
  /** Lo que suman los totales de las facturas confirmadas del mes. */
  total: number;
  partes: { categoria: string; monto: number; porcentaje: number }[];
  /** Impuestos y lo que no es de ningún insumo; negativo si las facturas tienen descuentos. */
  otrosConceptos: number;
  porcentajeOtrosConceptos: number;
}

/** Las fechas van como «2026-01-31»; vacío no filtra. */
export interface Filtros {
  desde: string;
  hasta: string;
  proveedorId: string;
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

  listar(
    c: { buscar: string; estado: EstadoComprobante | ''; pagina: number } & Filtros,
  ): Observable<PaginaComprobantes> {
    const { buscar, estado, pagina, ...filtros } = c;
    const puestos = Object.entries(filtros).filter(([, valor]) => valor);
    return this.http.get<PaginaComprobantes>(this.url, {
      params: { buscar, estado, pagina, ...Object.fromEntries(puestos) },
    });
  }

  /** Uno confirmado o anulado; 409 si todavía se revisa. */
  detalle(id: string): Observable<DetalleComprobante> {
    return this.http.get<DetalleComprobante>(`${this.url}/${id}/detalle`);
  }

  /** Deshace la confirmación: los insumos vuelven a su precio anterior y se descuenta el stock. */
  anular(id: string): Observable<void> {
    return this.http.post<void>(`${this.url}/${id}/anular`, null);
  }

  gasto(): Observable<GastoDelMes> {
    return this.http.get<GastoDelMes>(`${this.url}/gasto`);
  }

  /** Los que tienen comprobantes, también los inactivos. */
  proveedoresConComprobantes(): Observable<{ id: string; razonSocial: string }[]> {
    return this.http.get<{ id: string; razonSocial: string }[]>(`${this.url}/proveedores`);
  }

  /** Borra uno que está por revisar o con error, con su archivo. */
  descartar(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }

  /** Enlace al original, que vence al minuto. */
  original(id: string): Observable<{ url: string }> {
    return this.http.get<{ url: string }>(`${this.url}/${id}/archivo`);
  }

  /** La pestaña se abre antes de pedir el enlace: después, el navegador la bloquearía. */
  abrirOriginal(id: string, avisar: (texto: string) => void): void {
    const pestana = window.open('', '_blank');
    if (pestana) pestana.opener = null;
    this.original(id).subscribe({
      next: ({ url }) => {
        if (pestana) pestana.location.href = url;
        else window.location.href = url;
      },
      error: (e: HttpErrorResponse) => {
        pestana?.close();
        avisar(fallaDe(e).texto);
      },
    });
  }

  /** Con `proveedorId`, las sugerencias son las de ese proveedor. */
  revisar(id: string, proveedorId?: string): Observable<Revision> {
    return this.http.get<Revision>(`${this.url}/${id}`, {
      params: proveedorId ? { proveedorId } : {},
    });
  }

  /** Formulario vacío para cargar a mano (ID-4). */
  nuevo(): Observable<Revision> {
    return this.http.get<Revision>(`${this.url}/nuevo`);
  }

  /** Crea un borrador sin archivo. */
  crear(datos: DatosRevision): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(`${this.url}/manuales`, datos);
  }

  /** Crea y confirma; si no se puede, no queda nada. */
  crearConfirmado(datos: DatosRevision): Observable<void> {
    return this.http.post<void>(`${this.url}/manuales/confirmar`, datos);
  }

  guardarBorrador(id: string, datos: DatosRevision): Observable<void> {
    return this.http.put<void>(`${this.url}/${id}`, datos);
  }

  confirmar(id: string, datos: DatosRevision): Observable<void> {
    return this.http.post<void>(`${this.url}/${id}/confirmar`, datos);
  }

  proveedores(): Observable<OpcionProveedor[]> {
    return this.http.get<OpcionProveedor[]>(`${environment.apiUrl}/proveedores/activos`);
  }
}
