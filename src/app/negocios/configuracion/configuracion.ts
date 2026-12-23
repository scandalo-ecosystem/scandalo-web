import { Component, effect, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NOMBRE_PLAN, ServicioNegocios } from '../servicio-negocios';

/** Configuración del negocio: datos, usuarios y plan (Figma 15, SG-2, SG-6, SG-8). Solo el Dueño. */
@Component({
  selector: 'app-configuracion',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    @if (negocio(); as n) {
      <div class="encabezado">
        <div>
          <h1>Configuración del negocio</h1>
          <p>{{ n.nombre }} · los datos del negocio, el plan y quiénes trabajan en él.</p>
        </div>
        <span class="etiqueta">{{ nombrePlan[n.plan] }}</span>
      </div>
    }
    <nav aria-label="Configuración del negocio">
      @for (p of pestanas; track p.ruta) {
        <a
          [routerLink]="'/negocio/' + p.ruta"
          routerLinkActive="activa"
          ariaCurrentWhenActive="page"
          >{{ p.texto }}</a
        >
      }
    </nav>
    <router-outlet />
  `,
  styleUrl: './configuracion.scss',
})
export class ConfiguracionPage {
  readonly negocio = inject(ServicioNegocios).activo;
  readonly nombrePlan = NOMBRE_PLAN;
  readonly pestanas = [
    { ruta: 'datos', texto: 'Datos del negocio' },
    { ruta: 'usuarios', texto: 'Usuarios' },
    { ruta: 'plan', texto: 'Plan' },
  ];

  constructor() {
    const router = inject(Router);
    effect(() => {
      // Al cambiar de negocio en el menú, esta pantalla puede no ser para quien la mira.
      const n = this.negocio();
      if (n && n.rol !== 'DUENO') void router.navigateByUrl('/dashboard');
    });
  }
}
