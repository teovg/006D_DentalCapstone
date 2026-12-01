import { router, type Href } from 'expo-router';

/**
 * Navega hacia atrás cuando existe historial en la pila;
 * si el usuario llegó por enlace directo o recarga web, reemplaza con `fallbackHref`.
 */
export function safeBack(fallbackHref: Href): void {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace(fallbackHref);
}
