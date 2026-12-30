import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorCarga } from './error-carga';

describe('ErrorCarga', () => {
  let fixture: ComponentFixture<ErrorCarga>;

  function abrir(): HTMLElement {
    fixture = TestBed.createComponent(ErrorCarga);
    fixture.componentRef.setInput('que', 'tus platos');
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  afterEach(() => vi.restoreAllMocks());

  it('dice qué no se pudo cargar y avisa al reintentar', () => {
    const el = abrir();
    const reintentar = vi.fn();
    fixture.componentInstance.reintentar.subscribe(reintentar);
    expect(el.textContent).toContain('No pudimos cargar tus platos.');
    el.querySelector('button')!.click();
    expect(reintentar).toHaveBeenCalledOnce();
  });

  it('sin conexión lo dice', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(abrir().textContent).toContain('parece que no tenés conexión');
  });
});
