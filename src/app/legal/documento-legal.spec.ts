import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { DocumentoLegalPage } from './documento-legal';

describe('DocumentoLegalPage', () => {
  it('muestra el título del documento', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'terminos',
            component: DocumentoLegalPage,
            data: { titulo: 'Términos y Condiciones' },
          },
        ]),
      ],
    });
    const harness = await RouterTestingHarness.create('/terminos');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe(
      'Términos y Condiciones',
    );
  });
});
