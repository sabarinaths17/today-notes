package local.todaynotes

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

  fun attach(view: WebView) {
    webView = view
    view.addJavascriptInterface(this, "DriveAuth")
  }

  /** With `ask` false, never shows a Google screen. */
  @JavascriptInterface
  fun request(ask: Boolean) {
    activity.runOnUiThread {
      val wanted = AuthorizationRequest.builder()
        .setRequestedScopes(listOf(Scope("https://www.googleapis.com/auth/drive")))
        .build()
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
    activity.runOnUiThread { webView?.evaluateJavascript(js, null) }
  }
}
