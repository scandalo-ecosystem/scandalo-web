import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PrivacidadPage, TerminosPage } from './legal';

describe('Documentos legales (SG-1, RNF-06)', () => {
  function texto(pagina: typeof TerminosPage | typeof PrivacidadPage): string {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const f = TestBed.createComponent(pagina);
    f.detectChanges();
    return (f.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');
  }

  it('los Términos dicen que es una prueba, gratis y sin comprobantes reales', () => {
    const t = texto(TerminosPage);
    expect(t).toContain('Términos y Condiciones');
    expect(t).toContain('No subas comprobantes reales.');
    expect(t).toContain('La versión de prueba es gratis.');
  });

  it('la Política nombra a cada servicio que recibe datos y pide el consentimiento expreso', () => {
    const t = texto(PrivacidadPage);
    for (const s of ['Supabase', 'Render', 'Vercel', 'OpenRouter', 'DeepSeek', 'Brevo', 'Google'])
      expect(t).toContain(s);
    expect(t).toContain('aceptás de forma expresa que se envíen a esos países');
    expect(t).toContain('Agencia de Acceso a la Información Pública');
  });
});
