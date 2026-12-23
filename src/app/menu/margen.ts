import { Component, input } from '@angular/core';
import { porcentaje } from './porcentaje';
import { Margen, Nivel } from './servicio-platos';

/** Cómo queda el margen contra el objetivo. */
export const COMPARACION: Record<Nivel, string> = {
  EN_RANGO: 'en rango',
  BAJO: 'por debajo',
  CRITICO: 'muy por debajo',
};

/** Margen real con el color de su nivel (Manual 8, PC-5). */
@Component({
  selector: 'app-margen',
  template: `<span
    [class]="margen().nivel"
    [title]="margen().nivel ? 'Objetivo: ' + comparacion[margen().nivel!] : ''"
    >{{ porcentaje(margen().real) }}</span
  >`,
  styles: `
    span {
      color: var(--texto);
    }
    .EN_RANGO {
      color: var(--exito);
    }
    .BAJO {
      color: var(--naranja-texto);
    }
    .CRITICO {
      color: var(--error);
    }
  `,
})
export class MargenReal {
  readonly margen = input.required<Margen>();
  readonly comparacion = COMPARACION;
  readonly porcentaje = porcentaje;
}
