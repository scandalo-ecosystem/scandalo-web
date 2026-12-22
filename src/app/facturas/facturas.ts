import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, catchError, debounceTime, interval, switchMap } from 'rxjs';
import { fallaDe } from '../insumos/errores';
import { precioEnMoneda } from '../insumos/numeros';
import { Paginado } from '../insumos/paginado';
import { Icono } from '../marco/icono';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { Carga } from './carga';
import { Descartar } from './descartar';
import {
  Comprobante,
  ESTADOS,
  EstadoComprobante,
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
  imports: [Carga, DatePipe, Descartar, Icono, Paginado],
  templateUrl: './facturas.html',
  styleUrl: './facturas.scss',
})
export class FacturasPage {
  private readonly servicio = inject(ServicioComprobantes);
  private readonly negocios = inject(ServicioNegocios);
  private readonly consultas = new Subject<void>();
  private readonly textos = new Subject<void>();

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
  readonly porDescartar = signal<Comprobante | null>(null);
  readonly filtrando = computed(() => !!this.estado() || !!this.buscar().trim());

  constructor() {
    this.consultas
      .pipe(
        switchMap(() =>
          this.servicio
            .listar({
              buscar: this.buscar().trim(),
              estado: this.estado(),
              pagina: this.pagina(),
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

  /** Lo recién subido queda a la vista, sin filtros que lo tapen. */
  cargado(): void {
    this.buscar.set('');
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

  seDescarta(c: Comprobante): boolean {
    return c.estado === 'POR_REVISAR' || c.estado === 'CON_ERROR';
  }

  /** La pestaña se abre antes de pedir el enlace: después, el navegador la bloquearía. */
  verOriginal(c: Comprobante): void {
    this.aviso.set(null);
    const pestana = window.open('', '_blank');
    if (pestana) pestana.opener = null;
    this.servicio.original(c.id).subscribe({
      next: ({ url }) => {
        if (pestana) pestana.location.href = url;
        else window.location.href = url;
      },
      error: (e: HttpErrorResponse) => {
        pestana?.close();
        this.aviso.set(fallaDe(e).texto);
      },
    });
  }

  private mostrar(p: PaginaComprobantes): void {
    this.error.set(false);
    // Se fue el último de la página (cambió de estado): se muestra la anterior.
    if (!p.comprobantes.length && p.encontrados) {
      this.irA(Math.ceil(p.encontrados / POR_PAGINA));
      return;
    }
    this.datos.set(p);
  }
}
