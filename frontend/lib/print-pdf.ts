/**
 * "Download as PDF" on a report: opens the browser's own print dialog, where
 * "Save as PDF" writes the file. The page's print styles hide the app's
 * navigation and buttons (data-print="hide") and put the report on white paper.
 * The document title becomes the suggested file name while the dialog is open.
 */
export function printAsPdf(fileName: string) {
  const previous = document.title;
  document.title = fileName;
  const restore = () => {
    document.title = previous;
    window.removeEventListener("afterprint", restore);
  };
  window.addEventListener("afterprint", restore);
  window.print();
}
