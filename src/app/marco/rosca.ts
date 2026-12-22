import { Component, computed, input } from '@angular/core';

export interface ParteRosca {
  color: string;
  valor: number;
}

const RADIO = 42;
const LARGO = 2 * Math.PI * RADIO;
/** Separación entre partes, en unidades del dibujo. */
const HUECO = 1.5;

/** Gráfico circular decorativo: los nombres y valores van escritos al lado, en una lista. */
@Component({
  selector: 'app-rosca',
  template: `
    <svg viewBox="0 0 110 110" aria-hidden="true">
      @for (a of arcos(); track $index) {
        <circle
          cx="55"
          cy="55"
          r="42"
          fill="none"
          stroke-width="17"
          transform="rotate(-90 55 55)"
          [attr.stroke]="a.color"
          [attr.stroke-dasharray]="a.largo + ' ' + a.resto"
          [attr.stroke-dashoffset]="a.inicio"
        />
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
      flex: none;
      width: 7.5rem;
    }
    svg {
      display: block;
    }
  `,
})
export class Rosca {
  readonly partes = input.required<ParteRosca[]>();

  readonly arcos = computed(() => {
    const conDatos = this.partes().filter((p) => p.valor > 0);
    const total = conDatos.reduce((suma, p) => suma + p.valor, 0);
    const hueco = conDatos.length > 1 ? HUECO : 0;
    let recorrido = 0;
    return conDatos.map((p) => {
      const tramo = (p.valor / total) * LARGO;
      const largo = Math.max(tramo - hueco, 0.5);
      const arco = { color: p.color, largo, resto: LARGO - largo, inicio: -recorrido };
      recorrido += tramo;
      return arco;
    });
  });
}
