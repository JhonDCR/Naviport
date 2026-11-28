import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';

@Component({
  selector: 'app-admin-overview',
  templateUrl: './admin-overview.page.html',
  styleUrls: ['./admin-overview.page.scss'],
  imports: [IonIcon, RouterLink],
})
export class AdminOverviewPage {
  readonly modules = [
    {
      title: 'Gestión de Buques',
      detail: 'Catálogo de embarcaciones, capacidades y estados.',
      route: '/admin/buques',
      icon: 'boat-outline',
    },
    {
      title: 'Gestión de Puertos',
      detail: 'Terminales de origen, destino y ubicación.',
      route: '/admin/puertos',
      icon: 'location-outline',
    },
    {
      title: 'Viajes',
      detail: 'Consulta rutas, estados y fechas de llegada.',
      route: '/admin/viajes',
      icon: 'compass-outline',
    },
    {
      title: 'Usuarios y Roles',
      detail: 'Usuarios, roles y estado de acceso.',
      route: '/admin/usuarios',
      icon: 'people-outline',
    },
    {
      title: 'Constructor de paneles',
      detail: 'Crea diseños y organiza widgets para los paneles de Gerencia.',
      route: '/admin/constructor-paneles',
      icon: 'grid-outline',
    },
  ];
}
