import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Términos y Condiciones de la versión de prueba (SG-1, Responsabilidad legal). */
@Component({
  selector: 'app-terminos',
  imports: [RouterLink],
  templateUrl: './terminos.html',
  styleUrl: './legal.scss',
})
export class TerminosPage {}

/** Política de Privacidad de la versión de prueba (SG-1, RNF-06). */
@Component({
  selector: 'app-privacidad',
  imports: [RouterLink],
  templateUrl: './privacidad.html',
  styleUrl: './legal.scss',
})
export class PrivacidadPage {}
