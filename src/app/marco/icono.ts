import { Component, computed, input } from '@angular/core';
import { ICONOS } from './iconos';

/** Ícono de línea decorativo: el texto o el aria-label lo pone quien lo usa. */
@Component({
  selector: 'app-icono',
  template: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path
      [attr.d]="trazo()"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>`,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }
    svg {
      width: 1.25em;
      height: 1.25em;
    }
  `,
})
export class Icono {
  readonly nombre = input.required<string>();
  readonly trazo = computed(() => ICONOS[this.nombre()]);
}
