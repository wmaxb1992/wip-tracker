import { Handlers } from "$fresh/server.ts";

interface MarkerFormData {
  styleName: string;
  markerNo: string;
  patternFile: string;
  baseSize: string;
  sizes: string[];
  grading: { length: string; widthTotal: string; widthFlat: string };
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
  markingType: "upDown" | "oneway" | "onewayAB" | "match";
  shrinkage: { length: string; width: string };
  notchType: "regular" | "mountain";
}

export const handler: Handlers = {
  async POST(req) {
    try {
      const { formData } = await req.json() as { cutId: string; formData: MarkerFormData };

      // Generate HTML content that matches the Excel form layout
      const html = generateFormHTML(formData);

      // Return HTML with print-friendly styling for PDF conversion
      return new Response(html, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Disposition": `attachment; filename="Marker_Request_${formData.styleName}_${Date.now()}.html"`
        }
      });
    } catch (err) {
      console.error("PDF generation error:", err);
      return new Response(JSON.stringify({ error: (err as Error).message }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }
  }
};

function generateFormHTML(data: MarkerFormData): string {
  const markingTypeLabels: Record<string, string> = {
    upDown: "UP & DOWN",
    oneway: "ONEWAY ONLY",
    onewayAB: "ONE-WAY A&B",
    match: "MATCH"
  };

  const totalRatio = Object.values(data.marking.ratios).reduce((a, b) => a + b, 0);

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Marker Request - ${data.styleName}</title>
  <style>
    @media print { body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; } }
    body { font-family: Arial, sans-serif; font-size: 11px; padding: 20px; max-width: 800px; margin: 0 auto; }
    h1 { text-align: center; font-size: 16px; margin-bottom: 20px; border-bottom: 2px solid #000; padding-bottom: 10px; }
    .header-row { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 20px; }
    .field { display: flex; gap: 10px; align-items: center; }
    .field label { font-weight: bold; min-width: 100px; }
    .field span { border-bottom: 1px solid #000; flex: 1; padding: 2px 5px; }
    .section { border: 1px solid #000; margin-bottom: 15px; }
    .section-title { background: #f0f0f0; padding: 5px 10px; font-weight: bold; border-bottom: 1px solid #000; }
    .section-content { padding: 10px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #ccc; padding: 4px 8px; text-align: center; }
    th { background: #f5f5f5; font-weight: bold; }
    .checkbox { display: inline-block; width: 14px; height: 14px; border: 1px solid #000; margin-right: 5px; text-align: center; line-height: 12px; }
    .checked { background: #000; color: #fff; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
  </style>
</head>
<body>
  <h1>MARKING & GRADING REQUEST FORM</h1>
  
  <div class="header-row">
    <div class="field"><label>STYLE NAME:</label><span>${data.styleName}</span></div>
    <div class="field"><label>MARKER NO:</label><span>${data.markerNo}</span></div>
  </div>
  <div class="header-row">
    <div class="field"><label>PATTERN FILE:</label><span>${data.patternFile}</span></div>
    <div class="field"><label>BASE SIZE:</label><span>${data.baseSize}</span></div>
  </div>

  <div class="section">
    <div class="section-title">GRADING</div>
    <div class="section-content">
      <table>
        <tr><th>SIZES</th>${data.sizes.map(s => `<th>${s}</th>`).join("")}</tr>
        <tr><td>LENGTH</td>${data.sizes.map(() => `<td></td>`).join("")}</tr>
        <tr><td>WIDTH (TOTAL)</td>${data.sizes.map(() => `<td></td>`).join("")}</tr>
        <tr><td>WIDTH (FLAT)</td>${data.sizes.map(() => `<td></td>`).join("")}</tr>
      </table>
    </div>
  </div>

  <div class="section">
    <div class="section-title">MARKING <span style="float:right">${data.marking.mix ? '☑ MIX' : '☐ MIX'} &nbsp; ${data.marking.separate ? '☑ SEPARATE' : '☐ SEPARATE'}</span></div>
    <div class="section-content">
      <table>
        <tr><th>SIZES</th>${data.sizes.map(s => `<th>${s}</th>`).join("")}<th>TOTAL</th></tr>
        <tr><td>RATIO</td>${data.sizes.map(s => `<td>${data.marking.ratios[s] || ''}</td>`).join("")}<td><b>${totalRatio}</b></td></tr>
      </table>
    </div>
  </div>

  <div class="two-col">
    <div class="section">
      <div class="section-title">CUTTABLE WIDTH</div>
      <div class="section-content">
        <table>
          <tr><td>SELF</td><td>${data.cuttableWidth.self || ''}</td><td>INCH</td></tr>
          <tr><td>CONT</td><td>${data.cuttableWidth.cont || ''}</td><td>INCH</td></tr>
          <tr><td>LINING</td><td>${data.cuttableWidth.lining || ''}</td><td>INCH</td></tr>
          <tr><td>RIB</td><td>${data.cuttableWidth.rib || ''}</td><td>INCH</td></tr>
        </table>
      </div>
    </div>
    <div class="section">
      <div class="section-title">TYPE OF MARKING</div>
      <div class="section-content">
        ${["upDown", "oneway", "onewayAB", "match"].map(t => 
          `<div><span class="checkbox ${data.markingType === t ? 'checked' : ''}">${data.markingType === t ? '✓' : ''}</span>${markingTypeLabels[t]}</div>`
        ).join("")}
        <div style="margin-top:10px"><b>SHRINKAGE:</b> Length: ${data.shrinkage.length || 'NONE'}, Width: ${data.shrinkage.width || 'NONE'}</div>
      </div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">NOTCH TYPE</div>
    <div class="section-content">
      <span class="checkbox ${data.notchType === 'regular' ? 'checked' : ''}">${data.notchType === 'regular' ? '✓' : ''}</span>REGULAR NOTCH (SLIT NOTCH) &nbsp;&nbsp;
      <span class="checkbox ${data.notchType === 'mountain' ? 'checked' : ''}">${data.notchType === 'mountain' ? '✓' : ''}</span>MOUNTAIN NOTCH (V NOTCH)
    </div>
  </div>

  <div style="margin-top:30px; text-align:center; font-size:10px; color:#666;">
    Generated on ${new Date().toLocaleString()} | To save as PDF: Print (Ctrl+P) → Save as PDF
  </div>
</body>
</html>`;
}

