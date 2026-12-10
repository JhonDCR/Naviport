import { Component } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { keyOutline, logoGoogle, personOutline, shieldCheckmarkOutline } from 'ionicons/icons';
import { WebFrameComponent } from './web-frame.component';

/** Aviso de privacidad: resumen en tres puntos, índice fijo en escritorio y secciones numeradas. */
@Component({
  selector: 'app-privacidad',
  imports: [IonIcon, WebFrameComponent],
  styleUrl: './privacidad.page.scss',
  template: `
    <app-web-frame>
      <header class="page-hero">
        <div>
          <span class="page-eyebrow">Plataforma</span>
          <h1>Aviso de privacidad</h1>
          <p class="page-lead">Qué datos usa NaviPort para darte acceso a tu cuenta, mostrar tus embarques y gestionar tus operaciones marítimas.</p>
        </div>
        <aside class="page-aside" aria-label="Tus derechos">
          <ion-icon [icon]="icons.shield" aria-hidden="true" />
          <strong>Tus derechos</strong>
          <p>Puedes solicitar información, acceso, corrección o eliminación de los datos de tu cuenta en cualquier momento.</p>
        </aside>
      </header>

      <section class="block summary" aria-labelledby="policy-summary">
        <h2 id="policy-summary" class="visually-hidden">En resumen</h2>
        <ul role="list">
          @for (point of summary; track point.title) {
            <li><ion-icon [icon]="point.icon" aria-hidden="true" /><span><strong>{{ point.title }}</strong>{{ point.text }}</span></li>
          }
        </ul>
      </section>

      <div class="block policy">
        <nav class="toc" aria-label="Contenido del aviso">
          <span>En esta página</span>
          <ol role="list">
            @for (section of sections; track section.id; let i = $index) {
              <li><a [href]="'#' + section.id" (click)="go($event, section.id)">{{ section.title }}</a></li>
            }
          </ol>
        </nav>

        <div class="policy-sections">
          <section id="policy-account" aria-labelledby="policy-account-title">
            <h2 id="policy-account-title"><span>01</span>Datos que se usan para acceder</h2>
            <dl class="methods">
              <div>
                <dt><ion-icon [icon]="icons.key" aria-hidden="true" />Registro con correo</dt>
                <dd>Se solicita tu nombre y correo. Al iniciar sesión, el servidor verifica tu contraseña con el resumen guardado durante el registro.</dd>
              </div>
              <div>
                <dt><ion-icon [icon]="icons.google" aria-hidden="true" />Acceso con Google</dt>
                <dd>Cuando la opción está habilitada y la eliges, NaviPort verifica tu identidad y usa tu identificador de Google, nombre y correo verificado para asociar la cuenta.</dd>
              </div>
            </dl>
          </section>
          <section id="policy-use" aria-labelledby="policy-use-title">
            <h2 id="policy-use-title"><span>02</span>Qué ocurre durante tu sesión</h2>
            <ul class="facts">
              <li>Tu cuenta identifica los embarques y notificaciones que puedes consultar.</li>
              <li>Se registran eventos de acceso. El navegador conserva la sesión web en memoria mientras usas el sitio.</li>
              <li>Las cuentas y los datos de operación se almacenan de forma segura en la plataforma NaviPort.</li>
            </ul>
          </section>
          <section id="policy-contact" aria-labelledby="policy-contact-title">
            <h2 id="policy-contact-title"><span>03</span>Consultas sobre tus datos</h2>
            <p>Contacta al equipo de soporte de NaviPort mediante los canales oficiales de atención. Puedes solicitar información, acceso, corrección o eliminación de los datos de tu cuenta.</p>
            <p class="reference-note">El tratamiento y conservación de datos se rige por las políticas operativas de NaviPort y la normativa ecuatoriana vigente.</p>
            <a class="law" href="https://www.spdp.gob.ec/docs/proteccion-de-datos-personales/general/normativa/">Normativa ecuatoriana de protección de datos</a>
          </section>
        </div>
      </div>
    </app-web-frame>
  `,
})
export class PrivacidadPage {
  readonly icons = { key: keyOutline, google: logoGoogle, shield: shieldCheckmarkOutline };
  readonly summary = [
    { icon: personOutline, title: 'Lo justo para tu cuenta. ', text: 'Nombre y correo, o tu identidad de Google si eliges esa opción.' },
    { icon: keyOutline, title: 'Contraseña protegida. ', text: 'Se guarda solo un resumen; nunca la contraseña en texto plano.' },
    { icon: shieldCheckmarkOutline, title: 'Tú decides. ', text: 'Pide acceso, corrección o eliminación de tus datos cuando quieras.' },
  ];
  readonly sections = [
    { id: 'policy-account', title: 'Datos para acceder' },
    { id: 'policy-use', title: 'Durante tu sesión' },
    { id: 'policy-contact', title: 'Consultas sobre tus datos' },
  ];

  /** Los anclajes no funcionan dentro de ion-content: desplaza la sección a la vista y mueve el foco a su título. */
  go(event: Event, id: string): void {
    event.preventDefault();
    const target = document.getElementById(id);
    target?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
    const heading = target?.querySelector<HTMLElement>('h2');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }
}
