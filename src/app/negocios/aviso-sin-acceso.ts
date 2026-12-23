import { Component, inject } from '@angular/core';
import { ServicioNegocios } from './servicio-negocios';

/** Le dice a la persona por qué salió del negocio, en la pantalla a la que haya llegado (CU-05, S-2). */
@Component({
  selector: 'app-aviso-sin-acceso',
  template: `
    @if (negocios.sinAcceso(); as nombre) {
      <div role="alert">
        <p>Ya no tenés acceso a {{ nombre }}. Si es un error, hablá con el Dueño del negocio.</p>
        <button type="button" (click)="negocios.sinAcceso.set(null)">Entendido</button>
      </div>
    }
  `,
  styles: `
    div {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 0.4rem 1.2rem;
      padding: 0.7rem 1rem;
      background: var(--ambar-fondo);
      color: var(--ambar);
    }

    p {
      margin: 0;
      line-height: 1.5;
      overflow-wrap: anywhere;
    }

    button {
      min-height: 2.4rem;
      padding: 0 1rem;
      font: inherit;
      font-weight: 600;
      color: inherit;
      background: none;
      border: 1px solid currentColor;
      border-radius: var(--radio);
      cursor: pointer;
    }
  `,
})
export class AvisoSinAcceso {
  protected readonly negocios = inject(ServicioNegocios);
}
