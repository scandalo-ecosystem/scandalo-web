import { HttpErrorResponse, HttpEvent, HttpEventType } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { EMPTY, Observable, catchError } from 'rxjs';
import { RespuestaError } from '../cuenta/servicio-cuenta';
import { Icono } from '../marco/icono';
import { ServicioCartas } from '../menu/servicio-cartas';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { OpcionProveedor, ServicioComprobantes, TipoComprobante } from './servicio-comprobantes';

export const ARCHIVO_INVALIDO = 'El archivo debe ser JPG, PNG o PDF de hasta 10 MB.';
export const DEMASIADOS = 'Podés subir hasta 10 archivos por vez.';
export const NO_SE_SUBIO = 'No pudimos subir los archivos. Revisá tu conexión y volvé a intentar.';
export const UNA_CARTA = 'Subí la carta en un solo archivo. Si tiene varias páginas, usá un PDF.';

const MAXIMO = 10;
const TAMANO_MAXIMO = 10 * 1024 * 1024;

interface Elegido {
  archivo: File;
  /** Vista previa; null en los PDF. Las fotos del celular suelen llamarse todas igual. */
  imagen: string | null;
}

/** El backend mira el contenido; esto evita subir de más. */
const sirve = (f: File) =>
  /\.(jpe?g|png|pdf)$/i.test(f.name) && f.size > 0 && f.size <= TAMANO_MAXIMO;

/** Subir facturas y remitos (CU-08, ID-1; Figma 05 y 06), y la carta si es el Dueño (CU-24, PC-6). */
@Component({
  selector: 'app-carga',
  imports: [Icono, RouterLink],
  templateUrl: './carga.html',
  styleUrl: './carga.scss',
})
export class Carga {
  private readonly servicio = inject(ServicioComprobantes);
  private readonly cartas = inject(ServicioCartas);
  private readonly selector = viewChild.required<ElementRef<HTMLInputElement>>('archivos');

  /** Solo la carta, sin elegir el tipo. */
  readonly carta = input(false);
  readonly cargado = output<void>();

  readonly tipos: { valor: TipoComprobante | 'MENU'; texto: string }[] = [
    { valor: 'FACTURA', texto: 'Factura' },
    { valor: 'REMITO', texto: 'Remito' },
    ...(inject(ServicioNegocios).activo()?.rol === 'DUENO'
      ? [{ valor: 'MENU' as const, texto: 'Menú' }]
      : []),
  ];
  readonly tipo = signal<TipoComprobante | 'MENU'>('FACTURA');
  readonly esCarta = computed(() => this.carta() || this.tipo() === 'MENU');
  /** Lleva a la carta recién subida o a la que ya estaba en curso. */
  readonly verCarta = signal(false);
  readonly proveedor = signal('');
  readonly proveedores = signal<OpcionProveedor[]>([]);
  readonly elegidos = signal<Elegido[]>([]);
  readonly error = signal<string | null>(null);
  /** Archivos a los que se refiere el error. */
  readonly rechazados = signal<string[]>([]);
  readonly listo = signal<string | null>(null);
  /** Porcentaje subido; null si no se está subiendo. */
  readonly avance = signal<number | null>(null);
  readonly subiendo = computed(() => this.avance() !== null);

  constructor() {
    // Sin la lista se puede cargar igual: el proveedor es opcional.
    this.servicio
      .proveedores()
      .pipe(catchError(() => EMPTY))
      .subscribe((p) => this.proveedores.set(p));
    inject(DestroyRef).onDestroy(() => this.elegidos().forEach(soltar));
  }

  /** También lo usa «+ Nueva factura». */
  abrirSelector(): void {
    if (!this.subiendo()) this.selector().nativeElement.click();
  }

