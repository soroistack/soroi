package dev.soroi.secretsnative

import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PersistableBundle
import android.os.SystemClock
import android.provider.Settings
import android.util.Base64
import android.view.autofill.AutofillManager
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.bouncycastle.crypto.generators.Argon2BytesGenerator
import org.bouncycastle.crypto.params.Argon2Parameters

class SecretsNativeModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw CodedException("No React context.")

  override fun definition() = ModuleDefinition {
    Name("SecretsNative")

    AsyncFunction("argon2id") { password: String, salt: String, memoryKiB: Int, iterations: Int, parallelism: Int, length: Int ->
      val params = Argon2Parameters.Builder(Argon2Parameters.ARGON2_id)
        .withVersion(Argon2Parameters.ARGON2_VERSION_13)
        .withMemoryAsKB(memoryKiB)
        .withIterations(iterations)
        .withParallelism(parallelism)
        .withSalt(Base64.decode(salt, Base64.NO_WRAP))
        .build()
      val generator = Argon2BytesGenerator()
      generator.init(params)
      val out = ByteArray(length)
      val pwd = Base64.decode(password, Base64.NO_WRAP)
      generator.generateBytes(pwd, out)
      pwd.fill(0)
      Base64.encodeToString(out, Base64.NO_WRAP)
    }

    Function("bootTime") {
      (System.currentTimeMillis() - SystemClock.elapsedRealtime()).toDouble()
    }

    // Android 13 hides a sensitive clip from the copy preview. The clear runs only while the app process lives,
    // so the JS side clears it again when Secrets comes back.
    AsyncFunction("copySecret") { text: String, seconds: Double ->
      val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
      val clip = ClipData.newPlainText("Secret", text)
      if (Build.VERSION.SDK_INT >= 33) {
        clip.description.extras = PersistableBundle().apply {
          putBoolean(ClipDescription.EXTRA_IS_SENSITIVE, true)
        }
      }
      Handler(Looper.getMainLooper()).post { clipboard.setPrimaryClip(clip) }
      Handler(Looper.getMainLooper()).postDelayed({
        // Android 10 and later hide the clipboard from apps in the background (null). Clear it then too.
        val current = runCatching { clipboard.primaryClip?.getItemAt(0)?.text?.toString() }.getOrNull()
        if (current == null || current == text) {
          if (Build.VERSION.SDK_INT >= 28) clipboard.clearPrimaryClip()
          else clipboard.setPrimaryClip(ClipData.newPlainText("", ""))
        }
      }, (seconds * 1000).toLong())
    }

    AsyncFunction("writeAutofill") { entriesJson: String ->
      AutofillVault.write(context, entriesJson.toByteArray(Charsets.UTF_8))
    }

    AsyncFunction("clearAutofill") {
      AutofillVault.clear(context)
    }

    AsyncFunction("autofillEnabled") {
      if (Build.VERSION.SDK_INT < 26) return@AsyncFunction false
      context.getSystemService(AutofillManager::class.java)?.hasEnabledAutofillServices() == true
    }

    AsyncFunction("openAutofillSettings") {
      if (Build.VERSION.SDK_INT < 26) return@AsyncFunction
      val intent = Intent(Settings.ACTION_REQUEST_SET_AUTOFILL_SERVICE)
        .setData(Uri.parse("package:${context.packageName}"))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }
  }
}
