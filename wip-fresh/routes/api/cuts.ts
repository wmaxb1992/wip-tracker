import { Handlers } from "$fresh/server.ts";
import { supabase } from "../../utils/supabase.ts";

// Generate cut number: [first 2 letters of brand]-[sequential number]
async function generateCutNumber(brand: string): Promise<string> {
  const prefix = brand ? brand.substring(0, 2).toUpperCase() : "XX";

  // Get the highest existing cut number for this brand prefix
  const { data: existing } = await supabase
    .from("cuts")
    .select("cut_number")
    .like("cut_number", `${prefix}-%`)
    .order("cut_number", { ascending: false })
    .limit(1);

  let nextNum = 1;
  if (existing && existing.length > 0) {
    const lastCutNum = existing[0].cut_number;
    const match = lastCutNum.match(/[A-Z]{2}-(\d+)/);
    if (match) {
      nextNum = parseInt(match[1]) + 1;
    }
  }

  return `${prefix}-${String(nextNum).padStart(4, '0')}`;
}

export const handler: Handlers = {
  // Get all cuts
  async GET(_req) {
    const { data, error } = await supabase
      .from("cuts")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    return new Response(JSON.stringify(data), {
      headers: { "Content-Type": "application/json" }
    });
  },

  // Create new cut
  async POST(req) {
    const body = await req.json();

    // Generate cut number based on brand
    const cutNumber = await generateCutNumber(body.brand || "");
    body.cut_number = cutNumber;

    const { data, error } = await supabase
      .from("cuts")
      .insert(body)
      .select()
      .single();

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    return new Response(JSON.stringify(data), {
      headers: { "Content-Type": "application/json" }
    });
  },

  // Update cut
  async PATCH(req) {
    const body = await req.json();
    const { id, ...updates } = body;

    const { error } = await supabase
      .from("cuts")
      .update(updates)
      .eq("id", id);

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

  // Delete cut
  async DELETE(req) {
    const body = await req.json();
    const { id } = body;

    if (!id) {
      return new Response(JSON.stringify({ error: "Missing cut id" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const { error } = await supabase
      .from("cuts")
      .delete()
      .eq("id", id);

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

