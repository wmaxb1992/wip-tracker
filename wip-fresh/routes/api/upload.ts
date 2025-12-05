import { Handlers } from "$fresh/server.ts";
import { supabase } from "../../utils/supabase.ts";

export const handler: Handlers = {
  async POST(req) {
    try {
      const formData = await req.formData();
      const file = formData.get("file") as File;
      const cutId = formData.get("cutId") as string;
      const field = formData.get("field") as string;

      console.log("Upload request:", { fileName: file?.name, cutId, field, fileSize: file?.size });

      if (!file || !cutId || !field) {
        console.log("Missing fields:", { hasFile: !!file, hasCutId: !!cutId, hasField: !!field });
        return new Response(JSON.stringify({ error: "Missing required fields" }), {
          status: 400,
          headers: { "Content-Type": "application/json" }
        });
      }

    // Generate unique filename - preserve original name for pattern/marker files
    const originalName = file.name;
    const ext = originalName.split(".").pop()?.toLowerCase();
    // For pattern and marker files, keep original name; for others, use field_timestamp format
    const preserveNameFields = ["pattern_url", "pattern_card_url", "mini_marker_url"];
    const fileName = preserveNameFields.includes(field)
      ? `${cutId}/${originalName}`
      : `${cutId}/${field}_${Date.now()}.${ext}`;

    // Determine content type - browsers often don't recognize DXF files
    let contentType = file.type;
    if (!contentType || contentType === 'application/octet-stream') {
      // Map common extensions to MIME types
      const mimeTypes: Record<string, string> = {
        'dxf': 'application/dxf',
        'pdf': 'application/pdf',
        'zip': 'application/zip',
        'rar': 'application/x-rar-compressed',
        'png': 'image/png',
        'jpg': 'image/jpeg',
        'jpeg': 'image/jpeg',
        'gif': 'image/gif',
        'webp': 'image/webp',
        'plt': 'application/plt',
      };
      contentType = mimeTypes[ext || ''] || 'application/octet-stream';
    }

    // Upload to Supabase Storage with explicit content type
    const { error: uploadError } = await supabase.storage
      .from("cut-files")
      .upload(fileName, file, {
        contentType,
        upsert: true
      });

    if (uploadError) {
      return new Response(JSON.stringify({ error: uploadError.message }), { 
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    // Get public URL
    const { data: { publicUrl } } = supabase.storage
      .from("cut-files")
      .getPublicUrl(fileName);

    // Update cut record
    const { error: updateError } = await supabase
      .from("cuts")
      .update({ [field]: publicUrl })
      .eq("id", cutId);

    if (updateError) {
      return new Response(JSON.stringify({ error: updateError.message }), { 
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

      console.log("Upload successful:", publicUrl);
      return new Response(JSON.stringify({ success: true, url: publicUrl }), {
        headers: { "Content-Type": "application/json" }
      });
    } catch (err) {
      console.error("Upload error:", err);
      return new Response(JSON.stringify({ error: (err as Error).message }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }
  },
};

