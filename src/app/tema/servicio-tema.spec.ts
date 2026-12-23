import { TestBed } from '@angular/core/testing';
import { BotonTema } from './boton-tema';
import { CLAVE_TEMA, ServicioTema } from './servicio-tema';

describe('ServicioTema', () => {
  let cambioSistema: ((e: MediaQueryListEvent) => void) | null = null;

  function configurarSistema(oscuro: boolean): void {
    cambioSistema = null;
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: oscuro,
        media: '(prefers-color-scheme: dark)',
        addEventListener: (_evento: string, listener: (e: MediaQueryListEvent) => void) => {
          cambioSistema = listener;
        },
        removeEventListener: vi.fn(),
      })),
    );
  }

  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset['tema'];
    configurarSistema(false);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    delete document.documentElement.dataset['tema'];
  });

  it('sigue al sistema por defecto y reacciona cuando cambia', () => {
    configurarSistema(true);
    const servicio = TestBed.inject(ServicioTema);

    expect(servicio.preferencia()).toBe('sistema');
    expect(servicio.oscuro()).toBe(true);
    expect(document.documentElement.dataset['tema']).toBe('oscuro');

    cambioSistema?.({ matches: false } as MediaQueryListEvent);
    expect(servicio.oscuro()).toBe(false);
    expect(document.documentElement.dataset['tema']).toBeUndefined();
  });

  it('lee la preferencia guardada en localStorage', () => {
    localStorage.setItem(CLAVE_TEMA, 'oscuro');
    const servicio = TestBed.inject(ServicioTema);

    expect(servicio.preferencia()).toBe('oscuro');
    expect(servicio.oscuro()).toBe(true);
    expect(document.documentElement.dataset['tema']).toBe('oscuro');
  });

  it('alterna entre modo oscuro y claro y persiste la elección', () => {
    const servicio = TestBed.inject(ServicioTema);

    servicio.alternar();
    expect(servicio.preferencia()).toBe('oscuro');
    expect(servicio.oscuro()).toBe(true);
    expect(localStorage.getItem(CLAVE_TEMA)).toBe('oscuro');
    expect(document.documentElement.dataset['tema']).toBe('oscuro');

    servicio.alternar();
    expect(servicio.preferencia()).toBe('claro');
    expect(servicio.oscuro()).toBe(false);
    expect(localStorage.getItem(CLAVE_TEMA)).toBe('claro');
    expect(document.documentElement.dataset['tema']).toBeUndefined();

    servicio.elegir('sistema');
    expect(localStorage.getItem(CLAVE_TEMA)).toBeNull();
  });

  it('BotonTema alterna el tema y actualiza su etiqueta accesible', async () => {
    const fixture = TestBed.createComponent(BotonTema);
    fixture.componentRef.setInput('deslizante', true);
    await fixture.whenStable();
    const boton = (fixture.nativeElement as HTMLElement).querySelector('button')!;

    expect(boton.getAttribute('aria-label')).toBe('Cambiar a modo oscuro');
    expect(boton.getAttribute('aria-pressed')).toBe('false');

    boton.click();
    await fixture.whenStable();

    expect(document.documentElement.dataset['tema']).toBe('oscuro');
    expect(boton.getAttribute('aria-label')).toBe('Cambiar a modo claro');
    expect(boton.getAttribute('aria-pressed')).toBe('true');
  });
});
