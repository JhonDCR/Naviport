import { NavController } from '@ionic/angular';
import { NaviportApiService } from './naviport-api.service';
import { mobileLoginPath } from './plataforma';
import { registrarError } from './registro-errores';

/**
 * Cierre de sesión de la app móvil: revoca la sesión en la API (`POST /auth/logout`) y borra la local, también
 * la compartida con la web y el forzado de vista. Aunque la API no responda, la sesión local se borra igual.
 * Después abre el login como raíz: Ionic descarta las pantallas de la cuenta anterior y la entrada actual del
 * historial se reemplaza. Si se vuelve atrás en el navegador, el guard manda otra vez al login.
 */
export async function cerrarSesionMovil(api: NaviportApiService, nav: NavController): Promise<void> {
  try {
    await api.logout();
  } catch (error) {
    registrarError('cerrar-sesion', error);
  } finally {
    await nav.navigateRoot(mobileLoginPath(), { replaceUrl: true, animated: false });
  }
}
