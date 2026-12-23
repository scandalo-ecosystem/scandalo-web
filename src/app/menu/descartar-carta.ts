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
import { ServicioCartas } from './servicio-cartas';

/** Confirmación para descartar la carta que se está importando (PC-6). */
@Component({
  selector: 'app-descartar-carta',
  template: `
    <dialog #ventana aria-labelledby="titulo-descartar" (close)="cerrado.emit()">
      <h2 id="titulo-descartar">¿Descartar la carta?</h2>
      <p class="ayuda">
        Se borran el archivo y lo que se leyó. Los platos que ya tenés no cambian. No se puede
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
export class DescartarCarta {
  private readonly servicio = inject(ServicioCartas);
  private readonly ventana = viewChild.required<ElementRef<HTMLDialogElement>>('ventana');

  readonly id = input.required<string>();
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
      next: () => this.terminar(),
      error: (e: HttpErrorResponse) => {
        // Ya no estaba: es lo que se quería.
        if (e.status === 404) return this.terminar();
        this.trabajando.set(false);
        this.aviso.set(fallaDe(e).texto);
      },
    });
  }

  private terminar(): void {
    this.hecho.emit();
    this.cerrar();
  }
}
