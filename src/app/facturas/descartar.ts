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
import { ServicioComprobantes } from './servicio-comprobantes';

/** Confirmación para descartar un comprobante (ID-2.1). */
@Component({
  selector: 'app-descartar',
  template: `
    <dialog #ventana aria-labelledby="titulo-descartar" (close)="cerrado.emit()">
      <h2 id="titulo-descartar">¿Descartar «{{ nombre() }}»?</h2>
      <p class="ayuda">
        Se borran el comprobante y su archivo. Tus costos y tu stock no cambian. No se puede
        deshacer.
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
          Descartar
        </button>
      </div>
    </dialog>
  `,
  styleUrl: '../insumos/ventana.scss',
})
export class Descartar {
  private readonly servicio = inject(ServicioComprobantes);
  private readonly ventana = viewChild.required<ElementRef<HTMLDialogElement>>('ventana');

  readonly id = input.required<string>();
  readonly nombre = input.required<string>();
  readonly hecho = output<void>();
  readonly cerrado = output<void>();
  readonly trabajando = signal(false);
  readonly aviso = signal<string | null>(null);

  constructor() {
    afterNextRender(() => this.ventana().nativeElement.showModal());
  }

  cerrar(): void {
    this.ventana().nativeElement.close();
  }

  confirmar(): void {
    this.trabajando.set(true);
    this.aviso.set(null);
    this.servicio.descartar(this.id()).subscribe({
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
