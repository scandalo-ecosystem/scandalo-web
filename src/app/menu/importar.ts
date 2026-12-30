import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, switchMap } from 'rxjs';
import { Carga } from '../facturas/carga';
import { Salir } from '../facturas/salir';
import { fallaDe } from '../insumos/errores';
import { escribirNumero, leerNumero } from '../insumos/numeros';
import { Icono } from '../marco/icono';
import { Cargando } from '../cargando/cargando';
import { ErrorCarga } from '../cargando/error-carga';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { DescartarCarta } from './descartar-carta';
import { CartaEnCurso, PlatoLeido, ServicioCartas } from './servicio-cartas';
import { CATEGORIAS } from './servicio-platos';

const MAXIMO = 200;
const FALTA_NOMBRE = 'Escribí el nombre del plato.';
const PRECIO_INVALIDO = 'El precio tiene que ser mayor que cero.';

type Campo = 'nombre' | 'precio';

interface Renglon {
  n: number;
  nombre: string;
  categoria: string;
  precio: string;
  dudoso: boolean;
  /** Nombre leído que ya estaba en la carta del negocio; si se corrige, pasa a ser un plato nuevo. */
  existente: string | null;
  error: { campo: Campo; texto: string } | null;
}

/** Importar la carta: subir, esperar la lectura y revisar (CU-24, PC-6). */
@Component({
  selector: 'app-importar',
  imports: [Carga, Cargando, DescartarCarta, ErrorCarga, Icono, RouterLink, Salir],
  templateUrl: './importar.html',
  styleUrl: './importar.scss',
  host: { '(window:beforeunload)': 'alCerrar($event)' },
})
export class ImportarPage {
  private readonly servicio = inject(ServicioCartas);
  private readonly negocios = inject(ServicioNegocios);
  private readonly router = inject(Router);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly negocio = this.negocios.activo()?.id;
  private readonly consultas = new Subject<void>();
  private proximo = 0;
  private responder: ((sale: boolean) => void) | null = null;

  readonly categorias = CATEGORIAS;
  readonly maximo = MAXIMO;
  /** undefined mientras se busca; null si no hay ninguna. */
  readonly carta = signal<CartaEnCurso | null | undefined>(undefined);
  readonly renglones = signal<Renglon[]>([]);
  readonly sinConexion = signal(false);
  readonly falla = signal<string | null>(null);
  readonly creando = signal(false);
  readonly sucio = signal(false);
  readonly ventana = signal<'salir' | 'descartar' | null>(null);

  readonly nuevos = computed(() => this.renglones().filter((r) => !this.yaEsta(r)));
  readonly yaEstan = computed(() => this.renglones().length - this.nuevos().length);
  readonly dudosos = computed(() => this.nuevos().filter((r) => r.dudoso).length);

