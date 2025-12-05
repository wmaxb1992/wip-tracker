import { Handlers } from "$fresh/server.ts";
import { supabase } from "../../utils/supabase.ts";
import { encodeBase64 } from "https://deno.land/std@0.208.0/encoding/base64.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") || "re_hdjtGXXg_6FhMyCzrL3tEKX6T88X36MEg";

export const handler: Handlers = {
  async POST(req) {
    try {
      // Get base URL from request for upload link
      const requestUrl = new URL(req.url);
      const baseUrl = `${requestUrl.protocol}//${requestUrl.host}`;

      const body = await req.json();
      const { to, cutNumber, styleName, patternName, markerPdfUrl, patternUrl, patternCardUrl, cutId } = body;
      console.log("Email request - cutId:", cutId, "baseUrl:", baseUrl);

      if (!to || !markerPdfUrl) {
        return new Response(JSON.stringify({ error: "Missing required fields" }), {
          status: 400,
          headers: { "Content-Type": "application/json" }
        });
      }

      // Fetch the PDF file
      const pdfResponse = await fetch(markerPdfUrl);
      if (!pdfResponse.ok) {
        throw new Error("Failed to fetch PDF");
      }
      const pdfBuffer = await pdfResponse.arrayBuffer();
      const pdfBase64 = encodeBase64(new Uint8Array(pdfBuffer));

      // Build attachments array
      const attachments = [
        {
          filename: `Marker Request ${cutNumber}-${patternName || 'pattern'}.pdf`,
          content: pdfBase64
        }
      ];

      // Fetch and attach pattern file if it exists
      let patternFileName = '';
      console.log("Pattern URL received:", patternUrl);
      if (patternUrl) {
        try {
          console.log("Fetching pattern file from:", patternUrl);
          const patternResponse = await fetch(patternUrl);
          console.log("Pattern fetch status:", patternResponse.status, patternResponse.ok);
          if (patternResponse.ok) {
            const patternBuffer = await patternResponse.arrayBuffer();
            console.log("Pattern buffer size:", patternBuffer.byteLength);
            const patternBase64 = encodeBase64(new Uint8Array(patternBuffer));
            patternFileName = patternUrl.split('/').pop() || 'pattern.dxf';
            console.log("Adding pattern attachment:", patternFileName);
            attachments.push({
              filename: patternFileName,
              content: patternBase64
            });
          } else {
            console.error("Pattern fetch failed with status:", patternResponse.status);
          }
        } catch (e) {
          console.error("Failed to fetch pattern file:", e);
        }
      } else {
        console.log("No pattern URL provided");
      }

      // Fetch and attach pattern card if it exists
      if (patternCardUrl) {
        try {
          const cardResponse = await fetch(patternCardUrl);
          if (cardResponse.ok) {
            const cardBuffer = await cardResponse.arrayBuffer();
            const cardBase64 = encodeBase64(new Uint8Array(cardBuffer));
            const cardFileName = patternCardUrl.split('/').pop() || 'pattern-card.pdf';
            attachments.push({
              filename: cardFileName,
              content: cardBase64
            });
          }
        } catch (e) {
          console.error("Failed to fetch pattern card:", e);
        }
      }

      // Build HTML email body
      const htmlBody = `
        <div style="font-family: Arial, sans-serif; padding: 20px;">
          <h2 style="color: #1e40af;">Marker Request Form</h2>
          <p>Please find the Marker Request form attached for:</p>
          <table style="margin: 20px 0; border-collapse: collapse;">
            <tr>
              <td style="padding: 8px 16px 8px 0; font-weight: bold; color: #374151;">Cut Number:</td>
              <td style="padding: 8px 0; color: #111827;">${cutNumber}</td>
            </tr>
            <tr>
              <td style="padding: 8px 16px 8px 0; font-weight: bold; color: #374151;">Style:</td>
              <td style="padding: 8px 0; color: #111827;">${styleName || 'N/A'}</td>
            </tr>
            <tr>
              <td style="padding: 8px 16px 8px 0; font-weight: bold; color: #374151;">Pattern:</td>
              <td style="padding: 8px 0; color: #111827;">${patternName || 'N/A'}</td>
            </tr>
          </table>

          <div style="margin: 24px 0; padding: 16px; background-color: #f0f9ff; border-radius: 8px; border: 1px solid #bae6fd;">
            <p style="font-weight: bold; color: #0369a1; margin: 0 0 8px 0;">📎 Attached Files:</p>
            <ul style="margin: 0; padding-left: 20px; color: #374151;">
              <li>Marker Request PDF</li>
              ${patternFileName ? `<li>Pattern File (${patternFileName})</li>` : ''}
              ${patternCardUrl ? '<li>Pattern Card</li>' : ''}
            </ul>
          </div>

          <div style="margin: 24px 0; padding: 20px; background-color: #faf5ff; border-radius: 8px; border: 1px solid #e9d5ff;">
            <p style="font-weight: bold; color: #7c3aed; margin: 0 0 12px 0;">
              📤 Upload Mini Marker
            </p>
            <p style="color: #6b7280; font-size: 14px; margin: 0 0 16px 0;">
              To upload the mini marker, please <strong>reply to this email</strong> with the mini marker file attached, or click the button below:
            </p>
            <a href="${baseUrl}/upload-mini-marker/${cutId}" style="display: inline-block; padding: 12px 24px; background-color: #7c3aed; color: white; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 14px;">
              📁 Click Here to Upload Mini Marker
            </a>
          </div>

          <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;" />
          <p style="color: #6b7280; font-size: 12px;">Sent from WIP Tracker</p>
        </div>
      `;

      // Send email via Resend API
      const resendResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${RESEND_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: "WIP Tracker <onboarding@resend.dev>",
          to: [to],
          subject: `Marker Request - ${cutNumber} - ${patternName || 'Pattern'}`,
          html: htmlBody,
          attachments: attachments
        })
      });

      if (!resendResponse.ok) {
        const errorData = await resendResponse.json();
        console.error("Resend API error:", errorData);
        throw new Error(errorData.message || "Failed to send email");
      }

      const result = await resendResponse.json();
      console.log("Email sent successfully:", result);

      // Save email to history
      await supabase.from("email_history").insert({
        email: to,
        cut_id: cutId || null
      });

      return new Response(JSON.stringify({ success: true, id: result.id }), {
        headers: { "Content-Type": "application/json" }
      });

    } catch (err) {
      console.error("Send email error:", err);
      return new Response(JSON.stringify({ error: (err as Error).message }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }
  }
};

