import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
import { serveDir } from "https://deno.land/std@0.208.0/http/file_server.ts";

const PORT = parseInt(Deno.env.get("PORT") || "8080");

console.log(`🧵 WIP Tracker server starting on port ${PORT}...`);

// Track connected clients for live reload
const clients = new Set<ReadableStreamDefaultController>();

// Watch for file changes
async function watchFiles() {
  const watcher = Deno.watchFs("./static");
  for await (const event of watcher) {
    if (event.kind === "modify" || event.kind === "create") {
      console.log(`📁 File changed: ${event.paths.join(", ")}`);
      // Notify all connected clients
      for (const controller of clients) {
        try {
          controller.enqueue(`data: reload\n\n`);
        } catch {
          clients.delete(controller);
        }
      }
    }
  }
}
watchFiles();

serve(async (req: Request) => {
  const url = new URL(req.url);

  // Live reload SSE endpoint
  if (url.pathname === "/_reload") {
    const stream = new ReadableStream({
      start(controller) {
        clients.add(controller);
        controller.enqueue(`data: connected\n\n`);
      },
      cancel(controller) {
        clients.delete(controller);
      }
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
      },
    });
  }

  // Serve static files from /static directory
  if (url.pathname.startsWith("/")) {
    return await serveDir(req, {
      fsRoot: "static",
      urlRoot: "",
      showDirListing: false,
      enableCors: true,
    });
  }

  return new Response("Not Found", { status: 404 });
}, { port: PORT });

console.log(`✅ Server running at http://localhost:${PORT}`);

