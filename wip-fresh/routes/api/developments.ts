import { Handlers } from "$fresh/server.ts";
import { supabase } from "../../utils/supabase.ts";

export const handler: Handlers = {
  // Get all developments
  async GET(_req) {
    const { data, error } = await supabase
      .from("developments")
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

  // Create new development
  async POST(req) {
    const body = await req.json();

    const { data, error } = await supabase
      .from("developments")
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

  // Update development
  async PATCH(req) {
    const body = await req.json();
    const { id, ...updates } = body;

    const { error } = await supabase
      .from("developments")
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

  // Delete development
  async DELETE(req) {
    const body = await req.json();
    const { id } = body;

    if (!id) {
      return new Response(JSON.stringify({ error: "Missing development id" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const { error } = await supabase
      .from("developments")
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

