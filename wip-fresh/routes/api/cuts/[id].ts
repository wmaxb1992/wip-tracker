import { Handlers } from "$fresh/server.ts";
import { supabase } from "../../../utils/supabase.ts";

export const handler: Handlers = {
  // Get single cut
  async GET(_req, ctx) {
    const { id } = ctx.params;

    const { data, error } = await supabase
      .from("cuts")
      .select("*")
      .eq("id", id)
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

  // Update cut (PATCH)
  async PATCH(req, ctx) {
    const { id } = ctx.params;
    const updates = await req.json();

    const { data, error } = await supabase
      .from("cuts")
      .update(updates)
      .eq("id", id)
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

  // Delete cut
  async DELETE(_req, ctx) {
    const { id } = ctx.params;

    // Delete size breakdowns first
    await supabase.from("size_breakdown").delete().eq("cut_id", id);

    // Delete the cut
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

