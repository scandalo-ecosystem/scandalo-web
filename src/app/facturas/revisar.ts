import { DatePipe, Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { RespuestaError } from '../cuenta/servicio-cuenta';
import { Falla, fallaDe } from '../insumos/errores';
import { FormularioInsumo } from '../insumos/formulario-insumo';
import { escribirNumero, leerNumero, precioEnMoneda } from '../insumos/numeros';
import { NOMBRE_UNIDAD, Unidad } from '../insumos/servicio-insumos';
import { textoVariacion } from '../insumos/variacion';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { Cargando } from '../cargando/cargando';
import { FormularioProveedor } from '../proveedores/formulario-proveedor';
import { PedidoPendiente, ServicioPedidos } from '../proveedores/servicio-pedidos';
import { ServicioProveedores } from '../proveedores/servicio-proveedores';
import {
  Compra,
  compatibles,
  diferenciaTotal,
  importe,
  noCierra,
  positivo,
  preciosNuevos,
} from './cuentas';
import { Descartar } from './descartar';
import { Original } from './original';
import { AvisoPlatos } from './platos-afectados';
import { Salir } from './salir';
import {
  DatosRevision,
  InsumoVinculable,
  ItemRevision,
  OpcionProveedor,
  Revision,
  ServicioComprobantes,
  TipoComprobante,
} from './servicio-comprobantes';
import { YaEntro } from './ya-entro';

export const NO_EXISTE = 'No encontramos este comprobante.';
export const FALTA_PROVEEDOR = 'Elegí el proveedor.';
export const FALTA_NUMERO = 'Escribí el número del comprobante.';
export const FECHA_INVALIDA = 'Revisá la fecha: no puede faltar ni ser futura.';
export const FALTA_TOTAL = 'Escribí el total de la factura.';
export const SIN_ITEMS = 'Tiene que quedar al menos un ítem en el comprobante.';
export const ITEMS_INCOMPLETOS =
  'Hay ítems para completar: están marcados en la lista. Si uno no es un insumo, dejalo afuera.';
export const NUMERO_MAL_ESCRITO = 'Hay un número mal escrito. Usá la coma para los decimales.';
export const FALTAN_ITEMS = 'Agregá al menos un ítem.';
export const A_MANO_INCOMPLETOS = 'Hay ítems para completar: están marcados en la lista.';
const UNIDAD_MAL = 'Corregí la cantidad y la unidad: ';

/** A partir de este cambio, el precio nuevo se resalta. */
const CAMBIO_GRANDE = 50;

/** Renglón en pantalla: los casilleros guardan lo que se escribe. */
interface Item {
  clave: number;
  descripcion: string;
  agregado: boolean;
  cantidad: string;
  unidad: Unidad | '';
  precio: string;
  /** Con punto decimal. */
  subtotal: string | null;
  dudoso: boolean;
  excluido: boolean;
  ingredienteId: string;
  sugerido: boolean;
}

interface CambioDePrecio extends InsumoVinculable {
  nuevo: number;
  variacion: number | null;
  grande: boolean;
  /** Fecha de una factura posterior ya confirmada. */
  posterior: string | null;
}

/** Hoy en Argentina, como lo escribe un casillero de fecha. */
const hoy = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format();

/** null si está vacío o mal escrito. */
const numero = (t: string) => (t.trim() ? leerNumero(t) : null);
const mal = (t: string) => t.trim() !== '' && leerNumero(t) === null;

/** Renglón agregado en el que no se escribió nada: no cuenta. */
const vacio = (i: Item) =>
  i.agregado && !(i.descripcion || i.ingredienteId || i.cantidad || i.unidad || i.precio);

/** «SAL FINA X 500 G» → «Sal fina». */
export function nombreSugerido(descripcion: string): string {
  const sinEnvase = descripcion
    .replace(/\s*(\bx\s*)?\d+([.,]\d+)?\s*(kgs?|grs?|g|lts?|l|ml|cc|un|u)\b.*$/i, '')
    .trim();
  const nombre = (sinEnvase || descripcion).toLowerCase();
  return nombre.charAt(0).toUpperCase() + nombre.slice(1);
}

/**
 * Revisión y confirmación de un comprobante (Figma 07, Manual 6.3, CU-10, ID-3). También lo carga a mano,
 * sin archivo o con uno que no se pudo leer (Manual 6.4, CU-11, ID-4).
 */
@Component({
  selector: 'app-revisar',
  imports: [
    AvisoPlatos,
    Cargando,
    DatePipe,
    Descartar,
    FormularioInsumo,
    FormularioProveedor,
    Original,
    RouterLink,
    Salir,
    YaEntro,
  ],
  templateUrl: './revisar.html',
  styleUrl: './revisar.scss',
  host: { '(window:beforeunload)': 'alCerrar($event)' },
})
export class RevisarPage {
  private readonly servicio = inject(ServicioComprobantes);
  private readonly proveedoresApi = inject(ServicioProveedores);
  private readonly pedidosApi = inject(ServicioPedidos);
  private readonly negocios = inject(ServicioNegocios);
  private readonly router = inject(Router);
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly negocio = this.negocios.activo()?.id;
  private claves = 0;

  private readonly ruta = inject(ActivatedRoute).snapshot;
  private readonly inyector = inject(Injector);
  private readonly recienCreado =
    (inject(Location).getState() as { creado?: boolean } | null)?.creado ?? false;

  /** null si se está cargando a mano y todavía no se guardó. */
  readonly id = this.ruta.paramMap.get('id');
  readonly hoy = hoy();
  readonly unidades = Object.entries(NOMBRE_UNIDAD) as [Unidad, string][];
  readonly nombreUnidad = NOMBRE_UNIDAD;

  readonly leido = signal<Revision | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly proveedores = signal<OpcionProveedor[]>([]);
  readonly insumos = signal<InsumoVinculable[]>([]);

  readonly tipo = signal<TipoComprobante>('FACTURA');
  readonly proveedorId = signal('');
  readonly numero = signal('');
  readonly fecha = signal('');
  readonly total = signal('');
  readonly items = signal<Item[]>([]);
  readonly dudas = signal<string[]>([]);
  readonly repetido = signal<string | null>(null);
  /** Pedidos a ese proveedor que todavía no llegaron; null si no se pudieron traer. */
  readonly pedidos = signal<PedidoPendiente[] | null>([]);
  /** Lo que eligió el usuario; undefined si no tocó nada. */
  private readonly pedidoElegido = signal<string | null | undefined>(undefined);

  readonly sucio = signal(false);
  readonly trabajando = signal<'guardar' | 'confirmar' | null>(null);
  readonly falla = signal<Falla | null>(null);
  readonly guardado = signal(false);
  readonly ventana = signal<'descartar' | 'proveedor' | 'salir' | 'yaEntro' | null>(null);
  /** La que manda el servidor si la mercadería puede haber entrado con otro comprobante (IN-4). */
  readonly pregunta = signal('');
  /** Renglón para el que se está creando un insumo. */
  readonly nuevoPara = signal<Item | null>(null);
  private responder: ((sale: boolean) => void) | null = null;

  readonly aMano = computed(() => this.leido()?.aMano ?? !this.id);
  readonly factura = computed(() => this.tipo() === 'FACTURA');
  readonly avanzado = computed(() => this.negocios.activo()?.plan === 'AVANZADO');
  readonly palabra = computed(() => (this.factura() ? 'factura' : 'remito'));
  readonly cuit = computed(
    () =>
      this.proveedores().find((p) => p.id === this.proveedorId())?.cuit ??
      this.leido()?.cuitLeido ??
      '',
  );
  /** Si hay un solo pedido y comparte algún insumo, viene elegido (PP-5). */
  readonly pedidoId = computed<string | null | undefined>(() => {
    const [unico, ...otros] = this.pedidos() ?? [];
    const elegido = this.pedidoElegido();
    if (elegido !== undefined) return elegido;
    const comparte = this.items().some(
      (i) => !i.excluido && unico?.insumos.includes(i.ingredienteId),
    );
    return unico && !otros.length && comparte ? unico.id : undefined;
  });
  readonly sinDudas = computed(() => this.items().filter((i) => !i.dudoso).length);
  private readonly porId = computed(() => new Map(this.insumos().map((i) => [i.id, i])));

  readonly cambios = computed<CambioDePrecio[]>(() => {
    if (!this.factura()) return [];
    const compras = this.items()
      .filter((i) => !this.problema(i) && !i.excluido)
      .map((i): Compra => ({
        ingredienteId: i.ingredienteId,
        cantidad: leerNumero(i.cantidad)!,
        unidad: i.unidad as Unidad,
        subtotal: i.subtotal!,
      }));
    const unidades = new Map(this.insumos().map((i) => [i.id, i.unidad]));
    return [...preciosNuevos(compras, unidades)]
      .map(([id, nuevo]) => {
        const insumo = this.porId().get(id)!;
        const variacion = insumo.precio ? (nuevo / insumo.precio - 1) * 100 : null;
        const posterior = insumo.ultimaFactura;
        return {
          ...insumo,
          nuevo,
          variacion,
          grande: Math.abs(variacion ?? 0) >= CAMBIO_GRANDE,
          posterior: posterior && this.fecha() && posterior > this.fecha() ? posterior : null,
        };
      })
      .filter((c) => c.nuevo !== c.precio);
  });

  readonly insumosQueCambian = computed(() => this.cambios().map((c) => c.id));

  readonly diferencia = computed(() =>
    diferenciaTotal(
      this.items().map((i) => i.subtotal),
      this.leido()?.impuestos?.toFixed(2) ?? null,
      numero(this.total()),
    ),
  );

  /** A mano no se piden los impuestos: el total puede traerlos. */
  readonly puedeSerIva = computed(
    () =>
      this.aMano() &&
      this.factura() &&
      Number(numero(this.total())) > (this.diferencia()?.suma ?? Infinity),
  );

  constructor() {
    this.cargarProveedores();
    const pedido = this.id ? this.servicio.revisar(this.id) : this.servicio.nuevo();
    pedido.subscribe({
      next: (r) => this.mostrar(r),
      error: (e: HttpErrorResponse) =>
        this.aviso.set(e.status === 404 || e.status === 400 ? NO_EXISTE : fallaDe(e).texto),
    });
  }

  private cargarProveedores(): void {
    this.servicio.proveedores().subscribe({
      next: (p) => this.proveedores.set(p),
      error: () =>
        this.falla.set({ campo: 'proveedor', texto: 'No pudimos cargar tus proveedores.' }),
    });
  }

  private mostrar(r: Revision): void {
    this.leido.set(r);
    this.insumos.set(r.insumos);
    const pedido = this.id ? null : this.ruta.queryParamMap.get('tipo');
    this.tipo.set(pedido === 'REMITO' ? pedido : r.tipo);
    this.proveedorId.set(r.proveedorId ?? '');
    this.numero.set(r.numero ?? '');
    this.fecha.set(r.fecha ?? '');
    this.total.set(escribirNumero(r.total));
    // Reconocido por el CUIT, el proveedor ya no es una duda.
    this.dudas.set(r.dudas.filter((d) => !(r.proveedorId && (d === 'proveedor' || d === 'cuit'))));
    this.repetido.set(r.repetido);
    this.pedidoElegido.set(r.pedidoId ?? undefined);
    this.cargarPedidos();
    this.items.set(r.items.map((i) => this.renglon(i)));
    if (r.aMano && !r.items.length) this.items.set([this.enBlanco()]);
    if (this.recienCreado) {
      this.guardado.set(true);
      // Sigue donde estaba: el formulario se volvió a abrir con la dirección del borrador.
      afterNextRender(() => this.buscar('#guardar')?.focus(), { injector: this.inyector });
    }
  }

  cargarPedidos(): void {
    const proveedorId = this.proveedorId();
    this.pedidos.set([]);
    if (!proveedorId || !this.avanzado()) {
      this.pedidoElegido.set(undefined);
      return;
    }
    this.pedidosApi.pendientes(proveedorId).subscribe({
      next: (pedidos) => {
        if (this.proveedorId() !== proveedorId) return;
        this.pedidos.set(pedidos);
        // El guardado pudo recibirse con otro comprobante o volver a borrador.
        this.pedidoElegido.update((e) => (e && !pedidos.some((p) => p.id === e) ? undefined : e));
      },
      error: () => {
        if (this.proveedorId() === proveedorId) this.pedidos.set(null);
      },
    });
  }

  elegirPedido(id: string): void {
    this.pedidoElegido.set(id || null);
    this.tocar();
  }

  private renglon(i: ItemRevision): Item {
    const cantidad = escribirNumero(i.cantidad, 3);
    const precio = escribirNumero(i.precio);
    return {
      clave: this.claves++,
      descripcion: i.descripcion,
      agregado: this.aMano(),
      cantidad,
      unidad: i.unidad ?? '',
      precio,
      subtotal: i.subtotal?.toFixed(2) ?? importe(numero(cantidad), numero(precio)),
      dudoso: i.dudoso,
      excluido: i.excluido,
      ingredienteId: i.ingredienteId ?? (i.excluido ? '' : (i.sugerido ?? '')),
      sugerido: !i.ingredienteId && !i.excluido && !!i.sugerido,
    };
  }

  precio(v: number): string {
    return precioEnMoneda(v, this.negocios.activo()?.moneda ?? 'ARS');
  }

  subtotal(i: Item): string {
    return i.subtotal === null ? '—' : this.precio(Number(i.subtotal));
  }

  variacion = textoVariacion;

  error(campo: string): string | null {
    const f = this.falla();
    return f?.campo === campo ? f.texto : null;
  }

  duda(campo: string): boolean {
    return this.dudas().includes(campo);
  }

  mal = mal;
  noCierra = (i: Item) => noCierra(numero(i.cantidad), numero(i.precio), i.subtotal);

  /** Lo que falta para poder confirmar el renglón, o null. */
  problema(i: Item): string | null {
    if (i.excluido) return null;
    const insumo = this.porId().get(i.ingredienteId);
    if (!insumo) return this.aMano() ? 'Elegí el insumo' : 'Sin vincular: revisar';
    if (i.unidad && !compatibles(i.unidad, insumo.unidad)) {
      return `${UNIDAD_MAL}el insumo se mide en ${NOMBRE_UNIDAD[insumo.unidad]}.`;
    }
    if (!i.unidad || !positivo(numero(i.cantidad))) return 'Completá la cantidad y la unidad.';
    if (this.factura() && !positivo(i.subtotal)) return 'Completá el precio.';
    return null;
  }

  /** Un renglón en blanco no se marca hasta que se intenta confirmar. */
  resaltar(i: Item): boolean {
    return !!this.problema(i) && (!vacio(i) || !!this.error('items'));
  }

  /** Cambia un dato del encabezado; ya no es dudoso. */
  cambiar(campo: 'tipo' | 'numero' | 'fecha' | 'total', valor: string): void {
    if (campo === 'tipo') this.tipo.set(valor as TipoComprobante);
    else this[campo].set(valor);
    this.tocar(campo);
    if (campo === 'tipo' || campo === 'numero') this.repetido.set(null);
  }

  elegirProveedor(id: string): void {
    this.proveedorId.set(id);
    this.tocar('proveedor', 'cuit');
    this.repetido.set(null);
    this.pedidoElegido.set(undefined);
    this.cargarPedidos();
    if (id && !this.aMano()) this.sugerir(id);
  }

  /** Completa los renglones sin vincular con lo que se le compró antes a ese proveedor. */
  private sugerir(proveedorId: string): void {
    this.servicio.revisar(this.id!, proveedorId).subscribe({
      next: (r) => {
        if (this.proveedorId() !== proveedorId) return;
        const sugeridos = new Map(r.items.map((i) => [i.descripcion, i.sugerido]));
        this.items.update((items) =>
          items.map((i) => {
            const sugerido = sugeridos.get(i.descripcion);
            return i.ingredienteId || i.excluido || !sugerido || !this.porId().has(sugerido)
              ? i
              : { ...i, ingredienteId: sugerido, sugerido: true };
          }),
        );
      },
      // Sin sugerencias se puede seguir: cada ítem se vincula a mano.
      error: () => undefined,
    });
  }

  cambiarItem(clave: number, cambio: Partial<Item>): void {
    this.items.update((items) =>
      items.map((i) => {
        if (i.clave !== clave) return i;
        const nuevo = { ...i, ...cambio };
        if ('cantidad' in cambio || 'precio' in cambio) {
          nuevo.subtotal = importe(numero(nuevo.cantidad), numero(nuevo.precio));
        }
        if ('cantidad' in cambio || 'precio' in cambio || 'unidad' in cambio) nuevo.dudoso = false;
        return nuevo;
      }),
    );
    this.tocar();
  }

  vincular(clave: number, ingredienteId: string): void {
    const unidad = this.items().find((i) => i.clave === clave)?.unidad;
    this.cambiarItem(clave, {
      ingredienteId,
      sugerido: false,
      // Lo más común es comprar en la unidad del insumo; se puede cambiar.
      unidad: unidad || (this.porId().get(ingredienteId)?.unidad ?? ''),
    });
  }

  agregar(): void {
    this.items.update((items) => [...items, this.enBlanco()]);
    this.tocar('items');
  }

  private enBlanco(): Item {
    return {
      clave: this.claves++,
      descripcion: '',
      agregado: true,
      cantidad: '',
      unidad: '',
      precio: '',
      subtotal: null,
      dudoso: false,
      excluido: false,
      ingredienteId: '',
      sugerido: false,
    };
  }

  quitar(clave: number): void {
    this.items.update((items) => items.filter((i) => i.clave !== clave));
    this.tocar();
  }

  insumoCreado(i: { id: string; nombre: string; unidad: Unidad; precio: number | null }): void {
    this.insumos.update((todos) =>
      [...todos, { ...i, ultimaFactura: null }].sort((a, b) =>
        a.nombre.localeCompare(b.nombre, 'es'),
      ),
    );
    this.vincular(this.nuevoPara()!.clave, i.id);
  }

  inicialInsumo(i: Item): { nombre: string; unidad: string } {
    return { nombre: nombreSugerido(i.descripcion), unidad: i.unidad };
  }

  proveedorCreado(id: string): void {
    this.cargarProveedores();
    this.elegirProveedor(id);
  }

  activar(id: string): void {
    this.proveedoresApi.cambiarEstado(id, true).subscribe({
      next: () => {
        this.leido.update((r) => r && { ...r, inactivo: null });
        this.proveedorCreado(id);
      },
      error: (e: HttpErrorResponse) =>
        this.falla.set({ campo: 'proveedor', texto: fallaDe(e).texto }),
    });
  }

  guardar(): void {
    if (this.trabajando()) return;
    const falla = this.malEscrito();
    if (falla) return this.fallar(falla);
    this.enviar('guardar', (creado) => {
      if (creado) {
        void this.router.navigate(['/facturas', creado.id, 'revisar'], {
          replaceUrl: true,
          state: { creado: true },
        });
        return;
      }
      this.trabajando.set(null);
      this.guardado.set(true);
    });
  }

  confirmar(yaEntro?: boolean): void {
    if (this.trabajando() || this.repetido()) return;
    const falla = this.malEscrito() ?? this.incompleto();
    if (falla) return this.fallar(falla);
    const n = this.cambios().length;
    const hecho = `${this.factura() ? 'Factura confirmada' : 'Remito confirmado'}.`;
    const precios =
      n === 0
        ? ' Ningún precio cambió.'
        : n === 1
          ? ' Se actualizó el precio de 1 insumo.'
          : ` Se actualizaron los precios de ${n} insumos.`;
    const pedido = this.pedidoId();
    this.enviar(
      'confirmar',
      () => this.volver(hecho + precios, pedido ? ['/proveedores/pedidos', pedido] : undefined),
      yaEntro,
    );
  }

  contestarYaEntro(yaEntro: boolean | null): void {
    this.ventana.set(null);
    if (yaEntro !== null) this.confirmar(yaEntro);
  }

  volver(aviso?: string, destino = ['/facturas']): void {
    this.sucio.set(false);
    void this.router.navigate(destino, { state: { aviso } });
  }

  /** Para la guarda de la ruta: pregunta si hay cambios sin guardar. */
  puedeSalir(): boolean | Promise<boolean> {
    // Si cambió de negocio, este comprobante ya no se puede guardar.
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

  private tocar(...campos: string[]): void {
    this.dudas.update((d) => d.filter((c) => !campos.includes(c)));
    this.falla.set(null);
    this.guardado.set(false);
    this.sucio.set(true);
  }

  private malEscrito(): Falla | null {
    if (mal(this.total())) return { campo: 'total', texto: NUMERO_MAL_ESCRITO };
    return this.items().some((i) => mal(i.cantidad) || mal(i.precio))
      ? { campo: 'items', texto: NUMERO_MAL_ESCRITO }
      : null;
  }

  private incompleto(): Falla | null {
    const fecha = this.fecha();
    if (!this.proveedorId()) return { campo: 'proveedor', texto: FALTA_PROVEEDOR };
    if (!this.numero().trim()) return { campo: 'numero', texto: FALTA_NUMERO };
    if (!fecha || fecha > this.hoy) return { campo: 'fecha', texto: FECHA_INVALIDA };
    if (this.factura() && !positivo(numero(this.total()))) {
      return { campo: 'total', texto: FALTA_TOTAL };
    }
    const items = this.items().filter((i) => !vacio(i));
    if (items.every((i) => i.excluido)) {
      return { campo: 'items', texto: this.aMano() ? FALTAN_ITEMS : SIN_ITEMS };
    }
    return items.some((i) => this.problema(i))
      ? { campo: 'items', texto: this.aMano() ? A_MANO_INCOMPLETOS : ITEMS_INCOMPLETOS }
      : null;
  }

  /** Lleva el foco al dato que hay que corregir. */
  private fallar(falla: Falla): void {
    this.falla.set(falla);
    const renglon =
      falla.campo === 'items'
        ? (this.buscar('.item [aria-invalid=true]') ??
          this.buscar('.item[data-falta=lleno] select') ??
          this.buscar('.item[data-falta] select'))
        : null;
    (renglon ?? this.buscar(`#${falla.campo}`))?.focus();
  }

  private buscar(selector: string): HTMLElement | null {
    return this.elemento.nativeElement.querySelector<HTMLElement>(selector);
  }

  /** Para llevar el foco primero a los renglones empezados. */
  marca(i: Item): string | null {
    if (!this.problema(i)) return null;
    return vacio(i) ? 'vacio' : 'lleno';
  }

  private enviar(
    accion: 'guardar' | 'confirmar',
    listo: (creado: { id: string } | void) => void,
    yaEntro?: boolean,
  ): void {
    this.trabajando.set(accion);
    this.falla.set(null);
    this.guardado.set(false);
    // Lo que se escriba mientras se guarda vuelve a marcarlo como pendiente.
    this.sucio.set(false);
    this.pedido(accion, yaEntro).subscribe({
      next: listo,
      error: (e: HttpErrorResponse) => {
        this.trabajando.set(null);
        this.sucio.set(true);
        const cuerpo = e.error as RespuestaError | null;
        if (e.status === 409 && cuerpo?.detalles?.includes('yaEntro')) {
          this.pregunta.set(cuerpo.mensaje ?? '');
          this.ventana.set('yaEntro');
          return;
        }
        const campos = ['proveedor', 'numero', 'fecha', 'total', 'items', 'pedido'];
        this.falla.set(fallaDe(e, campos));
        // Otra persona lo recibió o lo volvió a borrador: se elige de nuevo.
        if (this.falla()?.campo === 'pedido') this.cargarPedidos();
      },
    });
  }

  private pedido(
    accion: 'guardar' | 'confirmar',
    yaEntro?: boolean,
  ): Observable<{ id: string } | void> {
    const datos = { ...this.datos(), ...(yaEntro === undefined ? {} : { yaEntro }) };
    if (!this.id) {
      return accion === 'guardar'
        ? this.servicio.crear(datos)
        : this.servicio.crearConfirmado(datos);
    }
    return accion === 'guardar'
      ? this.servicio.guardarBorrador(this.id, datos)
      : this.servicio.confirmar(this.id, datos);
  }

  private datos(): DatosRevision {
    const nombre = (i: Item) => this.porId().get(i.ingredienteId)?.nombre;
    return {
      tipo: this.tipo(),
      proveedorId: this.proveedorId() || null,
      numero: this.numero().trim() || null,
      fecha: this.fecha() || null,
      total: numero(this.total()),
      dudas: this.dudas(),
      pedidoId: this.pedidoId() ?? null,
      items: this.items()
        .filter((i) => !vacio(i))
        .map((i) => ({
          // A mano, el renglón se llama como su insumo.
          descripcion:
            (this.aMano() && nombre(i)) || i.descripcion.trim() || nombre(i) || 'Sin descripción',
          cantidad: numero(i.cantidad),
          unidad: i.unidad || null,
          precio: numero(i.precio),
          subtotal: i.subtotal,
          dudoso: i.dudoso,
          excluido: i.excluido,
          ingredienteId: i.ingredienteId || null,
        })),
    };
  }
}
