# Security Summary

**Reviewed Files**: 16
**Issues Resolved**: 8

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Untrusted Data URLs in EPUB Metadata | `src/utils/epubParser.ts` | 109 | Declared `media-type` values from an imported EPUB `content.opf` were interpolated directly into a `data:` cover URL without checking against a safe raster image allowlist. | Medium | Fixed | Added `getSafeImageMimeType` and `isSafeImageSrc` to permit only `image/jpeg`, `image/png`, `image/gif`, and `image/webp` base64 data URLs and block SVG/HTML payloads. |
| Unbounded File, Archive & Image Parsing | `src/utils/epubParser.ts` | 4 | Imported `.epub`, `.html`, `.txt`, and `.md` files had no file size cap, ZIP entry limit, pre-decompression image size check, or extracted text ceiling, risking memory exhaustion. | Medium | Fixed | Enforced a 50 MB upload cap, a 1,500-entry ZIP limit, pre- and post-decompression 5 MB per-image limits (`readSafeImageDataUrl`), and a 15M-character total text ceiling. |
| Deeply Nested DOM & Malformed URI Crashes | `src/utils/epubParser.ts` | 8 | Deeply nested HTML/XHTML chapters or malformed percent-encoded internal EPUB paths could trigger recursion exhaustion or unhandled `URIError` exceptions. | Low | Fixed | Added `MAX_DOM_DEPTH` (64), `MAX_BLOCKS_PER_CHAPTER` (5,000), and `safeDecodeURIComponent` around ZIP archive path lookups. |
| Unchecked Stored Settings | `src/utils/storage.ts` | 28 | `loadReaderSettings` spread parsed `localStorage` JSON directly onto defaults without validating enum values or clamping numeric ranges. | Low | Fixed | Added `sanitizeReaderSettings` to validate themes, font families, layout modes, and clamp numeric settings such as `fontSize` and `speechRate`. |
| Unvalidated IndexedDB Records | `src/utils/storage.ts` | 89 | `getAllBooks`, `getAllBookmarks`, and `getAllAnnotations` assumed every stored IndexedDB entry matched the expected schema. | Low | Fixed | Added structural type guards filtering out malformed or corrupted book, bookmark, and annotation records before sorting or rendering. |
| Unvalidated Image Source Rendering | `src/components/BookCover.tsx` / `src/components/ReaderParagraph.tsx` | 12 / 127 | Stored `coverUrl` and embedded chapter `imageUrl` values were passed to `<img>` `src` attributes without verifying the URL scheme. | Low | Fixed | Enforced `isSafeImageSrc` checks before rendering any `<img>` element from parsed book records. |
| Overbroad GitHub Workflow Permissions & Version Input | `.github/workflows/build-android-apk.yml` | 11 | The Android APK workflow lacked an explicit minimal `permissions` block and did not strictly validate `package.json` `version` formatting before passing `APP_VERSION` into file paths. | Low | Fixed | Restricted workflow token permissions to `contents: read` and enforced strict `^\d+\.\d+\.\d+$` validation on `APP_VERSION`. |
| Build-Time Dependency Advisory | `package.json` | 36 | `bun audit` reported 3 moderate build-time advisories in transitive devDependencies (`vite-plugin-pwa > workbox-build > glob / minimatch`). | Low | Needs Follow-Up | Build-time only (not shipped to the browser runtime); monitor `vite-plugin-pwa` upstream releases for updated `workbox-build` dependencies. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Safe Prose Rendering | `src/components/ReaderParagraph.tsx` | All parsed EPUB, HTML, and Markdown text is rendered through React JSX text bindings (`<span>`, `<em>`, `<strong>`), never via `innerHTML` or `dangerouslySetInnerHTML`. |
| Active Tag Filtering | `src/utils/epubParser.ts` | `<script>`, `<style>`, `<nav>`, `<iframe>`, `<object>`, and `<embed>` nodes are discarded during DOM traversal before blocks are created. |
| Archive Path Resolution | `src/utils/epubParser.ts` | `resolvePath` strips control characters, query strings, and fragments, normalizes `..` segments cleanly inside the ZIP archive, and never fetches external `http(s)` URLs from EPUB markup. |
| Control Character Hygiene | `src/utils/epubParser.ts` | `stripControlChars` removes non-printable control bytes from imported titles, authors, captions, and body text. |
| Secret & Key Isolation | `.env.example` | No private API keys, tokens, or credentials exist in client-side source code. |

