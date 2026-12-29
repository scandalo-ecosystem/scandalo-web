import { DatePipe, Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  EMPTY,
  Observable,
  Subject,
  catchError,
  debounceTime,
  map,
  of,
  switchMap,
  tap,
} from 'rxjs';
import { RespuestaError } from '../cuenta/servicio-cuenta';
import { Salir } from '../facturas/salir';
import { OpcionProveedor, ServicioComprobantes } from '../facturas/servicio-comprobantes';
import { CANTIDAD_INVALIDA, fallaDe } from '../insumos/errores';
import { cantidadConUnidad, escribirNumero, leerNumero, precioEnMoneda } from '../insumos/numeros';
import { Insumo, NOMBRE_UNIDAD } from '../insumos/servicio-insumos';
import { BuscarInsumo } from '../menu/buscar-insumo';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { Cargando } from '../cargando/cargando';
import { PlanAvanzado } from '../plan/plan-avanzado';
import { EliminarPedido } from './eliminar-pedido';
import { FormularioProveedor } from './formulario-proveedor';
import {
  Calculo,
  CanalEnvio,
  Contacto,
  DatosPedido,
  DetallePedido,
  ESTADOS,
  FormaPago,
  InsumoDelPedido,
  PAGOS,
  ServicioPedidos,
  textoDiferencia,
} from './servicio-pedidos';
import { DetalleProveedor, ServicioProveedores } from './servicio-proveedores';
import { UltimosPedidos } from './ultimos-pedidos';

export const NO_EXISTE = 'No encontramos este pedido.';
export const SIN_INSUMOS = 'Elegí al menos un insumo.';
export const FALTA_PROVEEDOR = 'Elegí el proveedor.';

interface Fila extends InsumoDelPedido {
  /** Lo escrito en «A pedir». */
  texto: string;
}

type Ventana = 'agregar' | 'eliminar' | 'salir' | DetalleProveedor;

/** Nuevo pedido, borrador y pedido enviado o recibido (Figma 12, Manual 9.2, CU-14 a CU-16). Los cálculos los hace el backend. */
@Component({
  selector: 'app-pedido',
  imports: [
    BuscarInsumo,
    Cargando,
    DatePipe,
    EliminarPedido,
    FormularioProveedor,
    PlanAvanzado,
    RouterLink,
    Salir,
    UltimosPedidos,
  ],
  templateUrl: './pedido.html',
  styleUrl: './pedido.scss',
  host: { '(window:beforeunload)': 'alCerrar($event)' },
})
export class PedidoPage {
  private readonly servicio = inject(ServicioPedidos);
  private readonly proveedores = inject(ServicioProveedores);
  private readonly negocios = inject(ServicioNegocios);
  private readonly router = inject(Router);
  private readonly direccion = inject(Location);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly negocio = this.negocios.activo()?.id;
  private readonly insumo: string | null;
  private readonly cargas = new Subject<Observable<unknown>>();
  private readonly calculos = new Subject<void>();
  private responder: ((sale: boolean) => void) | null = null;

