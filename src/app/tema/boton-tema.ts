import { Component, computed, inject, input } from '@angular/core';
import { Icono } from '../marco/icono';
import { ServicioTema } from './servicio-tema';

/** Botón compacto o interruptor deslizante para alternar entre modo claro y modo oscuro. */
@Component({
  selector: 'app-boton-tema',
  imports: [Icono],
  template: `
    <button
      type="button"
      [class.deslizante]="deslizante()"
      [attr.aria-label]="etiqueta()"
      [attr.title]="etiqueta()"
      [attr.aria-pressed]="tema.oscuro()"
      (click)="tema.alternar()"
    >
      @if (deslizante()) {
        <span class="perilla"><app-icono [nombre]="tema.oscuro() ? 'luna' : 'sol'" /></span>
      } @else {
        <app-icono [nombre]="tema.oscuro() ? 'sol' : 'luna'" />
      }
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
    }

    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 2.6rem;
      height: 2.6rem;
      padding: 0;
      border: 1px solid var(--borde);
      border-radius: 50%;
      background: var(--superficie-hover);
      color: var(--texto-suave);
      font: inherit;
      cursor: pointer;

      &:hover {
        color: var(--texto);
        background: var(--superficie-activa);
      }

      &:focus-visible {
        outline: 2px solid var(--naranja);
        outline-offset: 2px;
      }
    }

    button.deslizante {
      justify-content: flex-start;
      width: 3.6rem;
      height: 2rem;
      padding: 0 0.2rem;
      border-radius: 999px;
    }

    .perilla {
      display: grid;
      place-items: center;
      width: 1.5rem;
      height: 1.5rem;
      border-radius: 50%;
      background: var(--naranja-boton);
      color: #fff;
      font-size: max(0.8rem, var(--letra-minima));
      transition: transform 0.2s;
    }

    button[aria-pressed='true'] .perilla {
      transform: translateX(1.55rem);
    }

    @media (prefers-reduced-motion: reduce) {
      .perilla {
        transition: none;
      }
    }
  `,
})
export class BotonTema {
  protected readonly tema = inject(ServicioTema);
  readonly deslizante = input(false);
  readonly etiqueta = computed(() =>
    this.tema.oscuro() ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro',
  );
}
