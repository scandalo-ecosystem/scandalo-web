import { Component, ElementRef, afterNextRender, output, viewChild } from '@angular/core';

/** Confirmación para eliminar un borrador (PP-3). */
@Component({
  selector: 'app-eliminar-pedido',
  template: `
    <dialog #ventana aria-labelledby="titulo-eliminar" (close)="respuesta.emit(elimina)">
      <h2 id="titulo-eliminar">¿Eliminar este borrador?</h2>
      <p class="ayuda">El pedido no se envió. No se puede deshacer.</p>
      <div class="acciones">
        <button type="button" class="secundario" (click)="cerrar(false)">Cancelar</button>
        <button type="button" class="principal rojo" (click)="cerrar(true)">Eliminar</button>
      </div>
    </dialog>
  `,
  styleUrl: '../insumos/ventana.scss',
})
export class EliminarPedido {
  private readonly ventana = viewChild.required<ElementRef<HTMLDialogElement>>('ventana');

  readonly respuesta = output<boolean>();
  protected elimina = false;

  constructor() {
    afterNextRender(() => this.ventana().nativeElement.showModal());
  }

  cerrar(elimina: boolean): void {
    this.elimina = elimina;
    this.ventana().nativeElement.close();
  }
}
