import CryptoKit
import Foundation

// RFC 6238 codes from an otpauth://totp link or a bare base32 key, like packages/secrets-crypto/src/totp.ts.
enum Totp {
  private static let alphabet = Array("ABCDEFGHIJKLMNOPQRSTUVWXYZ234567")

  private static func base32(_ text: String) -> Data? {
    var out = Data()
    var value = 0
    var bits = 0
    for char in text.uppercased() where !char.isWhitespace && char != "=" && char != "-" {
      guard let digit = alphabet.firstIndex(of: char) else { return nil }
      value = ((value << 5) | digit) & 0xffff
      bits += 5
      if bits >= 8 {
        bits -= 8
        out.append(UInt8((value >> bits) & 0xff))
      }
    }
    return out.isEmpty ? nil : out
  }

  static func code(_ value: String, at date: Date = Date()) -> String? {
    var secret: Data?
    var algorithm = "SHA1"
    var digits = 6
    var period = 30
    let text = value.trimmingCharacters(in: .whitespaces)
    if text.lowercased().hasPrefix("otpauth://") {
      guard let url = URLComponents(string: text), url.host?.lowercased() == "totp" else { return nil }
      let query = { (name: String) in url.queryItems?.first { $0.name.lowercased() == name }?.value }
      secret = query("secret").flatMap(base32)
      algorithm = query("algorithm")?.uppercased() ?? "SHA1"
      digits = query("digits").flatMap(Int.init).flatMap { (6...10).contains($0) ? $0 : nil } ?? 6
      period = query("period").flatMap(Int.init).flatMap { $0 > 0 ? $0 : nil } ?? 30
    } else {
      secret = base32(text)
    }
    guard let key = secret else { return nil }
    var counter = UInt64(date.timeIntervalSince1970 / Double(period)).bigEndian
    let message = Data(bytes: &counter, count: 8)
    let symmetric = SymmetricKey(data: key)
    let hash: [UInt8]
    switch algorithm {
    case "SHA256": hash = Array(HMAC<SHA256>.authenticationCode(for: message, using: symmetric))
    case "SHA512": hash = Array(HMAC<SHA512>.authenticationCode(for: message, using: symmetric))
    default: hash = Array(HMAC<Insecure.SHA1>.authenticationCode(for: message, using: symmetric))
    }
    let offset = Int(hash[hash.count - 1] & 0x0f)
    let bin =
      (UInt64(hash[offset] & 0x7f) << 24) | (UInt64(hash[offset + 1]) << 16)
      | (UInt64(hash[offset + 2]) << 8) | UInt64(hash[offset + 3])
    var mod: UInt64 = 1
    for _ in 0..<digits { mod *= 10 }
    let code = String(bin % mod)
    return String(repeating: "0", count: digits - code.count) + code
  }
}
