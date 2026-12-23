import { Component, inject, output, signal } from '@angular/core';
import { ServicioGoogle } from './servicio-google';

/** «Continuar con Google» y el separador (Figma 01 y 03). */
@Component({
  selector: 'app-boton-google',
  template: `
    <button type="button" [disabled]="yendo()" (click)="ir()">
      <span class="g" aria-hidden="true">G</span> Continuar con Google
    </button>
    <p class="separador"><span>o con tu correo</span></p>
  `,
  styles: `
    button {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.8rem;
      background: var(--superficie);
      color: var(--texto);
      border: 1px solid var(--borde);
      border-radius: var(--radio);
      font: inherit;
      font-weight: 600;
      padding: 0.9rem;
      cursor: pointer;

      &:hover:not(:disabled) {
        background: var(--superficie-hover);
      }
    }

    .g {
      color: #4285f4;
      font-size: 1.15rem;
      font-weight: 700;
    }

    .separador {
      display: flex;
      align-items: center;
      gap: 1.2rem;
      color: var(--texto-suave);
      font-size: 0.9rem;
      margin: 1.4rem 0 0.4rem;

      &::before,
      &::after {
        content: '';
        flex: 1;
        border-top: 1px solid var(--borde);
      }
    }
  `,
})
export class BotonGoogle {
  private readonly google = inject(ServicioGoogle);
  readonly fallo = output<void>();
  readonly yendo = signal(false);

  ir(): void {
    this.yendo.set(true);
    this.google.ir().catch(() => {
      this.yendo.set(false);
      this.fallo.emit();
    });
  }
}
