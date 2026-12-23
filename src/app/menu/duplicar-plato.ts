import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  afterNextRender,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { fallaDe } from '../insumos/errores';
import { PlatoListado, ServicioPlatos } from './servicio-platos';

/** Elige qué plato copiar y abre la copia (Manual 8.4, PC-1). */
@Component({
  selector: 'app-duplicar-plato',
  template: `
    <dialog #ventana aria-labelledby="titulo-duplicar" (close)="cerrado.emit()">
      <h2 id="titulo-duplicar">Duplicar plato</h2>
      <p class="ayuda">La copia tiene la misma receta, sin la foto.</p>
      <label for="original">¿Qué plato querés copiar?</label>
      <select #original id="original" [disabled]="!platos()" (change)="elegido.set(original.value)">
        <option value="">{{ platos() ? 'Elegí un plato' : 'Cargando…' }}</option>
        @for (p of platos(); track p.id) {
          <option [value]="p.id">{{ p.nombre }}</option>
        }
      </select>
      @if (aviso(); as a) {
        <p class="aviso" role="alert">{{ a }}</p>
      }
      <div class="acciones">
        <button type="button" class="secundario" (click)="cerrar()">Cancelar</button>
        <button
          type="button"
          class="principal"
          [disabled]="trabajando() || !elegido()"
          (click)="duplicar()"
        >
          {{ trabajando() ? 'Duplicando…' : 'Duplicar' }}
        </button>
      </div>
    </dialog>
  `,
  styleUrl: '../insumos/ventana.scss',
})
export class DuplicarPlato {
  private readonly servicio = inject(ServicioPlatos);
  private readonly router = inject(Router);
  private readonly ventana = viewChild.required<ElementRef<HTMLDialogElement>>('ventana');

  readonly cerrado = output<void>();
  readonly platos = signal<PlatoListado[] | null>(null);
  readonly elegido = signal('');
  readonly trabajando = signal(false);
  readonly aviso = signal<string | null>(null);

  constructor() {
    afterNextRender(() => this.ventana().nativeElement.showModal());
    this.servicio.opciones('').subscribe({
      next: (p) => this.platos.set(p.platos),
      error: (e: HttpErrorResponse) => this.aviso.set(fallaDe(e).texto),
    });
  }

  cerrar(): void {
    this.ventana().nativeElement.close();
  }

  duplicar(): void {
    this.trabajando.set(true);
    this.aviso.set(null);
    this.servicio.duplicar(this.elegido()).subscribe({
      next: (p) => {
        this.cerrar();
        void this.router.navigate(['/menu', p.id]);
      },
      error: (e: HttpErrorResponse) => {
        this.trabajando.set(false);
        this.aviso.set(fallaDe(e).texto);
      },
    });
  }
}
