import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EMPTY, Observable, Subject, catchError, switchMap } from 'rxjs';
import { Paginado } from '../insumos/paginado';
import { Icono } from '../marco/icono';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { ConfigurarAlertas } from './configurar';
import {
  Alerta,
  Bandeja,
  Cantidades,
  ConsultaAlertas,
  POR_PAGINA,
  ServicioAlertas,
  Severidad,
  TipoAlerta,
} from './servicio-alertas';

type Vista = 'todas' | 'sinLeer' | Severidad | 'resueltas';

const VISTAS: { valor: Vista; texto: string; cuenta: keyof Cantidades | null }[] = [
  { valor: 'todas', texto: 'Todas', cuenta: 'todas' },
  { valor: 'sinLeer', texto: 'Sin leer', cuenta: 'sinLeer' },
  { valor: 'CRITICAL', texto: 'Alta', cuenta: 'altas' },
  { valor: 'WARNING', texto: 'Media', cuenta: 'medias' },
  { valor: 'INFO', texto: 'Baja', cuenta: 'bajas' },
  { valor: 'resueltas', texto: 'Resueltas', cuenta: null },
];

const TIPOS: { valor: TipoAlerta; texto: string }[] = [
  { valor: 'AUMENTO_PRECIO', texto: 'Aumento de precio' },
  { valor: 'MARGEN_EN_RIESGO', texto: 'Margen debajo del objetivo' },
  { valor: 'STOCK_BAJO', texto: 'Stock bajo' },
  { valor: 'OCR_PENDIENTE', texto: 'Facturas y remitos' },
];

const FALLO = 'No pudimos guardar el cambio. Probá de nuevo.';

/** «Hoy, 09:12», «Ayer, 18:05» o «10/06/2024» (Figma 13). */
export function cuando(fecha: string, ahora = new Date()): string {
  const f = new Date(fecha);
  const dia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dias = Math.round((dia(ahora).getTime() - dia(f).getTime()) / 86_400_000);
  if (dias > 1) {
    return f.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }
  const hora = f.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${dias === 1 ? 'Ayer' : 'Hoy'}, ${hora}`;
}

/** Para que un monto no quede partido en dos renglones. */
export const sinCortar = (mensaje: string) => mensaje.replaceAll('$ ', '$\u00a0');

/** Reportes y alertas: la bandeja (Figma 13, Manual 10.1, CU-27, AN-2, AN-5). */
@Component({
  selector: 'app-alertas',
  imports: [ConfigurarAlertas, Icono, Paginado, RouterLink],
  templateUrl: './alertas.html',
  styleUrl: './alertas.scss',
})
export class AlertasPage {
  private readonly servicio = inject(ServicioAlertas);
  private readonly consultas = new Subject<void>();

  readonly vistas = VISTAS;
  /** El Encargado no recibe las de margen ni configura (AN-4, AN-5). */
  private readonly negocio = inject(ServicioNegocios).activo();
  readonly esDueno = this.negocio?.rol === 'DUENO';
  readonly tipos = this.esDueno ? TIPOS : TIPOS.filter((t) => t.valor !== 'MARGEN_EN_RIESGO');
  readonly porPagina = POR_PAGINA;
  readonly iconos: Record<TipoAlerta, string> = {
    AUMENTO_PRECIO: 'sube',
    MARGEN_EN_RIESGO: 'baja',
    STOCK_BAJO: 'insumos',
    OCR_PENDIENTE: 'facturas',
  };
  readonly severidades = { CRITICAL: 'Alta', WARNING: 'Media', INFO: 'Baja' };
  readonly cuando = cuando;
  readonly sinCortar = sinCortar;

  readonly vista = signal<Vista>('todas');
  readonly tipo = signal<TipoAlerta | ''>('');
  readonly pagina = signal(1);
  readonly datos = signal<Bandeja | null>(null);
  readonly error = signal(false);
  readonly aviso = signal<string | null>(null);
  readonly filtrando = computed(() => this.vista() !== 'todas' || !!this.tipo());

  constructor() {
    this.consultas
      .pipe(
        switchMap(() =>
          this.servicio.listar(this.consulta()).pipe(
            catchError(() => {
              this.error.set(true);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((b) => {
        // Se resolvió la última de la página.
        if (!b.alertas.length && b.total && this.pagina() > 1) {
          this.irA(Math.ceil(b.total / POR_PAGINA));
          return;
        }
        this.error.set(false);
        this.datos.set(b);
      });
    this.recargar();
  }

  private consulta(): ConsultaAlertas {
    const v = this.vista();
    return {
      tipo: this.tipo(),
      severidad: v === 'CRITICAL' || v === 'WARNING' || v === 'INFO' ? v : '',
      soloSinLeer: v === 'sinLeer',
      resuelta: v === 'resueltas',
      pagina: this.pagina(),
    };
  }

  recargar(): void {
    this.consultas.next();
  }

  irA(pagina: number): void {
    this.pagina.set(pagina);
    this.recargar();
  }

  elegir(vista: Vista): void {
    this.vista.set(vista);
    this.irA(1);
  }

  elegirTipo(tipo: string): void {
    this.tipo.set(tipo as TipoAlerta | '');
    this.irA(1);
  }

  /** Dónde se corrige. */
  acceso(a: Alerta): { texto: string; ruta: string[]; parametros?: Record<string, string> } {
    if (a.tipo === 'OCR_PENDIENTE') {
      const comprobante = ['/facturas', a.entidadId];
      if (a.estado === 'CON_ERROR') {
        return { texto: 'Cargar a mano', ruta: [...comprobante, 'revisar'] };
      }
      return a.estado === 'CONFIRMADO' || a.estado === 'ANULADO'
        ? { texto: 'Ver detalle', ruta: comprobante }
        : { texto: 'Revisar', ruta: [...comprobante, 'revisar'] };
    }
    if (a.tipo === 'STOCK_BAJO') {
      return this.negocio?.plan === 'AVANZADO' && !a.resuelta
        ? {
            texto: 'Armar pedido',
            ruta: ['/proveedores/pedidos/nuevo'],
            parametros: { insumo: a.entidadId },
          }
        : { texto: 'Ver insumo', ruta: ['/insumos', a.entidadId] };
    }
    return a.tipo === 'MARGEN_EN_RIESGO'
      ? { texto: 'Ver escandallo', ruta: ['/menu', a.entidadId] }
      : { texto: 'Ver platos afectados', ruta: ['/menu'], parametros: { insumo: a.entidadId } };
  }

  /** Ir a corregirla la da por leída; si falla, queda sin leer y no molesta. */
  abrir(a: Alerta): void {
    if (!a.leida) this.servicio.marcar(a.id, false).subscribe({ error: () => undefined });
  }

  marcar(a: Alerta, resuelta: boolean): void {
    this.guardar(this.servicio.marcar(a.id, resuelta));
  }

  marcarLeidas(): void {
    this.guardar(this.servicio.marcarLeidas());
  }

  private guardar(cambio: Observable<void>): void {
    this.aviso.set(null);
    cambio.subscribe({
      next: () => this.recargar(),
      error: () => this.aviso.set(FALLO),
    });
  }
}
