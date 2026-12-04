package com.finmatrix

import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import androidx.core.view.WindowCompat
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "main"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    applySystemBars()
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    applySystemBars()
  }

  /**
   * The app draws edge to edge, and its own white tab bars and pinned footers already reach under
   * the system navigation bar. React Native's edge-to-edge setup (WindowUtil.enableEdgeToEdge)
   * hard-codes navigation-bar contrast enforcement ON, so on 3-button navigation Android laid a
   * translucent scrim over that white — a grey band under every tab bar, darker still when the
   * phone was in dark mode. Expo's EdgeToEdgePackage, which would apply the theme's setting, only
   * runs through ReactActivityDelegateWrapper, which this activity does not use. So: no scrim,
   * and dark buttons, since what sits under them is always the app's light surface.
   */
  private fun applySystemBars() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      window.isNavigationBarContrastEnforced = false
    }
    WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightNavigationBars = true
  }
}
