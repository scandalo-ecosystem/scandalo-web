import { TestBed } from '@angular/core/testing';
import { Cargando } from './cargando';

describe('Cargando', () => {
  function crear(tamano?: 'pantalla' | 'bloque' | 'en-linea', texto?: string) {
    const fixture = TestBed.createComponent(Cargando);
    if (tamano) fixture.componentRef.setInput('tamano', tamano);
    if (texto) fixture.componentRef.setInput('texto', texto);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('se anuncia como estado "Cargando" y esconde las imágenes decorativas', () => {
    const el = crear();
    const estado = el.querySelector('[role="status"]')!;
    expect(estado.textContent).toContain('Cargando');
    expect(el.querySelector('.cubiertos')!.getAttribute('aria-hidden')).toBe('true');
    expect(Array.from(el.querySelectorAll('img')).every((i) => i.alt === '')).toBe(true);
  });

  it('acepta otro texto, el tamaño y un mensaje visible', () => {
    const fixture = TestBed.createComponent(Cargando);
    fixture.componentRef.setInput('tamano', 'pantalla');
    fixture.componentRef.setInput('texto', 'Consultando');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.classList).toContain('tamano-pantalla');
    expect(el.querySelector('.oculto')!.textContent).toBe('Consultando');
  });

  it('usa el tamaño bloque por defecto', () => {
    expect(crear().classList).toContain('tamano-bloque');
  });
});
