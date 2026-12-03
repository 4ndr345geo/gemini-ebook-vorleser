# Security Summary

**Reviewed Files**: 26
**Issues Resolved**: 13

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Zip-Bomb & Cumulative Archive Decompression | `android/app/src/main/java/de/folio/ebookleser/data/EpubImporter.kt` | 22 | `importEpub` buffered individual ZIP entries up to 8 MB across 1,500 files without a cumulative decompressed byte cap, allowing small compressed archives to exhaust Android heap memory. | High | Fixed | Added a 48 MB cumulative uncompressed byte ceiling (`MAX_TOTAL_UNCOMPRESSED_BYTES`) across the entire ZIP stream and skipped unused binary font/media files during import. |
| Backtracking HTML Regex & Active-Tag Stripping | `android/app/src/main/java/de/folio/ebookleser/data/EpubImporter.kt` | 380 | Chapter extraction ran multi-line backreference regexes over large HTML strings, creating CPU backtracking risk and potentially leaving unclosed active tags before `Html.fromHtml`. | Medium | Fixed | Bounded per-chapter HTML length to 2M characters and replaced backreference regexes with a linear-time tag scanner (`stripDangerousContainers`) that discards `<script>`, `<style>`, `<nav>`, `<iframe>`, `<object>`, `<embed>`, `<svg>`, and `<noscript>` blocks. |
| Unverified Image Bytes & Image Dimension Flood | `android/app/src/main/java/de/folio/ebookleser/data/EpubImporter.kt` | 145 | Cover bytes were written directly to internal storage based on declared manifest type/extension without verifying image headers or pixel dimensions. | Medium | Fixed | Added `isValidDecodedRasterImage` using `BitmapFactory` bounds decoding to require valid JPEG/PNG/GIF/WebP headers within `4096×4096` px before saving. |
| Cover Path Confinement & Orphan File Cleanup | `android/app/src/main/java/de/folio/ebookleser/data/LibraryRepository.kt` | 31 | Persisted JSON accepted arbitrary `coverFilePath` strings and `onDeleteBook` left cover image files on disk after removal. | Medium | Fixed | Added canonical path confinement (`isConfinedCoverPath`) restricting cover reads and deletions strictly to `filesDir/covers/` and wired cover cleanup into `MainActivity.onDeleteBook`. |
| Unencrypted Device Backups Enabled | `android/app/src/main/AndroidManifest.xml` | 12 | `android:allowBackup="true"` permitted unencrypted ADB/cloud extraction of stored books, bookmarks, and private margin annotations. | Medium | Fixed | Disabled device backups (`android:allowBackup="false"`). |
| Non-Atomic JSON Writes & Unbounded File Reads | `android/app/src/main/java/de/folio/ebookleser/data/LibraryRepository.kt` | 45 | Library JSON files were overwritten in place and read without size bounds, risking silent library reset on write interruption or OOM on corrupted files. | Low | Fixed | Switched persistence to atomic `.tmp`-file rename writes (`writeAtomicText`) and bounded JSON reads to 32 MB (`MAX_PERSISTED_JSON_BYTES`). |
| Unfiltered `ACTION_VIEW` URI Schemes | `android/app/src/main/java/de/folio/ebookleser/MainActivity.kt` | 47 | Incoming `ACTION_VIEW` intents forwarded any URI directly to the importer without validating the URI scheme. | Low | Fixed | Restricted incoming intents to `content://` and `file://` schemes only. |
| Explicit XML External Entity Prevention | `android/app/src/main/java/de/folio/ebookleser/data/EpubImporter.kt` | 290 | OPF and container XML parsing relied on default pull-parser settings without explicitly disabling `DOCDECL` processing. | Low | Fixed | Added `newSafeXmlPullParser` explicitly disabling `FEATURE_PROCESS_DOCDECL`. |
| Untrusted Data URLs in Web EPUB Metadata | `src/utils/epubParser.ts` | 109 | Declared `media-type` values from imported EPUB `content.opf` were interpolated into `data:` cover URLs without an allowlist. | Medium | Fixed | Added `getSafeImageMimeType` and `isSafeImageSrc` to allow only JPEG, PNG, GIF, and WebP base64 images. |
| Unbounded File, Archive & Image Parsing (Web) | `src/utils/epubParser.ts` | 4 | Imported `.epub`, `.html`, `.txt`, and `.md` files had no upload cap, ZIP entry cap, or image decompression limits. | Medium | Fixed | Enforced 50 MB file size cap, 1,500 ZIP entry cap, 5 MB image limits (`readSafeImageDataUrl`), 64-level DOM depth cap, and 15M-character text ceiling. |
| Unvalidated IndexedDB & Storage Records (Web) | `src/utils/storage.ts` | 28 | Stored settings and IndexedDB book/bookmark/annotation entries were read without schema or range validation. | Low | Fixed | Added `sanitizeReaderSettings` and structural record filters across `getAllBooks`, `getAllBookmarks`, and `getAllAnnotations`. |
| Overbroad Workflow Permissions & Version Input | `.github/workflows/build-android-apk.yml` | 11 | The APK workflow lacked minimal token permissions and strict semver validation before constructing build paths. | Low | Fixed | Restricted job token permissions to `contents: read` and validated `APP_VERSION` against `^\d+\.\d+\.\d+$`. |
| Build-Time Dependency Advisory | `package.json` | 38 | `bun audit` reported 3 moderate build-time advisories in transitive devDependencies (`vite-plugin-pwa > workbox-build > glob / minimatch`). | Low | Needs Follow-Up | Affects build-time tooling only (not shipped in runtime browser code or Android Kotlin APK); update `vite-plugin-pwa` when an upstream `workbox-build` release bumps those dependencies. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Native Compose Rendering | `android/app/src/main/java/de/folio/ebookleser/ui/ReaderScreen.kt` | All book prose, notes, and metadata render inside Jetpack Compose `Text` composables without any embedded WebView or HTML/JS runtime. |
| Safe React JSX Rendering | `src/components/ReaderParagraph.tsx` | All parsed web reader content renders through React JSX text nodes, never via `innerHTML` or `dangerouslySetInnerHTML`. |
| Android 11+ TTS Scoping | `android/app/src/main/AndroidManifest.xml` | Package visibility is limited strictly to `android.intent.action.TTS_SERVICE` via `<queries>`. |
| Secret & Key Isolation | `.env.example` | No API keys, tokens, or private credentials are embedded in Android or Web client code. |
| Path Normalization Inside Archives | `android/app/src/main/java/de/folio/ebookleser/data/EpubImporter.kt` | `resolvePath` strips control bytes, URL fragments/queries, safely percent-decodes paths, normalizes `..` segments inside the in-memory ZIP map, and never performs network requests from EPUB markup. |

