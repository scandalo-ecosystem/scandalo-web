import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, switchMap, throwError } from 'rxjs';
import { RespuestaError } from '../cuenta/servicio-cuenta';
import { Salir } from '../facturas/salir';
import { fallaDe } from '../insumos/errores';
import { escribirNumero, leerNumero } from '../insumos/numeros';
import { plano } from '../insumos/texto';
import { Icono } from '../marco/icono';
import { Cargando } from '../cargando/cargando';
import { ErrorCarga } from '../cargando/error-carga';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { CATEGORIAS } from './servicio-platos';
import { PlatoDelDia, ServicioVentas, TrasLasVentas, VentasDelDia } from './servicio-ventas';

export const TOTAL_INVALIDO = 'Escribí un número entero, de 0 a 99.999.';
const MAXIMO = 99999;
const lista = new Intl.ListFormat('es', { type: 'conjunction' });

/** Cuántas unidades se vendieron de cada plato en un día (CU-19, IN-5). El stock lo descuenta el backend. */
@Component({
  selector: 'app-ventas',
  imports: [Cargando, DatePipe, ErrorCarga, Icono, RouterLink, Salir],
  templateUrl: './ventas.html',
  styleUrl: './ventas.scss',
  host: { '(window:beforeunload)': 'alCerrar($event)' },
})
export class VentasPage {
  private readonly servicio = inject(ServicioVentas);
  private readonly negocios = inject(ServicioNegocios);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly negocio = this.negocios.activo()?.id;
  private readonly consultas = new Subject<string | null>();
  private pedida: string | null;
  private responder: ((sale: boolean) => void) | null = null;

  readonly invalido = TOTAL_INVALIDO;
  readonly basico = this.negocios.activo()?.plan === 'BASICO';
  readonly dia = signal<VentasDelDia | null>(null);
  readonly error = signal(false);
  readonly buscar = signal('');
  /** Lo escrito en los casilleros que se tocaron, por plato. */
  readonly escritos = signal<Record<string, string>>({});
  readonly invalidos = signal<string[]>([]);
  readonly guardando = signal(false);
  readonly aviso = signal<string | null>(null);
  readonly hecho = signal<TrasLasVentas | null>(null);
  readonly saliendo = signal(false);

  readonly grupos = computed(() => {
    const texto = plano(this.buscar().trim());
    const visibles = (this.dia()?.platos ?? []).filter((p) => plano(p.nombre).includes(texto));
    return CATEGORIAS.map((c) => ({
      ...c,
      platos: visibles.filter((p) => p.categoria === c.valor),
    })).filter((c) => c.platos.length);
  });
  /** Platos con un total distinto del anotado. */
  readonly cambios = computed(() => (this.dia()?.platos ?? []).filter((p) => this.cambio(p)));

  constructor() {
    this.pedida = inject(ActivatedRoute).snapshot.queryParamMap.get('fecha');
    this.consultas
      .pipe(
        switchMap((fecha) =>
          this.servicio.ver(fecha).pipe(
            catchError((e: HttpErrorResponse) => {
              // Un enlace con un día que no sirve muestra el de hoy.
              if (e.status === 400 && fecha) {
                this.pedida = null;
                return this.servicio.ver(null);
              }
              return throwError(() => e);
            }),
            catchError(() => {
              this.error.set(true);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((d) => {
        this.error.set(false);
        this.escritos.set({});
        this.invalidos.set([]);
        this.dia.set(d);
      });
    this.cargar();
  }

  cargar(): void {
    this.consultas.next(this.pedida);
  }

  /** Vacío si no se vendió. */
  valor(p: PlatoDelDia): string {
    return this.escritos()[p.id] ?? (p.total ? escribirNumero(p.total) : '');
  }

  cambio(p: PlatoDelDia): boolean {
    const texto = this.escritos()[p.id];
    return texto !== undefined && this.leer(texto) !== p.total;
  }

  escribir(p: PlatoDelDia, texto: string): void {
    this.escritos.update((e) => ({ ...e, [p.id]: texto }));
    this.invalidos.update((l) => l.filter((id) => id !== p.id));
    this.aviso.set(null);
    this.hecho.set(null);
  }

  async elegirDia(caja: HTMLInputElement): Promise<void> {
    const d = this.dia()!;
    const fecha = caja.value;
    if (!fecha || fecha === d.fecha || fecha > d.hoy || !(await this.puedeSalir())) {
      caja.value = d.fecha;
      return;
    }
    this.aviso.set(null);
    this.hecho.set(null);
    this.pedida = fecha;
    this.cargar();
  }

  guardar(): void {
    const cambios = this.cambios();
    if (this.guardando() || !cambios.length) return;
    this.aviso.set(null);
    this.hecho.set(null);
    const platos = cambios.map((p) => ({
      platoId: p.id,
      total: this.leer(this.escritos()[p.id]),
      visto: p.total,
    }));
    if (this.marcar(platos.filter((p) => p.total === null).map((p) => p.platoId))) return;
    this.guardando.set(true);
    const fecha = this.dia()!.fecha;
    this.servicio
      .guardar(fecha, platos as { platoId: string; total: number; visto: number }[])
      .subscribe({
        next: (r) => {
          this.guardando.set(false);
          this.hecho.set(r);
          // Lo guardado ya es lo anotado, aunque falle la consulta que sigue.
          const totales = new Map(platos.map((p) => [p.platoId, p.total!]));
          this.actualizar(totales);
          this.escritos.set({});
          this.pedida = fecha;
          this.cargar();
        },
        error: (e: HttpErrorResponse) => {
          this.guardando.set(false);
          const detalles = (e.error as RespuestaError | null)?.detalles ?? [];
          const ids = detalles.filter((d) => platos.some((p) => p.platoId === d));
          if (e.status === 400 && this.marcar(ids)) return;
          if (e.status === 409) {
            this.actualizar(
              new Map(ids.map((id) => [id, Number(detalles[detalles.indexOf(id) + 1])])),
            );
          }
          this.aviso.set(fallaDe(e).texto);
        },
      });
  }

  nombres(insumos: string[]): string {
    return lista.format(insumos);
  }

  puedeSalir(): boolean | Promise<boolean> {
    // Si cambió de negocio, estas ventas ya no se pueden guardar.
    if (!this.cambios().length || this.negocios.activo()?.id !== this.negocio) return true;
    this.saliendo.set(true);
    return new Promise((r) => (this.responder = r));
  }

  contestar(sale: boolean): void {
    this.saliendo.set(false);
    this.responder?.(sale);
    this.responder = null;
  }

  alCerrar(e: BeforeUnloadEvent): void {
    if (this.cambios().length) e.preventDefault();
  }

  private actualizar(totales: Map<string, number>): void {
    this.dia.update((d) => ({
      ...d!,
      platos: d!.platos.map((p) => ({ ...p, total: totales.get(p.id) ?? p.total })),
    }));
  }

  /** Marca los casilleros mal escritos y lleva al primero. */
  private marcar(ids: string[]): boolean {
    this.invalidos.set(ids);
    if (!ids.length) return false;
    // Que el casillero con error quede a la vista.
    this.buscar.set('');
    setTimeout(() =>
      this.el.nativeElement.querySelector<HTMLElement>('[aria-invalid=true]')?.focus(),
    );
    return true;
  }

  /** Vacío es 0; null si no es un entero que entre. */
  private leer(texto: string): number | null {
    if (!texto.trim()) return 0;
    const n = Number(leerNumero(texto) ?? NaN);
    return Number.isInteger(n) && n <= MAXIMO ? n : null;
  }
}
