/** Anteprima web di sviluppo: l'accesso Google per Drive esiste solo nell'app Android. */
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

export const googleAccountAvailable = false;

export async function signInToGoogle(): Promise<string | null> {
  throw new GoogleAccountError('not_configured');
}

export async function currentGoogleAccount(): Promise<string | null> {
  return null;
}

export async function signOutOfGoogle(): Promise<void> {}

export async function googleAccessToken(): Promise<string> {
  throw new GoogleAccountError('not_configured');
}
