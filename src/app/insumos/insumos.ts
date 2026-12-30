import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, switchMap } from 'rxjs';
import { Icono } from '../marco/icono';
import { Cargando } from '../cargando/cargando';
import { ErrorCarga } from '../cargando/error-carga';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { AjusteStock } from './ajuste-stock';
import { EliminarInsumo } from './eliminar-insumo';
import { FormularioInsumo } from './formulario-insumo';
import { cantidadConUnidad, precioEnMoneda } from './numeros';
import { Paginado } from './paginado';
import { Precios } from './precios';
import { ResumenDeInsumos } from './resumen';
import {
  Insumo,
  NOMBRE_UNIDAD,
  POR_PAGINA,
  PaginaInsumos,
  ResumenInsumos,
  ServicioInsumos,
  TipoAjuste,
  conPropias,
  nombreCategoria,
} from './servicio-insumos';
import { Evolucion, Variacion } from './variacion';

type Ventana =
  | { tipo: 'formulario'; insumo: Insumo | null }
  | { tipo: 'eliminar'; insumo: Insumo }
  | { tipo: 'ajuste'; insumo: Insumo; ajuste: TipoAjuste }
  | { tipo: 'precios' };

/** Insumos (Figma 08, Manual 7, CU-17). */
@Component({
  selector: 'app-insumos',
  imports: [
    AjusteStock,
    Cargando,
    DatePipe,
    EliminarInsumo,
    Evolucion,
    ErrorCarga,
    FormularioInsumo,
    Icono,
    Paginado,
    Precios,
    ResumenDeInsumos,
    RouterLink,
    Variacion,
  ],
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
  private readonly resumenes = new Subject<void>();

  private readonly propias = signal<string[]>([]);
  readonly categorias = computed(() => conPropias(this.propias()));
  readonly nombreCategoria = nombreCategoria;
  readonly nombreUnidad = NOMBRE_UNIDAD;

  readonly buscar = signal('');
  readonly categoria = signal('');
  readonly pagina = signal(1);
  readonly datos = signal<PaginaInsumos | null>(null);
  readonly resumen = signal<ResumenInsumos | null>(null);
  /** «Ver todos los aumentos»: solo los que aumentaron, de mayor a menor (IN-3). */
  readonly soloAumentos = signal(false);
  /** Solo los que están debajo de su mínimo (IN-4). */
  readonly soloBajos = signal(false);
  readonly error = signal(false);
  readonly porPagina = POR_PAGINA;
  readonly cuadricula = signal(false);
  /** Insumo con el menú de tres puntos abierto. */
  readonly menu = signal<string | null>(null);
  readonly ventana = signal<Ventana | null>(null);
  /** Cómo quedó el último ajuste de stock. */
  readonly aviso = signal<string | null>(null);

  /** El Cocinero consulta sin costos ni cambios (tabla 6.1). */
  readonly puedeGestionar = computed(() => this.negocios.activo()?.rol !== 'COCINERO');
  readonly filtrando = computed(() => !!this.buscar().trim() || !!this.categoria());
  readonly avanzado = computed(() => this.negocios.activo()?.plan === 'AVANZADO');
  /** Las mermas y los recuentos también son del Cocinero (tabla 6.1). */
  readonly conMenu = computed(() => this.puedeGestionar() || this.avanzado());

  constructor() {
    this.consultas
      .pipe(
        switchMap(() =>
          this.servicio
            .listar({
              buscar: this.buscar().trim(),
              categoria: this.categoria(),
              pagina: this.pagina(),
              ...(this.soloAumentos() ? { orden: 'aumento' as const } : {}),
              ...(this.soloBajos() ? { bajo: true as const } : {}),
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
    // Si el resumen falla, la lista sirve igual.
    this.resumenes
      .pipe(
        switchMap(() => this.servicio.resumen().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe((r) => this.resumen.set(r));
    this.textos.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => this.irA(1));
    // Desde el Dashboard (RD-1).
    const stock = inject(ActivatedRoute).snapshot.queryParamMap.get('stock');
    this.soloBajos.set(this.avanzado() && stock === 'bajo');
    this.actualizar();
  }

  recargar(): void {
    this.consultas.next();
  }

  /** Lista y resumen, al abrir y después de cada cambio. */
  actualizar(): void {
    this.recargar();
    this.servicio.categoriasPropias().subscribe({
      next: (propias) => {
        this.propias.set(propias);
        // Se borró el último insumo de la categoría elegida: ya no existe.
        if (!this.categorias().some((c) => c.valor === this.categoria()) && this.categoria()) {
          this.filtrar('');
        }
      },
      // Sin las propias, el filtro sirve igual con las de base.
      error: () => undefined,
    });
    if (this.puedeGestionar()) this.resumenes.next();
  }

  verAumentos(solo: boolean): void {
    this.soloAumentos.set(solo);
    this.soloBajos.set(false);
    this.buscar.set('');
    this.categoria.set('');
    this.irA(1);
  }

  alternarBajos(): void {
    this.soloAumentos.set(false);
    this.soloBajos.update((s) => !s);
    this.irA(1);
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

  stock(i: Insumo): string {
    return i.stock ? cantidadConUnidad(i.stock.cantidad, i.unidad) : 'Sin registrar';
  }

  alternarMenu(id: string): void {
    this.menu.update((m) => (m === id ? null : id));
  }

  /** Abre una ventana; el foco vuelve antes al botón de la fila, que lo recupera al cerrarla. */
  abrir(ventana: Ventana, boton?: HTMLElement): void {
    this.menu.set(null);
    this.aviso.set(null);
    boton?.focus();
    this.ventana.set(ventana);
  }

  ajustado(aviso: string): void {
    this.aviso.set(aviso);
    this.recargar();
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
