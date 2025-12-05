import { Handlers } from "$fresh/server.ts";
import { supabase } from "../../utils/supabase.ts";

// All 13 size columns - the first 6 are named (xs, s, m, l, xl, xxl), the rest are numbered (1-7)
const SIZE_COLUMNS = ["xs", "s", "m", "l", "xl", "xxl", "1", "2", "3", "4", "5", "6", "7"];

// Helper to calculate row total across all size columns
function getRowTotal(row: Record<string, any>): number {
  return SIZE_COLUMNS.reduce((sum, col) => sum + (row[`size_${col}`] || 0), 0);
}

// Helper to build size data object for database insert
function buildSizeData(row: Record<string, any>): Record<string, number> {
  const data: Record<string, number> = {};
  SIZE_COLUMNS.forEach(col => {
    data[`size_${col}`] = row[`size_${col}`] || 0;
  });
  return data;
}

// Helper to check if row has any size data
function hasAnySizeData(row: Record<string, any>): boolean {
  return row.color || SIZE_COLUMNS.some(col => (row[`size_${col}`] || 0) > 0);
}

export const handler: Handlers = {
  // Get size breakdown for a cut
  async GET(req) {
    const url = new URL(req.url);
    const cutId = url.searchParams.get("cut_id") || url.searchParams.get("cutId");

    if (!cutId) {
      return new Response(JSON.stringify([]), {
        headers: { "Content-Type": "application/json" }
      });
    }

    const { data, error } = await supabase
      .from("size_breakdown")
      .select("*")
      .eq("cut_id", cutId);

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    return new Response(JSON.stringify(data || []), {
      headers: { "Content-Type": "application/json" }
    });
  },

  // Save size breakdown with per-stage data
  async POST(req) {
    const { cutId, allData, rows } = await req.json();

    // Delete existing
    await supabase.from("size_breakdown").delete().eq("cut_id", cutId);

    // Handle new format with allData (per-stage)
    if (allData) {
      const allRows: any[] = [];
      const stages = ["order", "cut", "sew", "wash", "print", "finish"];

      for (const stage of stages) {
        const stageRows = allData[stage] || [];
        stageRows.forEach((row: any) => {
          if (hasAnySizeData(row)) {
            allRows.push({
              cut_id: cutId,
              stage: stage,
              color: row.color || "",
              ...buildSizeData(row),
              fob: row.fob || 0,
              style_number: row.style_number || "",
            });
          }
        });
      }

      if (allRows.length > 0) {
        const { error } = await supabase.from("size_breakdown").insert(allRows);
        if (error) {
          return new Response(JSON.stringify({ error: error.message }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
          });
        }
      }

      // Calculate total from order stage for quantity
      const orderRows = allData.order || [];
      const total = orderRows.reduce((sum: number, r: any) => sum + getRowTotal(r), 0);

      await supabase.from("cuts").update({ quantity: total }).eq("id", cutId);

      return new Response(JSON.stringify({ success: true, total }), {
        headers: { "Content-Type": "application/json" }
      });
    }

    // Legacy format support (single rows array)
    if (rows) {
      let total = 0;
      const rowsWithCutId = rows.map((row: any) => {
        total += getRowTotal(row);
        return {
          ...row,
          cut_id: cutId,
          stage: "order",
          ...buildSizeData(row),
        };
      });

      if (rowsWithCutId.length > 0) {
        const { error } = await supabase.from("size_breakdown").insert(rowsWithCutId);
        if (error) {
          return new Response(JSON.stringify({ error: error.message }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
          });
        }
      }

      await supabase.from("cuts").update({ quantity: total }).eq("id", cutId);

      return new Response(JSON.stringify({ success: true, total }), {
        headers: { "Content-Type": "application/json" }
      });
    }

    return new Response(JSON.stringify({ error: "No data provided" }), {
      status: 400,
      headers: { "Content-Type": "application/json" }
    });
  },

  // Update color_hex or photo_url for a variant
  async PATCH(req) {
    const { cut_id, color, color_hex, photo_url } = await req.json();

    if (!cut_id || !color) {
      return new Response(JSON.stringify({ error: "cut_id and color are required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const updates: Record<string, string | null> = {};
    if (color_hex !== undefined) updates.color_hex = color_hex;
    if (photo_url !== undefined) updates.photo_url = photo_url;

    const { error } = await supabase
      .from("size_breakdown")
      .update(updates)
      .eq("cut_id", cut_id)
      .eq("color", color);

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { "Content-Type": "application/json" }
    });
  },
};

