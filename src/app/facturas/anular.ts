import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { fallaDe } from '../insumos/errores';
import { cantidadConUnidad, precioEnMoneda } from '../insumos/numeros';
import { NOMBRE_UNIDAD } from '../insumos/servicio-insumos';
import { AvisoPlatos } from './platos-afectados';
import { PrecioDeCompra, ServicioComprobantes, StockDeCompra } from './servicio-comprobantes';

/** Qué le pasa a un insumo si se anula el comprobante. */
export function consecuencia(p: PrecioDeCompra, moneda: string): string {
  const precio = (n: number) => precioEnMoneda(n, moneda);
  const unidad = `por ${NOMBRE_UNIDAD[p.unidad]}`;
  if (p.vigente === null) return `${p.insumo} sigue sin precio.`;
  if (p.vigente === p.alAnular) {
    const motivo = p.vigente === p.registrado ? '' : ': su precio es posterior';
    return `${p.insumo} sigue en ${precio(p.vigente)} ${unidad}${motivo}.`;
  }
  return p.alAnular === null
    ? `${p.insumo} queda sin precio: no tenía uno anterior.`
    : `${p.insumo} vuelve de ${precio(p.vigente)} a ${precio(p.alAnular)} ${unidad}.`;
}

/** «Queso mozzarella baja de 12 kg a 7 kg.» */
export function bajaDeStock(s: StockDeCompra): string {
  const cantidad = (n: number) => cantidadConUnidad(n, s.unidad);
  const aviso = s.alAnular < 0 ? ': queda en negativo, revisalo después' : '';
  return `${s.insumo} baja de ${cantidad(s.vigente)} a ${cantidad(s.alAnular)}${aviso}.`;
}

/** Confirmación para anular un comprobante, con los precios y el stock que cambian (ID-5, CP-06). */
@Component({
  selector: 'app-anular',
  imports: [AvisoPlatos, DatePipe],
  template: `
    <dialog #ventana aria-labelledby="titulo-anular" (close)="cerrado.emit()">
      <h2 id="titulo-anular">¿Anular «{{ nombre() }}»?</h2>
      @if (cambios().length) {
        <ul class="cambios">
          @for (c of cambios(); track $index) {
            <li>{{ c }}</li>
          }
        </ul>
        <app-platos-afectados [insumos]="insumos()" />
      } @else {
        <p>Ningún precio cambia.</p>
      }
      @if (bajas().length) {
        <h3>Stock</h3>
        <ul class="cambios">
          @for (b of bajas(); track $index) {
            <li>{{ b }}</li>
          }
        </ul>
      }
      @if (pedido(); as p) {
        <p>
          El pedido del {{ p.enviado | date: 'dd/MM/yyyy' }} vuelve a «Enviado» y se borra lo
          recibido.
        </p>
      }
      <p class="ayuda">
        El comprobante queda en la lista como «Anulado». No se puede deshacer; si hace falta, lo
        podés cargar de nuevo.
      </p>
      @if (aviso(); as a) {
        <p class="aviso" role="alert">{{ a }}</p>
      }
      <div class="acciones">
        <button type="button" class="secundario" (click)="cerrar()">Cancelar</button>
        <button
          type="button"
          class="principal rojo"
          [disabled]="trabajando()"
          (click)="confirmar()"
        >
          Anular
        </button>
      </div>
    </dialog>
  `,
  styleUrl: '../insumos/ventana.scss',
  styles: `
    h3 {
      margin: 1rem 0 0;
      font-size: 1rem;
    }
    .cambios {
      margin: 0.8rem 0;
      padding-left: 1.1rem;
      max-height: 40dvh;
      overflow-y: auto;
      line-height: 1.6;
      overflow-wrap: anywhere;
    }
  `,
})
export class Anular {
  private readonly servicio = inject(ServicioComprobantes);
  private readonly ventana = viewChild.required<ElementRef<HTMLDialogElement>>('ventana');

  readonly id = input.required<string>();
  readonly nombre = input.required<string>();
  readonly precios = input.required<PrecioDeCompra[]>();
  readonly stock = input.required<StockDeCompra[]>();
  readonly moneda = input.required<string>();
  readonly pedido = input<{ enviado: string } | null>(null);
  readonly hecho = output<void>();
  readonly cerrado = output<void>();
  readonly trabajando = signal(false);
  readonly aviso = signal<string | null>(null);
  readonly cambios = computed(() => this.precios().map((p) => consecuencia(p, this.moneda())));

  readonly bajas = computed(() => this.stock().map(bajaDeStock));

  /** Los que cambian de precio. */
  readonly insumos = computed(() =>
    this.precios()
      .filter((p) => p.vigente !== p.alAnular)
      .map((p) => p.insumoId),
  );

  constructor() {
    afterNextRender(() => this.ventana().nativeElement.showModal());
  }

  cerrar(): void {
    this.ventana().nativeElement.close();
  }

  confirmar(): void {
    this.trabajando.set(true);
    this.aviso.set(null);
    this.servicio.anular(this.id()).subscribe({
      next: () => {
        this.hecho.emit();
        this.cerrar();
      },
      error: (e: HttpErrorResponse) => {
        this.trabajando.set(false);
        this.aviso.set(fallaDe(e).texto);
      },
    });
  }
}
