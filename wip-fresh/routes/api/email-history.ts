import { Handlers } from "$fresh/server.ts";
import { supabase } from "../../utils/supabase.ts";

export const handler: Handlers = {
  async GET(_req) {
    try {
      // Get most recent email (for pre-filling)
      const { data: recentEmail } = await supabase
        .from("email_history")
        .select("email")
        .order("sent_at", { ascending: false })
        .limit(1)
        .single();

      // Get most commonly used emails (top 5)
      const { data: commonEmails } = await supabase
        .from("email_history")
        .select("email")
        .order("sent_at", { ascending: false });

      // Count occurrences and get top 5 unique emails
      const emailCounts: Record<string, number> = {};
      if (commonEmails) {
        for (const row of commonEmails) {
          emailCounts[row.email] = (emailCounts[row.email] || 0) + 1;
        }
      }

      const sortedEmails = Object.entries(emailCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([email]) => email);

      return new Response(JSON.stringify({
        lastEmail: recentEmail?.email || null,
        commonEmails: sortedEmails
      }), {
        headers: { "Content-Type": "application/json" }
      });

    } catch (err) {
      console.error("Email history error:", err);
      return new Response(JSON.stringify({ 
        lastEmail: null, 
        commonEmails: [] 
      }), {
        headers: { "Content-Type": "application/json" }
      });
    }
  }
};

