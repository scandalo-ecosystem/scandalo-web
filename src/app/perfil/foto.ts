import { Component, computed, input, linkedSignal } from '@angular/core';
import { iniciales } from './iniciales';

/** Foto de Google o, si no hay o no carga, las iniciales (SG-1.2). Va dentro de un círculo «.avatar». */
@Component({
  selector: 'app-foto',
  template: `@if (visible(); as url) {
      <img [src]="url" alt="" referrerpolicy="no-referrer" (error)="visible.set(null)" />
    } @else {
      {{ letras() }}
    }`,
  styles: `
    :host {
      display: grid;
      place-items: center;
      width: 100%;
      height: 100%;
    }

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      border-radius: 50%;
    }
  `,
})
export class Foto {
  readonly nombre = input<string | null>();
  readonly url = input<string | null>();
  readonly visible = linkedSignal(() => this.url() ?? null);
  readonly letras = computed(() => iniciales(this.nombre()));
}
