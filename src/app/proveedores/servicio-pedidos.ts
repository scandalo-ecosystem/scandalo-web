import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { cantidadConUnidad } from '../insumos/numeros';
import { Unidad } from '../insumos/servicio-insumos';

export type CanalEnvio = 'WHATSAPP' | 'EMAIL';
export type EstadoPedido = 'BORRADOR' | 'ENVIADO' | 'COMPLETADO';
export type FormaPago = 'EFECTIVO' | 'TRANSFERENCIA' | 'CUENTA_CORRIENTE' | 'OTRA';

export const ESTADOS: Record<EstadoPedido, string> = {
  BORRADOR: 'Borrador',
  ENVIADO: 'Enviado',
  COMPLETADO: 'Recibido',
};

export const PAGOS: { valor: FormaPago; texto: string }[] = [
  { valor: 'EFECTIVO', texto: 'Efectivo' },
  { valor: 'TRANSFERENCIA', texto: 'Transferencia' },
  { valor: 'CUENTA_CORRIENTE', texto: 'Cuenta corriente' },
  { valor: 'OTRA', texto: 'Otra' },
];

export interface Contacto {
  id: string;
  razonSocial: string;
  telefono: string | null;
  email: string | null;
  observaciones: string | null;
  activo: boolean;
}

export interface InsumoDelPedido {
  id: string;
  nombre: string;
  unidad: Unidad;
  /** null si está sin registrar. */
  stock: number | null;
  minimo: number | null;
  elegido: boolean;
  /** La pedida o la sugerida. */
  cantidad: number | null;
  precio: number | null;
  subtotal: number | null;
  /** null hasta que llega el pedido. */
  recibida: number | null;
  /** Lo recibido menos lo pedido. */
  diferencia: number | null;
}

export interface Sugerencia {
  /** null si el insumo de la alerta no tiene proveedor. */
  proveedor: Contacto | null;
  insumos: InsumoDelPedido[];
  /** Cuándo se mandó el último que figura sin recibir. */
  sinRecibir: string | null;
}

export interface DetallePedido {
  id: string;
  estado: EstadoPedido;
  canal: CanalEnvio | null;
  proveedor: Contacto;
  entrega: string | null;
  pago: FormaPago | null;
  observaciones: string | null;
  creado: string;
  enviado: string | null;
  recibido: string | null;
  total: number;
  insumos: InsumoDelPedido[];
  /** Lo que llegó sin haberlo pedido. */
  agregados: { id: string; nombre: string; unidad: Unidad; cantidad: number }[];
  /** El que lo completó. */
  comprobante: {
    id: string;
    tipo: 'FACTURA' | 'REMITO';
    numero: string;
    fecha: string;
  } | null;
  mensaje: string;
  /** Solo si se mandó por WhatsApp. */
  enlace: string | null;
}

export interface DatosPedido {
  proveedorId: string;
  entrega: string | null;
  pago: FormaPago | null;
  observaciones: string;
  items: { ingredienteId: string; cantidad: number }[];
}

export interface Calculo {
  subtotales: Record<string, number>;
  total: number;
  sinPrecio: number;
  mensaje: string;
}

export interface ResumenPedido {
  id: string;
  estado: EstadoPedido;
  canal: CanalEnvio | null;
  fecha: string;
  total: number;
  insumos: number;
}

/** Enviado que todavía no llegó; `insumos` son los pedidos. */
export interface PedidoPendiente {
  id: string;
  enviado: string;
  total: number;
  insumos: string[];
}

/** Lo que llegó de un insumo comparado con lo pedido. */
export function textoDiferencia(i: InsumoDelPedido): string {
  if (i.recibida === null || i.diferencia === null) return '—';
  if (i.recibida === 0) return 'No vino';
  if (i.diferencia === 0) return 'Completo';
  const cuanto = cantidadConUnidad(Math.abs(i.diferencia), i.unidad);
  const uno = Math.abs(i.diferencia) === 1;
  return i.diferencia < 0
    ? `${uno ? 'Faltó' : 'Faltaron'} ${cuanto}`
    : `${uno ? 'Vino' : 'Vinieron'} ${cuanto} de más`;
}

/** Pedidos a proveedores del negocio activo (CU-14 a CU-16, PP-3 a PP-5). */
@Injectable({ providedIn: 'root' })
export class ServicioPedidos {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/pedidos`;

  sugerir(proveedorId: string | null, ingredienteId: string | null): Observable<Sugerencia> {
    return this.http.post<Sugerencia>(`${this.url}/sugerido`, { proveedorId, ingredienteId });
  }

  calcular(datos: DatosPedido): Observable<Calculo> {
    return this.http.post<Calculo>(`${this.url}/calculo`, datos);
  }

  ultimos(proveedorId: string): Observable<ResumenPedido[]> {
    return this.http.get<ResumenPedido[]>(this.url, { params: { proveedorId } });
  }

  /** Los que puede completar un comprobante de ese proveedor. */
  pendientes(proveedorId: string): Observable<PedidoPendiente[]> {
    return this.http.get<PedidoPendiente[]>(`${this.url}/pendientes`, { params: { proveedorId } });
  }

  ver(id: string): Observable<DetallePedido> {
    return this.http.get<DetallePedido>(`${this.url}/${id}`);
  }

  crear(datos: DatosPedido): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(this.url, datos);
  }

  modificar(id: string, datos: DatosPedido): Observable<void> {
    return this.http.put<void>(`${this.url}/${id}`, datos);
  }

  eliminar(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }

  /** `mensaje` es el que se vio en pantalla; devuelve el enlace de WhatsApp. */
  enviar(id: string, canal: CanalEnvio, mensaje: string): Observable<{ enlace: string | null }> {
    return this.http.post<{ enlace: string | null }>(`${this.url}/${id}/enviar`, {
      canal,
      mensaje,
    });
  }

  /** «No lo mandé»: vuelve a borrador. */
  reabrir(id: string): Observable<void> {
    return this.http.post<void>(`${this.url}/${id}/reabrir`, null);
  }
}
