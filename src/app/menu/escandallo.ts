import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, Observable, Subject, catchError, debounceTime, map, of, switchMap } from 'rxjs';
import { compatibles } from '../facturas/cuentas';
import { Salir } from '../facturas/salir';
import { fallaDe } from '../insumos/errores';
import { FormularioInsumo } from '../insumos/formulario-insumo';
import { escribirNumero, leerNumero, precioEnMoneda } from '../insumos/numeros';
import { NOMBRE_UNIDAD, Unidad } from '../insumos/servicio-insumos';
import { Variacion } from '../insumos/variacion';
import { Icono } from '../marco/icono';
import { Cargando } from '../cargando/cargando';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { FOTO_INVALIDA, achicar } from './achicar';
import { BuscarInsumo } from './buscar-insumo';
import { Composicion } from './composicion';
import { EliminarPlato } from './eliminar-plato';
import { COMPARACION, MargenReal } from './margen';
import { porcentaje } from './porcentaje';
import {
  CATEGORIAS,
  Calculo,
  DatosReceta,
  ItemCosteado,
  NOMBRE_CATEGORIA,
  Plato,
  ServicioPlatos,
} from './servicio-platos';
import { Simulador } from './simulador';

export const NO_EXISTE = 'No encontramos este plato.';
export const FALTA_NOMBRE = 'Escribí el nombre del plato.';
export const PORCIONES_INVALIDAS = 'Las porciones tienen que ser 1 o más.';
export const MARGEN_INVALIDO = 'El margen tiene que estar entre 0% y 95%.';
export const CANTIDAD_INVALIDA = 'La cantidad tiene que ser mayor que cero.';
export const MERMA_INVALIDA = 'La merma tiene que estar entre 0% y 99%.';
export const NUMERO_MAL_ESCRITO = 'Usá la coma para los decimales.';
export const HAY_ERRORES = 'Hay datos para corregir: están marcados.';
export const SIN_FOTO = 'El plato se guardó, pero no pudimos subir la foto. Volvé a elegirla.';
export const GUARDAR_ANTES = 'Guardá los cambios antes de duplicar.';

/** El mismo que usa el backend cuando el Dueño no elige otro. */
const MARGEN_INICIAL = '65';

/** Renglón en pantalla: los casilleros guardan lo que se escribe. */
interface Renglon {
  clave: number;
  ingredienteId: string;
  nombre: string;
  unidadInsumo: Unidad;
  precio: number | null;
  cantidad: string;
  unidad: Unidad;
  merma: string;
}

const fecha = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/Argentina/Buenos_Aires',
});

/** Foto elegida que se sube al guardar; «quitar» borra la que tenía. */
type CambioDeFoto = { blob: Blob; url: string } | 'quitar' | null;

type Campo = 'nombre' | 'porciones' | 'margen';

/** Escandallo de un plato: datos, receta, costo, precio de carta y margen (Figma 10, Manual 8, CU-21, CU-23). */
@Component({
  selector: 'app-escandallo',
  imports: [
    BuscarInsumo,
    Cargando,
    Composicion,
    EliminarPlato,
    FormularioInsumo,
    Icono,
    MargenReal,
    RouterLink,
    Salir,
    Simulador,
    Variacion,
  ],
  templateUrl: './escandallo.html',
  styleUrl: './escandallo.scss',
  host: { '(window:beforeunload)': 'alCerrar($event)' },
})
export class EscandalloPage {
  private readonly servicio = inject(ServicioPlatos);
  private readonly negocios = inject(ServicioNegocios);
  private readonly router = inject(Router);
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly inyector = inject(Injector);
  private readonly negocio = this.negocios.activo()?.id;
  private readonly recetas = new Subject<void>();
  private claves = 0;

  readonly categorias = CATEGORIAS;
  readonly nombreCategoria = NOMBRE_CATEGORIA;
  readonly nombreUnidad = NOMBRE_UNIDAD;
  readonly porcentaje = porcentaje;
  readonly moneda = this.negocios.activo()?.moneda ?? 'ARS';
  readonly comparacion = COMPARACION;
  /** Solo el Dueño fija el margen objetivo y el precio de carta (tabla 6.1). */
  readonly esDueno = this.negocios.activo()?.rol === 'DUENO';

  /** null mientras se crea. */
  readonly id = signal<string | null>(null);
  readonly cargado = signal(false);
  readonly aviso = signal<string | null>(null);

