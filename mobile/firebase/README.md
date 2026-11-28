# Firebase files for the phone apps

Put the two files Firebase gives you for your project here. They are not kept in git.

| File | From Firebase | Goes to |
| --- | --- | --- |
| `google-services.json` | Project settings > Your apps > Android app > Download | `android/app/` |
| `GoogleService-Info.plist` | Project settings > Your apps > iOS app > Download | `ios/App/App/` |

`npm run prepare:native` checks both files (right app ID, Google sign-in turned on, signing key added) and copies them.
Add the apps in Firebase with exactly the app ID the project uses (default `org.gdgociter.aurix`), turn on Google sign-in first, and add the Android signing key's SHA-1 before you download the file. See `../README.md`.
