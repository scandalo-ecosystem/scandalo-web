import { Component, ElementRef, afterNextRender, input, output, viewChild } from '@angular/core';

/** Pregunta antes de perder lo corregido. */
@Component({
  selector: 'app-salir',
  template: `
    <dialog #ventana aria-labelledby="titulo-salir" (close)="respuesta.emit(sale)">
      <h2 id="titulo-salir">¿Salir sin guardar?</h2>
      <p class="ayuda">{{ texto() }}</p>
      <div class="acciones">
        <button type="button" class="secundario" (click)="cerrar(true)">Salir sin guardar</button>
        <button type="button" class="principal" (click)="cerrar(false)">{{ seguir() }}</button>
      </div>
    </dialog>
  `,
  styleUrl: '../insumos/ventana.scss',
})
export class Salir {
  private readonly ventana = viewChild.required<ElementRef<HTMLDialogElement>>('ventana');

  readonly seguir = input('Seguir revisando');
  readonly texto = input('Se pierden los cambios que hiciste desde la última vez que guardaste.');
  readonly respuesta = output<boolean>();
  protected sale = false;

  constructor() {
    afterNextRender(() => this.ventana().nativeElement.showModal());
  }

  cerrar(sale: boolean): void {
    this.sale = sale;
    this.ventana().nativeElement.close();
  }
}
