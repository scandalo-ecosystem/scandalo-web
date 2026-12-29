import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { fallaDe } from '../insumos/errores';
import { Cargando } from '../cargando/cargando';
import { ServicioComprobantes } from './servicio-comprobantes';

/** El comprobante original, para compararlo con los datos leídos (Manual 6.3). */
@Component({
  imports: [Cargando],
  selector: 'app-original',
  template: `
    @if (aviso(); as a) {
      <p class="aviso" role="alert">
        {{ a }} <button type="button" class="enlace" (click)="pedir()">Reintentar</button>
      </p>
    } @else if (url(); as u) {
      <div class="visor" [class.pdf]="pdf()">
        @if (pdf()) {
          <iframe [src]="marco()" title="Comprobante original"></iframe>
        } @else {
          <img
            [src]="u"
            alt="Foto del comprobante"
            [class.acostada]="giro() % 180 !== 0"
            [style.transform]="'translate(-50%, -50%) rotate(' + giro() + 'deg)'"
            (error)="fallo()"
          />
        }
      </div>
    } @else {
      <div class="visor"><app-cargando /></div>
    }
    <div class="botones">
      <button type="button" (click)="abrir()">Ver original</button>
      @if (!pdf()) {
        <button type="button" (click)="giro.set(giro() + 90)">Rotar imagen</button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .visor {
      position: relative;
      height: min(44rem, 72vh);
      overflow: hidden;
      background: var(--superficie-activa);
      border-radius: 10px;
      container-type: size;
    }
    img {
      position: absolute;
      top: 50%;
      left: 50%;
      width: 100cqw;
      height: 100cqh;
      object-fit: contain;
    }
    img.acostada {
      width: 100cqh;
      height: 100cqw;
    }
    iframe {
      width: 100%;
      height: 100%;
      border: none;
    }
    .cargando {
      text-align: center;
      padding-top: 40%;
      color: var(--texto-suave);
    }
    .aviso {
      color: var(--error);
    }
    .botones {
      display: flex;
      gap: 0.7rem;
      margin-top: 0.8rem;
    }
    .botones button {
      flex: 1;
      min-height: 2.9rem;
      font: inherit;
      font-weight: 600;
      color: var(--texto);
      background: var(--superficie);
      border: 1px solid var(--borde);
      border-radius: var(--radio);
      cursor: pointer;
    }
    .enlace {
      font: inherit;
      color: var(--naranja-texto);
      background: none;
      border: none;
      text-decoration: underline;
      cursor: pointer;
    }
    /* Los celulares no muestran un PDF adentro de la página: queda «Ver original». */
    @media (max-width: 767px) {
      .visor {
        height: 60vh;
      }
      .visor.pdf {
        display: none;
      }
    }
  `,
})
export class Original implements OnInit {
  private readonly servicio = inject(ServicioComprobantes);
  private readonly sanitizer = inject(DomSanitizer);

  readonly id = input.required<string>();
  readonly pdf = input.required<boolean>();
  readonly url = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly giro = signal(0);
  /** La dirección la arma nuestro backend con el almacenamiento privado; no la escribe el usuario. */
  readonly marco = computed(() =>
    this.sanitizer.bypassSecurityTrustResourceUrl(this.url() ?? 'about:blank'),
  );

  ngOnInit(): void {
    this.pedir();
  }

  pedir(): void {
    this.aviso.set(null);
    this.url.set(null);
    this.servicio.original(this.id()).subscribe({
      next: ({ url }) => this.url.set(url),
      error: (e: HttpErrorResponse) => this.aviso.set(fallaDe(e).texto),
    });
  }

  fallo(): void {
    this.aviso.set('No pudimos mostrar la imagen.');
  }

  abrir(): void {
    this.servicio.abrirOriginal(this.id(), (texto) => this.aviso.set(texto));
  }
}
