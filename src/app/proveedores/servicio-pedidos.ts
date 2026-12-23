import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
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
  total: number;
  insumos: InsumoDelPedido[];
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

/** Pedidos a proveedores del negocio activo (CU-14, CU-15, PP-3, PP-4). */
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
