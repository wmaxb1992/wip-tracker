import { useState, useRef } from "preact/hooks";
import { Cut } from "../../utils/supabase.ts";

// deno-lint-ignore no-explicit-any
declare const window: any;

interface MarkerRequestModalProps {
  cutData: Cut;
  onClose: () => void;
  onSaved: () => void;
}

type MarkingTypeValue = "upDown" | "oneway" | "onewayAB" | "match" | "";

interface MarkerFormData {
  styleName: string;
  markerNo: string;
  patternFile: string;
  baseSize: string;
  sizes: string[];
  grading: Record<string, { length: string; widthTotal: string; widthFlat: string }>;
  marking: {
    mix: boolean;
    separate: boolean;
    ratios: Record<string, number>;
  };
  cuttableWidth: {
    self: string;
    cont: string;
    lining: string;
    rib: string;
    extra1: string;
    extra2: string;
    extra3: string;
  };
  markingType: Record<string, MarkingTypeValue>; // per fabric
  shrinkage: Record<string, { length: string; width: string }>;
  notchType: "regular" | "mountain";
}

export default function MarkerRequestModal({ cutData, onClose, onSaved }: MarkerRequestModalProps) {
  // Extract DXF filename from pattern_url
  const patternUrl = (cutData as unknown as Record<string, unknown>).pattern_url as string | undefined;
  const patternFileName = patternUrl ? patternUrl.split('/').pop() || "" : "";
  const patternName = patternFileName.replace(/\.[^/.]+$/, ""); // Remove file extension
  const patternCardUrl = (cutData as unknown as Record<string, unknown>).pattern_card_url as string | undefined;

  const [formData, setFormData] = useState<MarkerFormData>({
    styleName: cutData.style || "",
    markerNo: cutData.cut_number || "",
    patternFile: patternFileName,
    baseSize: "M",
    sizes: ["XS", "S", "M", "L", "XL", "XXL"],
    grading: {},
    marking: { mix: true, separate: false, ratios: {} },
    cuttableWidth: { self: "", cont: "", lining: "", rib: "", extra1: "", extra2: "", extra3: "" },
    markingType: {
      self: "",
      cont: "",
      lining: "",
      rib: "",
      extra1: "",
      extra2: "",
      extra3: ""
    },
    shrinkage: {
      self: { length: "", width: "" },
      cont: { length: "", width: "" },
      lining: { length: "", width: "" },
      rib: { length: "", width: "" },
      extra1: { length: "", width: "" },
      extra2: { length: "", width: "" },
      extra3: { length: "", width: "" }
    },
    notchType: "regular"
  });
  const [generating, setGenerating] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  const handleSizeRatioChange = (size: string, value: number) => {
    setFormData(prev => ({
      ...prev,
      marking: { ...prev.marking, ratios: { ...prev.marking.ratios, [size]: value } }
    }));
  };

  const handleGradingChange = (size: string, field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      grading: {
        ...prev.grading,
        [size]: { ...prev.grading[size], [field]: value }
      }
    }));
  };

  const generatePDF = async () => {
    setGenerating(true);
    try {
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 8;
      const rowH = 6; // row height
      const sizes = formData.sizes;
      const tableWidth = pageWidth - 2 * margin; // Full width tables

      // Column widths - calculated to fill full page width
      const labelColW = 35; // label column width

      let y = margin;

      // Helper to draw cell with border
      const drawCell = (x: number, w: number, h: number, text: string, fill = false, bold = false, align: "left" | "center" | "right" = "left") => {
        if (fill) {
          doc.setFillColor(217, 217, 217);
          doc.rect(x, y, w, h, 'F');
        }
        doc.setDrawColor(0);
        doc.rect(x, y, w, h);
        doc.setFont("helvetica", bold ? "bold" : "normal");
        doc.setFontSize(8);
        const textY = y + h / 2 + 2;
        if (align === "center") {
          doc.text(text, x + w / 2, textY, { align: "center" });
        } else if (align === "right") {
          doc.text(text, x + w - 2, textY, { align: "right" });
        } else {
          doc.text(text, x + 2, textY);
        }
      };

      // Helper to draw a checkbox
      const drawCheckbox = (x: number, checked: boolean, label = "") => {
        const boxSize = 3;
        const boxY = y + (rowH - boxSize) / 2;
        doc.setDrawColor(0);
        doc.rect(x, boxY, boxSize, boxSize);
        if (checked) {
          // Draw X inside the box
          doc.line(x, boxY, x + boxSize, boxY + boxSize);
          doc.line(x + boxSize, boxY, x, boxY + boxSize);
        }
        if (label) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(8);
          doc.text(label, x + boxSize + 1, y + rowH / 2 + 2);
        }
        return boxSize + (label ? doc.getTextWidth(label) + 2 : 0);
      };

      // ROW 1: STYLE NAME and MARKER NO (full width)
      let x = margin;
      const headerLeftW = tableWidth * 0.6;
      const headerRightW = tableWidth * 0.4;
      drawCell(x, 35, rowH, "STYLE NAME:", false, true);
      x += 35;
      drawCell(x, headerLeftW - 35, rowH, formData.styleName);
      x = margin + headerLeftW;
      drawCell(x, 35, rowH, "MARKER NO", true, true);
      x += 35;
      drawCell(x, headerRightW - 35, rowH, formData.markerNo);
      y += rowH;

      // ROW 2: PATTERN FILE (full width)
      x = margin;
      drawCell(x, headerLeftW, rowH, ""); // empty left side
      x = margin + headerLeftW;
      drawCell(x, 35, rowH, "PATTERN FILE", false, true);
      x += 35;
      drawCell(x, headerRightW - 35, rowH, formData.patternFile);
      y += rowH;

      // Empty row
      y += 3;

      // ROW 4: GRADING header (full width)
      x = margin;
      const gradingLabelW = tableWidth * 0.65;
      const baseSizeLabelW = 35;
      const baseSizeValueW = tableWidth - gradingLabelW - baseSizeLabelW;
      drawCell(x, gradingLabelW, rowH, "GRADING", true, true);
      x += gradingLabelW;
      drawCell(x, baseSizeLabelW, rowH, "Base Size", true, true);
      x += baseSizeLabelW;
      drawCell(x, baseSizeValueW, rowH, formData.baseSize, false, false, "center");
      y += rowH;

      // Calculate size column width to fill full table width
      const gradingSizeColW = (tableWidth - labelColW) / sizes.length;

      // ROW 5: SIZES header row (full width)
      x = margin;
      drawCell(x, labelColW, rowH, "SIZES", false, true);
      x += labelColW;
      sizes.forEach(s => {
        drawCell(x, gradingSizeColW, rowH, s, false, true, "center");
        x += gradingSizeColW;
      });
      y += rowH;

      // ROW 6: Empty/spacer
      y += 1;

      // ROW 7: LENGTH (full width)
      x = margin;
      drawCell(x, labelColW, rowH, "LENGTH", false, true);
      x += labelColW;
      sizes.forEach(s => {
        drawCell(x, gradingSizeColW, rowH, formData.grading[s]?.length || "", false, false, "center");
        x += gradingSizeColW;
      });
      y += rowH;

      // ROW 8: WIDTH (TOTAL) (full width)
      x = margin;
      drawCell(x, labelColW, rowH, "WIDTH (TOTAL)", false, true);
      x += labelColW;
      sizes.forEach(s => {
        drawCell(x, gradingSizeColW, rowH, formData.grading[s]?.widthTotal || "", false, false, "center");
        x += gradingSizeColW;
      });
      y += rowH;

      // ROW 9: WIDTH (FLAT) (full width)
      x = margin;
      drawCell(x, labelColW, rowH, "WIDTH (FLAT)", false, true);
      x += labelColW;
      sizes.forEach(s => {
        drawCell(x, gradingSizeColW, rowH, formData.grading[s]?.widthFlat || "", false, false, "center");
        x += gradingSizeColW;
      });
      y += rowH;

      // Empty rows
      y += 6;

      // ROW 12: MARKING header (full width)
      x = margin;
      drawCell(x, tableWidth, rowH, "MARKING", true, true);
      y += rowH;

      // Calculate column widths for MARKING section (full width)
      const markingSizeColW = (tableWidth - labelColW - 70) / sizes.length; // leave room for MIX/SEPARATE
      const mixSepColW = 35;

      // ROW 13: SIZES with MIX/SEPARATE (full width)
      x = margin;
      drawCell(x, labelColW, rowH, "SIZES", false, true);
      x += labelColW;
      sizes.forEach(s => {
        drawCell(x, markingSizeColW, rowH, s, false, true, "center");
        x += markingSizeColW;
      });
      // MIX checkbox cell
      doc.rect(x, y, mixSepColW, rowH);
      drawCheckbox(x + 2, formData.marking.mix, "MIX");
      x += mixSepColW;
      // SEPARATE checkbox cell - fill remaining width
      const sepW = tableWidth + margin - x;
      doc.rect(x, y, sepW, rowH);
      drawCheckbox(x + 2, formData.marking.separate, "SEPARATE");
      y += rowH;

      // ROW 14: spacer
      y += 1;

      // ROW 15: RATIO (full width)
      x = margin;
      drawCell(x, labelColW, rowH, "RATIO", false, true);
      x += labelColW;
      let ratioTotal = 0;
      sizes.forEach(s => {
        const val = formData.marking.ratios[s] || 0;
        ratioTotal += val;
        drawCell(x, markingSizeColW, rowH, val ? String(val) : "", false, false, "center");
        x += markingSizeColW;
      });
      drawCell(x, mixSepColW, rowH, "TOTAL", false, true, "center");
      x += mixSepColW;
      drawCell(x, sepW, rowH, String(ratioTotal), false, true, "center");
      y += rowH;

      // Empty row
      y += 6;

      // Calculate widths for CUTTABLE WIDTH | TYPE OF MARKING | SHRINKAGE (full width)
      const cwSectionW = tableWidth * 0.25;
      const markTypeSectionW = tableWidth * 0.45;
      const shrinkSectionW = tableWidth - cwSectionW - markTypeSectionW;

      // ROW 17: Section headers (full width)
      x = margin;
      drawCell(x, cwSectionW, rowH, "CUTTABLE WIDTH", true, true);
      x += cwSectionW;
      drawCell(x, markTypeSectionW, rowH, "TYPE OF MARKING", true, true);
      x += markTypeSectionW;
      drawCell(x, shrinkSectionW, rowH, "SHRINKAGE", true, true);
      y += rowH;

      // ROW 18: Column headers for marking type and shrinkage
      const markTypes = ["UP & DOWN", "ONEWAY ONLY", "ONE-WAY A&B", "MATCH"];
      const markValues = ["upDown", "oneway", "onewayAB", "match"];
      const markTypeColW = markTypeSectionW / 4;
      const shrinkColW = shrinkSectionW / 3;

      x = margin;
      drawCell(x, cwSectionW, rowH, "", false, false); // empty cuttable width cell
      x += cwSectionW;
      // Draw marking type column headers
      markTypes.forEach((mt) => {
        drawCell(x, markTypeColW, rowH, mt, false, false, "center");
        x += markTypeColW;
      });
      // Shrinkage column headers
      drawCell(x, shrinkColW, rowH, "NONE", false, false, "center");
      x += shrinkColW;
      drawCell(x, shrinkColW, rowH, "LENGTH", false, true, "center");
      x += shrinkColW;
      drawCell(x, shrinkColW, rowH, "WIDTH", false, true, "center");
      y += rowH;

      // ROW 19-25: Cuttable width rows with marking type checkboxes per fabric
      const cwRows = [
        { label: "SELF", key: "self" },
        { label: "CONT", key: "cont" },
        { label: "LINING", key: "lining" },
        { label: "RIB", key: "rib" },
        { label: "", key: "extra1" },
        { label: "", key: "extra2" },
        { label: "", key: "extra3" }
      ];

      const cwLabelW = cwSectionW * 0.45;
      const cwValueW = cwSectionW * 0.3;
      const cwUnitW = cwSectionW * 0.25;

      cwRows.forEach((cw) => {
        x = margin;
        drawCell(x, cwLabelW, rowH, cw.label, false, true);
        x += cwLabelW;
        drawCell(x, cwValueW, rowH, formData.cuttableWidth[cw.key as keyof typeof formData.cuttableWidth] || "", false, false, "center");
        x += cwValueW;
        drawCell(x, cwUnitW, rowH, "INCH", false, false, "center");
        x += cwUnitW;

        // Type of marking checkboxes per fabric row
        const fabricMarkingType = formData.markingType[cw.key] || "";
        markTypes.forEach((_mt, i) => {
          const checked = fabricMarkingType === markValues[i];
          doc.rect(x, y, markTypeColW, rowH);
          drawCheckbox(x + markTypeColW/2 - 1.5, checked, "");
          x += markTypeColW;
        });

        // Shrinkage values per fabric row
        const shrinkData = formData.shrinkage[cw.key] || { length: "", width: "" };
        const hasNone = !shrinkData.length && !shrinkData.width;
        // Draw NONE checkbox cell
        doc.rect(x, y, shrinkColW, rowH);
        drawCheckbox(x + shrinkColW/2 - 1.5, hasNone, "");
        x += shrinkColW;
        drawCell(x, shrinkColW, rowH, shrinkData.length ? `${shrinkData.length}%` : "", false, false, "center");
        x += shrinkColW;
        drawCell(x, shrinkColW, rowH, shrinkData.width ? `${shrinkData.width}%` : "", false, false, "center");

        y += rowH;
      });

      // Empty row
      y += 6;

      // ROW 27-28: NOTCH TYPE (full width)
      const notchCheckW = 10;
      const notchLabelW = 40;
      const notchDescW = (tableWidth - notchCheckW - notchLabelW) / 2;

      x = margin;
      const regChecked = formData.notchType === "regular";
      doc.rect(x, y, notchCheckW, rowH);
      drawCheckbox(x + 3, regChecked, "");
      x += notchCheckW;
      drawCell(x, notchLabelW, rowH, "REGULAR NOTCH", false, true);
      x += notchLabelW;
      drawCell(x, notchDescW, rowH, "( SLIT NOTCH )", false, false);
      x += notchDescW;
      drawCell(x, notchDescW, rowH, "", false, false); // fill remaining width
      y += rowH;

      x = margin;
      const mtnChecked = formData.notchType === "mountain";
      doc.rect(x, y, notchCheckW, rowH);
      drawCheckbox(x + 3, mtnChecked, "");
      x += notchCheckW;
      drawCell(x, notchLabelW, rowH, "MOUNTAIN NOTCH", false, true);
      x += notchLabelW;
      drawCell(x, notchDescW, rowH, "( V NOTCH )", false, false);
      x += notchDescW;
      drawCell(x, notchDescW, rowH, "", false, false); // fill remaining width

      // Footer with download buttons
      const buttonY = doc.internal.pageSize.getHeight() - 25;
      const buttonHeight = 12;
      const buttonPadding = 6;
      let buttonX = margin;
      doc.setFontSize(11);

      // Pattern file download button
      if (patternUrl) {
        const patternBtnText = `DOWNLOAD PATTERN: ${patternName || patternFileName}`;
        const patternBtnWidth = doc.getTextWidth(patternBtnText) + buttonPadding * 2;

        // Draw blue button background
        doc.setFillColor(37, 99, 235); // Blue-600
        doc.roundedRect(buttonX, buttonY, patternBtnWidth, buttonHeight, 2, 2, 'F');

        // Draw white text centered vertically (buttonY + half button height + small offset for text baseline)
        doc.setTextColor(255, 255, 255);
        const textY = buttonY + (buttonHeight / 2) + 3;
        doc.textWithLink(patternBtnText, buttonX + buttonPadding, textY, { url: patternUrl });

        buttonX += patternBtnWidth + 10;
      }

      // Pattern card download button
      if (patternCardUrl) {
        const cardBtnText = "DOWNLOAD PATTERN CARD";
        const cardBtnWidth = doc.getTextWidth(cardBtnText) + buttonPadding * 2;

        // Draw purple button background
        doc.setFillColor(139, 92, 246); // Purple-500
        doc.roundedRect(buttonX, buttonY, cardBtnWidth, buttonHeight, 2, 2, 'F');

        // Draw white text centered vertically
        doc.setTextColor(255, 255, 255);
        const textY = buttonY + (buttonHeight / 2) + 3;
        doc.textWithLink(cardBtnText, buttonX + buttonPadding, textY, { url: patternCardUrl });
      }

      // Footer info
      y = doc.internal.pageSize.getHeight() - 8;
      doc.setFontSize(7);
      doc.setTextColor(128);
      doc.text(`Generated: ${new Date().toLocaleString()}`, margin, y);
      doc.text(`Cut #${cutData.cut_number}`, pageWidth - margin, y, { align: "right" });

      // Generate PDF blob and upload to storage
      const pdfBlob = doc.output('blob');

      // Create filename: "Marker Request CUT#-PATTERNNAME.pdf" (e.g., "Marker Request CL-015-100013.pdf")
      const pdfFileName = `Marker Request ${cutData.cut_number}${patternName ? `-${patternName}` : ""}.pdf`;

      // Upload PDF to Supabase storage via API
      const uploadFormData = new FormData();
      uploadFormData.append('file', pdfBlob, pdfFileName);
      uploadFormData.append('cutId', cutData.id);
      uploadFormData.append('field', 'marker_request_pdf_url');

      const uploadResponse = await fetch('/api/upload', {
        method: 'POST',
        body: uploadFormData
      });

      if (!uploadResponse.ok) {
        throw new Error('Failed to upload PDF');
      }

      const { url: pdfUrl } = await uploadResponse.json();

      // Save marker request data and PDF URL to database
      await fetch(`/api/cuts/${cutData.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          marker_request_data: formData,
          marker_request_pdf_url: pdfUrl
        })
      });

      // Also download locally with same filename
      doc.save(pdfFileName);

      onSaved();
    } catch (err) {
      console.error("PDF generation error:", err);
      alert("Failed to generate PDF: " + (err as Error).message);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={onClose}>
      <div class="bg-white rounded-lg shadow-xl p-4 w-[650px] max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div class="flex justify-between items-center mb-4">
          <h2 class="text-lg font-bold">Marker Request Form</h2>
          <span class="text-sm text-gray-500">Cut #{cutData.cut_number}</span>
        </div>

        <div ref={formRef}>
          {/* Header Row */}
          <div class="grid grid-cols-3 gap-4 mb-4">
            <div>
              <label class="block text-xs text-gray-600 mb-1">Style Name</label>
              <input type="text" value={formData.styleName}
                onChange={e => setFormData(prev => ({ ...prev, styleName: (e.target as HTMLInputElement).value }))}
                class="w-full border rounded px-2 py-1 text-sm" />
            </div>
            <div>
              <label class="block text-xs text-gray-600 mb-1">Marker No</label>
              <input type="text" value={formData.markerNo}
                onChange={e => setFormData(prev => ({ ...prev, markerNo: (e.target as HTMLInputElement).value }))}
                class="w-full border rounded px-2 py-1 text-sm" />
              <label class="block text-xs text-gray-600 mb-1 mt-2">Pattern Name</label>
              <div class="w-full border rounded px-2 py-1 text-sm bg-gray-50 text-gray-700">
                {patternName || "No pattern"}
              </div>
            </div>
            <div>
              <label class="block text-xs text-gray-600 mb-1">Pattern File (DXF)</label>
              {patternUrl ? (
                <a
                  href={patternUrl}
                  download={patternFileName}
                  class="flex items-center gap-2 w-full border rounded px-2 py-1 text-sm bg-gray-50 text-blue-600 hover:text-blue-800 hover:bg-blue-50 transition-colors"
                >
                  <i class="fa-solid fa-file-lines text-green-500"></i>
                  <span class="truncate flex-1">{patternFileName}</span>
                  <i class="fa-solid fa-download text-gray-400"></i>
                </a>
              ) : (
                <div class="w-full border rounded px-2 py-1 text-sm text-gray-400 bg-gray-50">
                  No DXF file uploaded
                </div>
              )}
              <label class="block text-xs text-gray-600 mb-1 mt-2">Pattern Card</label>
              {patternCardUrl ? (
                <a
                  href={patternCardUrl}
                  target="_blank"
                  class="flex items-center gap-2 w-full border rounded px-2 py-1 text-sm bg-gray-50 text-blue-600 hover:text-blue-800 hover:bg-blue-50 transition-colors"
                >
                  <i class="fa-solid fa-id-card text-purple-500"></i>
                  <span class="truncate flex-1">Pattern Card</span>
                  <i class="fa-solid fa-external-link text-gray-400"></i>
                </a>
              ) : (
                <div class="w-full border rounded px-2 py-1 text-sm text-gray-400 bg-gray-50">
                  No pattern card uploaded
                </div>
              )}
            </div>
          </div>

          {/* GRADING Section */}
          <div class="border rounded p-3 mb-4">
            <div class="flex justify-between items-center mb-2">
              <h3 class="text-sm font-semibold text-gray-700">GRADING</h3>
              <div class="flex items-center gap-2">
                <label class="text-xs text-gray-600">Base Size:</label>
                <select value={formData.baseSize}
                  onChange={e => setFormData(prev => ({ ...prev, baseSize: (e.target as HTMLSelectElement).value }))}
                  class="border rounded px-2 py-1 text-xs">
                  {formData.sizes.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>

            {/* Size headers */}
            <div class="grid grid-cols-8 gap-1 mb-1 text-center">
              <div class="text-xs font-medium text-gray-600">SIZES</div>
              {formData.sizes.map(s => (
                <div key={s} class="text-xs font-medium text-gray-600">{s}</div>
              ))}
              <div></div>
            </div>

            {/* Grading measurements */}
            <div class="grid grid-cols-8 gap-1 mb-1">
              <div class="text-xs text-gray-600 py-1">LENGTH</div>
              {formData.sizes.map(s => (
                <input key={s} type="text" value={formData.grading[s]?.length || ""}
                  onChange={e => handleGradingChange(s, "length", (e.target as HTMLInputElement).value)}
                  class="border rounded px-1 py-0.5 text-xs text-center w-full" />
              ))}
              <div></div>
            </div>
            <div class="grid grid-cols-8 gap-1 mb-1">
              <div class="text-xs text-gray-600 py-1">WIDTH (TOTAL)</div>
              {formData.sizes.map(s => (
                <input key={s} type="text" value={formData.grading[s]?.widthTotal || ""}
                  onChange={e => handleGradingChange(s, "widthTotal", (e.target as HTMLInputElement).value)}
                  class="border rounded px-1 py-0.5 text-xs text-center w-full" />
              ))}
              <div></div>
            </div>
            <div class="grid grid-cols-8 gap-1">
              <div class="text-xs text-gray-600 py-1">WIDTH (FLAT)</div>
              {formData.sizes.map(s => (
                <input key={s} type="text" value={formData.grading[s]?.widthFlat || ""}
                  onChange={e => handleGradingChange(s, "widthFlat", (e.target as HTMLInputElement).value)}
                  class="border rounded px-1 py-0.5 text-xs text-center w-full" />
              ))}
              <div></div>
            </div>
          </div>

          {/* MARKING Section */}
          <div class="border rounded p-3 mb-4">
            <div class="flex justify-between items-center mb-2">
              <h3 class="text-sm font-semibold text-gray-700">MARKING</h3>
              <div class="flex items-center gap-4">
                <label class="flex items-center gap-1 text-xs">
                  <input type="radio" name="mixType" checked={formData.marking.mix}
                    onChange={() => setFormData(prev => ({ ...prev, marking: { ...prev.marking, mix: true, separate: false } }))} />
                  MIX
                </label>
                <label class="flex items-center gap-1 text-xs">
                  <input type="radio" name="mixType" checked={formData.marking.separate}
                    onChange={() => setFormData(prev => ({ ...prev, marking: { ...prev.marking, mix: false, separate: true } }))} />
                  SEPARATE
                </label>
              </div>
            </div>

            {/* Size headers for ratios */}
            <div class="grid grid-cols-8 gap-1 mb-1 text-center">
              <div class="text-xs font-medium text-gray-600">SIZES</div>
              {formData.sizes.map(s => (
                <div key={s} class="text-xs font-medium text-gray-600">{s}</div>
              ))}
              <div></div>
            </div>

            {/* Ratios */}
            <div class="grid grid-cols-8 gap-1">
              <div class="text-xs text-gray-600 py-1">RATIO</div>
              {formData.sizes.map(s => (
                <input key={s} type="number" value={formData.marking.ratios[s] || ""}
                  onChange={e => handleSizeRatioChange(s, parseInt((e.target as HTMLInputElement).value) || 0)}
                  class="border rounded px-1 py-0.5 text-xs text-center w-full" placeholder="0" />
              ))}
              <div class="text-xs text-gray-600 py-1 text-right">
                = {Object.values(formData.marking.ratios).reduce((a, b) => a + b, 0)}
              </div>
            </div>
          </div>

          {/* CUTTABLE WIDTH & SHRINKAGE - Combined table */}
          <div class="border rounded p-3 mb-4">
            <div class="flex justify-between items-center mb-2">
              <h3 class="text-sm font-semibold text-gray-700">CUTTABLE WIDTH, TYPE OF MARKING & SHRINKAGE</h3>
            </div>
            {/* Headers */}
            <div class="grid grid-cols-10 gap-1 mb-1 text-center">
              <div class="text-xs font-medium text-gray-600">FABRIC</div>
              <div class="text-xs font-medium text-gray-600">WIDTH</div>
              <div class="text-xs font-medium text-gray-600"></div>
              <div class="text-xs font-medium text-gray-600">UP&DOWN</div>
              <div class="text-xs font-medium text-gray-600">ONEWAY</div>
              <div class="text-xs font-medium text-gray-600">A&B</div>
              <div class="text-xs font-medium text-gray-600">MATCH</div>
              <div class="text-xs font-medium text-gray-600">SHRINK L</div>
              <div class="text-xs font-medium text-gray-600">SHRINK W</div>
              <div></div>
            </div>
            {[
              { key: "self", label: "SELF" },
              { key: "cont", label: "CONT" },
              { key: "lining", label: "LINING" },
              { key: "rib", label: "RIB" }
            ].map(({ key, label }) => (
              <div key={key} class="grid grid-cols-10 gap-1 mb-1 items-center">
                <div class="text-xs text-gray-600 font-medium">{label}</div>
                <input type="text" value={formData.cuttableWidth[key as keyof typeof formData.cuttableWidth]}
                  onChange={e => setFormData(prev => ({
                    ...prev,
                    cuttableWidth: { ...prev.cuttableWidth, [key]: (e.target as HTMLInputElement).value }
                  }))}
                  class="border rounded px-1 py-0.5 text-xs text-center" placeholder="Width" />
                <div class="text-xs text-gray-500 text-center">IN</div>
                {/* TYPE OF MARKING checkboxes per fabric */}
                {["upDown", "oneway", "onewayAB", "match"].map(markType => (
                  <label key={markType} class="flex justify-center">
                    <input type="radio" name={`markingType_${key}`}
                      checked={formData.markingType[key] === markType}
                      onChange={() => setFormData(prev => ({
                        ...prev,
                        markingType: { ...prev.markingType, [key]: markType as MarkingTypeValue }
                      }))} />
                  </label>
                ))}
                <input type="text" value={formData.shrinkage[key]?.length || ""}
                  onChange={e => setFormData(prev => ({
                    ...prev,
                    shrinkage: {
                      ...prev.shrinkage,
                      [key]: { ...prev.shrinkage[key], length: (e.target as HTMLInputElement).value }
                    }
                  }))}
                  class="border rounded px-1 py-0.5 text-xs text-center" placeholder="L%" />
                <input type="text" value={formData.shrinkage[key]?.width || ""}
                  onChange={e => setFormData(prev => ({
                    ...prev,
                    shrinkage: {
                      ...prev.shrinkage,
                      [key]: { ...prev.shrinkage[key], width: (e.target as HTMLInputElement).value }
                    }
                  }))}
                  class="border rounded px-1 py-0.5 text-xs text-center" placeholder="W%" />
              </div>
            ))}
          </div>

          {/* NOTCH TYPE */}
          <div class="border rounded p-3 mb-4">
            <h3 class="text-sm font-semibold text-gray-700 mb-2">NOTCH TYPE</h3>
            <div class="flex gap-4">
              <label class="flex items-center gap-1 text-xs">
                <input type="radio" name="notchType" checked={formData.notchType === "regular"}
                  onChange={() => setFormData(prev => ({ ...prev, notchType: "regular" }))} />
                REGULAR (SLIT NOTCH)
              </label>
              <label class="flex items-center gap-1 text-xs">
                <input type="radio" name="notchType" checked={formData.notchType === "mountain"}
                  onChange={() => setFormData(prev => ({ ...prev, notchType: "mountain" }))} />
                MOUNTAIN (V NOTCH)
              </label>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div class="flex justify-end gap-2 pt-3 border-t">
          <button type="button" onClick={onClose} class="px-4 py-2 border rounded text-sm">Cancel</button>
          <button type="button" onClick={generatePDF} disabled={generating}
            class="px-4 py-2 bg-blue-500 text-white rounded text-sm disabled:opacity-50 flex items-center gap-2">
            {generating ? (
              <><i class="fa-solid fa-spinner fa-spin"></i> Generating...</>
            ) : (
              <><i class="fa-solid fa-file-pdf"></i> Generate PDF</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

