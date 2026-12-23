import { Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { PlatosAfectados, ServicioPlatos } from '../menu/servicio-platos';

/** «Se recalculan 9 platos: A, B, C, D, E y 4 más.», o null si no hay ninguno. */
export function textoAfectados({ total, nombres }: PlatosAfectados): string | null {
  if (!total) return null;
  const resto = total - nombres.length;
  const primeros = resto ? nombres : nombres.slice(0, -1);
  const ultimo = resto ? `${resto} más` : nombres.at(-1);
  const lista = primeros.length ? `${primeros.join(', ')} y ${ultimo}` : ultimo;
  return `${total === 1 ? 'Se recalcula 1 plato' : `Se recalculan ${total} platos`}: ${lista}.`;
}

/** Qué platos cambian de costo si cambia el precio de esos insumos (PC-4, Figma 07). */
@Component({
  selector: 'app-platos-afectados',
  template: `
    @if (texto(); as t) {
      <p>
        {{ t }}
        @if (conAlerta()) {
          Si alguno queda debajo del margen objetivo, se genera una alerta.
        }
      </p>
    }
  `,
  styles: `
    p {
      margin: 0.5rem 0 0;
      overflow-wrap: anywhere;
    }
  `,
})
export class AvisoPlatos {
  private readonly servicio = inject(ServicioPlatos);
  readonly insumos = input.required<string[]>();
  /** Suma que puede generarse una alerta de margen (AN-1, Figma 07); al anular no hace falta. */
  readonly conAlerta = input(false);
  /** Como texto, para volver a preguntar solo si cambian los insumos y no cada vez que cambia un precio. */
  private readonly clave = computed(() => [...this.insumos()].sort().join());

  readonly texto = toSignal(
    toObservable(this.clave).pipe(
      switchMap((clave) =>
        clave
          ? this.servicio.afectados(clave.split(',')).pipe(
              map(textoAfectados),
              // El aviso no frena la confirmación: queda la frase general.
              catchError(() => of('Se recalculan los platos que usan estos insumos.')),
              startWith(null),
            )
          : of(null),
      ),
    ),
  );
}
