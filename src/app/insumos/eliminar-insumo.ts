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
import { fallaDe } from './errores';
import { Insumo, ServicioInsumos } from './servicio-insumos';

/** Confirmación para eliminar un insumo; si está en uso, muestra en qué platos (IN-1). */
@Component({
  selector: 'app-eliminar-insumo',
  template: `
    <dialog #ventana aria-labelledby="titulo-eliminar" (close)="cerrado.emit()">
      <h2 id="titulo-eliminar">¿Eliminar «{{ insumo().nombre }}»?</h2>
      <p class="ayuda">
        Se borra de tu lista junto con sus ajustes de precio. No se puede deshacer.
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
  styleUrl: './ventana.scss',
})
export class EliminarInsumo {
  private readonly servicio = inject(ServicioInsumos);
  private readonly ventana = viewChild.required<ElementRef<HTMLDialogElement>>('ventana');

  readonly insumo = input.required<Insumo>();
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
    this.servicio.eliminar(this.insumo().id).subscribe({
      next: () => {
        this.eliminado.emit();
        this.cerrar();
      },
      error: (e: HttpErrorResponse) => {
        this.eliminando.set(false);
        this.aviso.set(fallaDe(e).texto);
      },
    });
  }
}