  agregar(entrada: HTMLInputElement): void {
    const nuevos = [...(entrada.files ?? [])];
    // Permite volver a elegir el mismo archivo.
    entrada.value = '';
    if (!nuevos.length) return;
    this.limpiarAvisos();
    if (this.esCarta()) {
      if (nuevos.length > 1) {
        this.error.set(UNA_CARTA);
        return;
      }
      // De a una: la nueva reemplaza a la anterior.
      this.elegidos().forEach(soltar);
      this.elegidos.set([]);
    }
    if (this.elegidos().length + nuevos.length > MAXIMO) {
      this.error.set(DEMASIADOS);
      return;
    }
    const malos = nuevos.filter((f) => !sirve(f));
    if (malos.length) {
      this.error.set(ARCHIVO_INVALIDO);
      this.rechazados.set(malos.map((f) => f.name));
    }
    this.elegidos.update((l) => [
      ...l,
      ...nuevos.filter(sirve).map((archivo) => ({
        archivo,
        imagen: /\.pdf$/i.test(archivo.name) ? null : URL.createObjectURL(archivo),
      })),
    ]);
  }

  quitar(e: Elegido): void {
    soltar(e);
    this.limpiarAvisos();
    this.elegidos.update((l) => l.filter((x) => x !== e));
  }

  /** La subida sigue aunque el usuario cambie de sección. */
  subir(): void {
    if (this.subiendo()) return;
    this.limpiarAvisos();
    const archivos = this.elegidos().map((e) => e.archivo);
    const tipo = this.tipo();
    const carta = this.carta() || tipo === 'MENU';
    if (carta && archivos.length > 1) {
      this.error.set(UNA_CARTA);
      return;
    }
    this.avance.set(0);
    const subida: Observable<HttpEvent<unknown>> =
      this.carta() || tipo === 'MENU'
        ? this.cartas.importar(archivos[0])
        : this.servicio.cargar(tipo, this.proveedor(), archivos);
    subida.subscribe({
      next: (evento) => {
        if (evento.type === HttpEventType.UploadProgress && evento.total) {
          this.avance.set(Math.round((100 * evento.loaded) / evento.total));
        } else if (evento.type === HttpEventType.Response) {
          this.terminar(carta);
        }
      },
      error: (e: HttpErrorResponse) => this.fallar(e, carta),
    });
  }

  tamano(f: File): string {
    const mb = f.size / 1024 / 1024;
    return mb < 0.1 ? 'menos de 0,1 MB' : `${mb.toFixed(1).replace('.', ',')} MB`;
  }

  private terminar(carta: boolean): void {
    const n = this.elegidos().length;
    this.elegidos().forEach(soltar);
    this.elegidos.set([]);
    this.avance.set(null);
    this.proveedor.set('');
    this.verCarta.set(carta);
    this.listo.set(
      carta
        ? 'Subimos tu carta. Te avisamos en Menú cuando esté para revisar.'
        : n === 1
          ? 'Subimos tu comprobante. Podés seguir usando la aplicación.'
          : `Subimos ${n} comprobantes. Podés seguir usando la aplicación.`,
    );
    this.cargado.emit();
  }

  private fallar(e: HttpErrorResponse, carta: boolean): void {
    this.avance.set(null);
    // La única causa es otra carta en curso.
    this.verCarta.set(carta && e.status === 409);
    if (this.verCarta() && this.carta()) this.cargado.emit();
    const cuerpo = e.error as RespuestaError | null;
    this.error.set((e.status >= 400 && cuerpo?.mensaje) || NO_SE_SUBIO);
    const nombres = this.elegidos().map((x) => x.archivo.name);
    this.rechazados.set((cuerpo?.detalles ?? []).filter((d) => nombres.includes(d)));
  }

  private limpiarAvisos(): void {
    this.error.set(null);
    this.rechazados.set([]);
    this.listo.set(null);
    this.verCarta.set(false);
  }
}

function soltar(e: Elegido): void {
  if (e.imagen) URL.revokeObjectURL(e.imagen);
}
