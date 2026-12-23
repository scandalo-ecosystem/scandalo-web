import { Component, computed, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EMPTY, catchError } from 'rxjs';
import { Icono } from '../marco/icono';
import { MargenReal } from './margen';
import { ConsultaPlatos, PanelesDeMargen, ServicioPlatos } from './servicio-platos';

/** Platos con menor y con mayor margen (Figma 09, Manual 8). Sin datos, o si no cargan, no se ve. */
@Component({
  selector: 'app-margenes',
  imports: [Icono, MargenReal, RouterLink],
  template: `
    @for (panel of paneles(); track panel.orden) {
      <section [attr.aria-labelledby]="panel.orden">
        <h2 [id]="panel.orden">{{ panel.titulo }}</h2>
        <ul>
          @for (p of panel.platos; track p.id) {
            <li>
              <span class="foto">
                @if (p.foto && !sinFoto().includes(p.id)) {
                  <img [src]="p.foto" alt="" (error)="sinFoto.set([...sinFoto(), p.id])" />
                } @else {
                  <app-icono nombre="menu" />
                }
              </span>
              <a [routerLink]="['/menu', p.id]">{{ p.nombre }}</a>
              <strong><app-margen [margen]="p.margen" /></strong>
            </li>
          }
        </ul>
        <button type="button" (click)="verTodos.emit(panel.orden)">
          Ver todos <span aria-hidden="true">→</span>
        </button>
      </section>
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr));
      align-content: start;
      gap: 1.2rem;

      &:empty {
        display: none;
      }
    }
    section {
      min-width: 0;
      padding: 1.2rem 1.2rem 0.5rem;
      background: var(--superficie-suave);
      border-radius: 16px;
    }
    h2 {
      margin: 0 0 0.8rem;
      font-size: 1.05rem;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      gap: 0.7rem;
      min-height: 2.75rem;
    }
    a {
      flex: 1;
      min-width: 0;
      padding: 0.5rem 0;
      color: inherit;
      overflow-wrap: anywhere;
    }
    .foto {
      display: grid;
      place-items: center;
      flex: none;
      width: 2rem;
      height: 2rem;
      overflow: hidden;
      color: var(--naranja-texto);
      background: var(--durazno);
      border-radius: 50%;
    }
    img {
      width: 2rem;
      height: 2rem;
      object-fit: cover;
    }
    button {
      width: 100%;
      min-height: 2.75rem;
      margin-top: 0.5rem;
      font: inherit;
      font-size: 0.9rem;
      font-weight: 600;
      color: var(--naranja-texto);
      background: none;
      border: none;
      border-top: 1px solid var(--borde);
      cursor: pointer;
    }
  `,
})
export class Margenes {
  readonly verTodos = output<ConsultaPlatos['orden']>();

  private readonly datos = signal<PanelesDeMargen>({ menores: [], mayores: [] });
  readonly sinFoto = signal<string[]>([]);
  readonly paneles = computed(() =>
    [
      {
        orden: 'margen_asc' as const,
        titulo: 'Platos con menor margen',
        platos: this.datos().menores,
      },
      {
        orden: 'margen_desc' as const,
        titulo: 'Platos con mayor margen',
        platos: this.datos().mayores,
      },
    ].filter((p) => p.platos.length),
  );

  constructor() {
    inject(ServicioPlatos)
      .margenes()
      .pipe(
        catchError(() => EMPTY),
        takeUntilDestroyed(),
      )
      .subscribe((d) => this.datos.set(d));
  }
}
