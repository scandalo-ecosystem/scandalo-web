import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

/**
 * Términos y Condiciones y Política de Privacidad (SG-1, Responsabilidad legal). El texto lo redacta
 * el equipo; hasta entonces la página muestra el título y el aviso.
 */
@Component({
  selector: 'app-documento-legal',
  imports: [RouterLink],
  template: `
    <main class="legal">
      <a routerLink="/registro">← Volver</a>
      <h1>{{ titulo }}</h1>
      <p>El texto de este documento se publica antes del lanzamiento de Scandalo.</p>
    </main>
  `,
  styles: `
    .legal {
      max-width: 720px;
      margin: 0 auto;
      padding: 3rem 1.5rem;
      line-height: 1.6;
    }
  `,
})
export class DocumentoLegalPage {
  readonly titulo = inject(ActivatedRoute).snapshot.data['titulo'] as string;
}
