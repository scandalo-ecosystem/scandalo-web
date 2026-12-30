import { Component, computed, input } from '@angular/core';
import { Rosca } from '../marco/rosca';
import { porcentaje } from './porcentaje';
import { ItemCosteado } from './servicio-platos';

/** Los que más pesan, en este orden; validados para daltonismo. El gris queda para «Otros». */
const COLORES = [
  'var(--grafico-azul)',
  'var(--grafico-naranja)',
  'var(--grafico-verde)',
  'var(--grafico-petroleo)',
];
const GRIS = 'var(--grafico-gris)';

/** Qué insumos pesan más en el costo del plato (Figma 10, Manual 8.2). */
@Component({
  selector: 'app-composicion',
  imports: [Rosca],
  template: `
    <app-rosca [partes]="partes()" />
    <ul>
      @for (p of partes(); track $index) {
        <li>
          <span class="punto" [style.background]="p.color"></span>
          <span>{{ p.nombre }}</span>
          <strong>{{ p.texto }}</strong>
        </li>
      }
    </ul>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 1rem;
    }
    ul {
      flex: 1 1 12rem;
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      padding: 0.25rem 0;
      font-size: 0.92rem;
      overflow-wrap: anywhere;
    }
    strong {
      margin-left: auto;
    }
    .punto {
      flex: none;
      width: 0.7rem;
      height: 0.7rem;
      border-radius: 50%;
    }
  `,
})
export class Composicion {
  /** Con costo todos, en cualquier orden. */
  readonly items = input.required<ItemCosteado[]>();

  readonly partes = computed(() => {
    const total = this.items().reduce((s, i) => s + (i.costo ?? 0), 0);
    const orden = [...this.items()].sort((a, b) => (b.costo ?? 0) - (a.costo ?? 0));
    const solos = orden.length > COLORES.length + 1 ? COLORES.length : COLORES.length + 1;
    const partes = orden.slice(0, solos).map((i, n) => ({
      nombre: i.nombre,
      color: COLORES[n] ?? GRIS,
      valor: i.costo ?? 0,
    }));
    const resto = orden.slice(solos);
    if (resto.length) {
      partes.push({
        nombre: `Otros (${resto.length} insumos)`,
        color: GRIS,
        valor: resto.reduce((s, i) => s + (i.costo ?? 0), 0),
      });
    }
    return partes.map((p) => ({ ...p, texto: porcentaje(total ? (p.valor / total) * 100 : 0) }));
  });
}
