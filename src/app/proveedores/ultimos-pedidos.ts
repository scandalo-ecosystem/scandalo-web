import { DatePipe } from '@angular/common';
import { Component, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of, switchMap } from 'rxjs';
import { precioEnMoneda } from '../insumos/numeros';
import { ESTADOS, ServicioPedidos } from './servicio-pedidos';

/** Borradores y últimos pedidos a un proveedor (Figma 12, Manual 9.3). Sin ninguno no muestra nada. */
@Component({
  selector: 'app-ultimos-pedidos',
  imports: [DatePipe, RouterLink],
  template: `
    @if (pedidos(); as l) {
      @if (l.length) {
        <h3>{{ titulo() }}</h3>
        <ul [attr.aria-label]="titulo()">
          @for (p of l; track p.id) {
            <li>
              <span>
                <a [routerLink]="['/proveedores/pedidos', p.id]"
                  >Pedido del {{ p.fecha | date: 'dd/MM/yyyy' }}</a
                >
                <small>
                  {{ importe(p.total) }} · {{ p.insumos }}
                  {{ p.insumos === 1 ? 'insumo' : 'insumos' }}
                </small>
              </span>
              <span class="etiqueta" [class]="p.estado">{{ estados[p.estado] }}</span>
            </li>
          }
        </ul>
      }
    } @else if (pedidos() === null) {
      <p role="alert">No pudimos cargar los últimos pedidos.</p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    h3 {
      font-size: 1.05rem;
      margin: 1.5rem 0 0.7rem;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.8rem;
      background: var(--superficie);
      border-radius: 8px;
      padding: 0.7rem 0.9rem;
      margin-bottom: 0.5rem;
      font-size: 0.92rem;
    }
    a {
      color: inherit;
      font-weight: 600;
    }
    small {
      display: block;
      color: var(--texto-suave);
      margin-top: 0.2rem;
    }
    .etiqueta {
      font-size: max(0.82rem, var(--letra-minima));
      font-weight: 600;
      padding: 0.25rem 0.7rem;
      border-radius: 999px;
      background: var(--pista);
      color: var(--texto-chip);
    }
    .ENVIADO {
      background: var(--petroleo-fondo);
      color: var(--petroleo-texto);
    }
    .COMPLETADO {
      background: var(--exito-fondo);
      color: var(--exito);
    }
    p {
      color: var(--texto-suave);
      font-size: 0.88rem;
    }
  `,
})
export class UltimosPedidos {
  private readonly servicio = inject(ServicioPedidos);

  /** Un objeto nuevo vuelve a consultar. */
  readonly de = input.required<{ id: string }>();
  readonly moneda = input.required<string>();
  readonly titulo = input('Últimos pedidos');

  readonly estados = ESTADOS;
  /** undefined mientras carga; null si falló. */
  readonly pedidos = toSignal(
    toObservable(this.de).pipe(
      switchMap(({ id }) => this.servicio.ultimos(id).pipe(catchError(() => of(null)))),
    ),
  );

  importe(total: number): string {
    return precioEnMoneda(total, this.moneda());
  }
}
