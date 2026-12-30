import { Component, computed, inject } from '@angular/core';
import { ServicioNegocios } from '../negocios/servicio-negocios';

export const AVISO_PLAN =
  'Esta función es del plan avanzado. El Dueño puede cambiar el plan del negocio.';

/**
 * Envuelve una función del plan avanzado (SG-8, Manual 2.2): con plan avanzado la muestra; con plan
 * básico la reemplaza por la etiqueta «Plan avanzado» y el aviso. El backend la bloquea igual (403).
 */
@Component({
  selector: 'app-plan-avanzado',
  template: `
    @if (habilitada()) {
      <ng-content />
    } @else {
      <div class="bloqueada" role="note">
        <span class="etiqueta">Plan avanzado</span>
        <p>{{ aviso }}</p>
      </div>
    }
  `,
  styles: `
    .bloqueada {
      border: 1px dashed var(--borde);
      border-radius: var(--radio);
      padding: 1rem 1.2rem;
      color: var(--texto-suave);
    }
    .etiqueta {
      display: inline-block;
      background: var(--petroleo);
      color: #fff;
      font-size: max(0.75rem, var(--letra-minima));
      font-weight: 600;
      border-radius: 999px;
      padding: 0.2rem 0.7rem;
    }
    p {
      margin: 0.6rem 0 0;
    }
  `,
})
export class PlanAvanzado {
  private readonly negocios = inject(ServicioNegocios);
  readonly aviso = AVISO_PLAN;
  readonly habilitada = computed(() => this.negocios.activo()?.plan === 'AVANZADO');
}
