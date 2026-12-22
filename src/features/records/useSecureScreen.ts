/** Niente screenshot né anteprima tra le app recenti finché la cartella è aperta (RF-DOC-05 CA4). */
import { usePreventScreenCapture } from 'expo-screen-capture';

export function useSecureScreen(): void {
  usePreventScreenCapture('cartella-clinica');
}
