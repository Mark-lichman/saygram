"use client";

import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import {
  buildExportFilename,
  exportPdf,
  exportPng,
  exportSvg,
  type ExportFormat,
} from "@/lib/diagram-export";
import { toast } from "@/lib/toast";

interface ExportControlsProps {
  getSvgElement: () => SVGSVGElement | null;
  hasValidRender: boolean;
}

const PDF_TOAST_DELAY_MS = 200;

const FORMAT_LABEL: Record<ExportFormat, string> = {
  svg: "SVG",
  png: "PNG",
  pdf: "PDF",
};

export default function ExportControls({
  getSvgElement,
  hasValidRender,
}: ExportControlsProps) {
  const handleFormatActivate = async (format: ExportFormat) => {
    const svg = getSvgElement();
    if (!svg) {
      toast.emit("Render a diagram first.", "warning");
      return;
    }

    const filename = buildExportFilename(format);

    let pdfToastTimer: ReturnType<typeof setTimeout> | null = null;
    if (format === "pdf") {
      pdfToastTimer = setTimeout(() => {
        toast.emit("Preparing PDF…", "info");
      }, PDF_TOAST_DELAY_MS);
    }

    try {
      if (format === "svg") {
        await exportSvg(svg, filename);
      } else if (format === "png") {
        await exportPng(svg, filename);
      } else {
        await exportPdf(svg, filename);
      }
    } catch (err) {
      console.error(`${FORMAT_LABEL[format]} export failed`, err);
      toast.emit(`${FORMAT_LABEL[format]} export failed — try again.`, "error");
    } finally {
      if (pdfToastTimer) clearTimeout(pdfToastTimer);
    }
  };

  return (
    <div className="toolbar">
      <ButtonDropdown
        variant="icon"
        iconName="download"
        ariaLabel="Download diagram"
        disabled={!hasValidRender}
        disabledReason="Render a diagram first"
        items={Object.entries(FORMAT_LABEL).map(([id, text]) => ({ id, text }))}
        onItemClick={({ detail }) =>
          void handleFormatActivate(detail.id as ExportFormat)
        }
      />
    </div>
  );
}
