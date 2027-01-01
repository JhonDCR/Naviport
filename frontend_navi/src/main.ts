import { ErrorHandler } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { NoPreloading, PreloadAllModules, RouteReuseStrategy, provideRouter, withComponentInputBinding, withPreloading } from '@angular/router';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular';
import { AppComponent } from './app/app.component';
import { isNative, routes } from './app/app.routes';
import { entrarAviso, salirAviso } from './app/core/animacion-avisos';
import { NaviportErrorHandler } from './app/core/registro-errores';
import { webNavigationAnimation } from './app/web/web-navigation-animation';

async function start(): Promise<void> {
  if (isNative) (await import('./app/shared/icons')).registerNaviIcons();

  await bootstrapApplication(AppComponent, {
    providers: [
      { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
      { provide: ErrorHandler, useClass: NaviportErrorHandler },
      provideIonicAngular({ toastEnter: entrarAviso, toastLeave: salirAviso, ...(isNative ? {} : { navAnimation: webNavigationAnimation }) }),
      provideRouter(routes, withComponentInputBinding(), withPreloading(isNative ? PreloadAllModules : NoPreloading)),
    ],
  });
}

/**
 * La app no usa service worker. Si el navegador conserva uno de otra versión o de otro proyecto en este origen,
 * se da de baja (junto con su caché) para que no sirva una copia vieja con otra sesión o redirección.
 */
async function removeStaleServiceWorkers(): Promise<void> {
  if (isNative || !('serviceWorker' in navigator)) return;
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    if (registrations.length === 0) return;
    await Promise.all(registrations.map((registration) => registration.unregister()));
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } catch {
    // Limpieza best-effort.
  }
}

void removeStaleServiceWorkers();
void start();
