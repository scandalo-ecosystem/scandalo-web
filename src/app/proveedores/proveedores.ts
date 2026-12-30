import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, map, of, switchMap } from 'rxjs';
import { fallaDe } from '../insumos/errores';
import { Paginado } from '../insumos/paginado';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { Cargando } from '../cargando/cargando';
import { ErrorCarga } from '../cargando/error-carga';
import { Compras } from './compras';
import { ConfirmarProveedor } from './confirmar-proveedor';
import { Detalle } from './detalle';
import { FormularioProveedor } from './formulario-proveedor';
import { InsumosProveedor } from './insumos-proveedor';
import {
  CompraProveedor,
  DetalleProveedor,
  EstadoProveedor,
  POR_PAGINA,
  PaginaProveedores,
  ServicioProveedores,
  telefonoLocal,
} from './servicio-proveedores';

export const NO_EXISTE = 'No encontramos este proveedor.';

type Ventana =
  | { tipo: 'formulario'; proveedor: DetalleProveedor | null }
  | { tipo: 'insumos' | 'desactivar' | 'eliminar'; proveedor: DetalleProveedor };

/** Desde este ancho entran la lista y el detalle juntos. */
const ANCHO_DOBLE = '(min-width: 1340px)';

/** Proveedores (Figma 11, Manual 9.1, CU-13). */
@Component({
  selector: 'app-proveedores',
  imports: [
    Cargando,
    Compras,
    ConfirmarProveedor,
    DatePipe,
    Detalle,
    ErrorCarga,
    FormularioProveedor,
    InsumosProveedor,
    Paginado,
    RouterLink,
  ],
  templateUrl: './proveedores.html',
  styleUrl: './proveedores.scss',
})
export class ProveedoresPage {
  private readonly servicio = inject(ServicioProveedores);
  private readonly negocios = inject(ServicioNegocios);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);
  private readonly consultas = new Subject<void>();
  private readonly textos = new Subject<void>();
  private readonly detalles = new Subject<string | null>();

  readonly porPagina = POR_PAGINA;
  readonly telefono = telefonoLocal;
  readonly buscar = signal('');
  readonly estado = signal<EstadoProveedor>('ACTIVOS');
  readonly pagina = signal(1);
  readonly datos = signal<PaginaProveedores | null>(null);
  readonly error = signal(false);
  readonly compras = signal<CompraProveedor[] | null>(null);
  readonly detalle = signal<DetalleProveedor | null>(null);
  readonly avisoDetalle = signal<string | null>(null);
  readonly ventana = signal<Ventana | null>(null);
  readonly doble = signal(true);
  readonly moneda = computed(() => this.negocios.activo()?.moneda ?? 'ARS');

  /** El que se eligió queda en la dirección, para que «Atrás» vuelva a la lista en el celular. */
  readonly ver = toSignal(this.ruta.queryParamMap.pipe(map((p) => p.get('ver'))), {
    initialValue: null,
  });
  readonly elegido = computed(
    () => this.ver() ?? (this.doble() ? (this.datos()?.proveedores[0]?.id ?? null) : null),
  );

  constructor() {
    this.medirAncho();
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
    this.detalles
      .pipe(
        switchMap((id) =>
          id === null
            ? of(null)
            : this.servicio.ver(id).pipe(
                catchError((e: HttpErrorResponse) => {
                  const falta = e.status === 404 || e.status === 400;
                  this.avisoDetalle.set(falta ? NO_EXISTE : fallaDe(e).texto);
                  return of(null);
                }),
              ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((d) => this.detalle.set(d));
    effect(() => {
      const id = this.elegido();
      this.avisoDetalle.set(null);
      this.detalles.next(id);
      if (id && !this.doble()) window.scrollTo(0, 0);
    });
    this.recargar();
    this.recargarCompras();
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

  filtrar(estado: string): void {
    this.estado.set(estado as EstadoProveedor);
    this.irA(1);
  }

  elegir(id: string | null): void {
    void this.router.navigate([], { relativeTo: this.ruta, queryParams: { ver: id } });
  }

  /** Después de un alta: queda elegido y a la vista, sin filtros que lo tapen. */
  creado(id: string): void {
    this.buscar.set('');
    this.estado.set('ACTIVOS');
    this.elegir(id);
    this.irA(1);
  }

  /** Después de un cambio: sigue elegido aunque el filtro ya no lo incluya. */
  cambiado(id: string): void {
    this.elegir(id);
    this.detalles.next(id);
    this.recargar();
    this.recargarCompras();
  }

  eliminado(): void {
    this.detalle.set(null);
    this.elegir(null);
    this.recargar();
  }

  activar(p: DetalleProveedor): void {
    this.avisoDetalle.set(null);
    this.servicio.cambiarEstado(p.id, true).subscribe({
      next: () => this.cambiado(p.id),
      error: (e: HttpErrorResponse) => this.avisoDetalle.set(fallaDe(e).texto),
    });
  }

  /** Si las compras fallan, la lista sirve igual. */
  private recargarCompras(): void {
    this.servicio
      .compras()
      .pipe(catchError(() => EMPTY))
      .subscribe((c) => this.compras.set(c));
  }

  private mostrar(p: PaginaProveedores): void {
    this.error.set(false);
    // Se fue el último de la página: se muestra la anterior.
    if (!p.proveedores.length && p.encontrados) {
      this.irA(Math.ceil(p.encontrados / POR_PAGINA));
      return;
    }
    this.datos.set(p);
  }

  private medirAncho(): void {
    if (typeof matchMedia === 'undefined') return;
    const consulta = matchMedia(ANCHO_DOBLE);
    const medir = () => this.doble.set(consulta.matches);
    medir();
    consulta.addEventListener('change', medir);
    inject(DestroyRef).onDestroy(() => consulta.removeEventListener('change', medir));
  }
}
