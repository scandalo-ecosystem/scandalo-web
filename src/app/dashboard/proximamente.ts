import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';

/** Sección que todavía no se construyó; cada iteración la reemplaza por la suya. */
@Component({
  selector: 'app-proximamente',
  template: `
    <h1>{{ titulo() }}</h1>
    <p class="vacio">Esta sección todavía no está disponible.</p>
  `,
  styleUrl: './pagina.scss',
})
export class ProximamentePage {
  readonly titulo = toSignal(inject(ActivatedRoute).data.pipe(map((d) => d['titulo'] as string)), {
    initialValue: '',
  });
}
