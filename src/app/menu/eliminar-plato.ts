import { HttpErrorResponse } from '@angular/common/http';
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
import { fallaDe } from '../insumos/errores';
import { ServicioPlatos } from './servicio-platos';

/** Confirmación para eliminar un plato (PC-1). */
@Component({
  selector: 'app-eliminar-plato',
  template: `
    <dialog #ventana aria-labelledby="titulo-eliminar" (close)="cerrado.emit()">
      <h2 id="titulo-eliminar">¿Eliminar «{{ nombre() }}»?</h2>
      <p class="ayuda">
        Se borra con su receta y su historial de costos. No se puede deshacer. Si solo salió de la
        carta, marcalo como inactivo.
      </p>
      @if (aviso(); as a) {
        <p class="aviso" role="alert">{{ a }}</p>
      }
      <div class="acciones">
        <button type="button" class="secundario" (click)="cerrar()">Cancelar</button>
        <button
          type="button"
          class="principal rojo"
          [disabled]="eliminando() || aviso()"
          (click)="eliminar()"
        >
          {{ eliminando() ? 'Eliminando…' : 'Eliminar' }}
        </button>
      </div>
    </dialog>
  `,
  styleUrl: '../insumos/ventana.scss',
})
export class EliminarPlato {
  private readonly servicio = inject(ServicioPlatos);
  private readonly ventana = viewChild.required<ElementRef<HTMLDialogElement>>('ventana');

  readonly id = input.required<string>();
  readonly nombre = input.required<string>();
  readonly eliminado = output<void>();
  readonly cerrado = output<void>();
  readonly eliminando = signal(false);
  readonly aviso = signal<string | null>(null);

  constructor() {
    afterNextRender(() => this.ventana().nativeElement.showModal());
  }

  cerrar(): void {
    this.ventana().nativeElement.close();
  }

  eliminar(): void {
    this.eliminando.set(true);
    this.servicio.eliminar(this.id()).subscribe({
      next: () => {
        this.cerrar();
        this.eliminado.emit();
      },
      error: (e: HttpErrorResponse) => {
        this.eliminando.set(false);
        this.aviso.set(fallaDe(e).texto);
      },
    });
  }
}
