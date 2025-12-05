import { Handlers } from "$fresh/server.ts";
import { supabase } from "../../utils/supabase.ts";
import * as XLSX from "https://cdn.sheetjs.com/xlsx-0.20.1/package/xlsx.mjs";

export const handler: Handlers = {
  async POST(req) {
    const formData = await req.formData();
    const file = formData.get("file") as File;
    const preview = formData.get("preview") === "true";
    const brandOverride = formData.get("brand") as string || "";
    const dueDateOverride = formData.get("dueDate") as string || "";
    const dyeType = formData.get("dyeType") as string || "piece";
    // Parse overage map (cut number -> percentage)
    const overageMapStr = formData.get("overageMap") as string || "{}";
    let overageMap: Record<string, number> = {};
    try {
      overageMap = JSON.parse(overageMapStr);
    } catch (_e) {
      overageMap = {};
    }

    if (!file) {
      return new Response(JSON.stringify({ error: "No file uploaded" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    try {
      // Read file as array buffer
      const arrayBuffer = await file.arrayBuffer();
      const data = new Uint8Array(arrayBuffer);

      // Parse Excel file
      const workbook = XLSX.read(data, { type: "array" });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];

      // First, try to find the actual header row with size columns
      // Read raw data to find size columns in row 2 (for merged headers like MENS / UNISEX)
      const rawRows = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as unknown[][];

      // Look for size labels in rows 1 and 2 (handle merged header rows)
      // Row 1 might have numeric sizes (24, 25, 26...), Row 2 might have text sizes (XS, S, M...)
      const sizeColumnMap: Record<number, string> = {};
      const TEXT_SIZE_LABELS = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL", "OS", "O/S", "ONE SIZE", "ONESZ"];
      const NUMERIC_SIZE_LABELS = ["24", "25", "26", "27", "28", "29", "30", "31", "32", "33", "34", "35", "36", "37", "38", "40", "42"];

      // First, find the first data row (row with actual quantity data)
      let dataRowIdx = 2; // Default to row 2
      for (let i = 2; i < Math.min(5, rawRows.length); i++) {
        const row = rawRows[i];
        if (row && row[0] && row[1]) { // Has STYLE and CUT values
          dataRowIdx = i;
          break;
        }
      }

      // Scan ALL data rows to find which columns actually have numeric data
      // This ensures we detect size columns for all product types (e.g., HAT with OS at the end)
      const columnsWithData = new Set<number>();
      for (let i = dataRowIdx; i < rawRows.length; i++) {
        const row = rawRows[i] as unknown[];
        if (!row) continue;
        for (let colIdx = 3; colIdx < row.length - 3; colIdx++) { // Skip STYLE, CUT, VARIANT and last 3 cols
          const val = row[colIdx];
          if (typeof val === 'number' && val > 0) {
            columnsWithData.add(colIdx);
          }
        }
      }

      console.log("Columns with numeric data:", [...columnsWithData]);

      // Now find size labels only for columns that have data
      // Prefer row 2 (text labels) over row 1 (numeric labels)
      for (const colIdx of columnsWithData) {
        // Check row 2 first (text sizes like XS, S, M, L)
        const row2Val = rawRows[2]?.[colIdx];
        if (row2Val !== undefined && row2Val !== null && row2Val !== "") {
          const textVal = String(row2Val).trim().toUpperCase();
          if (TEXT_SIZE_LABELS.includes(textVal) || NUMERIC_SIZE_LABELS.includes(textVal)) {
            sizeColumnMap[colIdx] = textVal;
            continue;
          }
        }
        // Check row 1 (numeric sizes like 28, 30, 32)
        const row1Val = rawRows[1]?.[colIdx];
        if (row1Val !== undefined && row1Val !== null && row1Val !== "") {
          const numVal = String(row1Val).trim();
          if (NUMERIC_SIZE_LABELS.includes(numVal)) {
            sizeColumnMap[colIdx] = numVal;
          }
        }
      }

      console.log("Size column map from raw scan:", sizeColumnMap);

      // Convert to JSON with default header behavior
      const rows = XLSX.utils.sheet_to_json(worksheet) as Record<string, unknown>[];

      if (rows.length === 0) {
        return new Response(JSON.stringify({ error: "No data found in file" }), {
          status: 400,
          headers: { "Content-Type": "application/json" }
        });
      }

      console.log("Total JSON rows parsed:", rows.length);

      // Map detected size columns to our 6 database size slots
      const sizeSlots = ["xs", "s", "m", "l", "xl", "xxl"];

      // Sort size columns by index
      const sortedSizeColumns = Object.entries(sizeColumnMap).sort((a, b) => parseInt(a[0]) - parseInt(b[0]));
      console.log("Sorted size columns:", sortedSizeColumns);

      // Default size labels (will be overridden per-cut based on which columns have data)
      const defaultSizeLabels: Record<string, string> = {};
      sortedSizeColumns.slice(0, 6).forEach(([_colIdx, label], slotIdx) => {
        defaultSizeLabels[sizeSlots[slotIdx]] = label;
      });
      console.log("Default size labels:", defaultSizeLabels);

      // We process rawRows directly, not the JSON rows

      // Also store size breakdown data for each variant
      interface VariantSizes {
        color: string;
        size_xs: number;
        size_s: number;
        size_m: number;
        size_l: number;
        size_xl: number;
        size_xxl: number;
        fob: number;
      }

      const cutsMap = new Map<string, {
        style: string;
        variants: string[];
        variantSizes: VariantSizes[];
        totalQty: number;
        price: number;
        brand: string;
        styleNumber: string;
        dueDate: string;
        notes: string;
        sizeLabels: Record<string, string>;
      }>();

      // Process raw data rows directly (starting from row 3 which is index dataRowIdx)
      for (let rowIdx = dataRowIdx; rowIdx < rawRows.length; rowIdx++) {
        const rawRow = rawRows[rowIdx] as unknown[];
        if (!rawRow || !rawRow[0]) continue;

        // Column layout: [STYLE, CUT, VARIANT, ...sizes..., TOTAL UNITS, PRICE, TTL FOB]
        const styleValue = String(rawRow[0] || "").trim();
        const cutNum = String(rawRow[1] || "").trim();
        const variant = String(rawRow[2] || "").trim();

        // Skip rows without cut number or variant (like subtotal rows)
        if (!cutNum || !variant) continue;

        // Find which size columns have data in THIS row
        const rowSizeColumns: { colIdx: number, label: string }[] = [];
        for (const [colIdxStr, label] of sortedSizeColumns) {
          const colIdx = parseInt(colIdxStr);
          const val = rawRow[colIdx];
          if (typeof val === 'number' && val > 0) {
            rowSizeColumns.push({ colIdx, label });
          }
        }

        // Determine size labels for this row
        const rowSizeLabels: Record<string, string> = {};
        const rowSizeIndices: number[] = [];

        if (rowSizeColumns.length > 0) {
          // Use columns that have data in this row
          rowSizeColumns.slice(0, 6).forEach(({ colIdx, label }, slotIdx) => {
            rowSizeLabels[sizeSlots[slotIdx]] = label;
            rowSizeIndices.push(colIdx);
          });
        } else {
          // Fallback to default columns
          sortedSizeColumns.slice(0, 6).forEach(([colIdxStr, label], slotIdx) => {
            rowSizeLabels[sizeSlots[slotIdx]] = label;
            rowSizeIndices.push(parseInt(colIdxStr));
          });
        }

        // Find last non-empty column index for proper column indexing
        // Column layout: [STYLE, CUT, VARIANT, ...sizes..., TOTAL UNITS, PRICE, TTL FOB]
        let lastNonEmptyIdx = rawRow.length - 1;
        while (lastNonEmptyIdx > 0 && (rawRow[lastNonEmptyIdx] === undefined || rawRow[lastNonEmptyIdx] === null || rawRow[lastNonEmptyIdx] === '')) {
          lastNonEmptyIdx--;
        }

        // PRICE is 2nd from last non-empty (TTL FOB is last, PRICE is 2nd from last)
        const priceIdx = lastNonEmptyIdx - 1;
        const variantFob = Number(rawRow[priceIdx] || 0);

        console.log(`Row ${rowIdx}: variant=${variant}, lastNonEmptyIdx=${lastNonEmptyIdx}, priceIdx=${priceIdx}, rawRow[priceIdx]=${rawRow[priceIdx]}, variantFob=${variantFob}`);

        if (!cutsMap.has(cutNum)) {
          cutsMap.set(cutNum, {
            style: styleValue,
            variants: [],
            variantSizes: [],
            totalQty: 0,
            price: variantFob, // Use first variant's FOB as cut price
            brand: "", // Not in this Excel format
            styleNumber: "",
            dueDate: "",
            notes: "",
            sizeLabels: { ...rowSizeLabels },
          });
        } else {
          // Update size labels if this row has data (first row with data wins)
          const cut = cutsMap.get(cutNum)!;
          if (rowSizeColumns.length > 0 && Object.keys(cut.sizeLabels).length === 0) {
            cut.sizeLabels = { ...rowSizeLabels };
          }
        }

        const cut = cutsMap.get(cutNum)!;

        if (!cut.variants.includes(variant)) {
          cut.variants.push(variant);
        }

        // Extract size quantities for this variant using row-specific column indices
        const variantSize: VariantSizes = {
          color: variant,
          size_xs: 0,
          size_s: 0,
          size_m: 0,
          size_l: 0,
          size_xl: 0,
          size_xxl: 0,
          fob: variantFob,
        };

        // Map detected columns to size slots
        rowSizeIndices.forEach((colIdx, slotIdx) => {
          const slot = sizeSlots[slotIdx];
          const key = `size_${slot}`;
          if (key !== 'color' && key !== 'fob') {
            const val = Number(rawRow[colIdx] || 0);
            (variantSize as unknown as Record<string, number>)[key] = Math.round(val);
          }
        });

        cut.variantSizes.push(variantSize);

        // Add to total quantity (TOTAL UNITS is 3rd from last non-empty)
        const totalUnitsIdx = lastNonEmptyIdx - 2;
        cut.totalQty += Number(rawRow[totalUnitsIdx] || 0);
      }

      // If preview mode, return grouped cuts
      if (preview) {
        const previewRows = Array.from(cutsMap.entries()).map(([cutNum, data]) => ({
          "Cut #": cutNum,
          "Style": data.style,
          "Variants": data.variants.length,
          "Total Qty": data.totalQty,
          "Price": data.price,
        }));
        return new Response(JSON.stringify({ rows: previewRows }), {
          headers: { "Content-Type": "application/json" }
        });
      }

      // Convert grouped data to cut records
      // Use override values from form if provided, otherwise use data from Excel
      const cuts = Array.from(cutsMap.entries()).map(([cutNum, data]) => ({
        cut_number: cutNum,
        brand: brandOverride || data.brand,
        style: data.style,
        style_number: data.styleNumber,
        colors: data.variants.join(", "),
        quantity: data.totalQty,
        price: data.price,
        due_date: dueDateOverride || data.dueDate || null,
        notes: data.notes,
        dye_type: dyeType, // "garment" or "piece"
        overage_percent: overageMap[cutNum] || 0, // per-cut overage percentage
        size_labels: JSON.stringify(data.sizeLabels), // Store custom size labels
        // Default values for new cuts
        process_order: "cut,sew,wash,print,finish",
        status: "In Progress",
        stage_marking: false,
        stage_materials: false,
        stage_top: false,
        top_sewn: false,
        stage_cut: false,
        stage_sew: false,
        stage_wash: false,
        stage_print: false,
        stage_iron: false,
      }));

      // Insert cuts into database
      const { data: insertedData, error } = await supabase
        .from("cuts")
        .insert(cuts)
        .select();

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 400,
          headers: { "Content-Type": "application/json" }
        });
      }

      // Now insert size_breakdown records for each cut's variants
      if (insertedData && insertedData.length > 0) {
        const cutsArray = Array.from(cutsMap.entries());
        const sizeBreakdownRows: {
          cut_id: string;
          color: string;
          size_xs: number;
          size_s: number;
          size_m: number;
          size_l: number;
          size_xl: number;
          size_xxl: number;
          stage: string;
          fob: number;
        }[] = [];

        // Match inserted cuts with their variant sizes
        insertedData.forEach((insertedCut) => {
          const cutData = cutsArray.find(([cutNum]) => cutNum === insertedCut.cut_number);
          if (cutData) {
            const [, data] = cutData;
            data.variantSizes.forEach((variantSize) => {
              sizeBreakdownRows.push({
                cut_id: insertedCut.id,
                color: variantSize.color,
                size_xs: variantSize.size_xs,
                size_s: variantSize.size_s,
                size_m: variantSize.size_m,
                size_l: variantSize.size_l,
                size_xl: variantSize.size_xl,
                size_xxl: variantSize.size_xxl,
                stage: "order",
                fob: variantSize.fob,
              });
            });
          }
        });

        // Insert size breakdown records
        if (sizeBreakdownRows.length > 0) {
          const { error: sizeError } = await supabase
            .from("size_breakdown")
            .insert(sizeBreakdownRows);

          if (sizeError) {
            console.error("Size breakdown insert error:", sizeError);
            // Don't fail the whole import, just log the error
          }
        }
      }

      return new Response(JSON.stringify({
        success: true,
        count: insertedData?.length || 0,
        message: `Imported ${insertedData?.length || 0} cuts with size breakdowns`
      }), {
        headers: { "Content-Type": "application/json" }
      });

    } catch (err) {
      console.error("Import error:", err);
      return new Response(JSON.stringify({ error: (err as Error).message }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }
  },
};

// Helper to format date (kept for future use)
function _formatDate(value: unknown): string {
  if (!value) return "";
  
  // If it's already a string in ISO format
  if (typeof value === "string" && value.match(/^\d{4}-\d{2}-\d{2}/)) {
    return value.split("T")[0];
  }
  
  // If it's a number (Excel serial date)
  if (typeof value === "number") {
    const date = new Date((value - 25569) * 86400 * 1000);
    return date.toISOString().split("T")[0];
  }
  
  // Try parsing as date string
  try {
    const date = new Date(String(value));
    if (!isNaN(date.getTime())) {
      return date.toISOString().split("T")[0];
    }
  } catch {
    // ignore
  }
  
  return "";
}

