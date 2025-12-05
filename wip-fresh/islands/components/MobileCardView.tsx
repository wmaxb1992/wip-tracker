import { useState } from "preact/hooks";
import { Cut } from "../../utils/supabase.ts";
import { getStatusInfo } from "../utils/statusColors.ts";

interface MobileCardViewProps {
  cuts: Cut[];
}

export default function MobileCardView({ cuts }: MobileCardViewProps) {
  const [expandedCard, setExpandedCard] = useState<string | null>(null);

  return (
    <div class="bg-gray-100 min-h-screen pb-20 overflow-auto" style={{ height: 'calc(100vh - 85px)' }}>
      <div class="p-2 space-y-2">
        {cuts.map((cut) => {
          const status = getStatusInfo(cut.due_date);
          const isExpanded = expandedCard === cut.id;
          // deno-lint-ignore no-explicit-any
          const c = cut as any;
          const totalDays = (c.process_1_days || 0) + (c.process_2_days || 0) + (c.process_3_days || 0) + (c.process_4_days || 0) + (c.process_5_days || 0);
          return (
            <div
              key={cut.id}
              class="bg-white rounded-lg shadow-sm overflow-hidden"
              style={{ borderLeft: `4px solid ${status.color}` }}
              onClick={() => setExpandedCard(isExpanded ? null : cut.id)}
            >
              {/* Card Header - Always visible */}
              <div class="p-3 flex items-center justify-between">
                <div class="flex-1 min-w-0">
                  <div class="flex items-center gap-2">
                    <span class="font-bold text-gray-900">{cut.cut_number || '—'}</span>
                    <span class="text-sm text-gray-500 truncate">{cut.style || ''}</span>
                  </div>
                  <div class="text-xs text-gray-500 mt-0.5">
                    {cut.brand || ''} {cut.style_number ? `• ${cut.style_number}` : ''}
                  </div>
                </div>
                <div class="flex items-center gap-3">
                  <div class="text-right">
                    <div class="text-sm font-medium" style={{ color: status.color }}>
                      {cut.due_date ? new Date(cut.due_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—'}
                    </div>
                    <div class="text-xs" style={{ color: status.color }}>{status.label}</div>
                  </div>
                  <i class={`fa-solid fa-chevron-${isExpanded ? 'up' : 'down'} text-gray-400`}></i>
                </div>
              </div>

              {/* Expanded Details */}
              {isExpanded && (
                <div class="px-3 pb-3 border-t border-gray-100 pt-2">
                  <div class="grid grid-cols-2 gap-2 text-sm">
                    <div><span class="text-gray-500">Qty:</span> <span class="font-medium">{cut.quantity || 0}</span></div>
                    <div><span class="text-gray-500">Colors:</span> <span class="font-medium">{cut.colors || '—'}</span></div>
                    <div><span class="text-gray-500">Status:</span> <span class="font-medium">{c.status || 'Pending'}</span></div>
                    <div><span class="text-gray-500">Days:</span> <span class="font-medium">{totalDays || '—'}</span></div>
                    <div class="col-span-2"><span class="text-gray-500">Value:</span> <span class="font-medium">${((cut.price || 0) * (cut.quantity || 0)).toFixed(2)}</span></div>
                  </div>
                  {/* Pre-Production Status */}
                  <div class="mt-2 pt-2 border-t border-gray-100">
                    <div class="text-xs text-gray-500 mb-1">Pre-Production</div>
                    <div class="flex gap-3 text-xs">
                      <span class={c.marker_grading ? 'text-green-600' : 'text-gray-400'}>
                        <i class={`fa-solid ${c.marker_grading ? 'fa-check' : 'fa-times'} mr-1`}></i>M&G
                      </span>
                      <span class={c.materials_in_house ? 'text-green-600' : 'text-gray-400'}>
                        <i class={`fa-solid ${c.materials_in_house ? 'fa-check' : 'fa-times'} mr-1`}></i>Materials
                      </span>
                      <span class={c.top_received ? 'text-green-600' : 'text-gray-400'}>
                        <i class={`fa-solid ${c.top_received ? 'fa-check' : 'fa-times'} mr-1`}></i>TOP
                      </span>
                    </div>
                  </div>
                  {/* Process Status */}
                  <div class="mt-2 pt-2 border-t border-gray-100">
                    <div class="text-xs text-gray-500 mb-1">Processes</div>
                    <div class="flex gap-2 flex-wrap text-xs">
                      {[1, 2, 3, 4, 5].map((n) => {
                        const name = c[`process_${n}_name`];
                        const complete = c[`process_${n}_complete`];
                        if (!name) return null;
                        return (
                          <span key={n} class={`px-2 py-0.5 rounded ${complete ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                            {name}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

