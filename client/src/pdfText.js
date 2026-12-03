/**
 * pdfText.js
 *
 * Reads the text out of a PDF file in the browser (the file is never uploaded),
 * so the deck editor can turn class notes or a vocab sheet into cards.
 * It uses pdf.js ("pdfjs-dist"), Mozilla's PDF reader.
 *
 * A PDF doesn't store "lines" of text, only small pieces of text and where
 * they sit on the page. So we rebuild the lines ourselves:
 *   - pieces at the same height on the page are on the same line,
 *   - a big space between two pieces (like between table columns) becomes a tab,
 *     so a two-column vocab table turns into "term<TAB>definition" lines.
 */

// The most pages we read, so a huge textbook can't freeze the page.
export const MAX_PDF_PAGES = 100;

// The biggest PDF we try to read (25 MB).
export const MAX_PDF_BYTES = 25 * 1024 * 1024;

/**
 * isOnNewLine - checks if a piece of text sits lower (or higher) on the page
 * than the piece before it, meaning it starts a new line.
 * @param {Object} previousItem - The piece before (from pdf.js getTextContent).
 * @param {Object} item - This piece.
 * @returns {boolean} true if the two pieces are on different lines.
 */
function isOnNewLine(previousItem, item) {
  // transform[5] is the piece's height on the page (its "y" position).
  const previousY = previousItem.transform[5];
  const y = item.transform[5];
  const lineHeight = Math.max(previousItem.height, item.height, 1);
  return Math.abs(previousY - y) > lineHeight * 0.5;
}

/**
 * getGapText - decides what to put between two pieces of text on the same line.
 * @param {Object} previousItem - The piece on the left.
 * @param {Object} item - The piece on the right.
 * @returns {string} "\t" for a wide gap (like a table column), " " for a normal
 *   gap between words, or "" if the pieces touch.
 */
function getGapText(previousItem, item) {
  // transform[4] is the piece's left edge (its "x" position).
  const previousEnd = previousItem.transform[4] + previousItem.width;
  const gap = item.transform[4] - previousEnd;
  const fontSize = Math.max(item.height, 1);

  if (gap > fontSize * 1.5) {
    return "\t";
  }
  const alreadySpaced = previousItem.str.endsWith(" ") || item.str.startsWith(" ");
  if (gap > fontSize * 0.1 && !alreadySpaced) {
    return " ";
  }
  return "";
}

/**
 * groupItemsIntoLines - turns one page's text pieces into lines of text.
 * @param {Array} items - The page's pieces, from pdf.js getTextContent().items.
 * @returns {Array} The page's lines (strings), with blank lines left out.
 */
function groupItemsIntoLines(items) {
  const lines = [];
  let currentLine = "";
  let previousItem = null;

  for (const item of items) {
    // Some entries are just markers with no text; skip them.
    if (typeof item.str !== "string") {
      continue;
    }

    // pdf.js adds its own blank " " pieces to fill gaps. Skip them and measure
    // the gap between the real words instead (so a wide gap still becomes a tab).
    if (item.str.trim() !== "") {
      if (previousItem !== null && isOnNewLine(previousItem, item)) {
        lines.push(currentLine);
        currentLine = "";
      } else if (previousItem !== null) {
        currentLine = currentLine + getGapText(previousItem, item);
      }
      currentLine = currentLine + item.str;
      previousItem = item;
    }

    // pdf.js marks the last piece of each line with hasEOL ("end of line").
    if (item.hasEOL) {
      lines.push(currentLine);
      currentLine = "";
      previousItem = null;
    }
  }
  lines.push(currentLine);

  // Tidy up: remove spaces at the ends and drop empty lines.
  const cleanedLines = [];
  for (const line of lines) {
    const trimmedLine = line.trim();
    if (trimmedLine !== "") {
      cleanedLines.push(trimmedLine);
    }
  }
  return cleanedLines;
}

/**
 * readPdfText - reads all the text in a PDF file, one line of the PDF per line.
 * @param {File} file - The PDF the cadet picked.
 * @returns {Promise<Object>} { text, pagesRead, pageCount }. text is "" if the
 *   PDF has no real text (for example, a scan, which is just a picture).
 *   The promise fails if the file isn't a readable PDF (e.g. it has a password).
 */
export async function readPdfText(file) {
  // Load pdf.js only now, when a PDF is picked. It is large, so the rest of
  // the site stays fast for cadets who never import a PDF.
  const pdfjsLib = await import("pdfjs-dist");
  // pdf.js does its heavy work in a "worker" (a background script). "?url"
  // asks Vite for that script's web address.
  const workerScript = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerScript.default;

  const fileBytes = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: fileBytes }).promise;
  const pagesRead = Math.min(pdf.numPages, MAX_PDF_PAGES);

  const allLines = [];
  for (let pageNumber = 1; pageNumber <= pagesRead; pageNumber++) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    for (const line of groupItemsIntoLines(content.items)) {
      allLines.push(line);
    }
  }

  return { text: allLines.join("\n"), pagesRead: pagesRead, pageCount: pdf.numPages };
}
