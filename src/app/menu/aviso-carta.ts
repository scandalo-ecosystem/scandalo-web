import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EMPTY, catchError } from 'rxjs';
import { CartaEnCurso, ServicioCartas } from './servicio-cartas';

/** Franja del Menú con la carta que se está importando (PC-6). */
@Component({
  selector: 'app-aviso-carta',
  imports: [RouterLink],
  template: `
    <div role="status">
      @if (carta(); as c) {
        <p>
          @switch (c.estado) {
            @case ('LEYENDO') {
              Estamos leyendo tu carta. Te avisamos acá cuando esté para revisar.
              <a routerLink="/menu/importar">Ver</a>
            }
            @case ('POR_REVISAR') {
              Tu carta ya está leída. Revisala para crear los platos.
              <a routerLink="/menu/importar">Revisar la carta</a>
            }
            @default {
              No pudimos importar tu carta.
              <a routerLink="/menu/importar">Ver qué pasó</a>
            }
          }
        </p>
      }
    </div>
  `,
  styles: `
    p {
      margin: 0 0 1.2rem;
      padding: 0.8rem 1rem;
      line-height: 1.5;
      color: var(--ambar-oscuro);
      background: var(--ambar-fondo);
      border-radius: 10px;
    }
    a {
      font-weight: 600;
      color: inherit;
      white-space: nowrap;
    }
  `,
})
export class AvisoCarta {
  readonly carta = signal<CartaEnCurso | null>(null);

  constructor() {
    // Sin este dato el Menú funciona igual.
    inject(ServicioCartas)
      .seguir()
      .pipe(
        catchError(() => EMPTY),
        takeUntilDestroyed(),
      )
      .subscribe((c) => this.carta.set(c));
  }
}
