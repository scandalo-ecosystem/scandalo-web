import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type TamanoCargando = 'pantalla' | 'bloque' | 'en-linea';

/**
 * Indicador de carga de Scandalo: el tenedor y el cuchillo quietos y el círculo girando en el medio.
 * El texto visible, si hace falta, va como contenido; `texto` es lo que anuncia el lector de pantalla.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-cargando',
  host: { '[class]': '"tamano-" + tamano()' },
  template: `
    <span class="indicador" role="status">
      <span class="cubiertos" aria-hidden="true">
        <img class="solo-claro" src="cargando/tenedor.png" alt="" width="42" height="249" />
        <img class="solo-oscuro" src="cargando/tenedor-oscuro.png" alt="" width="42" height="249" />
        <img
          class="solo-claro circulo"
          src="cargando/circulo.png"
          alt=""
          width="256"
          height="256"
        />
        <img
          class="solo-oscuro circulo"
          src="cargando/circulo-oscuro.png"
          alt=""
          width="256"
          height="256"
        />
        <img class="solo-claro" src="cargando/cuchillo.png" alt="" width="40" height="249" />
        <img
          class="solo-oscuro"
          src="cargando/cuchillo-oscuro.png"
          alt=""
          width="40"
          height="249"
        />
      </span>
      <span class="oculto">{{ texto() }}</span>
      <span class="mensaje"><ng-content /></span>
    </span>
  `,
  styles: `
    :host {
      --d: 4.5rem;
      display: block;
      text-align: center;
    }
    :host(.tamano-pantalla) {
      --d: 6rem;
      padding: 4rem 1.5rem;
    }
    :host(.tamano-bloque) {
      padding: 2rem 1rem;
    }
    :host(.tamano-en-linea) {
      --d: 1.25em;
      display: inline-block;
      vertical-align: middle;
    }
    .indicador {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      gap: 1rem;
      color: var(--texto-suave);
    }
    :host(.tamano-en-linea) .indicador {
      flex-direction: row;
      gap: 0.5em;
    }
    .cubiertos {
      display: inline-flex;
      align-items: flex-start;
      gap: calc(var(--d) * 0.14);
      line-height: 0;
    }
    .cubiertos img {
      display: block;
      height: calc(var(--d) * 0.97);
      width: auto;
    }
    .cubiertos img.circulo {
      height: var(--d);
      animation: giro 1.2s linear infinite;
    }
    .mensaje:empty {
      display: none;
    }
    .oculto {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    @keyframes giro {
      to {
        transform: rotate(360deg);
      }
    }
    @keyframes latido {
      50% {
        opacity: 0.45;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .cubiertos img.circulo {
        animation: latido 2s ease-in-out infinite;
      }
    }
  `,
})
export class Cargando {
  readonly tamano = input<TamanoCargando>('bloque');
  readonly texto = input('Cargando');
}
