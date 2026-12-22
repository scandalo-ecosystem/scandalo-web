import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, switchMap } from 'rxjs';
import { Icono } from '../marco/icono';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { EliminarInsumo } from './eliminar-insumo';
import { FormularioInsumo } from './formulario-insumo';
import { precioEnMoneda } from './numeros';
import { Precios } from './precios';
import {
  CATEGORIAS,
  Insumo,
  NOMBRE_CATEGORIA,
  NOMBRE_UNIDAD,
  POR_PAGINA,
  PaginaInsumos,
  ServicioInsumos,
} from './servicio-insumos';

type Ventana =
  | { tipo: 'formulario'; insumo: Insumo | null }
  | { tipo: 'eliminar'; insumo: Insumo }
  | { tipo: 'precios' };

/** Números del paginado: el primero, el último y los vecinos del actual; null es «…». */
export function paginasVisibles(actual: number, total: number): (number | null)[] {
  const desde = Math.max(1, Math.min(actual - 1, total - 2));
  const visibles = [1, desde, desde + 1, desde + 2, total].filter((n) => n >= 1 && n <= total);
  const unicas = [...new Set(visibles)].sort((a, b) => a - b);
  return unicas.flatMap((n, i) => (i && n - unicas[i - 1] > 1 ? [null, n] : [n]));
}

/** Insumos (Figma 08, Manual 7, CU-17). */
@Component({
  selector: 'app-insumos',
  imports: [DatePipe, EliminarInsumo, FormularioInsumo, Icono, Precios, RouterLink],
  templateUrl: './insumos.html',
  styleUrl: './insumos.scss',
  host: {
    '(document:click)': 'cerrarMenuSiEsAfuera($event)',
    '(document:keydown.escape)': 'menu.set(null)',
  },
})
export class InsumosPage {
  private readonly servicio = inject(ServicioInsumos);
  private readonly negocios = inject(ServicioNegocios);
  private readonly consultas = new Subject<void>();
  private readonly textos = new Subject<void>();

  readonly categorias = CATEGORIAS;
  readonly nombreCategoria = NOMBRE_CATEGORIA;
  readonly nombreUnidad = NOMBRE_UNIDAD;

  readonly buscar = signal('');
  readonly categoria = signal('');
  readonly pagina = signal(1);
  readonly datos = signal<PaginaInsumos | null>(null);
  readonly error = signal(false);
  readonly cuadricula = signal(false);
  /** Insumo con el menú de tres puntos abierto. */
  readonly menu = signal<string | null>(null);
  readonly ventana = signal<Ventana | null>(null);

  /** El Cocinero consulta sin costos ni cambios (tabla 6.1). */
  readonly puedeGestionar = computed(() => this.negocios.activo()?.rol !== 'COCINERO');
  readonly filtrando = computed(() => !!this.buscar().trim() || !!this.categoria());
  readonly paginas = computed(() =>
    paginasVisibles(this.pagina(), Math.ceil((this.datos()?.total ?? 0) / POR_PAGINA)),
  );
  readonly rango = computed(() => {
    const { total = 0, insumos = [] } = this.datos() ?? {};
    const desde = (this.pagina() - 1) * POR_PAGINA + 1;
    const cuales = total === 1 ? 'insumo' : 'insumos';
    return `Mostrando ${desde}-${desde + insumos.length - 1} de ${total} ${cuales}`;
  });

  constructor() {
    this.consultas
      .pipe(
        switchMap(() =>
          this.servicio
            .listar({
              buscar: this.buscar().trim(),
              categoria: this.categoria(),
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

  filtrar(categoria: string): void {
    this.categoria.set(categoria);
    this.irA(1);
  }

  precio(i: Insumo): string {
    return i.precio
      ? precioEnMoneda(i.precio, this.negocios.activo()?.moneda ?? 'ARS')
      : 'Sin precio';
  }

  alternarMenu(id: string): void {
    this.menu.update((m) => (m === id ? null : id));
  }

  /** Abre una ventana; el foco vuelve antes al botón de la fila, que lo recupera al cerrarla. */
  abrir(ventana: Ventana, boton?: HTMLElement): void {
    this.menu.set(null);
    boton?.focus();
    this.ventana.set(ventana);
  }

  protected cerrarMenuSiEsAfuera(e: Event): void {
    if (this.menu() && !(e.target as Element).closest?.('.menu-fila')) this.menu.set(null);
  }

  private mostrar(p: PaginaInsumos): void {
    this.error.set(false);
    // Se eliminó el último de la página: se muestra la anterior.
    if (!p.insumos.length && p.total) {
      this.irA(Math.ceil(p.total / POR_PAGINA));
      return;
    }
    this.datos.set(p);
  }
}
