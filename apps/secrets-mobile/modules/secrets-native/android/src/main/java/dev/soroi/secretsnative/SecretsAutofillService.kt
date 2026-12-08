package dev.soroi.secretsnative

import android.app.PendingIntent
import android.app.assist.AssistStructure
import android.content.Intent
import android.os.CancellationSignal
import android.service.autofill.AutofillService
import android.service.autofill.Dataset
import android.service.autofill.FillCallback
import android.service.autofill.FillRequest
import android.service.autofill.FillResponse
import android.service.autofill.SaveCallback
import android.service.autofill.SaveRequest
import android.text.InputType
import android.view.View
import android.view.autofill.AutofillId
import android.widget.RemoteViews
import androidx.annotation.RequiresApi

// Android asks this service when the person focuses a field. It answers only for login and 2FA code forms, and only with one
// "Fill from Secrets" row. The row opens AutofillUnlockActivity, which asks for biometrics and picks the login.
// The service never reads the sealed logins.
@RequiresApi(26)
class SecretsAutofillService : AutofillService() {
  override fun onFillRequest(request: FillRequest, cancellation: CancellationSignal, callback: FillCallback) {
    val structure = request.fillContexts.lastOrNull()?.structure ?: return callback.onSuccess(null)
    val form = LoginForm.find(structure)
    if (form.password == null && form.username == null && form.code == null) return callback.onSuccess(null)
    if (structure.activityComponent.packageName == packageName) return callback.onSuccess(null)
    if (!AutofillVault.exists(this)) return callback.onSuccess(null)

    val intent = Intent(this, AutofillUnlockActivity::class.java)
      .putExtra(AutofillUnlockActivity.EXTRA_USERNAME_ID, form.username)
      .putExtra(AutofillUnlockActivity.EXTRA_PASSWORD_ID, form.password)
      .putExtra(AutofillUnlockActivity.EXTRA_CODE_ID, form.code)
      .putExtra(AutofillUnlockActivity.EXTRA_DOMAIN, form.webDomain)
      .putExtra(AutofillUnlockActivity.EXTRA_PACKAGE, structure.activityComponent.packageName)
    // Mutable: Android adds the assist structure to the intent when it starts the activity.
    val sender = PendingIntent.getActivity(
      this,
      form.hashCode(),
      intent,
      PendingIntent.FLAG_CANCEL_CURRENT or PendingIntent.FLAG_MUTABLE,
    ).intentSender

    val label = RemoteViews(packageName, android.R.layout.simple_list_item_1).apply {
      setTextViewText(android.R.id.text1, getString(R.string.secrets_autofill_unlock))
    }
    val dataset = Dataset.Builder(label).apply {
      form.ids().forEach { setValue(it, null) }
      setAuthentication(sender)
    }.build()
    callback.onSuccess(FillResponse.Builder().addDataset(dataset).build())
  }

  override fun onSaveRequest(request: SaveRequest, callback: SaveCallback) {
    callback.onSuccess()
  }
}

@RequiresApi(26)
data class LoginForm(
  val username: AutofillId?,
  val password: AutofillId?,
  val code: AutofillId?,
  val webDomain: String?,
) {
  fun ids() = listOfNotNull(username, password, code)

  companion object {
    fun find(structure: AssistStructure): LoginForm {
      val fields = mutableListOf<Pair<AutofillId, Kind>>()
      var domain: String? = null
      for (index in 0 until structure.windowNodeCount) {
        walk(structure.getWindowNodeAt(index).rootViewNode) { node ->
          node.webDomain?.let { if (it.isNotBlank()) domain = it }
          val id = node.autofillId ?: return@walk
          if (node.autofillType != View.AUTOFILL_TYPE_TEXT) return@walk
          kind(node)?.let { fields.add(id to it) }
        }
      }
      val password = fields.firstOrNull { it.second == Kind.Password }?.first
      val code = fields.firstOrNull { it.second == Kind.Code }?.first
      // A field without hints just before the password is the username, as on most login forms.
      val username = fields.firstOrNull { it.second == Kind.Username }?.first
        ?: password?.let { pass ->
          fields.takeWhile { it.first != pass }.lastOrNull { it.second == Kind.Text }?.first
        }
      return LoginForm(username, password, code, domain)
    }

    private fun walk(node: AssistStructure.ViewNode, visit: (AssistStructure.ViewNode) -> Unit) {
      visit(node)
      for (index in 0 until node.childCount) walk(node.getChildAt(index), visit)
    }

    private enum class Kind { Username, Password, Code, Text }

    // The 2FA code field: Android hints (smsOTPCode, 2faAppOTPCode), autocomplete="one-time-code" in
    // web pages, or a name like otp or 2fa. Postal and promo codes are not 2FA codes.
    private fun isCode(node: AssistStructure.ViewNode, hints: List<String>): Boolean {
      if (hints.any { it.contains("otp") || it == "one-time-code" }) return true
      val attrs = node.htmlInfo?.attributes ?: emptyList()
      if (attrs.any { it.first == "autocomplete" && it.second.lowercase().contains("one-time-code") }) return true
      val words = listOfNotNull(node.idEntry, node.hint, attrs.firstOrNull { it.first == "name" }?.second)
        .joinToString(" ").lowercase()
      if (Regex("zip|postal|post_?code|country|promo|coupon|voucher").containsMatchIn(words)) return false
      return Regex("otp|totp|2fa|mfa|two.?factor|verification.?code|auth.?code").containsMatchIn(words)
    }

    private fun kind(node: AssistStructure.ViewNode): Kind? {
      val hints = node.autofillHints?.map { it.lowercase() } ?: emptyList()
      if (isCode(node, hints)) return Kind.Code
      if (hints.any { it.contains("password") }) return Kind.Password
      if (hints.any { it.contains("username") || it.contains("email") }) return Kind.Username
      val variation = node.inputType and InputType.TYPE_MASK_VARIATION
      val isText = node.inputType and InputType.TYPE_MASK_CLASS == InputType.TYPE_CLASS_TEXT
      if (isText && variation in PASSWORD_VARIATIONS) return Kind.Password
      val html = node.htmlInfo
      val htmlType = html?.attributes?.firstOrNull { it.first == "type" }?.second?.lowercase()
      if (htmlType == "password") return Kind.Password
      if (htmlType == "email") return Kind.Username
      val words = listOfNotNull(node.idEntry, node.hint, html?.attributes?.firstOrNull { it.first == "name" }?.second)
        .joinToString(" ").lowercase()
      if (words.contains("user") || words.contains("email") || words.contains("login")) return Kind.Username
      if (isText && variation == InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS) return Kind.Username
      if (isText || htmlType == "text") return Kind.Text
      return null
    }

    private val PASSWORD_VARIATIONS = setOf(
      InputType.TYPE_TEXT_VARIATION_PASSWORD,
      InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD,
      InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD,
    )
  }
}
