/**
 * Vault dei documenti (ADR-16): file cifrati con AES-256-GCM, ognuno con la propria chiave casuale,
 * con nomi casuali. Qui i contratti; lo spazio su disco e la cifratura nativa sono negli altri file,
 * così i casi d'uso si provano senza dispositivo.
 */
export interface VaultStorage {
  /** Scrittura in due tempi: file temporaneo e poi rinomina (docs/04 §5.7). */
  write(name: string, bytes: Uint8Array): Promise<void>;
  read(name: string): Promise<Uint8Array>;
  /** Dimensione in byte, `null` se il file non c'è. */
  size(name: string): Promise<number | null>;
  remove(name: string): Promise<void>;
  list(): Promise<string[]>;
}

export interface VaultCipher {
  /** Restituisce nonce (hex) e testo cifrato con il tag in coda. */
  seal(plain: Uint8Array, keyHex: string): Promise<{ nonce: string; data: Uint8Array }>;
  /** Lancia un errore se la chiave è errata o il file è alterato. */
  open(data: Uint8Array, keyHex: string, nonceHex: string): Promise<Uint8Array>;
  /** Come `open`, ma in base64: evita una conversione in JavaScript per mostrare i file. */
  openBase64(data: Uint8Array, keyHex: string, nonceHex: string): Promise<string>;
  sha256(data: Uint8Array): Promise<string>;
}

export interface Vault {
  storage: VaultStorage;
  cipher: VaultCipher;
}

const VAULT_NAME = /^[0-9a-f]{32}\.bin$/;

/** I nomi arrivano anche da un backup: solo quelli creati dall'app, mai un percorso. */
export function isVaultName(name: string): boolean {
  return VAULT_NAME.test(name);
}
