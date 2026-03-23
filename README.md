# FileShift

A browser-based file converter — including **Image → PDF** and **Text → PDF** — with zero server involvement.

Drop a file, pick a format, download the result. Everything happens inside your browser tab.

**[Live demo →](https://your-username.github.io/fileshift)**

---

## What's new in v2.1

- **Image → PDF** — convert PNG, JPEG, WEBP, GIF, BMP, or SVG to a PDF document. The page is sized exactly to your image dimensions.
- **Text → PDF** — convert TXT, HTML, or JSON files to a clean, paginated A4 PDF with word-wrap.
- PDF chips are visually highlighted in the format picker so they're easy to spot.
- New "Anything to PDF" card in the formats section.

---

## What it converts

### PDF input
| Input | Output |
|-------|--------|
| PDF | JPEG, PNG, WEBP (one image per page, auto-zipped) |

### Image input
| Input | Output |
|-------|--------|
| PNG | **PDF**, JPEG, WEBP, GIF, BMP |
| JPEG | **PDF**, PNG, WEBP, GIF |
| WEBP | **PDF**, PNG, JPEG, GIF |
| GIF | **PDF**, PNG, JPEG, WEBP |
| BMP | **PDF**, PNG, JPEG, WEBP |
| SVG | **PDF**, PNG, JPEG |

### Text & data input
| Input | Output |
|-------|--------|
| TXT | **PDF**, HTML, Markdown, JSON |
| HTML | **PDF**, Plain text, Markdown |
| JSON | **PDF**, Beautified JSON, HTML viewer, Plain text |

---

## How Image → PDF works

Uses [jsPDF](https://github.com/parallax/jsPDF), a JavaScript library that runs entirely in the browser:

1. The image is loaded into an `<img>` element via the File API.
2. A jsPDF document is created with page dimensions exactly matching the image (in mm, at 96 dpi).
3. For formats natively supported by jsPDF (JPEG, PNG, WEBP), the image is read as a Data URL and embedded directly.
4. For other formats (GIF, BMP, SVG), the image is first drawn onto an HTML5 `<canvas>` and exported as PNG, then embedded.
5. `doc.output('blob')` produces a valid PDF Blob in memory.
6. `URL.createObjectURL()` turns that Blob into a download link — no server, no upload, no temp files.

## How Text → PDF works

1. The file is read as plain text via the File API.
2. For HTML files, `DOMParser` strips tags to extract readable text. For JSON, the content is pretty-printed.
3. A jsPDF A4 document is created with 15mm margins.
4. `doc.splitTextToSize()` handles word-wrap for each line.
5. New pages are added automatically when text reaches the bottom margin.
6. Output is a Blob → download link. Same as above — nothing leaves the browser.

---

## Running locally

No build step. No npm.

```bash
git clone https://github.com/your-username/fileshift.git
cd fileshift

# Python
python -m http.server 8000

# Node
npx serve .
```

Open `http://localhost:8000`.

> PDF.js (for PDF → image) uses a Web Worker loaded from a CDN, which requires HTTP — not `file://`. For Image → PDF and Text → PDF using jsPDF, `file://` actually works fine since jsPDF runs synchronously in the main thread.

---

## Project structure

```
fileshift/
├── index.html      — markup, PWA meta, jsPDF + PDF.js + JSZip script tags
├── style.css       — @layer, container queries, scroll animations, dark mode
├── app.js          — conversion logic (ES module)
│     ├── convertPdfToImage()   — PDF.js renders pages to Canvas → image Blobs
│     ├── convertImageToImage() — Canvas API re-encodes between image formats
│     ├── convertImageToPdf()   — jsPDF embeds the image in a sized PDF page  ← NEW
│     ├── convertTextToPdf()    — jsPDF lays out plain text across A4 pages   ← NEW
│     └── convertText()         — string transforms for text/HTML/JSON
├── sw.js           — Service Worker, Cache-First offline strategy
├── manifest.json   — PWA manifest
├── icons/          — app icons
└── README.md
```

---

## Libraries used

| Library | Version | Purpose |
|---------|---------|---------|
| [PDF.js](https://mozilla.github.io/pdf.js/) | 3.11.174 | Render PDF pages to canvas (PDF → image) |
| [jsPDF](https://github.com/parallax/jsPDF) | 2.5.1 | Generate PDF from images and text in the browser |
| [JSZip](https://stuk.github.io/jszip/) | 3.10.1 | Bundle multi-page PDF output into a ZIP |
| [FileSaver.js](https://github.com/eligrey/FileSaver.js/) | 2.0.5 | Cross-browser `saveAs()` for ZIP downloads |

All loaded from Cloudflare CDN via `async` script tags. `app.js` polls until they're ready before starting any conversion.

---

## Modern web APIs used

| API | Used for |
|-----|----------|
| View Transitions API | Smooth step-change animations |
| Service Worker + Cache API | Full offline support after first visit |
| Web App Manifest | PWA installable on any platform |
| Web Share API | Native share sheet on mobile |
| `BeforeInstallPromptEvent` | Custom install button |
| CSS `@layer` | Structured cascade |
| CSS `@starting-style` | Entry animations without JS |
| CSS Container Queries | Converter panel responsive layout |
| CSS Scroll-driven Animations | Format cards animate on scroll |
| CSS `:has()` | Panel glow when format is selected |
| CSS `color-mix()` | Dynamic color variants |
| ES Modules | `type="module"` script |
| File API | Read files off disk, no upload |
| Canvas API | Image re-encoding, PDF page rasterization |
| Blob + Object URLs | In-memory file handling |
| FileReader API | Read image as Data URL for jsPDF |
| DOMParser | Strip HTML tags for text extraction |

---

## Browser support

Chrome 111+, Firefox 120+, Safari 17+, Edge 111+.

- View Transitions → graceful fallback (direct DOM update)
- `@starting-style` → elements appear without entry animation
- Scroll-driven animations → static layout
- Web Share API → button hidden when unavailable

---

## Limitations

- Image → PDF page size is determined by image pixel dimensions at 96 dpi. Very high-resolution images (e.g. 10,000 × 8,000 px) produce large PDFs.
- Text → PDF uses Helvetica (built into jsPDF). Custom fonts are not embedded.
- SVG files with external resource references lose those references during conversion.
- Animated GIFs produce a single-frame PDF (first frame only).
- Very large PDFs (100+ pages) can be slow; PDF.js renders at 2× scale.

---

## Roadmap

- [ ] Multi-image → single PDF (combine several images into one document)
- [ ] HEIC → JPEG / PDF
- [ ] Image resize controls before conversion
- [ ] Batch mode — drop multiple files at once
- [ ] PDF page range selection (convert only pages 3–7)

---

## Contributing

PRs welcome. For new formats, make sure they handle error cases properly and add entries to `OUTPUT_FORMATS` in `app.js` and the formats table in `index.html`.

---

## License

MIT — use it, fork it, improve it.