  readonly nombre = signal('');
  /** El que tiene guardado, para el título. */
  readonly titulo = signal('Nuevo plato');
  readonly categoria = signal('PRINCIPALES');
  readonly activo = signal(true);
  readonly porciones = signal('1');
  readonly margen = signal(MARGEN_INICIAL);
  readonly renglones = signal<Renglon[]>([]);
  private readonly fotoGuardada = signal<string | null>(null);
  private readonly cambioDeFoto = signal<CambioDeFoto>(null);

  readonly precioCarta = signal<number | null>(null);
  readonly precioDesde = signal<string | null>(null);
  /** El que se está probando en el simulador; no se guarda con el plato. */
  private readonly precioNuevo = signal<string | null>(null);
  /** El de la recomendación desde la que se abrió (RD-1). */
  readonly precioInicial = signal<number | null>(null);

  /** La última cuenta del backend. */
  readonly costos = signal<Calculo | null>(null);
  private readonly guardado = signal<Plato | null>(null);
  /** En 30 días; null si lo que se ve no es el costo guardado, porque compararía otra receta. */
  readonly variacion = computed(() => {
    const p = this.guardado();
    return p && p.costos.costoPorPorcion === this.costos()?.costoPorPorcion ? p.variacion : null;
  });
  /** Sus renglones, por clave. */
  readonly porRenglon = signal<Map<number, ItemCosteado>>(new Map());
  readonly calculando = signal(false);
  readonly sinCalculo = signal(false);

  readonly sucio = signal(false);
  readonly intentado = signal(false);
  readonly trabajando = signal<'guardar' | 'duplicar' | null>(null);
  readonly falla = signal<string | null>(null);
  readonly errorNombre = signal<string | null>(null);
  readonly errorFoto = signal<string | null>(null);
  readonly mensaje = signal<string | null>(null);
  readonly ventana = signal<'insumo' | 'salir' | 'eliminar' | null>(null);
  /** Nombre del insumo que se está creando para la receta. */
  readonly insumoNuevo = signal<string | null>(null);
  private responder: ((sale: boolean) => void) | null = null;

  readonly foto = computed(() => {
    const cambio = this.cambioDeFoto();
    return cambio === 'quitar' ? null : (cambio?.url ?? this.fotoGuardada());
  });
  readonly variasPorciones = computed(() => Number(leerNumero(this.porciones())) > 1);
  readonly sinPrecio = computed(() =>
    this.renglones()
      .filter((r) => r.precio === null)
      .map((r) => r.nombre),
  );

