import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { EstadoPage } from './estado';

/** Página de estado: muestra si el Backend Core responde GET /estado (iteración 0). */
describe('EstadoPage', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EstadoPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('muestra el backend disponible con su versión', async () => {
    const fixture = TestBed.createComponent(EstadoPage);
    fixture.detectChanges();

    http
      .expectOne(`${environment.apiUrl}/estado`)
      .flush({ servicio: 'scandalo-backend', version: '0.0.1', estado: 'ok' });
    await fixture.whenStable();
    fixture.detectChanges();

    const texto = (fixture.nativeElement as HTMLElement).textContent;
    expect(texto).toContain('Backend disponible');
    expect(texto).toContain('0.0.1');
  });

  it('avisa si el backend no responde', async () => {
    const fixture = TestBed.createComponent(EstadoPage);
    fixture.detectChanges();

    http
      .expectOne(`${environment.apiUrl}/estado`)
      .flush(null, { status: 0, statusText: 'Sin conexión' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Backend no disponible');
  });
});
