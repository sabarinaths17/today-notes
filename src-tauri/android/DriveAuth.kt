package local.todaynotes

import android.accounts.Account
import android.accounts.AccountManager
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import com.google.android.gms.auth.GoogleAuthUtil
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.Scope
import org.json.JSONObject

/**
 * Gets a Google Drive access token for the page. Google knows the app by its package name
 * and signing certificate, so no id or secret is kept here. Create it while the activity
 * is being built, because it registers for a result.
 */
class DriveAuth(private val activity: MainActivity) {
  private var webView: WebView? = null

  private val consent: ActivityResultLauncher<IntentSenderRequest> =
    activity.registerForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) { result ->
      try {
        val granted = Identity.getAuthorizationClient(activity).getAuthorizationResultFromIntent(result.data)
        reply(granted.accessToken, null)
      } catch (error: Exception) {
        reply(null, error.message ?: "Sign-in was cancelled")
      }
    }

  /** The account picked with "Switch account"; until then Google chooses. Only its name is kept. */
  private val saved by lazy { activity.getSharedPreferences("drive", Context.MODE_PRIVATE) }

  private val picker: ActivityResultLauncher<Intent> =
    activity.registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
      val name = result.data?.getStringExtra(AccountManager.KEY_ACCOUNT_NAME)
      val picked = result.resultCode == Activity.RESULT_OK && name != null
      if (picked) saved.edit().putString("account", name).apply()
      run("window.onDriveAccount && window.onDriveAccount($picked)")
    }

  fun attach(view: WebView) {
    webView = view
    view.addJavascriptInterface(this, "DriveAuth")
  }

  /** With `ask` false, never shows a Google screen. */
  @JavascriptInterface
  fun request(ask: Boolean) {
    activity.runOnUiThread {
      val builder = AuthorizationRequest.builder()
        .setRequestedScopes(listOf(Scope("https://www.googleapis.com/auth/drive")))
      saved.getString("account", null)?.let { builder.setAccount(Account(it, "com.google")) }
      val wanted = builder.build()
      Identity.getAuthorizationClient(activity).authorize(wanted)
        .addOnSuccessListener { result ->
          val screen = result.pendingIntent
          when {
            !result.hasResolution() -> reply(result.accessToken, null)
            ask && screen != null -> consent.launch(IntentSenderRequest.Builder(screen.intentSender).build())
            else -> reply(null, "Tap Drive sync to sign in")
          }
        }
        .addOnFailureListener { reply(null, it.message ?: "Sign-in failed") }
    }
  }

  /** Shows Android's list of Google accounts on this phone. */
  @JavascriptInterface
  fun choose() {
    activity.runOnUiThread {
      picker.launch(
        AccountManager.newChooseAccountIntent(null, null, arrayOf("com.google"), null, null, null, null),
      )
    }
  }

  /** Forgets a token Drive no longer accepts. */
  @JavascriptInterface
  fun forget(token: String) {
    try {
      GoogleAuthUtil.clearToken(activity, token)
    } catch (_: Exception) {
    }
  }

  private fun reply(token: String?, error: String?) {
    val js = "window.onDriveToken && window.onDriveToken(" +
      "${JSONObject.quote(token ?: "")}, ${JSONObject.quote(error ?: "")})"
    run(js)
  }

  private fun run(js: String) {
    activity.runOnUiThread { webView?.evaluateJavascript(js, null) }
  }
}
