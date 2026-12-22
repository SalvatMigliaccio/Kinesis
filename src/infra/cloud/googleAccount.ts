/**
 * Account Google per il backup su Drive (C-12, ADR-11), con
 * `@react-native-google-signin/google-signin`. Si chiede solo `drive.file`: l'app vede solo i
 * file che crea. L'ID client Web sta in `app.json` (`extra.googleWebClientId`): non è un segreto.
 */
import {
  GoogleSignin,
  isCancelledResponse,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import Constants from 'expo-constants';

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

export type GoogleAccountErrorCode =
  | 'not_configured'
  | 'play_services'
  | 'in_progress'
  | 'developer_error'
  | 'scope_denied'
  | 'network'
  | 'unknown';

export class GoogleAccountError extends Error {
  constructor(readonly code: GoogleAccountErrorCode) {
    super(`google_${code}`);
  }
}

export const googleAccountAvailable = true;

let configured = false;

function configure(): void {
  if (configured) return;
  const webClientId = Constants.expoConfig?.extra?.googleWebClientId as string | undefined;
  if (!webClientId) throw new GoogleAccountError('not_configured');
  GoogleSignin.configure({ webClientId, scopes: [DRIVE_SCOPE] });
  configured = true;
}

function translate(e: unknown): GoogleAccountError {
  if (e instanceof GoogleAccountError) return e;
  if (isErrorWithCode(e)) {
    if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE)
      return new GoogleAccountError('play_services');
    if (e.code === statusCodes.IN_PROGRESS) return new GoogleAccountError('in_progress');
    // Codice 10: SHA-1 o nome del pacchetto non registrati nel client Android (R-08).
    if (e.code === '10' || /DEVELOPER_ERROR/.test(e.message))
      return new GoogleAccountError('developer_error');
    if (e.code === '7' || /NETWORK_ERROR/.test(e.message)) return new GoogleAccountError('network');
  }
  return new GoogleAccountError('unknown');
}

const hasDrive = (scopes: string[]) => scopes.includes(DRIVE_SCOPE);

/** Apre la scelta dell'account Google. `null` se l'utente annulla. */
export async function signInToGoogle(): Promise<string | null> {
  try {
    configure();
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await GoogleSignin.signIn();
    if (isCancelledResponse(res) || !isSuccessResponse(res)) return null;
    if (!hasDrive(res.data.scopes)) {
      const added = await GoogleSignin.addScopes({ scopes: [DRIVE_SCOPE] });
      if (!added || !isSuccessResponse(added) || !hasDrive(added.data.scopes)) {
        await GoogleSignin.signOut().catch(() => null);
        throw new GoogleAccountError('scope_denied');
      }
    }
    return res.data.user.email;
  } catch (e) {
    if (isErrorWithCode(e) && e.code === statusCodes.SIGN_IN_CANCELLED) return null;
    throw translate(e);
  }
}

/** Account già collegato, senza mostrare nulla. `null` se non ce n'è uno. */
export async function currentGoogleAccount(): Promise<string | null> {
  try {
    configure();
    const user = GoogleSignin.getCurrentUser();
    if (user) return user.user.email;
    if (!GoogleSignin.hasPreviousSignIn()) return null;
    const res = await GoogleSignin.signInSilently();
    return res.type === 'success' ? res.data.user.email : null;
  } catch (e) {
    const err = translate(e);
    if (err.code === 'network') throw err;
    return null;
  }
}

/** Scollega: revoca il permesso su Drive (i backup già caricati restano nel Drive). */
export async function signOutOfGoogle(): Promise<void> {
  configure();
  await GoogleSignin.revokeAccess().catch(() => null);
  await GoogleSignin.signOut().catch(() => null);
}

/** Token per le API di Drive; `previous` è un token rifiutato da scartare. */
export async function googleAccessToken(previous?: string): Promise<string> {
  try {
    configure();
    if (previous) await GoogleSignin.clearCachedAccessToken(previous);
    if (!GoogleSignin.getCurrentUser()) {
      const res = await GoogleSignin.signInSilently();
      if (res.type !== 'success') throw new GoogleAccountError('scope_denied');
    }
    return (await GoogleSignin.getTokens()).accessToken;
  } catch (e) {
    throw translate(e);
  }
}
