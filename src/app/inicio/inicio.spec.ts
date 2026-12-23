import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { InicioPage } from './inicio';

/** Página pública (issue 24 de scandalo-web). */
describe('InicioPage', () => {
  it('presenta Scandalo y lleva al ingreso, al registro y a los documentos', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(InicioPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelectorAll('h1')).toHaveLength(1);
    expect(el.querySelectorAll('.funciones li')).toHaveLength(6);
    expect(el.querySelectorAll('.pasos li')).toHaveLength(3);
    expect([...el.querySelectorAll('.precio')].map((p) => p.textContent)).toEqual([
      'USD 20',
      'USD 40',
    ]);
    const destinos = [...el.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    for (const d of ['/ingresar', '/registro', '/terminos', '/privacidad'])
      expect(destinos).toContain(d);
    // Los enlaces de la página llevan a secciones que existen.
    for (const d of destinos.filter((x) => x?.startsWith('#')))
      expect(el.querySelector(d!)).not.toBeNull();
  });
});
