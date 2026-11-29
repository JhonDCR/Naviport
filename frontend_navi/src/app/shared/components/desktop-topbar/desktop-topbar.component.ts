import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-desktop-topbar',
  templateUrl: './desktop-topbar.component.html',
  styleUrls: ['./desktop-topbar.component.scss'],
})
export class DesktopTopbarComponent {
  readonly title = input.required<string>();
  readonly subtitle = input.required<string>();
  readonly userName = input.required<string>();
  readonly userRole = input.required<string>();
  readonly avatarLetter = computed(() => this.userName().trim().charAt(0).toUpperCase() || 'U');
}
