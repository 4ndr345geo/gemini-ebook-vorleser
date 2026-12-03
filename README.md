# Folio — EBook-Leser (v1.2.2)

Offlinefähiger EBook-Leser für **EPUB**, **TXT**, **Markdown** und **HTML** mit konfigurierbarer Typografie, Papiermodi, seitlichem Seitenwischen, Lesezeichen, Randnotizen und mehrstimmiger Vorlesefunktion.

## Native Android-App (Kotlin & Jetpack Compose)

Im Ordner `android/` liegt jetzt eine vollständige **native Android-App in Kotlin + Jetpack Compose**:

- **Seitliches Blättern (`HorizontalPager`)**: Flüssiges Wischen von Seite zu Seite durch das gesamte Buch.
- **Native Android-Sprachausgabe (`TextToSpeech`)**: Direkter Zugriff auf alle installierten Google-/Systemstimmen (inkl. `<queries>`-Freigabe ab Android 11), Stimmtest, Stimmprofile, Sprechtempo, Sleep-Timer und automatisches Mitblättern.
- **Offline-Speicherung**: Lokale JSON- und Einstellungs-Persistenz für importierte EPUBs, Lesefortschritt, Lesezeichen und Notizen.

## Automatische Android-APK über GitHub Actions

Der Workflow `.github/workflows/build-android-apk.yml` baut automatisch bei jedem Push auf `main` eine native Kotlin-APK:

1. Laden Sie den Code in Ihr GitHub-Repository (`git add . && git commit -m "Kotlin Android App v1.2.2" && git push`).
2. Öffnen Sie auf GitHub den Tab **Actions** und wählen Sie den Lauf **Build Android APK**.
3. Laden Sie unter **Artifacts** die Datei **Folio-EBook-Leser-Kotlin-APK** herunter, entpacken Sie die ZIP-Datei auf Ihrem Smartphone und installieren Sie die `.apk`.

## Web-Vorschau lokal starten

```bash
npm install --legacy-peer-deps
npm run dev
```
