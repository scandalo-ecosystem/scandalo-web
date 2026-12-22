import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App, ESPERA_MS } from './app';

describe('App', () => {
  it('crea la aplicación', async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    }).compileComponents();
    expect(TestBed.createComponent(App).componentInstance).toBeTruthy();
  });

  it('avisa si la primera pantalla tarda y lo quita al llegar', async () => {
    vi.useFakeTimers();
    try {
      TestBed.configureTestingModule({
        providers: [provideRouter([{ path: '**', children: [] }])],
      });
      const fixture = TestBed.createComponent(App);
      vi.advanceTimersByTime(ESPERA_MS);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('[role=status]')?.textContent).toContain('cerca de un minuto');
    } finally {
      vi.useRealTimers();
    }
    const app = TestBed.createComponent(App);
    app.componentInstance.esperando.set(true);
    await TestBed.inject(Router).navigateByUrl('/x');
    expect(app.componentInstance.esperando()).toBe(false);
  });
});
