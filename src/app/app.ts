import { Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, take } from 'rxjs';
import { AvisoSinAcceso } from './negocios/aviso-sin-acceso';
import { Cargando } from './cargando/cargando';
import { ServicioTema } from './tema/servicio-tema';

export const ESPERA_MS = 1500;

@Component({
  imports: [AvisoSinAcceso, Cargando, RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  /** El servidor gratuito se duerme sin uso: avisa si la primera pantalla tarda. */
  readonly esperando = signal(false);

  constructor() {
    inject(ServicioTema);
    const aviso = setTimeout(() => this.esperando.set(true), ESPERA_MS);
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        take(1),
      )
      .subscribe(() => {
        clearTimeout(aviso);
        this.esperando.set(false);
      });
  }
}
