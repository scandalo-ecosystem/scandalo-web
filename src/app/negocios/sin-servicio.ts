import { DOCUMENT } from '@angular/common';
import { Component, inject } from '@angular/core';
import { DisenoCuenta } from '../cuenta/diseno/diseno-cuenta';

/** El servidor no respondió con la sesión abierta: avisa y deja reintentar sin cerrarla. */
@Component({
  selector: 'app-sin-servicio',
  imports: [DisenoCuenta],
  template: `
    <app-diseno-cuenta>
      <p class="error" role="alert">
        No pudimos completar la acción. Intentá nuevamente en unos minutos.
      </p>
      <button type="button" class="principal" (click)="reintentar()">Reintentar</button>
    </app-diseno-cuenta>
  `,
  styleUrl: '../cuenta/registro/registro.scss',
})
export class SinServicioPage {
  private readonly documento = inject(DOCUMENT);

  reintentar(): void {
    this.documento.location.reload();
  }
}
