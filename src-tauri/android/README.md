# Android files

`src-tauri/gen/` is not in git. After `tauri android init`, redo these:

1. Copy `DriveAuth.kt` and `MainActivity.kt` to `gen/android/app/src/main/java/local/todaynotes/`.
2. In `gen/android/app/build.gradle.kts`, add `implementation("com.google.android.gms:play-services-auth:21.3.0")`.
3. In `gen/android/app/src/main/AndroidManifest.xml`, add `android:windowSoftInputMode="adjustResize"` to the activity.

For sync, the Google Cloud project needs the Drive API and an Android OAuth client with package
`local.todaynotes` and the SHA-1 of the certificate that signed the installed APK.

## Launcher icon

`res/` holds the Android launcher icon made from `app-icon.svg` (same design as the PC icon): copy its folders into `gen/android/app/src/main/res/` after `tauri android init`, and delete `drawable/ic_launcher_background.xml` and `drawable-v24/ic_launcher_foreground.xml` there (Tauri's default robot icon). The adaptive icon is the note glyph on `#2D2A26`.