  constructor() {
    const ruta = inject(ActivatedRoute);
    ruta.paramMap
      .pipe(
        switchMap((p) => {
          const id = p.get('id');
          this.limpiar();
          if (!id) {
            this.cargado.set(true);
            return EMPTY;
          }
          return this.servicio.ver(id).pipe(
            catchError((e: HttpErrorResponse) => {
              this.aviso.set(e.status === 404 || e.status === 400 ? NO_EXISTE : fallaDe(e).texto);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((p) => {
        // Al crear o duplicar, la página se abre con el resultado; desde una recomendación, con su precio.
        const llegada = history.state as {
          mensaje?: string;
          falla?: string;
          precioNuevo?: number;
        } | null;
        const precio = this.esDueno ? (llegada?.precioNuevo ?? null) : null;
        this.precioInicial.set(precio);
        this.precioNuevo.set(precio === null ? null : String(precio));
        this.mostrar(p);
        if (precio !== null) this.irAlSimulador();
        this.mensaje.set(llegada?.mensaje ?? null);
        this.errorFoto.set(llegada?.falla ?? null);
      });
    this.recetas
      .pipe(
        debounceTime(300),
        switchMap(() => this.calcular()),
        takeUntilDestroyed(),
      )
      .subscribe();
    inject(DestroyRef).onDestroy(() => this.soltarFoto());
  }

  /** En el celular queda al final de la página. */
  private irAlSimulador(): void {
    afterNextRender(
      () =>
        this.elemento.nativeElement
          .querySelector('app-simulador')
          ?.scrollIntoView?.({ block: 'center' }),
      { injector: this.inyector },
    );
  }

  private limpiar(): void {
    this.precioNuevo.set(null);
    this.cargado.set(false);
    this.aviso.set(null);
    this.falla.set(null);
    this.sucio.set(false);
    this.trabajando.set(null);
  }

  private mostrar(p: Plato): void {
    this.id.set(p.id);
    this.guardado.set(p);
    this.titulo.set(p.nombre);
    this.nombre.set(p.nombre);
    this.categoria.set(p.categoria);
    this.activo.set(p.activo);
    this.porciones.set(escribirNumero(p.porciones, 0));
    this.margen.set(escribirNumero(p.margenObjetivo));
    this.soltarFoto();
    this.cambioDeFoto.set(null);
    this.fotoGuardada.set(p.foto);
    const renglones = p.costos.items.map((i) => ({
      clave: this.claves++,
      ingredienteId: i.ingredienteId,
      nombre: i.nombre,
      unidadInsumo: i.unidadInsumo,
      precio: i.precio,
      cantidad: escribirNumero(i.cantidad, 3),
      unidad: i.unidad,
      merma: i.merma ? escribirNumero(i.merma) : '',
    }));
    this.renglones.set(renglones);
    this.anotarPrecio(p);
    this.calculando.set(false);
    this.anotar({ ...p.costos, margen: p.margen, simulado: null, diferencia: null }, renglones);
    if (this.precioNuevo()) this.pedirCuenta();
    this.intentado.set(false);
    this.errorNombre.set(null);
    this.sucio.set(false);
    this.cargado.set(true);
  }

  precio(v: number): string {
    return precioEnMoneda(v, this.moneda);
  }

  /** Importe de la cuenta, o por qué no hay. */
  importe(v: number | null | undefined): string {
    if (v !== null && v !== undefined) return this.precio(v);
    return this.sinPrecio().length ? 'Costo incompleto' : '—';
  }

  unidades(r: Renglon): [Unidad, string][] {
    return (Object.entries(NOMBRE_UNIDAD) as [Unidad, string][]).filter(([u]) =>
      compatibles(u, r.unidadInsumo),
    );
  }

  fecha(v: string): string {
    return fecha.format(new Date(v));
  }

  // --- Precio de carta

  probarPrecio(precio: string | null): void {
    this.precioNuevo.set(precio);
    if (precio) this.pedirCuenta();
  }

  /** El margen lo trae la cuenta siguiente: mientras tanto se pudo empezar a cambiar la receta. */
  precioAplicado(p: Plato): void {
    this.anotarPrecio(p);
    this.pedirCuenta();
  }

  private anotarPrecio(p: Plato): void {
    this.precioCarta.set(p.precioCarta);
    this.precioDesde.set(p.precioDesde);
  }

  // --- Datos del plato

  cambiar(campo: 'nombre' | 'categoria' | 'porciones' | 'margen', valor: string): void {
    this[campo].set(valor);
    if (campo === 'nombre') this.errorNombre.set(null);
    this.tocar(campo === 'porciones' || campo === 'margen');
  }

  cambiarEstado(activo: boolean): void {
    this.activo.set(activo);
    this.tocar(false);
  }

  /** Lo que está mal escrito se marca enseguida; lo que falta, recién al guardar. */
  error(campo: Campo): string | null {
    const texto = this[campo]().trim();
    if (!texto) {
      if (!this.intentado()) return null;
      return { nombre: FALTA_NOMBRE, porciones: PORCIONES_INVALIDAS, margen: MARGEN_INVALIDO }[
        campo
      ];
    }
    if (campo === 'nombre') return this.errorNombre();
    if (campo === 'porciones') {
      return /^[1-9]\d{0,8}$/.test(leerNumero(texto) ?? '') ? null : PORCIONES_INVALIDAS;
    }
    return enRango(texto, 95) ? null : MARGEN_INVALIDO;
  }

  // --- Receta

  agregar(i: { id: string; nombre: string; unidad: Unidad; precio?: number | null }): void {
    const clave = this.claves++;
    this.renglones.update((todos) => [
      ...todos,
      {
        clave,
        ingredienteId: i.id,
        nombre: i.nombre,
        unidadInsumo: i.unidad,
        precio: i.precio ?? null,
        cantidad: '',
        unidad: i.unidad,
        merma: '',
      },
    ]);
    this.tocar(true);
    this.enfocar(`#cantidad-${clave}`);
  }

  crearInsumo(nombre: string): void {
    // Un espacio en lugar de vacío mantiene abierta la ventana.
    this.insumoNuevo.set(nombre || ' ');
  }

  editar(clave: number, campo: 'cantidad' | 'unidad' | 'merma', valor: string): void {
    this.renglones.update((todos) =>
      todos.map((r) => (r.clave === clave ? { ...r, [campo]: valor } : r)),
    );
    this.tocar(true);
  }

  quitar(clave: number): void {
    this.renglones.update((todos) => todos.filter((r) => r.clave !== clave));
    this.tocar(true);
    this.enfocar('#agregar');
  }

  errorCantidad(r: Renglon): string | null {
    if (!r.cantidad.trim()) return this.intentado() ? CANTIDAD_INVALIDA : null;
    // Un 0 seguido de coma puede ser el comienzo de 0,250.
    if (/^0*,?0*$/.test(r.cantidad.trim()) && !this.intentado()) return null;
    const n = leerNumero(r.cantidad);
    if (n === null) return /^-/.test(r.cantidad.trim()) ? CANTIDAD_INVALIDA : NUMERO_MAL_ESCRITO;
    return Number(n) >= 0.0005 ? null : CANTIDAD_INVALIDA;
  }

  errorMerma(r: Renglon): string | null {
    return !r.merma.trim() || enRango(r.merma, 99) ? null : MERMA_INVALIDA;
  }

  // --- Foto

  async elegirFoto(caja: HTMLInputElement): Promise<void> {
    const archivo = caja.files?.[0];
    // Así se puede volver a elegir el mismo archivo.
    caja.value = '';
    if (!archivo) return;
    try {
      const blob = await achicar(archivo);
      this.soltarFoto();
      this.cambioDeFoto.set({ blob, url: URL.createObjectURL(blob) });
      this.tocar(false);
      this.errorFoto.set(null);
    } catch {
      this.errorFoto.set(FOTO_INVALIDA);
    }
  }

  quitarFoto(): void {
    this.soltarFoto();
    this.cambioDeFoto.set(this.fotoGuardada() ? 'quitar' : null);
    this.tocar(false);
  }

  /** El enlace venció o el almacenamiento no responde. */
  fotoCaida(): void {
    if (this.cambioDeFoto() === null) this.fotoGuardada.set(null);
  }

  private soltarFoto(): void {
    const cambio = this.cambioDeFoto();
    if (cambio && cambio !== 'quitar') URL.revokeObjectURL(cambio.url);
  }

  // --- Guardar, duplicar y eliminar

  guardar(): void {
    if (this.trabajando()) return;
    this.intentado.set(true);
    this.falla.set(null);
    this.mensaje.set(null);
    if (this.hayErrores()) {
      this.falla.set(HAY_ERRORES);
      this.enfocar('[aria-invalid=true]');
      return;
    }
    const nuevo = !this.id();
    this.trabajando.set('guardar');
    // Lo que se escriba mientras se guarda vuelve a marcarlo como pendiente.
    this.sucio.set(false);
    this.servicio
      .guardar(this.id(), {
        ...this.receta(),
        margenObjetivo: this.esDueno ? leerNumero(this.margen().replace('%', '')) : null,
        nombre: this.nombre().trim(),
        categoria: this.categoria(),
        activo: this.activo(),
      })
      .pipe(switchMap((p) => this.guardarFoto(p)))
      .subscribe({
        next: ({ plato, falla }) => {
          this.trabajando.set(null);
          if (nuevo) {
            this.sucio.set(false);
            void this.router.navigate(['/menu', plato.id], {
              replaceUrl: true,
              state: { mensaje: 'Plato guardado.', falla },
            });
            return;
          }
          // Si siguió escribiendo, no se le pisa lo nuevo.
          if (!this.sucio()) this.mostrar(plato);
          this.titulo.set(plato.nombre);
          this.mensaje.set('Cambios guardados.');
          this.errorFoto.set(falla ?? null);
        },
        error: (e: HttpErrorResponse) => {
          this.trabajando.set(null);
          this.sucio.set(true);
          const f = fallaDe(e, ['nombre']);
          if (f.campo) {
            this.errorNombre.set(f.texto);
            this.enfocar('#nombre');
          } else this.falla.set(e.status === 404 && this.id() ? noEsta(this.renglones()) : f.texto);
        },
      });
  }

  /** La foto va después del plato: si falla, lo demás ya quedó guardado. */
  private guardarFoto(plato: Plato): Observable<{ plato: Plato; falla?: string }> {
    const cambio = this.cambioDeFoto();
    if (!cambio) return of({ plato });
    const pedido: Observable<{ foto: string | null }> =
      cambio === 'quitar'
        ? this.servicio.quitarFoto(plato.id).pipe(map(() => ({ foto: null })))
        : this.servicio.cambiarFoto(plato.id, cambio.blob);
    return pedido.pipe(
      map(({ foto }) => ({ plato: { ...plato, foto } })),
      catchError(() => of({ plato, falla: SIN_FOTO })),
    );
  }

  duplicar(): void {
    this.falla.set(null);
    this.mensaje.set(null);
    if (this.sucio()) {
      this.falla.set(GUARDAR_ANTES);
      return;
    }
    this.trabajando.set('duplicar');
    this.servicio.duplicar(this.id()!).subscribe({
      next: (p) =>
        void this.router.navigate(['/menu', p.id], {
          state: { mensaje: 'Esta es la copia. Cambiale el nombre y la receta.' },
        }),
      error: (e: HttpErrorResponse) => {
        this.trabajando.set(null);
        this.falla.set(fallaDe(e).texto);
      },
    });
  }

  eliminado(): void {
    this.sucio.set(false);
    void this.router.navigate(['/menu']);
  }

  /** Para la guarda de la ruta: pregunta si hay cambios sin guardar. */
  puedeSalir(): boolean | Promise<boolean> {
    // Si cambió de negocio, este plato ya no se puede guardar.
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

  // --- Cuentas

  private tocar(cambiaElCosto: boolean): void {
    this.sucio.set(true);
    this.falla.set(null);
    this.mensaje.set(null);
    if (cambiaElCosto) this.pedirCuenta();
  }

  private pedirCuenta(): void {
    this.calculando.set(true);
    this.recetas.next();
  }

  /** Los costos y márgenes los calcula siempre el backend; acá solo se muestran. */
  private calcular(): Observable<unknown> {
    const renglones = this.renglones();
    const datos = {
      ...this.receta(),
      precioCarta: this.precioCarta(),
      precioNuevo: this.precioNuevo(),
    };
    return this.servicio.calcular(datos).pipe(
      map((c) => {
        this.anotar(c, renglones);
        this.calculando.set(false);
      }),
      catchError(() => {
        this.calculando.set(false);
        this.sinCalculo.set(true);
        return EMPTY;
      }),
    );
  }

  private anotar(c: Calculo, renglones: Renglon[]): void {
    this.sinCalculo.set(false);
    this.costos.set(c);
    this.porRenglon.set(new Map(renglones.map((r, i) => [r.clave, c.items[i]])));
  }

  private receta(): DatosReceta {
    const valido = (texto: string, error: string | null) =>
      error || !texto.trim() ? null : leerNumero(texto.replace('%', ''));
    return {
      porciones: valido(this.porciones(), this.error('porciones')),
      margenObjetivo: valido(this.margen(), this.error('margen')),
      items: this.renglones().map((r) => ({
        ingredienteId: r.ingredienteId,
        cantidad:
          Number(leerNumero(r.cantidad)) >= 0.0005
            ? valido(r.cantidad, this.errorCantidad(r))
            : null,
        unidad: r.unidad,
        merma: valido(r.merma, this.errorMerma(r)),
      })),
    };
  }

  private hayErrores(): boolean {
    return (
      (['nombre', 'porciones', 'margen'] as const).some((c) => this.error(c)) ||
      this.renglones().some((r) => this.errorCantidad(r) || this.errorMerma(r))
    );
  }

  private enfocar(selector: string): void {
    afterNextRender(
      () => this.elemento.nativeElement.querySelector<HTMLElement>(selector)?.focus(),
      { injector: this.inyector },
    );
  }
}

/** Un porcentaje bien escrito, de 0 a `maximo`. */
function enRango(texto: string, maximo: number): boolean {
  const n = leerNumero(texto.replace('%', ''));
  return n !== null && Number(n) <= maximo;
}

function noEsta(renglones: Renglon[]): string {
  return renglones.length
    ? 'El plato o uno de sus insumos ya no existe. Volvé a abrirlo desde el Menú.'
    : 'Este plato ya no existe.';
}