## PoC Verification

### Android EPUB Zip-Bomb Heap Exhaustion
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unbounded Cumulative Archive Decompression |
| Impact | High |
| Affected File | `android/app/src/main/java/de/folio/ebookleser/data/EpubImporter.kt:138` |
| Test Scenario | Import a specially crafted 2 MB `.epub` archive containing 300 compressed entries that each inflate to 7 MB (~2.1 GB total). |

#### How It Was Fixed
`importEpub` now tracks cumulative decompressed bytes across the archive (`totalUncompressedBytes`) against a strict 48 MB limit (`MAX_TOTAL_UNCOMPRESSED_BYTES`), caps each entry read to the smaller of 8 MB or the remaining global budget, and skips binary font/media files before buffering.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Malicious `.epub` enters `EpubImporter.importFromUri` and starts streaming via `ZipInputStream`. | First ~6 inflated entries consume 42 MB of the 48 MB cumulative budget |
| 2 | Entry 7 computes `remainingBudget = 6 MB` (`MAX_TOTAL_UNCOMPRESSED_BYTES - totalUncompressedBytes`) at `EpubImporter.kt:162`. | `readZipEntryBounded` returns `null` as soon as the 7 MB entry exceeds 6 MB |
| 3 | Importer throws `IllegalArgumentException` and surfaces a clean error banner in `LibraryScreen`. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Compressed EPUB archives cannot allocate unbounded memory beyond 48 MB total on Android.

### Malicious HTML Active Tags & Backtracking Exhaustion (Android)
#### Summary
| Field | Value |
|---|---|
| Issue Type | Regex Backtracking & Unclosed Active Container Leakage |
| Impact | Medium |
| Affected File | `android/app/src/main/java/de/folio/ebookleser/data/EpubImporter.kt:380` |
| Test Scenario | Import a chapter containing unclosed `<script>alert(1)` markup or thousands of nested `<div>` blocks totaling 5 MB. |

#### How It Was Fixed
`extractBlocksFromHtml` caps per-chapter input at 2M characters and invokes the single-pass `stripDangerousContainers` scanner, which removes blocked container tags (`script`, `style`, `nav`, `iframe`, `object`, `embed`, `svg`, `noscript`) in linear `O(n)` time before extracting blocks via non-backtracking `indexOf` scans.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Crafted 5 MB chapter enters `extractBlocksFromHtml` and is sliced via `rawHtml.take(MAX_CHAPTER_HTML_CHARS)`. | Input length capped in `O(1)` |
| 2 | `stripDangerousContainers` encounters `<script>` and sets `activeBlockedTag = "script"`, discarding trailing unclosed script payload in a single linear pass. | Active content stripped without regex backtracking |
| 3 | Extracted blocks contain only plain text passed into Jetpack Compose `Text`. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Neither regex CPU exhaustion nor script/style text leakage can occur during Android chapter import.

### Cover File Path Escape & Invalid Image Bytes (Android)
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unconfined File Path & Unvalidated Binary Write |
| Impact | Medium |
| Affected File | `android/app/src/main/java/de/folio/ebookleser/data/LibraryRepository.kt:31` |
| Test Scenario | Supply a non-image binary disguised as `cover.jpg` in an EPUB, or tamper persisted `books_v1.json` with `coverFilePath: "/data/data/de.folio.ebookleser/files/books_v1.json"`. |

#### How It Was Fixed
`EpubImporter` validates image headers and pixel bounds (`1..4096`) via `BitmapFactory` before writing any bytes to `filesDir/covers/`, while `LibraryRepository.isConfinedCoverPath` canonicalizes paths and rejects any `coverFilePath` outside `filesDir/covers/` on both load and delete.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Fake `cover.jpg` payload enters `isValidDecodedRasterImage` (`EpubImporter.kt:131`). | `BitmapFactory.decodeByteArray` returns `outWidth = -1`; write is skipped |
| 2 | Tampered `coverFilePath` enters `LibraryRepository.parseBook` (`LibraryRepository.kt:308`). | `isConfinedCoverPath` confirms canonical path does not start with `<filesDir>/covers/` and drops it to `null` |
| 3 | Deleting a book removes only verified cover files inside `filesDir/covers/`. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Only validated raster images are saved under `filesDir/covers/`, and paths outside that directory can never be read or deleted.
