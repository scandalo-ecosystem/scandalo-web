import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** «Alertas» y «Reportes», las dos mitades de la pantalla (Figma 13). */
@Component({
  selector: 'app-pestanas',
  imports: [RouterLink],
  template: `
    <nav aria-label="Alertas y reportes">
      <a routerLink="/reportes" [attr.aria-current]="actual() === 'alertas' ? 'page' : null"
        >Alertas</a
      >
      <a
        routerLink="/reportes/costos-margenes"
        [attr.aria-current]="actual() === 'reportes' ? 'page' : null"
        >Reportes</a
      >
    </nav>
  `,
  styles: `
    nav {
      display: flex;
      gap: 1.8rem;
      margin-bottom: 1.4rem;
      border-bottom: 1px solid var(--borde);
    }
    a {
      display: inline-flex;
      align-items: center;
      min-height: 2.9rem;
      color: var(--texto-suave);
      text-decoration: none;
      border-bottom: 3px solid transparent;
    }
    a[aria-current] {
      color: var(--naranja-texto);
      font-weight: 600;
      border-color: var(--naranja);
    }
  `,
})
export class Pestanas {
  readonly actual = input.required<'alertas' | 'reportes'>();
}