  readonly pagos = PAGOS;
  readonly estados = ESTADOS;
  readonly unidades = NOMBRE_UNIDAD;
  readonly cantidadInvalida = CANTIDAD_INVALIDA;
  readonly hoy = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
  }).format(new Date());
  readonly avanzado = this.negocios.activo()?.plan === 'AVANZADO';
  readonly moneda = this.negocios.activo()?.moneda ?? 'ARS';

  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly opciones = signal<OpcionProveedor[]>([]);
  /** null si todavía no se guardó. */
  readonly pedido = signal<DetallePedido | null>(null);
  readonly id = signal<string | null>(null);
  readonly proveedor = signal<Contacto | null>(null);
  readonly sinRecibir = signal<string | null>(null);
  readonly filas = signal<Fila[]>([]);
  readonly entrega = signal('');
  readonly pago = signal<FormaPago | ''>('');
  readonly observaciones = signal('');
  readonly calculo = signal<Calculo | null>(null);
  readonly invalidas = signal<string[]>([]);
  readonly errorEntrega = signal<string | null>(null);
  readonly cambiado = signal(false);
  readonly ocupado = signal<'guardar' | CanalEnvio | 'otro' | null>(null);
  readonly aviso = signal<string | null>(null);
  /** Al llegar desde la confirmación de un comprobante, lo que se hizo. */
  readonly hecho = signal<string | null>(
    (this.direccion.getState() as { aviso?: string } | null)?.aviso ?? null,
  );
  readonly ventana = signal<Ventana | null>(null);

  readonly recibido = computed(() => this.pedido()?.estado === 'COMPLETADO');
  readonly diferencia = textoDiferencia;
  readonly editable = computed(
    () => this.avanzado && (this.pedido()?.estado ?? 'BORRADOR') === 'BORRADOR',
  );
  readonly elegidas = computed(() => this.filas().filter((f) => f.elegido));
  readonly mensaje = computed(() =>
    this.editable() ? this.calculo()?.mensaje : this.pedido()?.mensaje,
  );
  readonly total = computed(() =>
    this.editable() ? (this.calculo()?.total ?? null) : (this.pedido()?.total ?? null),
  );
  readonly sinPrecio = computed(() => this.elegidas().filter((f) => f.precio === null).length);

  constructor() {
    const ruta = inject(ActivatedRoute);
    this.insumo = ruta.snapshot.queryParamMap.get('insumo');
    this.cargas
      .pipe(
        switchMap((c) =>
          c.pipe(
            catchError((e: HttpErrorResponse) => {
              this.terminar();
              const falta = e.status === 404 || e.status === 400;
              this.error.set(falta ? NO_EXISTE : fallaDe(e).texto);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.terminar());
    this.calculos
      .pipe(
        debounceTime(300),
        switchMap(() => {
          const datos = this.datos();
          return datos && !this.entregaVieja()
            ? this.servicio.calcular(datos).pipe(
                catchError((e: HttpErrorResponse) => {
                  this.mostrarError(e);
                  return EMPTY;
                }),
              )
            : EMPTY;
        }),
        takeUntilDestroyed(),
      )
      .subscribe((c) => this.calculo.set(c));
    if (this.avanzado) {
      inject(ServicioComprobantes)
        .proveedores()
        .pipe(
          catchError(() => EMPTY),
          takeUntilDestroyed(),
        )
        .subscribe((l) => this.opciones.set(l));
    }
    ruta.paramMap.pipe(takeUntilDestroyed()).subscribe((p) => {
      const id = p.get('id');
      if (id) this.abrir(id);
      else {
        window.scrollTo(0, 0);
        this.sugerir(ruta.snapshot.queryParamMap.get('proveedor'));
      }
    });
  }

  reintentar(): void {
    const id = this.id();
    if (id) this.abrir(id);
    else this.sugerir(this.proveedor()?.id ?? null);
  }

  elegirProveedor(id: string): void {
    this.sugerir(id);
  }

  tildar(f: Fila): void {
    this.cambiar(f.id, { elegido: !f.elegido });
  }

  escribir(f: Fila, texto: string): void {
    this.cambiar(f.id, { texto, elegido: true });
  }

  agregar(i: Insumo): void {
    if (!this.filas().some((f) => f.id === i.id)) {
      this.filas.update((l) => [
        ...l,
        {
          id: i.id,
          nombre: i.nombre,
          unidad: i.unidad,
          stock: i.stock?.cantidad ?? null,
          minimo: i.stockMinimo ?? null,
          elegido: true,
          cantidad: null,
          precio: i.precio ?? null,
          subtotal: null,
          recibida: null,
          diferencia: null,
          texto: '',
        },
      ]);
    }
    this.cambiar(i.id, { elegido: true });
    setTimeout(() => this.el.nativeElement.querySelector<HTMLElement>(`#pedir-${i.id}`)?.focus());
  }

  editar(cambio: () => void): void {
    cambio();
    this.tocar();
  }

  guardarBorrador(): void {
    const datos = this.validar();
    if (!datos) return;
    this.ocupado.set('guardar');
    this.guardar(datos).subscribe({
      next: () => {
        this.ocupado.set(null);
        this.hecho.set('Borrador guardado.');
        this.refrescar();
      },
      error: (e: HttpErrorResponse) => this.fallo(e),
    });
  }

  enviar(canal: CanalEnvio): void {
    const datos = this.validar();
    const mensaje = this.calculo()?.mensaje;
    if (!datos || !mensaje) return;
    const p = this.proveedor()!;
    if (!(canal === 'WHATSAPP' ? p.telefono : p.email)) {
      this.completarContacto();
      return;
    }
    // Se abre antes de guardar: después, el navegador la bloquearía.
    const pestana = canal === 'WHATSAPP' ? window.open('', '_blank') : null;
    if (pestana) pestana.opener = null;
    this.ocupado.set(canal);
    this.guardar(datos)
      .pipe(switchMap((id) => this.servicio.enviar(id, canal, mensaje)))
      .subscribe({
        next: ({ enlace }) => {
          if (pestana && enlace) pestana.location.href = enlace;
          this.hecho.set(
            canal === 'EMAIL'
              ? `Pedido enviado a ${p.email}.`
              : pestana
                ? 'Se abrió WhatsApp con el mensaje listo: falta que lo mandes desde ahí.'
                : 'El navegador no dejó abrir WhatsApp. Abrilo con el botón y mandá el mensaje.',
          );
          this.abrir(this.id()!);
        },
        error: (e: HttpErrorResponse) => {
          pestana?.close();
          this.fallo(e);
        },
      });
  }

  reabrir(): void {
    this.operar(this.servicio.reabrir(this.id()!), () => {
      this.hecho.set('El pedido volvió a borrador.');
      this.abrir(this.id()!);
    });
  }

  eliminar(si: boolean): void {
    this.ventana.set(null);
    if (!si) return;
    this.operar(this.servicio.eliminar(this.id()!), () => {
      this.cambiado.set(false);
      void this.router.navigate(['/proveedores'], {
        queryParams: { ver: this.proveedor()!.id },
      });
    });
  }

  /** Después de completar el teléfono o el correo; lo cargado en el pedido no se toca. */
  contactoCompleto(): void {
    this.proveedores.ver(this.proveedor()!.id).subscribe({
      next: (d) => {
        this.proveedor.set(d);
        this.calculos.next();
      },
      error: (e: HttpErrorResponse) => this.aviso.set(fallaDe(e).texto),
    });
  }

  puedeSalir(): boolean | Promise<boolean> {
    // Si cambió de negocio, este pedido ya no se puede guardar.
    if (!this.cambiado() || this.negocios.activo()?.id !== this.negocio) return true;
    this.ventana.set('salir');
    return new Promise((r) => (this.responder = r));
  }

  contestar(sale: boolean): void {
    this.ventana.set(null);
    this.responder?.(sale);
    this.responder = null;
  }

  alCerrar(e: BeforeUnloadEvent): void {
    if (this.cambiado()) e.preventDefault();
  }

  importe(valor: number): string {
    return precioEnMoneda(valor, this.moneda);
  }

  cantidad(valor: number | null, f: Pick<InsumoDelPedido, 'unidad'>): string {
    return valor === null ? '—' : cantidadConUnidad(valor, f.unidad);
  }

  subtotal(f: Fila): string {
    const valor = this.editable() ? this.calculo()?.subtotales[f.id] : f.subtotal;
    return f.elegido && f.precio !== null && valor != null ? this.importe(valor) : '—';
  }

  ventanaContacto(): DetalleProveedor | null {
    const v = this.ventana();
    return typeof v === 'object' ? v : null;
  }

  pagoElegido(): string | undefined {
    return PAGOS.find((p) => p.valor === this.pago())?.texto;
  }

  private abrir(id: string): void {
    window.scrollTo(0, 0);
    this.empezar();
    this.id.set(id);
    this.cargas.next(
      this.servicio.ver(id).pipe(
        tap((p) => {
          this.pedido.set(p);
          this.proveedor.set(p.proveedor);
          this.sinRecibir.set(null);
          this.entrega.set(p.entrega ?? '');
          this.pago.set(p.pago ?? '');
          this.observaciones.set(p.observaciones ?? '');
          this.mostrar(p.insumos);
        }),
      ),
    );
  }

  private sugerir(proveedorId: string | null): void {
    if (!this.avanzado) {
      this.cargando.set(false);
      return;
    }
    this.empezar();
    // Sin proveedor ni insumo no hay qué sugerir: se empieza por elegirlo.
    this.cargas.next(
      !proveedorId && !this.insumo
        ? of(null)
        : this.servicio.sugerir(proveedorId, this.insumo).pipe(
            tap((s) => {
              this.proveedor.set(s.proveedor);
              this.sinRecibir.set(s.sinRecibir);
              this.mostrar(s.insumos);
            }),
          ),
    );
  }

  private terminar(): void {
    this.cargando.set(false);
    this.ocupado.set(null);
  }

  private empezar(): void {
    this.cargando.set(!this.proveedor());
    this.error.set(null);
    this.aviso.set(null);
  }

  private mostrar(insumos: InsumoDelPedido[]): void {
    this.filas.set(insumos.map((i) => ({ ...i, texto: escribirNumero(i.cantidad, 3) })));
    this.invalidas.set([]);
    this.errorEntrega.set(null);
    this.cambiado.set(false);
    this.calculo.set(null);
    if (this.editable()) this.calculos.next();
  }

  private cambiar(id: string, cambio: Partial<Fila>): void {
    this.filas.update((l) => l.map((f) => (f.id === id ? { ...f, ...cambio } : f)));
    this.invalidas.update((l) => l.filter((i) => i !== id));
    this.tocar();
  }

  private tocar(): void {
    this.cambiado.set(true);
    this.calculo.set(null);
    this.aviso.set(null);
    this.hecho.set(null);
    this.errorEntrega.set(null);
    this.calculos.next();
  }

  /** null si falta algo o hay una cantidad mal escrita. */
  private datos(): DatosPedido | null {
    const proveedor = this.proveedor();
    const items = this.elegidas().map((f) => ({
      ingredienteId: f.id,
      cantidad: Number(leerNumero(f.texto) ?? NaN),
    }));
    if (!proveedor || !items.length || items.some((i) => !(i.cantidad > 0))) return null;
    return {
      proveedorId: proveedor.id,
      entrega: this.entrega() || null,
      pago: this.pago() || null,
      observaciones: this.observaciones(),
      items,
    };
  }

  private entregaVieja(): boolean {
    return !!this.entrega() && this.entrega() < this.hoy;
  }

  private validar(): DatosPedido | null {
    if (this.ocupado()) return null;
    this.aviso.set(null);
    this.hecho.set(null);
    if (!this.proveedor()) {
      this.aviso.set(FALTA_PROVEEDOR);
      return null;
    }
    if (!this.elegidas().length) {
      this.aviso.set(SIN_INSUMOS);
      return null;
    }
    const malas = this.elegidas().filter((f) => !(Number(leerNumero(f.texto) ?? NaN) > 0));
    if (malas.length) {
      this.marcar(malas.map((f) => f.id));
      return null;
    }
    if (this.entregaVieja()) {
      this.errorEntrega.set('Elegí una fecha de entrega desde hoy.');
      return null;
    }
    return this.datos();
  }

  private marcar(ids: string[]): void {
    this.invalidas.set(ids);
    setTimeout(() =>
      this.el.nativeElement.querySelector<HTMLElement>('[aria-invalid=true]')?.focus(),
    );
  }

  /** Devuelve el id; uno nuevo pasa a tener su dirección, para poder recargar la página. */
  private guardar(datos: DatosPedido): Observable<string> {
    const id = this.id();
    return (
      id
        ? this.servicio.modificar(id, datos).pipe(map(() => id))
        : this.servicio.crear(datos).pipe(map((r) => r.id))
    ).pipe(
      tap((guardado) => {
        this.cambiado.set(false);
        if (id) return;
        this.id.set(guardado);
        this.direccion.replaceState(`/proveedores/pedidos/${guardado}`);
      }),
    );
  }

  /** Que los últimos pedidos muestren el borrador recién guardado. */
  private refrescar(): void {
    this.proveedor.update((p) => ({ ...p! }));
  }

  private operar(cambio: Observable<void>, listo: () => void): void {
    if (this.ocupado()) return;
    this.ocupado.set('otro');
    this.hecho.set(null);
    this.aviso.set(null);
    cambio.subscribe({
      next: () => {
        this.ocupado.set(null);
        listo();
      },
      error: (e: HttpErrorResponse) => this.fallo(e),
    });
  }

  private fallo(e: HttpErrorResponse): void {
    this.ocupado.set(null);
    this.mostrarError(e);
    const detalles = (e.error as RespuestaError | null)?.detalles ?? [];
    if (detalles.includes('telefono') || detalles.includes('email')) this.completarContacto();
    // El nombre de un insumo o del negocio cambió: se vuelve a armar.
    if (detalles.includes('mensaje')) {
      this.calculo.set(null);
      this.calculos.next();
    }
    if (this.id()) this.refrescar();
  }

  private mostrarError(e: HttpErrorResponse): void {
    const falla = fallaDe(e, ['entrega']);
    const detalles = (e.error as RespuestaError | null)?.detalles ?? [];
    const malas = this.elegidas().filter((f) => detalles.includes(f.id));
    if (falla.campo) this.errorEntrega.set(falla.texto);
    else this.aviso.set(falla.texto);
    if (malas.length) this.invalidas.set(malas.map((f) => f.id));
  }

  private completarContacto(): void {
    this.proveedores.ver(this.proveedor()!.id).subscribe({
      next: (d) => this.ventana.set(d),
      error: (e: HttpErrorResponse) => this.aviso.set(fallaDe(e).texto),
    });
  }
}
