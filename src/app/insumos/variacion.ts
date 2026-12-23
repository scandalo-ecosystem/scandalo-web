import { Component, computed, input } from '@angular/core';

const FORMATO = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
});

/** «+7,1%», «-3,1%», «0,0%», o «—» si no hay con qué comparar. */
export function textoVariacion(v: number | null | undefined): string {
  return v === null || v === undefined ? '—' : `${FORMATO.format(v)}%`;
}

/** Porcentaje de variación: rojo si aumentó y verde si bajó, siempre con el signo (IN-3). */
@Component({
  selector: 'app-variacion',
  template: `{{ texto() }}`,
  host: { '[class.sube]': '(valor() ?? 0) > 0', '[class.baja]': '(valor() ?? 0) < 0' },
  styles: `
    :host {
      color: var(--texto-suave);
      white-space: nowrap;
    }
    :host(.sube) {
      color: var(--error);
      font-weight: 600;
    }
    :host(.baja) {
      color: var(--exito);
      font-weight: 600;
    }
  `,
})
export class Variacion {
  readonly valor = input<number | null | undefined>(null);
  readonly texto = computed(() => textoVariacion(this.valor()));
}

/** Gráfico chico de la evolución; decorativo, porque el porcentaje va al lado. */
@Component({
  selector: 'app-evolucion',
  template: `
    @if (trazo(); as d) {
      <svg viewBox="0 0 80 26" aria-hidden="true">
        <path
          [attr.d]="d"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    }
  `,
  host: { '[class.sube]': '(variacion() ?? 0) > 0', '[class.baja]': '(variacion() ?? 0) < 0' },
  styles: `
    :host {
      display: inline-flex;
      color: var(--grafico-trazo);
    }
    :host(.sube) {
      color: var(--grafico-rojo);
    }
    :host(.baja) {
      color: var(--grafico-verde-trazo);
    }
    svg {
      width: 5rem;
      height: 1.6rem;
    }
  `,
})
export class Evolucion {
  readonly precios = input<number[]>([]);
  readonly variacion = input<number | null | undefined>(null);

  readonly trazo = computed(() => {
    const p = this.precios();
    if (!p.length) return null;
    const puntos = p.length === 1 ? [p[0], p[0]] : p;
    const min = Math.min(...puntos);
    const alto = Math.max(...puntos) - min;
    return puntos
      .map((v, i) => {
        const x = 2 + (i * 76) / (puntos.length - 1);
        const y = alto ? 23 - ((v - min) * 20) / alto : 13;
        return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join('');
  });
}
