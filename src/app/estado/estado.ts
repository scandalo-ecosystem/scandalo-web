import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { Cargando } from '../cargando/cargando';
import { environment } from '../../environments/environment';

interface Estado {
  servicio: string;
  version: string;
  estado: string;
}

/** Página de estado de la iteración 0: comprueba que la web llega al Backend Core. */
@Component({
  imports: [Cargando],
  selector: 'app-estado',
  templateUrl: './estado.html',
  styleUrl: './estado.scss',
})
export class EstadoPage {
  private readonly http = inject(HttpClient);

  protected readonly cargando = signal(true);
  protected readonly backend = signal<Estado | null>(null);

  constructor() {
    this.http.get<Estado>(`${environment.apiUrl}/estado`).subscribe({
      next: (estado) => {
        this.backend.set(estado);
        this.cargando.set(false);
      },
      error: () => this.cargando.set(false),
    });
  }
}
