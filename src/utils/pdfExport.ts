import { toCanvas } from 'html-to-image';
import jsPDF from 'jspdf';
import { generateReportFileName } from './progress';
import { ReportPeriodType } from '../types';

export interface ExportPdfOptions {
  studentName?: string;
  subject?: string;
  periodType?: ReportPeriodType;
  periodLabel?: string;
  customFileName?: string;
}

/**
 * High-fidelity PDF export of the parent progress report view.
 * Uses native browser-rendered canvas (html-to-image) to seamlessly support modern CSS
 * including Tailwind CSS v4 oklch colors, CSS grid, and custom typography.
 */
export async function exportReportToPdf(
  element: HTMLElement,
  options: ExportPdfOptions = {}
): Promise<string> {
  const fileName =
    options.customFileName ||
    generateReportFileName(
      options.studentName,
      options.subject,
      options.periodType,
      options.periodLabel
    );

  // Capture element using native browser SVG/canvas rasterization (supports oklch, lab, modern css)
  const canvas = await toCanvas(element, {
    pixelRatio: 2, // High resolution crisp text and graphics
    backgroundColor: '#ffffff',
    cacheBust: true,
    filter: (node) => {
      // Filter out elements marked for exclusion in PDF or print
      if (node instanceof HTMLElement) {
        if (
          node.classList.contains('pdf-exclude') ||
          node.classList.contains('print:hidden')
        ) {
          return false;
        }
      }
      return true;
    },
  });

  const imgData = canvas.toDataURL('image/jpeg', 0.95);
  const imgWidth = canvas.width;
  const imgHeight = canvas.height;

  // Determine orientation based on aspect ratio or table width
  const isLandscape = imgWidth > imgHeight && imgWidth > 1200;
  const pdf = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  // Margins in mm
  const margin = 8;
  const printableWidth = pageWidth - margin * 2;
  const printableHeight = pageHeight - margin * 2;

  // Calculate scaled height to fit printable width
  const scaledHeight = (imgHeight * printableWidth) / imgWidth;

  if (scaledHeight <= printableHeight) {
    // Fits on a single page
    pdf.addImage(imgData, 'JPEG', margin, margin, printableWidth, scaledHeight, undefined, 'FAST');
  } else {
    // Multi-page slicing
    let heightLeft = scaledHeight;
    let position = margin;

    // First page
    pdf.addImage(imgData, 'JPEG', margin, position, printableWidth, scaledHeight, undefined, 'FAST');
    heightLeft -= printableHeight;

    // Additional pages if needed
    while (heightLeft > 0) {
      position = position - printableHeight;
      pdf.addPage();
      pdf.addImage(imgData, 'JPEG', margin, position, printableWidth, scaledHeight, undefined, 'FAST');
      heightLeft -= printableHeight;
    }
  }

  // Trigger download directly in browser
  pdf.save(fileName);
  return fileName;
}
