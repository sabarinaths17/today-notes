package local.todaynotes

import android.os.Bundle
import android.webkit.WebView

class MainActivity : TauriActivity() {
  private val drive = DriveAuth(this)

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
  }

  override fun onWebViewCreate(webView: WebView) {
    drive.attach(webView)
  }
}
