import { Component, computed, input } from '@angular/core';
import { precioEnMoneda } from '../insumos/numeros';
import { CompraProveedor } from './servicio-proveedores';

/** Compras del último mes por proveedor, en barras con su importe (Figma 11). */
@Component({
  selector: 'app-compras',
  template: `
    <h2>Compras del último mes por proveedor</h2>
    <ul>
      @for (c of barras(); track c.id) {
        <li [class.elegido]="c.id === elegido()">
          <span class="nombre">{{ c.razonSocial }}</span>
          <span class="pista"><span class="barra" [style.width.%]="c.porcentaje"></span></span>
          <strong>{{ c.importe }}</strong>
        </li>
      } @empty {
        <li class="vacio">
          Cuando confirmes facturas, acá vas a ver cuánto le compraste a cada proveedor.
        </li>
      }
    </ul>
  `,
  styles: `
    h2 {
      font-size: 1.15rem;
      margin: 1.8rem 0 1rem;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 2.2fr) auto;
      align-items: center;
      gap: 0.3rem 1rem;
      padding: 0.45rem 0;
      font-size: 0.92rem;
    }
    li.vacio {
      display: block;
      color: var(--texto-suave);
      line-height: 1.5;
    }
    .nombre {
      overflow-wrap: anywhere;
    }
    .pista {
      height: 0.7rem;
      background: var(--pista);
      border-radius: 4px;
    }
    .barra {
      display: block;
      height: 100%;
      min-width: 2px;
      background: var(--petroleo-linea);
      border-radius: 0 4px 4px 0;
    }
    .elegido .barra {
      background: var(--naranja);
    }
    strong {
      min-width: 6.5rem;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    @media (max-width: 600px) {
      li {
        grid-template-columns: minmax(0, 1fr) auto;
      }
      .pista {
        grid-area: 2 / 1 / 3 / 3;
      }
    }
  `,
})
export class Compras {
  readonly compras = input.required<CompraProveedor[]>();
  readonly moneda = input.required<string>();
  readonly elegido = input<string | null>(null);

  readonly barras = computed(() => {
    const mayor = Math.max(...this.compras().map((c) => c.total));
    return this.compras().map((c) => ({
      ...c,
      porcentaje: (c.total / mayor) * 100,
      importe: precioEnMoneda(c.total, this.moneda()),
    }));
  });
}
