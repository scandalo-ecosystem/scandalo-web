import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { EMPTY, Observable, Subject, catchError, of, switchMap, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { EstadoComprobante } from '../facturas/servicio-comprobantes';
import { ServicioNegocios } from '../negocios/servicio-negocios';

export type TipoAlerta = 'AUMENTO_PRECIO' | 'MARGEN_EN_RIESGO' | 'STOCK_BAJO' | 'OCR_PENDIENTE';
export type Severidad = 'CRITICAL' | 'WARNING' | 'INFO';

export interface Alerta {
  id: string;
  tipo: TipoAlerta;
  severidad: Severidad;
  titulo: string;
  mensaje: string;
  /** El insumo, plato o comprobante que la originó. */
  entidadId: string;
  /** El del comprobante hoy; null si es de un insumo o un plato. */
  estado: EstadoComprobante | null;
  leida: boolean;
  resuelta: boolean;
  fecha: string;
}

/** Las que no están resueltas. */
export interface Cantidades {
  todas: number;
  sinLeer: number;
  altas: number;
  medias: number;
  bajas: number;
}

export interface Bandeja {
  alertas: Alerta[];
  total: number;
  cantidades: Cantidades;
}

export interface ConsultaAlertas {
  tipo: TipoAlerta | '';
  severidad: Severidad | '';
  soloSinLeer: boolean;
  resuelta: boolean;
  pagina: number;
}

/** Qué avisos recibe el negocio y desde qué aumento, en porcentaje (AN-4). */
export interface Configuracion {
  umbral: number;
  precio: boolean;
  margen: boolean;
  /** Del plan avanzado; en el básico conserva su valor. */
  stock: boolean;
  /** Correo diario con las críticas (AN-3). */
  resumen: boolean;
}

export const POR_PAGINA = 20;

/** Bandeja de alertas del negocio activo y cuántas quedan sin leer (CU-27, AN-2). */
@Injectable({ providedIn: 'root' })
export class ServicioAlertas {
  private readonly http = inject(HttpClient);
  private readonly negocios = inject(ServicioNegocios);
  private readonly url = `${environment.apiUrl}/alertas`;
  private readonly consultas = new Subject<void>();
  private readonly cuenta = signal(0);

  /** Para el menú. Si no se pudo consultar, queda el último valor. */
  readonly sinLeer = this.cuenta.asReadonly();

  constructor() {
    this.consultas
      .pipe(
        switchMap(() => {
          const rol = this.negocios.activo()?.rol;
          // El Cocinero no recibe alertas (AN-5).
          if (!rol || rol === 'COCINERO') return of({ cantidad: 0 });
          return this.http
            .get<{ cantidad: number }>(`${this.url}/sin-leer`)
            .pipe(catchError(() => EMPTY));
        }),
      )
      .subscribe((r) => this.cuenta.set(r.cantidad));
  }

  actualizar(): void {
    this.consultas.next();
  }

  listar(c: ConsultaAlertas): Observable<Bandeja> {
    return this.http.get<Bandeja>(this.url, {
      params: {
        tipo: c.tipo,
        severidad: c.severidad,
        resuelta: c.resuelta,
        pagina: c.pagina,
        tamano: POR_PAGINA,
        ...(c.soloSinLeer ? { leida: false } : {}),
      },
    });
  }

  /** La da por leída o, si se resuelve, por las dos cosas. */
  marcar(id: string, resuelta: boolean): Observable<void> {
    return this.http
      .patch<void>(`${this.url}/${id}`, { resuelta })
      .pipe(tap(() => this.actualizar()));
  }

  configuracion(): Observable<Configuracion> {
    return this.http.get<Configuracion>(`${this.url}/configuracion`);
  }

  configurar(c: Configuracion): Observable<void> {
    return this.http.put<void>(`${this.url}/configuracion`, c);
  }

  marcarLeidas(): Observable<void> {
    return this.http.post<void>(`${this.url}/leidas`, null).pipe(tap(() => this.actualizar()));
  }
}
