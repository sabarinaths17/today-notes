# Android files

`src-tauri/gen/` is not in git. After `tauri android init`, redo these:

1. Copy `DriveAuth.kt` and `MainActivity.kt` to `gen/android/app/src/main/java/local/todaynotes/`.
2. In `gen/android/app/build.gradle.kts`, add `implementation("com.google.android.gms:play-services-auth:21.3.0")`.
3. In `gen/android/app/src/main/AndroidManifest.xml`, add `android:windowSoftInputMode="adjustResize"` to the activity.

For sync, the Google Cloud project needs the Drive API and an Android OAuth client with package
`local.todaynotes` and the SHA-1 of the certificate that signed the installed APK.
