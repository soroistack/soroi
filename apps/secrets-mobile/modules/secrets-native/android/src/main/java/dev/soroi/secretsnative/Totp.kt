package dev.soroi.secretsnative

import android.net.Uri
import java.nio.ByteBuffer
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

// RFC 6238 codes from an otpauth://totp link or a bare base32 key, like packages/secrets-crypto/src/totp.ts.
object Totp {
  private const val BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"

  private fun base32(text: String): ByteArray? {
    val out = mutableListOf<Byte>()
    var value = 0
    var bits = 0
    for (char in text.uppercase().filter { !it.isWhitespace() && it != '=' && it != '-' }) {
      val digit = BASE32.indexOf(char)
      if (digit < 0) return null
      value = (value shl 5) or digit
      bits += 5
      if (bits >= 8) {
        bits -= 8
        out.add(((value shr bits) and 0xff).toByte())
      }
    }
    return if (out.isEmpty()) null else out.toByteArray()
  }

  fun code(value: String, nowMs: Long = System.currentTimeMillis()): String? {
    var secret: ByteArray?
    var algorithm = "HmacSHA1"
    var digits = 6
    var period = 30L
    if (value.startsWith("otpauth://", ignoreCase = true)) {
      val uri = Uri.parse(value.trim())
      if (!uri.host.equals("totp", ignoreCase = true)) return null
      secret = base32(uri.getQueryParameter("secret") ?: return null)
      algorithm = when (uri.getQueryParameter("algorithm")?.uppercase()) {
        "SHA256" -> "HmacSHA256"
        "SHA512" -> "HmacSHA512"
        else -> "HmacSHA1"
      }
      digits = uri.getQueryParameter("digits")?.toIntOrNull()?.takeIf { it in 6..10 } ?: 6
      period = uri.getQueryParameter("period")?.toLongOrNull()?.takeIf { it > 0 } ?: 30L
    } else {
      secret = base32(value)
    }
    val key = secret ?: return null
    val mac = Mac.getInstance(algorithm)
    mac.init(SecretKeySpec(key, algorithm))
    val hash = mac.doFinal(ByteBuffer.allocate(8).putLong(nowMs / 1000 / period).array())
    val offset = hash.last().toInt() and 0x0f
    val bin = ((hash[offset].toInt() and 0x7f) shl 24) or
      ((hash[offset + 1].toInt() and 0xff) shl 16) or
      ((hash[offset + 2].toInt() and 0xff) shl 8) or
      (hash[offset + 3].toInt() and 0xff)
    var mod = 1L
    repeat(digits) { mod *= 10 }
    return (bin.toLong() % mod).toString().padStart(digits, '0')
  }
}
