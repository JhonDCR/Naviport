import { DOCUMENT } from '@angular/common';
import { ApplicationRef, createComponent, inject } from '@angular/core';
import { NavigationCancel, NavigationEnd, NavigationError, Router } from '@angular/router';
import { filter, take } from 'rxjs';

export function showWebStartup(): void {
  const router = inject(Router);
  const document = inject(DOCUMENT);
  const navigation = router.currentNavigation();
  if (!navigation || router.navigated || !document.defaultView) return;

  const app = inject(ApplicationRef);
  void import('./web-activity.component').then(({ WebActivityComponent }) => {
    if (router.currentNavigation()?.id !== navigation.id
      || document.querySelector('app-web-activity[data-startup]')) return;

    const host = document.createElement('app-web-activity');
    host.dataset['startup'] = '';
    const activity = createComponent(WebActivityComponent, { hostElement: host, environmentInjector: app.injector });
    activity.setInput('startup', true);
    app.attachView(activity.hostView);
    document.body.append(host);
    activity.changeDetectorRef.detectChanges();

    router.events.pipe(
      filter((event) => event instanceof NavigationEnd || event instanceof NavigationCancel || event instanceof NavigationError),
      take(1),
    ).subscribe(() => {
      activity.destroy();
      host.remove();
    });
  }).catch(() => {
    // Navigation can complete even if the optional loading screen cannot load.
  });
}
