import { Component, ElementRef, afterNextRender, input, output, viewChild } from '@angular/core';

/** La factura y el remito de una misma compra suman stock una sola vez (IN-4). null: no confirma todavía. */
@Component({
  selector: 'app-ya-entro',
  template: `
    <dialog #ventana aria-labelledby="titulo-ya-entro" (close)="respuesta.emit(valor)">
      <h2 id="titulo-ya-entro">{{ pregunta() }}</h2>
      <p class="ayuda">
        Si es la misma compra, {{ factura() ? 'se actualizan los precios y ' : '' }}el stock no se
        suma dos veces.
      </p>
      <div class="acciones">
        <button type="button" class="secundario" (click)="cerrar(null)">Cancelar</button>
        <button type="button" class="secundario" (click)="cerrar(false)">No, es otra compra</button>
        <button type="button" class="principal" (click)="cerrar(true)">Sí, ya entró</button>
      </div>
    </dialog>
  `,
  styleUrl: '../insumos/ventana.scss',
  styles: `
    .acciones {
      flex-wrap: wrap;
    }
  `,
})
export class YaEntro {
  private readonly ventana = viewChild.required<ElementRef<HTMLDialogElement>>('ventana');

  readonly pregunta = input.required<string>();
  readonly factura = input.required<boolean>();
  readonly respuesta = output<boolean | null>();
  protected valor: boolean | null = null;

  constructor() {
    afterNextRender(() => this.ventana().nativeElement.showModal());
  }

  cerrar(valor: boolean | null): void {
    this.valor = valor;
    this.ventana().nativeElement.close();
  }
}