## PoC Verification

### Untrusted EPUB Cover Media-Type Injection
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe `data:` URL Construction from Untrusted Archive Metadata |
| Impact | Medium |
| Affected File | `src/utils/epubParser.ts:541` |
| Test Scenario | Import an `.epub` whose `content.opf` manifest sets `media-type="image/svg+xml"` or `media-type="text/html"` on the cover item. |

#### How It Was Fixed
`getSafeImageMimeType` only accepts `image/jpeg`, `image/png`, `image/gif`, and `image/webp`, and `isSafeImageSrc` verifies the resulting base64 `data:` URL format before storing or rendering it.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Malicious `.epub` manifest declares `media-type="text/html"` for its cover item. | Metadata enters `parseEpubFile` |
| 2 | `getSafeImageMimeType(coverPath, coverInfo.mediaType)` checks `SAFE_IMAGE_MIMES` and returns `null` when neither the MIME type nor file extension is a safe raster image. | Rejected before URL assembly |
| 3 | `BookCover.tsx` and `ReaderParagraph.tsx` also verify `isSafeImageSrc` before rendering any `<img>` element. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Untrusted EPUB files cannot smuggle active HTML or SVG payloads into cover or chapter image URLs.

### Oversized Upload, Deeply Nested DOM & Zip-Bomb Exhaustion
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unbounded Archive Decompression & Recursive DOM Traversal |
| Impact | Medium |
| Affected File | `src/utils/epubParser.ts:4` |
| Test Scenario | Drop a 60 MB file, an `.epub` ZIP containing >1,500 entries, or a chapter with 500 nested `<div>` elements and a malformed `%ZZ` image path. |

#### How It Was Fixed
`parseBookFile` rejects files above 50 MB upfront; `parseEpubFile` aborts above 1,500 ZIP entries or 15M characters; `extractBlocksFromHtml` stops recursion past `MAX_DOM_DEPTH` (64) and caps chapters at 5,000 blocks; `safeDecodeURIComponent` catches malformed URI sequences.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Oversized archive or deeply nested HTML chapter with malformed path `%ZZ` enters `parseBookFile`. | Size and entry checks run first |
| 2 | `file.size > MAX_UPLOAD_BYTES` or `entryCount > MAX_ZIP_ENTRIES` aborts immediately; otherwise `processNode` halts recursion at `depth > 64` and `safeDecodeURIComponent` falls back without throwing. | Parsing bounded safely |
| 3 | UI catches any validation error and displays a readable message in `LibraryView`. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Browser memory exhaustion, stack overflow from nested HTML, and malformed URI exceptions during import are blocked.

### Workflow Version Injection & Token Scope Hardening
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated Version String in CI Filename & Broad Default Job Permissions |
| Impact | Low |
| Affected File | `.github/workflows/build-android-apk.yml:11` |
| Test Scenario | Trigger the workflow if `package.json` `version` were modified to contain shell/path metacharacters such as `1.2.1;rm` or `../../evil`. |

#### How It Was Fixed
The job explicitly restricts `permissions` to `contents: read`, and the version step validates `package.json`'s `version` against `/^\d+\.\d+\.\d+$/` before exporting `APP_VERSION`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Workflow reads `package.json` `version` in the Capacitor setup step. | Version string enters Node validator |
| 2 | `!/^\d+\.\d+\.\d+$/.test(v)` evaluates to `true` for any non-semver or metacharacter input and exits with status `1`. | Job halts before `APP_VERSION` is exported |
| 3 | Minimal `contents: read` token permissions ensure read-only repository scope throughout execution. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Only strict `MAJOR.MINOR.PATCH` version strings can flow into Android Gradle configuration and APK artifact filenames.
