import { HttpErrorResponse, HttpEventType } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { EMPTY, catchError } from 'rxjs';
import { RespuestaError } from '../cuenta/servicio-cuenta';
import { Icono } from '../marco/icono';
import { OpcionProveedor, ServicioComprobantes, TipoComprobante } from './servicio-comprobantes';

export const ARCHIVO_INVALIDO = 'El archivo debe ser JPG, PNG o PDF de hasta 10 MB.';
export const DEMASIADOS = 'Podés subir hasta 10 archivos por vez.';
export const NO_SE_SUBIO = 'No pudimos subir los archivos. Revisá tu conexión y volvé a intentar.';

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

/** Subir facturas y remitos (CU-08, ID-1; Figma 05 y 06). */
@Component({
  selector: 'app-carga',
  imports: [Icono, RouterLink],
  templateUrl: './carga.html',
  styleUrl: './carga.scss',
})
export class Carga {
  private readonly servicio = inject(ServicioComprobantes);
  private readonly selector = viewChild.required<ElementRef<HTMLInputElement>>('archivos');

  readonly cargado = output<void>();

  readonly tipos: { valor: TipoComprobante; texto: string }[] = [
    { valor: 'FACTURA', texto: 'Factura' },
    { valor: 'REMITO', texto: 'Remito' },
  ];
  readonly tipo = signal<TipoComprobante>('FACTURA');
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
    this.avance.set(0);
    this.servicio
      .cargar(
        this.tipo(),
        this.proveedor(),
        this.elegidos().map((e) => e.archivo),
      )
      .subscribe({
        next: (evento) => {
          if (evento.type === HttpEventType.UploadProgress && evento.total) {
            this.avance.set(Math.round((100 * evento.loaded) / evento.total));
          } else if (evento.type === HttpEventType.Response) {
            this.terminar();
          }
        },
        error: (e: HttpErrorResponse) => this.fallar(e),
      });
  }

  tamano(f: File): string {
    const mb = f.size / 1024 / 1024;
    return mb < 0.1 ? 'menos de 0,1 MB' : `${mb.toFixed(1).replace('.', ',')} MB`;
  }

  private terminar(): void {
    const n = this.elegidos().length;
    this.elegidos().forEach(soltar);
    this.elegidos.set([]);
    this.avance.set(null);
    this.proveedor.set('');
    this.listo.set(
      n === 1
        ? 'Subimos tu comprobante. Podés seguir usando la aplicación.'
        : `Subimos ${n} comprobantes. Podés seguir usando la aplicación.`,
    );
    this.cargado.emit();
  }

  private fallar(e: HttpErrorResponse): void {
    this.avance.set(null);
    const cuerpo = e.error as RespuestaError | null;
    this.error.set((e.status >= 400 && cuerpo?.mensaje) || NO_SE_SUBIO);
    const nombres = this.elegidos().map((x) => x.archivo.name);
    this.rechazados.set((cuerpo?.detalles ?? []).filter((d) => nombres.includes(d)));
  }

  private limpiarAvisos(): void {
    this.error.set(null);
    this.rechazados.set([]);
    this.listo.set(null);
  }
}

function soltar(e: Elegido): void {
  if (e.imagen) URL.revokeObjectURL(e.imagen);
}
