# Security Summary

**Reviewed Files**: 14
**Issues Resolved**: 4

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Untrusted Data URLs in EPUB Metadata | `src/utils/epubParser.ts` | 345 | Declared `media-type` values from an imported EPUB `content.opf` were interpolated directly into a `data:` cover URL without checking against a safe raster image allowlist. | Medium | Fixed | Added `getSafeImageMimeType` and `isSafeImageSrc` to permit only `image/jpeg`, `image/png`, `image/gif`, and `image/webp` base64 data URLs and block SVG/HTML payloads. |
| Unbounded File & Archive Parsing | `src/utils/epubParser.ts` | 399 | Imported `.epub`, `.html`, `.txt`, and `.md` files had no file size cap, ZIP entry limit, embedded image byte cap, or extracted text ceiling, risking memory exhaustion in the browser. | Medium | Fixed | Enforced a 50 MB upload cap, a 1,500-entry ZIP limit, a 5 MB per-image limit, and a 15M-character total text ceiling. |
| Unchecked Stored Settings | `src/utils/storage.ts` | 190 | `loadReaderSettings` spread parsed `localStorage` JSON directly onto defaults without validating enum values or clamping numeric ranges. | Low | Fixed | Added `sanitizeReaderSettings` to validate themes, font families, layout modes, and clamp numeric settings such as `fontSize` and `speechRate`. |
| Unvalidated Image Source Rendering | `src/components/BookCover.tsx` / `src/components/ReaderParagraph.tsx` | 12 / 127 | Stored `coverUrl` and embedded chapter `imageUrl` values were passed to `<img>` `src` attributes without verifying the URL scheme. | Low | Fixed | Enforced `isSafeImageSrc` checks before rendering any `<img>` element from parsed book records. |
| Build-Time Dependency Advisory | `package.json` | 36 | `bun audit` reported 3 moderate build-time advisories in transitive devDependencies (`vite-plugin-pwa > workbox-build > glob / minimatch`). | Low | Needs Follow-Up | Build-time only (not shipped to the browser runtime); monitor `vite-plugin-pwa` upstream releases for updated `workbox-build` dependencies. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Safe Prose Rendering | `src/components/ReaderParagraph.tsx` | All parsed EPUB, HTML, and Markdown text is rendered through React JSX text bindings (`<span>`, `<em>`, `<strong>`), never via `innerHTML` or `dangerouslySetInnerHTML`. |
| Archive Path Resolution | `src/utils/epubParser.ts` | `resolvePath` strips control characters, query strings, and fragments and resolves `..` segments cleanly inside the ZIP archive namespace. |
| Control Character Hygiene | `src/utils/epubParser.ts` | `stripControlChars` removes non-printable control bytes from imported titles, authors, captions, and body text. |
| Secret & Key Isolation | `.env.example` | No private API keys, tokens, or credentials exist in client-side source code. |

## PoC Verification

### Untrusted EPUB Cover Media-Type Injection
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe `data:` URL Construction from Untrusted Archive Metadata |
| Impact | Medium |
| Affected File | `src/utils/epubParser.ts:345` |
| Test Scenario | Import an `.epub` whose `content.opf` manifest sets `media-type="image/svg+xml"` or `media-type="text/html"` on the cover item. |

#### How It Was Fixed
`getSafeImageMimeType` only accepts `image/jpeg`, `image/png`, `image/gif`, and `image/webp`, and `isSafeImageSrc` verifies the resulting `data:` URL format before storing or rendering it.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Malicious `.epub` manifest declares `media-type="text/html"` for its cover item. | Metadata enters `parseEpubFile` |
| 2 | `getSafeImageMimeType(coverPath, coverInfo.mediaType)` checks `SAFE_IMAGE_MIMES` and returns `null` when neither the MIME type nor file extension is a safe raster image. | Rejected before URL assembly |
| 3 | `BookCover.tsx` and `ReaderParagraph.tsx` also verify `isSafeImageSrc` before rendering any `<img>` element. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Untrusted EPUB files cannot smuggle active HTML or SVG payloads into cover or chapter image URLs.

### Oversized Upload & Zip-Bomb Exhaustion
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unbounded Archive & File Decompression |
| Impact | Medium |
| Affected File | `src/utils/epubParser.ts:460` |
| Test Scenario | Drop a 60 MB file or an `.epub` ZIP containing >1,500 internal file entries. |

#### How It Was Fixed
`parseBookFile` rejects files above 50 MB before reading them into memory, and `parseEpubFile` aborts if ZIP entries exceed 1,500 or cumulative extracted text exceeds 15,000,000 characters.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Oversized file or high-entry archive is passed to `parseBookFile`. | Size check runs first |
| 2 | `file.size > MAX_UPLOAD_BYTES` or `entryCount > MAX_ZIP_ENTRIES` triggers an immediate error throw. | Parsing aborted safely |
| 3 | UI catches the error and displays a readable message in `LibraryView`. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Browser memory exhaustion from oversized uploads or deeply packed EPUB archives is blocked early.
