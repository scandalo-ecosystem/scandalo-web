import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { DisenoCuenta } from '../diseno/diseno-cuenta';

/**
 * Ingresá (CU-02). En este cambio solo recibe a quien verificó el correo (SG-1.1); el formulario de
 * ingreso se construye en el cambio ingreso-con-correo.
 */
@Component({
  selector: 'app-ingresar',
  imports: [DisenoCuenta, RouterLink],
  templateUrl: './ingresar.html',
  styleUrl: '../registro/registro.scss',
})
export class IngresarPage {
  readonly verificada = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(map((q) => q.get('verificada') === '1')),
    { initialValue: false },
  );
}
