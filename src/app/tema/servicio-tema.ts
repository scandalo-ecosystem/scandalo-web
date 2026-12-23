import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

export const CLAVE_TEMA = 'scandalo.tema';

export type Tema = 'claro' | 'oscuro' | 'sistema';

const MEDIA_OSCURO = '(prefers-color-scheme: dark)';

function temaGuardado(): Tema {
  try {
    const valor = localStorage.getItem(CLAVE_TEMA);
    return valor === 'claro' || valor === 'oscuro' ? valor : 'sistema';
  } catch {
    return 'sistema';
  }
}

/** Preferencia de tema claro/oscuro, guardada en el navegador con respaldo del sistema operativo. */
@Injectable({ providedIn: 'root' })
export class ServicioTema {
  private readonly doc = inject(DOCUMENT);
  private readonly consulta =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(MEDIA_OSCURO)
      : null;

  private readonly sistemaOscuro = signal(this.consulta?.matches ?? false);

  readonly preferencia = signal<Tema>(temaGuardado());
  readonly oscuro = computed(
    () =>
      this.preferencia() === 'oscuro' || (this.preferencia() === 'sistema' && this.sistemaOscuro()),
  );

  constructor() {
    this.aplicar();
    if (this.consulta) {
      const alCambiar = (e: MediaQueryListEvent) => {
        this.sistemaOscuro.set(e.matches);
        this.aplicar();
      };
      this.consulta.addEventListener?.('change', alCambiar);
      inject(DestroyRef).onDestroy(() => this.consulta?.removeEventListener?.('change', alCambiar));
    }
  }

  elegir(tema: Tema): void {
    this.preferencia.set(tema);
    try {
      if (tema === 'sistema') {
        localStorage.removeItem(CLAVE_TEMA);
      } else {
        localStorage.setItem(CLAVE_TEMA, tema);
      }
    } catch {
      // Sin almacenamiento disponible, el tema sigue vigente durante la sesión.
    }
    this.aplicar();
  }

  alternar(): void {
    this.elegir(this.oscuro() ? 'claro' : 'oscuro');
  }

  private aplicar(): void {
    const raiz = this.doc.documentElement;
    if (this.oscuro()) {
      raiz.dataset['tema'] = 'oscuro';
    } else {
      delete raiz.dataset['tema'];
    }
  }
}
