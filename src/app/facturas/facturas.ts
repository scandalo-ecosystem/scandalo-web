import { DatePipe, Location } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, interval, switchMap } from 'rxjs';
import { ServicioAlertas } from '../alertas/servicio-alertas';
import { precioEnMoneda } from '../insumos/numeros';
import { Paginado } from '../insumos/paginado';
import { Icono } from '../marco/icono';
import { Cargando } from '../cargando/cargando';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { Carga } from './carga';
import { Descartar } from './descartar';
import { FiltrosLista, SIN_FILTROS } from './filtros';
import { Gasto } from './gasto';
import {
  Comprobante,
  ESTADOS,
  EstadoComprobante,
  Filtros,
  POR_PAGINA,
  PaginaComprobantes,
  ServicioComprobantes,
} from './servicio-comprobantes';

/** Cada cuánto se fija si terminó la lectura. */
export const ESPERA_MS = 5000;

const ORIGENES = {
  PDF: { texto: 'PDF', icono: 'archivo' },
  IMAGEN: { texto: 'Imagen', icono: 'imagen' },
  MANUAL: { texto: 'A mano', icono: 'editar' },
};

/** Facturas (Figma 05 y 06, Manual 6.1 y 6.2, CU-08, ID-1, ID-5). */
@Component({
  selector: 'app-facturas',
  imports: [Carga, Cargando, DatePipe, Descartar, FiltrosLista, Gasto, Icono, Paginado, RouterLink],
  templateUrl: './facturas.html',
  styleUrl: './facturas.scss',
})
export class FacturasPage {
  private readonly servicio = inject(ServicioComprobantes);
  private readonly negocios = inject(ServicioNegocios);
  private readonly alertas = inject(ServicioAlertas);
  private readonly consultas = new Subject<void>();
  private readonly textos = new Subject<void>();

  /** Es el único que importa la carta (PC-6). */
  readonly esDueno = this.negocios.activo()?.rol === 'DUENO';
  readonly porPagina = POR_PAGINA;
  readonly estados = ESTADOS;
  readonly origenes = ORIGENES;
  readonly pestanas: { valor: EstadoComprobante | ''; texto: string }[] = [
    { valor: '', texto: 'Todos' },
    ...(Object.entries(ESTADOS) as [EstadoComprobante, string][]).map(([valor, texto]) => ({
      valor,
      texto,
    })),
  ];
  readonly buscar = signal('');
  readonly estado = signal<EstadoComprobante | ''>('');
  readonly pagina = signal(1);
  readonly datos = signal<PaginaComprobantes | null>(null);
  readonly error = signal(false);
  readonly aviso = signal<string | null>(null);
  /** Lo que se acaba de confirmar o descartar en la revisión. */
  readonly hecho = signal(
    (inject(Location).getState() as { aviso?: string } | null)?.aviso ?? null,
  );
  readonly porDescartar = signal<Comprobante | null>(null);
  readonly filtros = signal<Filtros>(SIN_FILTROS);
  readonly verFiltros = signal(false);
  readonly puestos = computed(() => Object.values(this.filtros()).filter(Boolean).length);
  readonly filtrando = computed(
    () => !!this.estado() || !!this.buscar().trim() || this.puestos() > 0,
  );

  constructor() {
    this.consultas
      .pipe(
        switchMap(() =>
          this.servicio
            .listar({
              buscar: this.buscar().trim(),
              estado: this.estado(),
              pagina: this.pagina(),
              ...this.filtros(),
            })
            .pipe(
              catchError(() => {
                this.error.set(true);
                return EMPTY;
              }),
            ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((p) => this.mostrar(p));
    this.textos.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => this.irA(1));
    interval(ESPERA_MS)
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        const leyendo = this.datos()?.comprobantes.some((c) => c.estado === 'EN_PROCESO');
        if (leyendo && !document.hidden) this.recargar();
      });
    this.recargar();
  }

  recargar(): void {
    this.consultas.next();
  }

  irA(pagina: number): void {
    this.pagina.set(pagina);
    this.recargar();
  }

  escribir(texto: string): void {
    this.buscar.set(texto);
    this.textos.next();
  }

  filtrar(estado: EstadoComprobante | ''): void {
    this.estado.set(estado);
    this.irA(1);
  }

  acotar(filtros: Filtros): void {
    this.filtros.set(filtros);
    this.irA(1);
  }

  /** Lo recién subido queda a la vista, sin filtros que lo tapen. */
  cargado(): void {
    this.buscar.set('');
    this.filtros.set(SIN_FILTROS);
    this.verFiltros.set(false);
    this.filtrar('');
  }

  nombre(c: Comprobante): string {
    return `${c.tipo === 'FACTURA' ? 'Factura' : 'Remito'} ${c.numero ?? 'sin número'}`;
  }

  total(c: Comprobante): string {
    return c.total === null
      ? '—'
      : precioEnMoneda(c.total, this.negocios.activo()?.moneda ?? 'ARS');
  }

  tieneDetalle(c: Comprobante): boolean {
    return c.estado === 'CONFIRMADO' || c.estado === 'ANULADO';
  }

  seDescarta(c: Comprobante): boolean {
    return c.estado === 'POR_REVISAR' || c.estado === 'CON_ERROR';
  }

  verOriginal(c: Comprobante): void {
    this.aviso.set(null);
    this.servicio.abrirOriginal(c.id, (texto) => this.aviso.set(texto));
  }

  /** Se fue también su alerta. */
  descartado(): void {
    this.recargar();
    this.alertas.actualizar();
  }

  private mostrar(p: PaginaComprobantes): void {
    this.error.set(false);
    // Terminó una lectura: hay un aviso nuevo (AN-1).
    const termino = this.datos()?.comprobantes.some((c) => {
      if (c.estado !== 'EN_PROCESO') return false;
      const ahora = p.comprobantes.find((x) => x.id === c.id);
      return ahora ? ahora.estado !== 'EN_PROCESO' : this.estado() === 'EN_PROCESO';
    });
    if (termino) this.alertas.actualizar();
    // Se fue el último de la página (cambió de estado): se muestra la anterior.
    if (!p.comprobantes.length && p.encontrados) {
      this.irA(Math.ceil(p.encontrados / POR_PAGINA));
      return;
    }
    this.datos.set(p);
  }
}
