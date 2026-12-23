import { Component, computed, inject, input } from '@angular/core';
import { Icono } from '../marco/icono';
import { ServicioTema } from './servicio-tema';

/** Botón compacto o con texto para alternar entre modo claro y modo oscuro. */
@Component({
  selector: 'app-boton-tema',
  imports: [Icono],
  template: `
    <button
      type="button"
      [class.con-texto]="conTexto()"
      [attr.aria-label]="etiqueta()"
      [attr.title]="etiqueta()"
      [attr.aria-pressed]="tema.oscuro()"
      (click)="tema.alternar()"
    >
      <app-icono [nombre]="tema.oscuro() ? 'sol' : 'luna'" />
      @if (conTexto()) {
        <span>{{ tema.oscuro() ? 'Modo claro' : 'Modo oscuro' }}</span>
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
      gap: 0.8rem;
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

    button.con-texto {
      width: 100%;
      height: auto;
      justify-content: flex-start;
      padding: 0.65rem 0.8rem;
      border: none;
      border-radius: var(--radio);
      background: none;
      color: var(--texto-suave);

      &:hover {
        color: var(--texto);
        background: var(--superficie-hover);
      }
    }
  `,
})
export class BotonTema {
  protected readonly tema = inject(ServicioTema);
  readonly conTexto = input(false);
  readonly etiqueta = computed(() =>
    this.tema.oscuro() ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro',
  );
}
