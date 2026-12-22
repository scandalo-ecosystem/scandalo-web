import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { ServicioSesion, Usuario } from '../sesion/sesion';

/**
 * Inicio provisorio después de ingresar (ingreso-con-correo). El cambio alta-del-negocio lo reemplaza
 * por el alta del negocio o el menú lateral.
 */
@Component({
  selector: 'app-inicio',
  template: `
    <main class="inicio">
      <img src="logo-scandalo.png" alt="Scandalo" width="96" height="82" />
      <h1>Hola{{ usuario()?.nombre ? ', ' + usuario()?.nombre : '' }}</h1>
      <p>Ingresaste a Scandalo.</p>
      <button type="button" (click)="sesion.salir()">Cerrar sesión</button>
    </main>
  `,
  styles: `
    .inicio {
      max-width: 520px;
      margin: 12vh auto;
      padding: 0 1.5rem;
      text-align: center;
    }
    button {
      background: none;
      border: 1px solid var(--borde);
      border-radius: var(--radio);
      padding: 0.7rem 1.2rem;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
  `,
})
export class InicioPage {
  protected readonly sesion = inject(ServicioSesion);
  readonly usuario = toSignal(
    this.sesion.usuario().pipe(catchError(() => of(null as Usuario | null))),
    {
      initialValue: null,
    },
  );
}
