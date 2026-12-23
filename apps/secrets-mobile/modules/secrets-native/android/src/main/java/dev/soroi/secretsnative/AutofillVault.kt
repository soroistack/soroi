package dev.soroi.secretsnative

import android.content.Context
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import org.json.JSONArray
import java.io.File
import java.nio.ByteBuffer
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.SecureRandom
import java.security.spec.MGF1ParameterSpec
import java.security.spec.X509EncodedKeySpec
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.OAEPParameterSpec
import javax.crypto.spec.PSource
import javax.crypto.spec.SecretKeySpec

data class AutofillEntry(
  val id: String,
  val name: String,
  val urls: List<String>,
  val username: String,
  val password: String,
  /** The otpauth:// link of the login's 2FA code, if it has one. */
  val totp: String? = null,
)

// The logins the autofill service may fill. The app seals them with a fresh AES key, and wraps that key with the
// public half of an Android Keystore RSA key. The private half works only right after a strong biometric check,
// so the service itself can never read a password. File: [key length][wrapped key][iv][ciphertext].
object AutofillVault {
  private const val ALIAS = "soroi-secrets-autofill"
  private const val FILE = "autofill.sealed"
  private const val RSA = "RSA/ECB/OAEPWithSHA-256AndMGF1Padding"

  // Android Keystore supports OAEP with MGF1 over SHA-1 only. Both sides must name it.
  private val oaep = OAEPParameterSpec("SHA-256", "MGF1", MGF1ParameterSpec.SHA1, PSource.PSpecified.DEFAULT)

  private fun file(context: Context) = File(context.noBackupFilesDir, FILE)

  private fun keyStore() = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

  fun write(context: Context, json: ByteArray) {
    val aesKey = ByteArray(32).also { SecureRandom().nextBytes(it) }
    val iv = ByteArray(12).also { SecureRandom().nextBytes(it) }
    val aes = Cipher.getInstance("AES/GCM/NoPadding")
    aes.init(Cipher.ENCRYPT_MODE, SecretKeySpec(aesKey, "AES"), GCMParameterSpec(128, iv))
    val sealed = aes.doFinal(json)

    // Encrypting with the public half needs no biometrics. A software copy of the key avoids Keystore limits.
    val publicKey = KeyFactory.getInstance("RSA")
      .generatePublic(X509EncodedKeySpec(publicKeyBytes()))
    val rsa = Cipher.getInstance(RSA)
    rsa.init(Cipher.ENCRYPT_MODE, publicKey, oaep)
    val wrapped = rsa.doFinal(aesKey)
    aesKey.fill(0)

    val out = ByteBuffer.allocate(2 + wrapped.size + iv.size + sealed.size)
      .putShort(wrapped.size.toShort()).put(wrapped).put(iv).put(sealed).array()
    val target = file(context)
    val temp = File(target.parentFile, "$FILE.tmp")
    temp.writeBytes(out)
    temp.renameTo(target)
  }

  fun clear(context: Context) {
    file(context).delete()
    runCatching { keyStore().deleteEntry(ALIAS) }
  }

  fun exists(context: Context) = file(context).exists() && keyStore().containsAlias(ALIAS)

  /** A cipher ready to unwrap the AES key. BiometricPrompt unlocks it. Null when nothing is stored. */
  fun unwrapCipher(context: Context): Cipher? {
    if (!exists(context)) return null
    val privateKey = keyStore().getKey(ALIAS, null) as? PrivateKey ?: return null
    return Cipher.getInstance(RSA).apply { init(Cipher.DECRYPT_MODE, privateKey, oaep) }
  }

  fun read(context: Context, unlocked: Cipher): List<AutofillEntry> {
    val buffer = ByteBuffer.wrap(file(context).readBytes())
    val wrapped = ByteArray(buffer.short.toInt()).also { buffer.get(it) }
    val iv = ByteArray(12).also { buffer.get(it) }
    val sealed = ByteArray(buffer.remaining()).also { buffer.get(it) }
    val aesKey = unlocked.doFinal(wrapped)
    val aes = Cipher.getInstance("AES/GCM/NoPadding")
    aes.init(Cipher.DECRYPT_MODE, SecretKeySpec(aesKey, "AES"), GCMParameterSpec(128, iv))
    val json = JSONArray(String(aes.doFinal(sealed), Charsets.UTF_8))
    aesKey.fill(0)
    return (0 until json.length()).map { index ->
      val row = json.getJSONObject(index)
      val urls = row.optJSONArray("urls")
      AutofillEntry(
        id = row.getString("id"),
        name = row.optString("name"),
        urls = (0 until (urls?.length() ?: 0)).map { urls!!.getString(it) },
        username = row.optString("username"),
        password = row.optString("password"),
        totp = row.optString("totp").ifEmpty { null },
      )
    }
  }

  private fun publicKeyBytes(): ByteArray {
    val store = keyStore()
    if (!store.containsAlias(ALIAS)) {
      val spec = KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
        .setKeySize(2048)
        .setDigests(KeyProperties.DIGEST_SHA256, KeyProperties.DIGEST_SHA1)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_RSA_OAEP)
        .setUserAuthenticationRequired(true)
        .setInvalidatedByBiometricEnrollment(true)
        .apply {
          if (Build.VERSION.SDK_INT >= 30) {
            setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG)
          }
        }
        .build()
      KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_RSA, "AndroidKeyStore").apply {
        initialize(spec)
        generateKeyPair()
      }
    }
    return store.getCertificate(ALIAS).publicKey.encoded
  }

  fun host(url: String): String? {
    val full = if (url.contains("://")) url else "https://$url"
    val host = runCatching { java.net.URI(full).host }.getOrNull()?.lowercase() ?: return null
    return host.removePrefix("www.")
  }
}