  constructor() {
    this.consultas
      .pipe(
        switchMap(() =>
          this.servicio.seguir().pipe(
            catchError(() => {
              this.sinConexion.set(true);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((c) => this.mostrar(c));
    this.recargar();
  }

  recargar(): void {
    this.sinConexion.set(false);
    this.consultas.next();
  }

  subida(): void {
    this.falla.set(null);
    this.recargar();
  }

  yaEsta(r: Renglon): boolean {
    return r.existente !== null && r.nombre.trim() === r.existente;
  }

  cambiar(r: Renglon, cambio: Partial<Renglon>): void {
    this.tocar();
    this.renglones.update((l) =>
      l.map((x) => (x.n === r.n ? { ...x, ...cambio, dudoso: false, error: null } : x)),
    );
  }

  quitar(r: Renglon): void {
    this.tocar();
    this.renglones.update((l) => l.filter((x) => x.n !== r.n));
  }

  agregar(): void {
    this.tocar();
    const r = this.renglon({ nombre: '', categoria: 'OTROS', precio: null, dudoso: false });
    this.renglones.update((l) => [...l, r]);
    this.enfocar(r.n, 'nombre');
  }

  crear(): void {
    const carta = this.carta();
    if (this.creando() || !carta) return;
    this.falla.set(null);
    const nuevos = this.nuevos();
    const errores = new Map<number, Renglon['error']>();
    for (const r of nuevos) {
      if (!r.nombre.trim()) errores.set(r.n, { campo: 'nombre', texto: FALTA_NOMBRE });
      else if (r.precio.trim() && !Number(leerNumero(r.precio)))
        errores.set(r.n, { campo: 'precio', texto: PRECIO_INVALIDO });
    }
    if (this.marcar(errores)) return;
    this.creando.set(true);
    const platos = nuevos.map((r) => ({
      nombre: r.nombre.trim(),
      categoria: r.categoria,
      precio: leerNumero(r.precio),
    }));
    this.servicio.confirmar(carta.id, platos).subscribe({
      next: ({ creados }) => {
        this.sucio.set(false);
        const cuantos = creados === 1 ? 'Creamos 1 plato' : `Creamos ${creados} platos`;
        void this.router.navigate(['/menu'], {
          state: {
            aviso: `${cuantos}. Cargá la receta de cada uno para ver su costo y su margen.`,
          },
        });
      },
      error: (e: HttpErrorResponse) => this.fallar(e, nuevos),
    });
  }

  descartada(): void {
    this.sucio.set(false);
    void this.router.navigate(['/menu']);
  }

  /** Para la guarda de la ruta: pregunta si hay cambios sin confirmar. */
  puedeSalir(): boolean | Promise<boolean> {
    // Si cambió de negocio, esta carta ya no se puede confirmar.
    if (!this.sucio() || this.negocios.activo()?.id !== this.negocio) return true;
    this.ventana.set('salir');
    return new Promise((r) => (this.responder = r));
  }

  contestar(sale: boolean): void {
    this.ventana.set(null);
    this.responder?.(sale);
    this.responder = null;
  }

  alCerrar(e: BeforeUnloadEvent): void {
    if (this.sucio()) e.preventDefault();
  }

  private mostrar(c: CartaEnCurso | null): void {
    this.carta.set(c);
    this.sucio.set(false);
    this.renglones.set((c?.platos ?? []).map((p) => this.renglon(p)));
  }

  private renglon(p: Omit<PlatoLeido, 'existente'> & { existente?: boolean }): Renglon {
    return {
      n: this.proximo++,
      nombre: p.nombre,
      categoria: p.categoria,
      precio: escribirNumero(p.precio),
      dudoso: p.dudoso,
      existente: p.existente ? p.nombre : null,
      error: null,
    };
  }

  private tocar(): void {
    this.sucio.set(true);
    this.falla.set(null);
  }

  private fallar(e: HttpErrorResponse, enviados: Renglon[]): void {
    this.creando.set(false);
    const { texto } = fallaDe(e);
    this.falla.set(texto);
    if (e.status === 404) {
      // Se confirmó o descartó en otra pestaña.
      this.recargar();
      return;
    }
    const detalles = (e.error as { detalles?: string[] } | null)?.detalles ?? [];
    const errores = new Map<number, Renglon['error']>();
    for (const d of detalles) {
      const [, i, campo] = /^platos\[(\d+)\]\.(nombre|precio)$/.exec(d) ?? [];
      const r = enviados[Number(i)];
      if (campo && r) errores.set(r.n, { campo: campo as Campo, texto });
    }
    this.marcar(errores);
  }

  /** Marca los renglones por corregir y lleva al primero. */
  private marcar(errores: Map<number, Renglon['error']>): boolean {
    this.renglones.update((l) => l.map((r) => ({ ...r, error: errores.get(r.n) ?? null })));
    const [primero] = errores;
    if (!primero) return false;
    this.falla.set(
      errores.size === 1
        ? 'Hay 1 plato para corregir. No creamos ninguno todavía.'
        : `Hay ${errores.size} platos para corregir. No creamos ninguno todavía.`,
    );
    this.enfocar(primero[0], primero[1]!.campo);
    return true;
  }

  private enfocar(n: number, campo: Campo): void {
    setTimeout(() => this.el.nativeElement.querySelector<HTMLElement>(`#${campo}-${n}`)?.focus());
  }
}
