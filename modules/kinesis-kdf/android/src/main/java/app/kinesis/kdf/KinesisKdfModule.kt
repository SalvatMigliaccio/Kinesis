package app.kinesis.kdf

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

/**
 * PBKDF2-HMAC-SHA256 del sistema (ADR-05): derivare la chiave dal codice di accesso in JavaScript
 * era troppo lento sul dispositivo. La password arriva come testo ASCII (l'esadecimale dei byte
 * UTF-8 del codice), così la codifica dei caratteri non cambia il risultato.
 */
class KinesisKdfModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("KinesisKdf")

    AsyncFunction("pbkdf2Sha256") { password: String, saltHex: String, iterations: Int, keyLength: Int ->
      val salt = ByteArray(saltHex.length / 2) { i ->
        saltHex.substring(i * 2, i * 2 + 2).toInt(16).toByte()
      }
      val spec = PBEKeySpec(password.toCharArray(), salt, iterations, keyLength * 8)
      try {
        val key = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
        key.joinToString(separator = "") { b -> "%02x".format(b.toInt() and 0xff) }
      } finally {
        spec.clearPassword()
      }
    }
  }
}
