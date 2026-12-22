import { Component, inject } from '@angular/core';
import { ServicioNegocios } from '../negocios/servicio-negocios';

/** Dashboard provisorio (alta-del-negocio). La iteración 7 lo reemplaza por RD-1. */
@Component({
  selector: 'app-dashboard',
  template: `
    <h1>Dashboard</h1>
    <p class="subtitulo">Resumen financiero de {{ negocios.activo()?.nombre }}</p>
    <p class="vacio">Todavía no hay datos para mostrar.</p>
  `,
  styleUrl: './pagina.scss',
})
export class DashboardPage {
  protected readonly negocios = inject(ServicioNegocios);
}
