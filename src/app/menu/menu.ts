import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, switchMap } from 'rxjs';
import { precioEnMoneda } from '../insumos/numeros';
import { Paginado } from '../insumos/paginado';
import { Icono } from '../marco/icono';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { DuplicarPlato } from './duplicar-plato';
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

/** Menú: los platos de la carta en tarjetas (Figma 09, Manual 8, CU-21, PC-1). */
@Component({
  selector: 'app-menu',
  imports: [DuplicarPlato, Icono, Paginado, RouterLink],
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
  readonly pagina = signal(1);
  readonly datos = signal<PaginaPlatos | null>(null);
  readonly error = signal(false);
  readonly filtrosAbiertos = signal(false);
  readonly duplicando = signal(false);
  /** Fotos cuyo enlace no cargó. */
  readonly sinFoto = signal<string[]>([]);

  /** Las recetas para la cocina llegan con CU-25. */
  readonly puedeGestionar = this.negocios.activo()?.rol !== 'COCINERO';
  readonly filtrando = computed(
    () => !!this.buscar().trim() || !!this.categoria() || !!this.activo(),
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
      .subscribe((p) => {
        this.error.set(false);
        this.datos.set(p);
      });
    this.textos.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => this.irA(1));
    if (this.puedeGestionar) this.recargar();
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

  /** El costo por porción, o por qué no hay. */
  costo(p: PlatoListado): string {
    if (p.costoPorPorcion !== null) {
      return precioEnMoneda(p.costoPorPorcion, this.negocios.activo()?.moneda ?? 'ARS');
    }
    return p.conReceta ? 'Costo incompleto' : 'Sin receta';
  }

  protected cerrarFiltrosSiEsAfuera(e: Event): void {
    if (!(e.target as Element).closest?.('.filtros')) this.filtrosAbiertos.set(false);
  }
}
