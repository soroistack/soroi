package dev.soroi.secretsnative

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.service.autofill.Dataset
import android.view.autofill.AutofillId
import android.view.autofill.AutofillManager
import android.view.autofill.AutofillValue
import android.widget.RemoteViews
import androidx.annotation.RequiresApi
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_STRONG
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity

// Opens the sealed logins after a strong biometric check, picks the login for the site or app, and hands
// the username, password and current 2FA code back to Android as one dataset.
@RequiresApi(26)
class AutofillUnlockActivity : FragmentActivity() {
  companion object {
    const val EXTRA_USERNAME_ID = "dev.soroi.secrets.USERNAME_ID"
    const val EXTRA_PASSWORD_ID = "dev.soroi.secrets.PASSWORD_ID"
    const val EXTRA_CODE_ID = "dev.soroi.secrets.CODE_ID"
    const val EXTRA_DOMAIN = "dev.soroi.secrets.DOMAIN"
    const val EXTRA_PACKAGE = "dev.soroi.secrets.PACKAGE"
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val cipher = runCatching { AutofillVault.unwrapCipher(this) }.getOrNull()
    if (cipher == null) {
      // The key is gone after a biometric change. The app writes a new one the next time it unlocks.
      return message("Open Secrets and unlock it once. Then try again.")
    }
    val prompt = BiometricPrompt(this, ContextCompat.getMainExecutor(this), object : BiometricPrompt.AuthenticationCallback() {
      override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
        val unlocked = result.cryptoObject?.cipher ?: return finishCanceled()
        val entries = runCatching { AutofillVault.read(this@AutofillUnlockActivity, unlocked) }
          .getOrElse { return message("Open Secrets and unlock it once. Then try again.") }
        choose(entries)
      }

      override fun onAuthenticationError(errorCode: Int, errString: CharSequence) = finishCanceled()
    })
    val info = BiometricPrompt.PromptInfo.Builder()
      .setTitle("Fill from Secrets")
      .setNegativeButtonText("Cancel")
      .setAllowedAuthenticators(BIOMETRIC_STRONG)
      .build()
    prompt.authenticate(info, BiometricPrompt.CryptoObject(cipher))
  }

  private fun choose(all: List<AutofillEntry>) {
    // A 2FA step without a login field: offer only logins that have a code.
    val codeOnly = parcelable(EXTRA_CODE_ID) != null && parcelable(EXTRA_USERNAME_ID) == null &&
      parcelable(EXTRA_PASSWORD_ID) == null
    val entries = if (codeOnly) all.filter { it.totp != null } else all
    val domain = intent.getStringExtra(EXTRA_DOMAIN)?.lowercase()?.removePrefix("www.")
    val app = intent.getStringExtra(EXTRA_PACKAGE)
    val matches = entries.filter { entry ->
      entry.urls.any { url ->
        if (app != null && url == "androidapp://$app") return@any true
        val site = AutofillVault.host(url) ?: return@any false
        domain != null && (domain == site || domain.endsWith(".$site") || site.endsWith(".$domain"))
      }
    }
    if (matches.size == 1) return fill(matches[0])
    val shown = matches.ifEmpty { entries }.sortedBy { it.name.lowercase() }
    if (shown.isEmpty()) return message("Secrets has no logins yet.")
    AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
      .setTitle(if (matches.isEmpty() && domain != null) "No login for $domain" else "Pick a login")
      .setItems(shown.map { "${it.name}\n${it.username}" }.toTypedArray()) { _, index -> fill(shown[index]) }
      .setOnCancelListener { finishCanceled() }
      .show()
  }

  private fun fill(entry: AutofillEntry) {
    val usernameId = parcelable(EXTRA_USERNAME_ID)
    val passwordId = parcelable(EXTRA_PASSWORD_ID)
    val codeId = parcelable(EXTRA_CODE_ID)
    val label = RemoteViews(packageName, android.R.layout.simple_list_item_1).apply {
      setTextViewText(android.R.id.text1, entry.name)
    }
    val dataset = Dataset.Builder(label).apply {
      usernameId?.let { setValue(it, AutofillValue.forText(entry.username)) }
      passwordId?.let { setValue(it, AutofillValue.forText(entry.password)) }
      val code = entry.totp?.let { Totp.code(it) }
      if (codeId != null && code != null) setValue(codeId, AutofillValue.forText(code))
    }.build()
    setResult(Activity.RESULT_OK, Intent().putExtra(AutofillManager.EXTRA_AUTHENTICATION_RESULT, dataset))
    finish()
  }

  private fun parcelable(name: String): AutofillId? =
    if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(name, AutofillId::class.java)
    else @Suppress("DEPRECATION") intent.getParcelableExtra(name)

  private fun message(text: String) {
    AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
      .setMessage(text)
      .setPositiveButton("OK") { _, _ -> finishCanceled() }
      .setOnCancelListener { finishCanceled() }
      .show()
  }

  private fun finishCanceled() {
    setResult(Activity.RESULT_CANCELED)
    finish()
  }
}
