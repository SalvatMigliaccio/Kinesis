import CommonCrypto
import ExpoModulesCore

/// PBKDF2-HMAC-SHA256 di sistema (ADR-05); vedi il modulo Android per il formato della password.
public class KinesisKdfModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KinesisKdf")

    AsyncFunction("pbkdf2Sha256") { (password: String, saltHex: String, iterations: Int, keyLength: Int) -> String in
      var salt = [UInt8]()
      var index = saltHex.startIndex
      while index < saltHex.endIndex {
        let next = saltHex.index(index, offsetBy: 2)
        salt.append(UInt8(saltHex[index..<next], radix: 16) ?? 0)
        index = next
      }
      let passwordBytes = [Int8](password.utf8.map { Int8(bitPattern: $0) })
      var key = [UInt8](repeating: 0, count: keyLength)
      let status = CCKeyDerivationPBKDF(
        CCPBKDFAlgorithm(kCCPBKDF2),
        passwordBytes,
        passwordBytes.count,
        salt,
        salt.count,
        CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256),
        UInt32(iterations),
        &key,
        keyLength
      )
      guard status == kCCSuccess else {
        throw Exception(name: "KdfFailed", description: "PBKDF2 non riuscito (\(status))")
      }
      return key.map { String(format: "%02x", $0) }.joined()
    }
  }
}
