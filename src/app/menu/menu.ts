import { Location } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, switchMap } from 'rxjs';
import { precioEnMoneda } from '../insumos/numeros';
import { Paginado } from '../insumos/paginado';
import { Icono } from '../marco/icono';
import { Cargando } from '../cargando/cargando';
import { ErrorCarga } from '../cargando/error-carga';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { AvisoCarta } from './aviso-carta';
import { DuplicarPlato } from './duplicar-plato';
import { MargenReal } from './margen';
import { Margenes } from './margenes';
import {
  CATEGORIAS,
  ConsultaPlatos,
  NOMBRE_CATEGORIA,
  POR_PAGINA,
  PaginaPlatos,
  PlatoListado,
  ServicioPlatos,
} from './servicio-platos';

const ESTADOS: { valor: ConsultaPlatos['activo']; texto: string }[] = [
  { valor: '', texto: 'Todos' },
  { valor: 'true', texto: 'Activos' },
  { valor: 'false', texto: 'Inactivos' },
];

/** Menú: los platos de la carta en tarjetas (Figma 09, Manual 8, CU-21, PC-1, PC-5). El Cocinero ve las recetas (CU-25, PC-7). */
@Component({
  selector: 'app-menu',
  imports: [
    AvisoCarta,
    Cargando,
    DuplicarPlato,
    ErrorCarga,
    Icono,
    MargenReal,
    Margenes,
    Paginado,
    RouterLink,
  ],
  templateUrl: './menu.html',
  styleUrl: './menu.scss',
  host: {
    '(document:click)': 'cerrarFiltrosSiEsAfuera($event)',
    '(document:keydown.escape)': 'filtrosAbiertos.set(false)',
  },
})
export class MenuPage {
  private readonly servicio = inject(ServicioPlatos);
  private readonly negocios = inject(ServicioNegocios);
  private readonly consultas = new Subject<void>();
  private readonly textos = new Subject<void>();

  readonly categorias = [{ valor: '', texto: 'Todos los platos' }, ...CATEGORIAS];
  readonly nombreCategoria = NOMBRE_CATEGORIA;
  readonly estados = ESTADOS;
  readonly porPagina = POR_PAGINA;

  readonly buscar = signal('');
  readonly categoria = signal('');
  readonly activo = signal<ConsultaPlatos['activo']>('');
  readonly orden = signal<ConsultaPlatos['orden']>('');
  /** Llega en la dirección desde una alerta de aumento (AN-2). */
  readonly insumo = signal('');
  readonly pagina = signal(1);
  readonly datos = signal<PaginaPlatos | null>(null);
  readonly error = signal(false);
  readonly filtrosAbiertos = signal(false);
  readonly duplicando = signal(false);
  /** Fotos cuyo enlace no cargó. */
  readonly sinFoto = signal<string[]>([]);

  /** El Cocinero solo consulta: no le llegan costos ni precios. */
  readonly puedeGestionar = this.negocios.activo()?.rol !== 'COCINERO';
  /** Es el único que importa la carta (PC-6). */
  readonly esDueno = this.negocios.activo()?.rol === 'DUENO';
  /** Las ventas descuentan stock, que es del plan avanzado (CU-19). */
  readonly cargaVentas = this.puedeGestionar && this.negocios.activo()?.plan === 'AVANZADO';
  /** Los platos que se acaban de importar. */
  readonly hecho = signal(
    (inject(Location).getState() as { aviso?: string } | null)?.aviso ?? null,
  );
  readonly filtrando = computed(
    () => !!this.buscar().trim() || !!this.categoria() || !!this.activo() || !!this.orden(),
  );

  constructor() {
    this.consultas
      .pipe(
        switchMap(() =>
          this.servicio
            .listar({
              buscar: this.buscar().trim(),
              categoria: this.categoria(),
              activo: this.activo(),
              orden: this.orden(),
              pagina: this.pagina(),
              insumo: this.insumo(),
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
      .subscribe((p) => {
        this.error.set(false);
        this.datos.set(p);
      });
    this.textos.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => this.irA(1));
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((p) => {
        this.insumo.set(p.get('insumo') ?? '');
        this.irA(1);
      });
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

  elegirCategoria(categoria: string): void {
    this.categoria.set(categoria);
    this.irA(1);
  }

  elegirEstado(activo: ConsultaPlatos['activo']): void {
    this.activo.set(activo);
    this.filtrosAbiertos.set(false);
    this.irA(1);
  }

  /** «Ver todos» de un panel: los platos activos por su margen. Vacío vuelve al orden habitual. */
  ordenar(orden: ConsultaPlatos['orden']): void {
    this.orden.set(orden);
    this.activo.set(orden ? 'true' : '');
    this.categoria.set('');
    this.buscar.set('');
    this.irA(1);
  }

  precio(valor: number): string {
    return precioEnMoneda(valor, this.negocios.activo()?.moneda ?? 'ARS');
  }

  /** El costo por porción, o por qué no hay. */
  costo(p: PlatoListado): string {
    if (p.costoPorPorcion !== null) {
      return this.precio(p.costoPorPorcion);
    }
    return p.conReceta ? 'Costo incompleto' : 'Sin receta';
  }

  protected cerrarFiltrosSiEsAfuera(e: Event): void {
    if (!(e.target as Element).closest?.('.filtros')) this.filtrosAbiertos.set(false);
  }
}
