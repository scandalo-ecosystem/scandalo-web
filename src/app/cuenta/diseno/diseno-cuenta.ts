import { Component } from '@angular/core';
import { BotonTema } from '../../tema/boton-tema';

/** Diseño de las pantallas de cuenta (registro, ingreso, recuperación): panel con el logo y formulario. */
@Component({
  selector: 'app-diseno-cuenta',
  imports: [BotonTema],
  templateUrl: './diseno-cuenta.html',
  styleUrl: './diseno-cuenta.scss',
})
export class DisenoCuenta {
  readonly beneficios = [
    'Cargá las facturas con una foto y los precios se actualizan solos.',
    'Mirá el costo real de cada plato y el precio que te conviene cobrar.',
    'Recibí una alerta cuando un aumento se come tu margen.',
  ];
}
