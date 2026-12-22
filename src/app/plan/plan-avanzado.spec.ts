import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Plan, ServicioNegocios } from '../negocios/servicio-negocios';
import { AVISO_PLAN, PlanAvanzado } from './plan-avanzado';

@Component({
  imports: [PlanAvanzado],
  template: `<app-plan-avanzado><button>Nuevo pedido</button></app-plan-avanzado>`,
})
class Anfitrion {}

/** Funciones del plan avanzado (SG-8, Manual 2.2, CP-11.3). */
describe('PlanAvanzado', () => {
  function con(plan: Plan): HTMLElement {
    TestBed.configureTestingModule({
      imports: [Anfitrion],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    TestBed.inject(ServicioNegocios).lista.set([
      {
        id: 'n1',
        nombre: 'Donato Resto',
        rubro: 'BAR',
        cuit: null,
        moneda: 'ARS',
        plan,
        rol: 'DUENO',
      },
    ]);
    const fixture = TestBed.createComponent(Anfitrion);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('con plan avanzado muestra la función', () => {
    const el = con('AVANZADO');
    expect(el.querySelector('button')?.textContent).toBe('Nuevo pedido');
    expect(el.textContent).not.toContain('Plan avanzado');
  });

  it('CP-11.3: con plan básico la bloquea con la etiqueta y el aviso', () => {
    const el = con('BASICO');
    expect(el.querySelector('button')).toBeNull();
    expect(el.querySelector('.etiqueta')?.textContent).toBe('Plan avanzado');
    expect(el.textContent).toContain(AVISO_PLAN);
  });
});
