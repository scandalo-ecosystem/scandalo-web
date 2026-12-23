import {
  Component,
  ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, catchError, debounceTime, startWith, switchMap } from 'rxjs';
import { precioEnMoneda } from '../insumos/numeros';
import { Insumo, NOMBRE_UNIDAD, PaginaInsumos, ServicioInsumos } from '../insumos/servicio-insumos';
import { plano } from '../insumos/texto';

/** Busca un insumo para una receta o un pedido, o pide crear el que falta (CU-21 S-1). */
@Component({
  selector: 'app-buscar-insumo',
  template: `
    <dialog #ventana aria-labelledby="titulo-buscar" (close)="cerrado.emit()">
      <h2 id="titulo-buscar">Agregar insumo</h2>
      <input
        #caja
        type="search"
        aria-label="Buscar insumo"
        placeholder="Buscar insumo..."
        [value]="texto()"
        (input)="escribir(caja.value)"
      />
      @if (error()) {
        <p class="aviso" role="alert">No pudimos buscar tus insumos. Volvé a intentar.</p>
      } @else if (hallados(); as h) {
        <ul class="hallados" aria-label="Insumos encontrados">
          @for (i of h.insumos; track i.id) {
            <li>
              <button type="button" (click)="elegir(i)">
                <span>{{ i.nombre }}</span>
                <small>{{ precio(i) }}</small>
              </button>
            </li>
          }
        </ul>
        <p class="ayuda" role="status">
          @if (!h.total) {
            {{
              texto().trim() ? 'No tenés un insumo con ese nombre.' : 'Todavía no cargaste insumos.'
            }}
          } @else if (h.total > h.insumos.length) {
            Hay {{ h.total }} insumos: escribí el nombre para encontrarlo.
          }
        </p>
      }
      <div class="acciones">
        <button type="button" class="secundario" (click)="cerrar()">Cancelar</button>
        @if (crear() && !existe()) {
          <button type="button" class="secundario" (click)="pedirNuevo()">
            {{ texto().trim() ? 'Crear «' + texto().trim() + '»' : 'Crear un insumo nuevo' }}
          </button>
        }
      </div>
    </dialog>
  `,
  styleUrl: '../insumos/ventana.scss',
  styles: `
    .hallados {
      list-style: none;
      margin: 0.8rem 0 0;
      padding: 0;
      max-height: 45dvh;
      overflow-y: auto;
    }
    .hallados button {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 0.2rem 1rem;
      width: 100%;
      padding: 0.75rem 0.4rem;
      font: inherit;
      color: inherit;
      text-align: left;
      overflow-wrap: anywhere;
      background: none;
      border: none;
      border-bottom: 1px solid var(--borde);
      cursor: pointer;
    }
    .hallados button:hover,
    .hallados button:focus-visible {
      background: var(--durazno);
    }
    small {
      color: var(--texto-suave);
    }
  `,
})
export class BuscarInsumo {
  private readonly servicio = inject(ServicioInsumos);
  private readonly ventana = viewChild.required<ElementRef<HTMLDialogElement>>('ventana');
  private readonly textos = new Subject<void>();

  readonly moneda = input.required<string>();
  /** Si se ofrece crear el que falta. */
  readonly crear = input(true);
  readonly elegido = output<Insumo>();
  /** Nombre escrito, para crear un insumo que no está. */
  readonly nuevo = output<string>();
  readonly cerrado = output<void>();

  readonly texto = signal('');
  readonly hallados = signal<PaginaInsumos | null>(null);
  readonly error = signal(false);

  constructor() {
    afterNextRender(() => this.ventana().nativeElement.showModal());
    this.textos
      .pipe(
        debounceTime(250),
        startWith(undefined),
        switchMap(() =>
          this.servicio.listar({ buscar: this.texto().trim(), categoria: '', pagina: 1 }, 20).pipe(
            catchError(() => {
              this.error.set(true);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((p) => {
        this.error.set(false);
        this.hallados.set(p);
      });
  }

  escribir(texto: string): void {
    this.texto.set(texto);
    this.textos.next();
  }

  /** Si ya hay uno con ese nombre exacto no se ofrece crearlo. */
  existe(): boolean {
    const buscado = plano(this.texto().trim());
    return !!this.hallados()?.insumos.some((i) => plano(i.nombre) === buscado);
  }

  precio(i: Insumo): string {
    return i.precio
      ? `${precioEnMoneda(i.precio, this.moneda())} por ${NOMBRE_UNIDAD[i.unidad]}`
      : 'Sin precio';
  }

  elegir(i: Insumo): void {
    this.cerrar();
    this.elegido.emit(i);
  }

  pedirNuevo(): void {
    this.cerrar();
    this.nuevo.emit(this.texto().trim());
  }

  cerrar(): void {
    this.ventana().nativeElement.close();
  }
}
