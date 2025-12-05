import { Handlers } from "$fresh/server.ts";
import { getActivityLog, logActivity } from "../../utils/supabase.ts";

export const handler: Handlers = {
  async GET(req) {
    const url = new URL(req.url);
    const entityType = url.searchParams.get("entity_type");
    const entityId = url.searchParams.get("entity_id");

    if (!entityType || !entityId) {
      return new Response(JSON.stringify({ error: "Missing entity_type or entity_id" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    try {
      const logs = await getActivityLog(entityType, entityId);
      return new Response(JSON.stringify(logs), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (error) {
      console.error("Error fetching activity log:", error);
      return new Response(JSON.stringify({ error: "Failed to fetch activity log" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  },

  async POST(req) {
    try {
      const body = await req.json();
      const { entity_type, entity_id, action, field_name, old_value, new_value } = body;

      if (!entity_type || !entity_id || !action) {
        return new Response(JSON.stringify({ error: "Missing required fields" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      await logActivity(entity_type, entity_id, action, field_name, old_value, new_value);
      return new Response(JSON.stringify({ success: true }), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (error) {
      console.error("Error logging activity:", error);
      return new Response(JSON.stringify({ error: "Failed to log activity" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  },
};

