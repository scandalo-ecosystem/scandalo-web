import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { PRECIO_INVALIDO, fallaDe } from './errores';
import { leerNumero, precioEnMoneda } from './numeros';
import { Insumo, NOMBRE_UNIDAD, ServicioInsumos } from './servicio-insumos';

/** Minúsculas y sin acentos, como busca el backend. */
const plano = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300\u0301\u0308]/g, '');

/** Lista para cambiar varios precios a mano y guardarlos juntos (Manual 7.2, IN-2). */
@Component({
  selector: 'app-precios',
  templateUrl: './precios.html',
  styleUrl: './ventana.scss',
})
export class Precios {
  private readonly servicio = inject(ServicioInsumos);
  private readonly negocios = inject(ServicioNegocios);
  private readonly ventana = viewChild.required<ElementRef<HTMLDialogElement>>('ventana');

  readonly guardado = output<void>();
  readonly cerrado = output<void>();

  readonly unidades = NOMBRE_UNIDAD;
  readonly insumos = signal<Insumo[] | null>(null);
  readonly buscar = signal('');
  /** Lo escrito en cada casillero, por insumo. */
  readonly nuevos = signal<Record<string, string>>({});
  readonly invalidos = signal<string[]>([]);
  readonly guardando = signal(false);
  readonly aviso = signal<string | null>(null);

  readonly visibles = computed(() => {
    const texto = plano(this.buscar().trim());
    return (this.insumos() ?? []).filter((i) => plano(i.nombre).includes(texto));
  });
  readonly cargados = computed(() => Object.entries(this.nuevos()).filter(([, t]) => t.trim()));
  readonly precioInvalido = PRECIO_INVALIDO;

  constructor() {
    afterNextRender(() => this.ventana().nativeElement.showModal());
    this.servicio.todos().subscribe({
      next: (l) => this.insumos.set(l),
      error: (e: HttpErrorResponse) => this.aviso.set(fallaDe(e).texto),
    });
  }

  precio(i: Insumo): string {
    return i.precio ? precioEnMoneda(i.precio, this.negocios.activo()?.moneda ?? 'ARS') : '';
  }

  escribir(id: string, texto: string): void {
    this.nuevos.update((n) => ({ ...n, [id]: texto }));
    this.invalidos.update((l) => l.filter((x) => x !== id));
  }

  cerrar(): void {
    this.ventana().nativeElement.close();
  }

  guardar(): void {
    if (this.guardando() || !this.cargados().length) return;
    const cambios = this.cargados().map(([id, texto]) => ({ id, precio: leerNumero(texto) ?? '' }));
    const malos = cambios.filter((c) => !Number(c.precio)).map((c) => c.id);
    this.invalidos.set(malos);
    if (malos.length) {
      // Que el casillero con error quede a la vista.
      this.buscar.set('');
      return;
    }
    this.aviso.set(null);
    this.guardando.set(true);
    this.servicio.actualizarPrecios(cambios).subscribe({
      next: () => {
        this.guardado.emit();
        this.cerrar();
      },
      error: (e: HttpErrorResponse) => {
        this.guardando.set(false);
        this.aviso.set(fallaDe(e).texto);
      },
    });
  }
}
