import { Handlers, PageProps } from "$fresh/server.ts";
import { getCuts, Cut } from "../utils/supabase.ts";
import DataTable from "../islands/DataTable.tsx";

interface PageData {
  cuts: Cut[];
  isAdmin: boolean;
}

export const handler: Handlers<PageData> = {
  async GET(req, ctx) {
    const url = new URL(req.url);
    const isAdmin = url.searchParams.get("admin") === "true";

    try {
      const cuts = await getCuts();
      return ctx.render({ cuts, isAdmin });
    } catch (error) {
      console.error("Error fetching cuts:", error);
      return ctx.render({ cuts: [], isAdmin });
    }
  },
};

export default function Home({ data }: PageProps<PageData>) {
  const { cuts, isAdmin } = data;

  return (
    <div class="min-h-screen" style="background: #f3f3f3;">
      {/* Title bar / Draggable area for Electron window */}
      <div
        class="h-8 w-full flex items-center px-3"
        style="-webkit-app-region: drag; -webkit-user-select: none; background: #dddddd; border-bottom: 1px solid #d0d0d0;"
      >
        <span class="text-xs font-medium" style="color: #333333;">WIP Tracker</span>
      </div>
      {/* Main Content - full width, no header */}
      <main class="overflow-x-auto">
        <DataTable initialCuts={cuts} isAdmin={isAdmin} />
      </main>
    </div>
  );
}
