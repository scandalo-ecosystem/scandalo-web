import { Component, computed, input, output } from '@angular/core';

/** Números del paginado: el primero, el último y los vecinos del actual; null es «…». */
export function paginasVisibles(actual: number, total: number): (number | null)[] {
  const desde = Math.max(1, Math.min(actual - 1, total - 2));
  const visibles = [1, desde, desde + 1, desde + 2, total].filter((n) => n >= 1 && n <= total);
  const unicas = [...new Set(visibles)].sort((a, b) => a - b);
  return unicas.flatMap((n, i) => (i && n - unicas[i - 1] > 1 ? [null, n] : [n]));
}

/** «Mostrando 1-8 de 128 insumos» y los botones de página (Figma 08). */
@Component({
  selector: 'app-paginado',
  template: `
    <p role="status">{{ rango() }}</p>
    @if (paginas().length > 1) {
      <nav aria-label="Páginas">
        @for (n of paginas(); track $index) {
          @if (n) {
            <button
              type="button"
              [attr.aria-label]="'Página ' + n"
              [attr.aria-current]="n === pagina() ? 'page' : null"
              (click)="ir.emit(n)"
            >
              {{ n }}
            </button>
          } @else {
            <span>…</span>
          }
        }
      </nav>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.8rem;
      margin-top: 1.2rem;
      color: var(--texto-suave);
    }
    p {
      margin: 0;
    }
    button {
      min-width: 2.5rem;
      height: 2.5rem;
      font: inherit;
      color: var(--texto);
      cursor: pointer;
      background: none;
      border: none;
      border-radius: 8px;
    }
    button[aria-current] {
      background: var(--naranja-boton);
      color: #fff;
      font-weight: 600;
    }
  `,
})
export class Paginado {
  readonly pagina = input.required<number>();
  readonly total = input.required<number>();
  readonly porPagina = input.required<number>();
  /** Singular y plural de lo que se cuenta. */
  readonly nombres = input.required<[string, string]>();
  readonly ir = output<number>();

  readonly paginas = computed(() =>
    paginasVisibles(this.pagina(), Math.ceil(this.total() / this.porPagina())),
  );
  readonly rango = computed(() => {
    const desde = (this.pagina() - 1) * this.porPagina() + 1;
    const hasta = Math.min(desde + this.porPagina() - 1, this.total());
    return `Mostrando ${desde}-${hasta} de ${this.total()} ${this.nombres()[this.total() === 1 ? 0 : 1]}`;
  });
}
