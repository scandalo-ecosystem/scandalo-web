import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { EMPTY, catchError } from 'rxjs';
import { precioEnMoneda } from '../insumos/numeros';
import { nombreCategoria } from '../insumos/servicio-insumos';
import { Rosca } from '../marco/rosca';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { ServicioComprobantes } from './servicio-comprobantes';

/** De mayor a menor gasto. «Otros» y los impuestos van en gris: no son una categoría. */
const COLORES = [1, 2, 3, 4, 5, 6].map((n) => `var(--serie-${n})`);
const GRIS = 'var(--grafico-gris)';
const GRIS_FUERTE = 'var(--grafico-trazo)';

/** Gasto del mes por categoría (Figma 06, ID-5). Si no carga, el panel no aparece. */
@Component({
  selector: 'app-gasto',
  imports: [Rosca],
  template: `
    @if (datos(); as d) {
      <section aria-labelledby="titulo-gasto">
        <h2 id="titulo-gasto">Gasto por categoría (este mes)</h2>
        @if (d.total || d.partes.length) {
          <div class="circular">
            <app-rosca [partes]="partes()" />
            <ul>
              @for (p of partes(); track p.nombre) {
                <li>
                  <span class="punto" [style.background]="p.color"></span>
                  <span>{{ p.nombre }}: {{ importe(p.valor) }} ({{ p.porcentaje }}%)</span>
                </li>
              }
            </ul>
          </div>
          <p class="total">
            Total facturado: <strong>{{ importe(d.total) }}</strong>
          </p>
          @if (d.otrosConceptos < 0) {
            <p>Incluye {{ importe(-d.otrosConceptos) }} de descuentos.</p>
          }
          <p>Suma de las facturas confirmadas con fecha de este mes.</p>
        } @else {
          <p>Todavía no hay facturas confirmadas con fecha de este mes.</p>
        }
      </section>
    }
  `,
  styles: `
    section {
      height: 100%;
      padding: 1.4rem;
      background: var(--superficie-suave);
      border-radius: 16px;
    }
    h2 {
      font-size: 1.15rem;
      margin: 0 0 1rem;
    }
    .circular {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 1rem 1.4rem;
      margin-bottom: 1rem;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.2rem 0;
      font-size: 0.92rem;
    }
    .punto {
      flex: none;
      width: 0.7rem;
      height: 0.7rem;
      border-radius: 50%;
    }
    .total {
      font-size: 1rem;
      color: var(--texto);
    }
    p {
      margin: 0;
      font-size: 0.88rem;
      line-height: 1.5;
      color: var(--texto-suave);
    }
  `,
})
export class Gasto {
  private readonly negocios = inject(ServicioNegocios);
  readonly datos = toSignal(
    inject(ServicioComprobantes)
      .gasto()
      .pipe(catchError(() => EMPTY)),
  );

  readonly partes = computed(() => {
    const d = this.datos();
    if (!d) return [];
    const partes = d.partes.map((p, i) => ({
      nombre: nombreCategoria(p.categoria),
      color: p.categoria === 'OTROS' ? GRIS : COLORES[i],
      valor: p.monto,
      porcentaje: p.porcentaje,
    }));
    if (d.otrosConceptos > 0) {
      partes.push({
        nombre: 'IVA y otros conceptos',
        color: GRIS_FUERTE,
        valor: d.otrosConceptos,
        porcentaje: d.porcentajeOtrosConceptos,
      });
    }
    return partes;
  });

  importe(monto: number): string {
    return precioEnMoneda(monto, this.negocios.activo()?.moneda ?? 'ARS');
  }
}
