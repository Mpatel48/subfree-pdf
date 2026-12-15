# SubFree PDF

**Free PDF tools that run in your browser. Your files never leave your device.**

Most people pay for a PDF subscription to do a handful of things: join files, pull out a few pages, shrink a file for email, sign a form. SubFree PDF does those for free, with no account, no watermark and no upload.

**Use it:** https://mpatel48.github.io/subfree-pdf/

## What it does

| Tool | What you can do |
| --- | --- |
| Merge PDFs | Join several PDFs into one, in any order |
| Organize pages | Reorder (drag or arrows), rotate, delete, or pull out selected pages |
| Split PDF | Every page, every N pages, or ranges like `1-3, 5, 8-` |
| Compress PDF | Lossless tidy-up that keeps text, or a strong mode for scans and photos |
| Sign & edit | Draw or type a signature, add text, the date or a picture, white-out, highlight |
| Fill forms | Fill text boxes, checkboxes, dropdowns and radio buttons, optionally lock the answers |
| Images to PDF | Photos, scans or screenshots into one PDF (A4, Letter or same size as the picture) |
| PDF to images | Pages as PNG or JPG, at screen, good or print sharpness |

## Your files stay on your device

Everything happens in your browser with JavaScript. The page's [Content Security Policy](index.html) sets `connect-src 'self'`, so the browser itself blocks any attempt to send data to another server. You can check this in your browser's developer tools (Network tab): the only requests are for the site's own files (the app and its PDF libraries). None of them carries your PDF, and there are no analytics or ads.

After your first visit it keeps working without internet.

## What it doesn't do (yet)

Being honest about the limits:

- **No OCR.** It can't turn a scanned page into selectable text.
- **Strong compression turns pages into pictures.** Text in the result can't be selected or searched, and links and form fields are dropped. The lossless mode keeps everything but saves less.
- **"White-out" covers, it doesn't redact.** The text under a white box is still in the file. Don't use it to hide private information.
- **Merge, Split and Organize keep the pages, not the extras.** Fillable form fields, bookmarks and attachments are not carried into the new file. Fill a form *before* merging it.
- **No editing of existing text.** You can add text on top, not change words already in the PDF.
- **No password-protected PDFs.** Open the file in your PDF viewer, save an unlocked copy, then use that.
- **No certificate-based digital signatures.** Signatures are pictures of your signature, like signing on paper.
- **Answers in non-Latin alphabets (Urdu, Arabic, Hindi...) in Fill forms** are drawn by your PDF viewer, which most viewers do; they can't be locked (flattened). In Sign & edit, such text is added as a picture.
- Very large files (hundreds of pages, big scans) can be slow, because your own device does the work.

## Run it yourself

It's plain HTML, CSS and JavaScript modules, with no build step.

```bash
npm install        # pdf-lib, PDF.js and fflate (development only)
npm run vendor     # copies their browser builds into vendor/
npm start          # http://localhost:8080
npm test           # unit tests (Node's built-in test runner)
```

The `vendor/` folder is committed, so the site also works straight from GitHub Pages or any static host.

If you change the inline import map in `index.html`, run `npm run csp` to update its hash in the Content Security Policy (a test checks this).

### Layout

- `src/core/`: the PDF logic (merge, split, pages, stamps, forms, images). Pure functions on bytes; runs in the browser and in Node, and is covered by `test/`.
- `src/ui/`: shared browser helpers (DOM, file picking, PDF.js rendering, status messages).
- `src/tools/`: one file per tool.
- `scripts/`: vendor copy, CSP hash, local server.

## Built with

- [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT) to create and change PDFs
- [PDF.js](https://github.com/mozilla/pdf.js) (Apache 2.0) to draw pages
- [fflate](https://github.com/101arrowz/fflate) (MIT) to pack several files into one .zip

Fonts: [Instrument Serif](https://github.com/Instrument/instrument-serif) and [Geist](https://github.com/vercel/geist-font) (SIL Open Font License), served from `vendor/fonts/`.

Their licenses are in `vendor/licenses/`. The UI design lives in Figma ("SubFree PDF — UI").

## License

MIT. See [LICENSE](LICENSE). The software is provided as is, without warranty.

SubFree PDF is an independent project, not affiliated with or endorsed by Adobe. Adobe and Acrobat are trademarks of Adobe Inc., named here only to compare prices.
