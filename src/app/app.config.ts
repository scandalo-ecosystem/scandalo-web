import { provideHttpClient, withXhr, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { interceptorAlertas } from './alertas/interceptor-alertas';
import { routes } from './app.routes';
import { interceptorSesion } from './sesion/interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withXhr(), withInterceptors([interceptorAlertas, interceptorSesion])),
  ],
};
