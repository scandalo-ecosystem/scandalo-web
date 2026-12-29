import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  OnInit,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { fallaDe } from '../insumos/errores';
import { Cargando } from '../cargando/cargando';
import { Insumo, ServicioInsumos } from '../insumos/servicio-insumos';
import { plano } from '../insumos/texto';
import { DetalleProveedor, ServicioProveedores } from './servicio-proveedores';

/** Lista con casilleros para elegir qué insumos provee (PP-2). */
@Component({
  imports: [Cargando],
  selector: 'app-insumos-proveedor',
  template: `
    <dialog #ventana aria-labelledby="titulo-insumos" (close)="cerrado.emit()">
      <form (submit)="$event.preventDefault(); guardar()" novalidate>
        <h2 id="titulo-insumos">Insumos de {{ proveedor().razonSocial }}</h2>
        <p class="ayuda">Marcá los que le comprás.</p>
        <input
          #caja
          type="search"
          aria-label="Buscar insumo"
          placeholder="Buscar insumo..."
          [value]="buscar()"
          (input)="buscar.set(caja.value)"
          (keydown.enter)="$event.preventDefault()"
        />
        @if (insumos()) {
          <ul class="casilleros">
            @for (i of visibles(); track i.id) {
              <li>
                <label>
                  <input
                    type="checkbox"
                    [checked]="elegidos().has(i.id)"
                    (change)="alternar(i.id)"
                  />
                  {{ i.nombre }}
                </label>
              </li>
            } @empty {
              <li class="ayuda">
                {{
                  buscar()
                    ? 'No encontramos insumos con esa búsqueda.'
                    : 'Todavía no cargaste insumos.'
                }}
              </li>
            }
          </ul>
        } @else if (!aviso()) {
          <app-cargando class="ayuda" />
        }
        @if (aviso(); as a) {
          <p class="aviso" role="alert">{{ a }}</p>
        }
        <div class="acciones">
          <button type="button" class="secundario" (click)="cerrar()">Cancelar</button>
          <button type="submit" class="principal" [disabled]="guardando() || !insumos()">
            {{ guardando() ? 'Guardando…' : 'Guardar' }}
          </button>
        </div>
      </form>
    </dialog>
  `,
  styleUrl: '../insumos/ventana.scss',
})
export class InsumosProveedor implements OnInit {
  private readonly servicio = inject(ServicioProveedores);
  private readonly ventana = viewChild.required<ElementRef<HTMLDialogElement>>('ventana');

  readonly proveedor = input.required<DetalleProveedor>();
  readonly guardado = output<void>();
  readonly cerrado = output<void>();

  readonly insumos = signal<Insumo[] | null>(null);
  readonly elegidos = signal<ReadonlySet<string>>(new Set());
  readonly buscar = signal('');
  readonly guardando = signal(false);
  readonly aviso = signal<string | null>(null);
  readonly visibles = computed(() => {
    const texto = plano(this.buscar().trim());
    return (this.insumos() ?? []).filter((i) => plano(i.nombre).includes(texto));
  });

  constructor() {
    afterNextRender(() => this.ventana().nativeElement.showModal());
    inject(ServicioInsumos)
      .todos()
      .subscribe({
        next: (l) => this.insumos.set(l),
        error: (e: HttpErrorResponse) => this.aviso.set(fallaDe(e).texto),
      });
  }

  ngOnInit(): void {
    this.elegidos.set(new Set(this.proveedor().insumos.map((i) => i.id)));
  }

  alternar(id: string): void {
    this.elegidos.update((e) => {
      const nuevos = new Set(e);
      if (!nuevos.delete(id)) nuevos.add(id);
      return nuevos;
    });
  }

  cerrar(): void {
    this.ventana().nativeElement.close();
  }

  guardar(): void {
    if (this.guardando()) return;
    this.guardando.set(true);
    this.aviso.set(null);
    this.servicio.guardarInsumos(this.proveedor().id, [...this.elegidos()]).subscribe({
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
