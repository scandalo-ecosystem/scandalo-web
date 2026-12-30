import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** Error al cargar una pantalla: dice qué faltó y, sin conexión, la causa más probable. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-error-carga',
  host: { role: 'alert' },
  template: `
    @if (sinConexion()) {
      No pudimos cargar {{ que() }}: parece que no tenés conexión.
    } @else {
      No pudimos cargar {{ que() }}. Probá de nuevo en un momento.
    }
    <button type="button" (click)="reintentar.emit()">Reintentar</button>
  `,
  styles: `
    :host {
      display: block;
    }

    button {
      font: inherit;
      font-weight: 600;
      color: var(--naranja-texto);
      text-decoration: underline;
      background: none;
      border: none;
      cursor: pointer;
    }
  `,
})
export class ErrorCarga {
  /** Qué no se pudo cargar, con su artículo: «tus platos», «el reporte». */
  readonly que = input.required<string>();
  readonly reintentar = output<void>();

  protected sinConexion(): boolean {
    return typeof navigator !== 'undefined' && navigator.onLine === false;
  }
}
