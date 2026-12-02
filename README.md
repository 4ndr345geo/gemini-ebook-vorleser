# Folio — EBook-Leser (v1.2.0)

Offlinefähiger EBook-Leser für **EPUB**, **TXT**, **Markdown** und **HTML** mit konfigurierbarer Typografie, Papiermodi, Lesezeichen, Markierungen, Randnotizen und mehrstimmiger Vorlesefunktion mit einstellbarer Dauer.

## Funktionen

- **Bibliothek & Import**: Lokale Speicherung über IndexedDB, Drag-and-Drop-Import für `.epub`, `.txt`, `.md` und `.html`.
- **Typografie & Papiermodi**: Auswahl aus *Source Serif*, *Lora*, *Garamond* und *Grotesk*, stufenlose Schriftgröße (`13–30 px`), Zeilenabstand, Spaltenbreite, Initialen sowie die Papiermodi *Büttenpapier*, *Alabaster* und *Nachtausgabe*.
- **Vorlesen (Text-to-Speech)**: Auswahl aus allen installierten System- und Android-Stimmen sowie Stimmprofilen (*Klar & Neutral*, *Tief & Ruhig*, *Hell & Lebhaft*, *Warm & Getragen*), anpassbares Sprechtempo (`0.75×–1.6×`) und einstellbare Vorlesedauer (`5–180 Min.` Timer oder unbegrenzt).
- **Android-App (PWA)**: Installierbar über Google Chrome auf Android („Als Android-App installieren“) inklusive Offline-Service-Worker.

## Sourcecode auf GitHub veröffentlichen

```bash
git init
git add .
git commit -m "Folio EBook-Leser v1.2.0"
git branch -M main
git remote add origin https://github.com/4ndr345geo/gemini-ebook-leser.git
git push -u origin main
```

## Automatische Android-APK über GitHub Actions

Sobald der Sourcecode im GitHub-Repository liegt, baut der Workflow `.github/workflows/build-android-apk.yml` automatisch eine fertige Android-`.apk`-Datei:

1. Öffnen Sie auf GitHub Ihr Repository und klicken Sie oben auf den Tab **Actions**.
2. Wählen Sie den obersten Workflow-Lauf **Build Android APK** (falls nötig, über **Run workflow** starten).
3. Laden Sie ganz unten unter **Artifacts** die Datei **Folio-EBook-Leser-APK** herunter, entpacken Sie die ZIP-Datei auf Ihrem Android-Gerät und installieren Sie die `.apk`.

## Als native Android-APK lokal verpacken (optional mit Capacitor)

Falls Sie die `.apk`-Datei lokal mit Android Studio erzeugen möchten:

```bash
npm install --legacy-peer-deps
npm run build
npm install --legacy-peer-deps @capacitor/core @capacitor/cli @capacitor/android
npx cap init "Folio" "de.folio.ebookleser" --web-dir dist
npx cap add android
npx cap sync android
npx cap open android
```
