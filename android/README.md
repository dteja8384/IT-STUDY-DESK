# IT Study Desk Android app

This repository builds an Android APK wrapper for the live IT Study Desk website.

- App name: IT Study Desk
- Android application ID: `com.itstudydesk.app`
- Website loaded: https://it-study-desk1.onrender.com
- Siri, study materials, and the website's camera/photo question flow remain served by the website.
- Camera and microphone permissions are declared for Android.

## Build the APK

1. Open the repository's **Actions** tab on GitHub.
2. Select **Build Android App**.
3. Select **Run workflow** and confirm.
4. When the workflow finishes, open the run and download the `it-study-desk-android-debug` artifact.
5. Extract the ZIP and install `app-debug.apk` on an Android phone. Android may ask you to allow installation from that source.

This is a debug APK for testing and direct installation. A Play Store release needs a separately signed release build and store listing. The app requires an internet connection because the website and AI service are hosted online.
