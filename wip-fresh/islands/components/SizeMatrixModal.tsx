import { useState, useEffect } from "preact/hooks";
import { SIZE_STAGES, SIZE_STAGE_LABELS } from "../utils/constants.ts";

// Default size columns
const DEFAULT_SIZE_COLUMNS = [
  { id: "xs", label: "XS" },
  { id: "s", label: "S" },
  { id: "m", label: "M" },
  { id: "l", label: "L" },
  { id: "xl", label: "XL" },
  { id: "xxl", label: "XXL" }
];

interface SizeMatrixModalProps {
  cutId: string;
  onClose: () => void;
  onSaved: () => void;
}

export default function SizeMatrixModal({ cutId, onClose, onSaved }: SizeMatrixModalProps) {
  const [activeStage, setActiveStage] = useState("order");
  // deno-lint-ignore no-explicit-any
  const [allData, setAllData] = useState<Record<string, any[]>>({});
  const [loading, setLoading] = useState(true);
  const [sizeLabels, setSizeLabels] = useState<Record<string, string>>({});
  const [activeSizeColumns, setActiveSizeColumns] = useState<{ id: string; label: string }[]>(DEFAULT_SIZE_COLUMNS);

  useEffect(() => {
    // Fetch cut data for size_labels, then fetch breakdown
    fetch(`/api/cuts/${cutId}`)
      .then(r => r.json())
      .then(cut => {
        // Parse size labels if available
        let labels: Record<string, string> = {};
        if (cut.size_labels) {
          try {
            labels = JSON.parse(cut.size_labels);
            setSizeLabels(labels);
          } catch { /* ignore */ }
        }

        return fetch(`/api/size-breakdown?cutId=${cutId}`)
          .then(r => r.json())
          .then(data => ({ data, labels }));
      })
      .then(({ data, labels }) => {
        // Group by stage
        // deno-lint-ignore no-explicit-any
        const grouped: Record<string, any[]> = {};
        SIZE_STAGES.forEach(s => grouped[s] = []);
        // deno-lint-ignore no-explicit-any
        data.forEach((row: any) => {
          const stage = row.stage || "order";
          if (!grouped[stage]) grouped[stage] = [];
          grouped[stage].push(row);
        });
        // Ensure at least one empty row for order
        if (grouped.order.length === 0) {
          grouped.order = [{ color: "", size_xs: 0, size_s: 0, size_m: 0, size_l: 0, size_xl: 0, size_xxl: 0 }];
        }
        setAllData(grouped);

        // Determine which size columns have data (only show columns with quantities)
        const allRows = Object.values(grouped).flat();
        const columnsWithData = DEFAULT_SIZE_COLUMNS.filter(col => {
          return allRows.some(row => (row[`size_${col.id}`] || 0) > 0);
        });

        // Apply custom labels from cut data
        const labeledColumns = columnsWithData.map(col => ({
          id: col.id,
          label: labels[col.id] || col.label
        }));

        // If no columns have data, show all (for new cuts)
        setActiveSizeColumns(labeledColumns.length > 0 ? labeledColumns : DEFAULT_SIZE_COLUMNS);
        setLoading(false);
      });
  }, [cutId]);

  const rows = allData[activeStage] || [];

  const addRow = () => {
    const newRows = [...rows, { color: "", size_xs: 0, size_s: 0, size_m: 0, size_l: 0, size_xl: 0, size_xxl: 0 }];
    setAllData({ ...allData, [activeStage]: newRows });
  };

  const copyFromPrevious = () => {
    const idx = SIZE_STAGES.indexOf(activeStage);
    if (idx > 0) {
      const prevStage = SIZE_STAGES[idx - 1];
      const prevRows = allData[prevStage] || [];
      const copied = prevRows.map(r => ({ ...r, id: undefined }));
      setAllData({ 
        ...allData, 
        [activeStage]: copied.length > 0 ? copied : [{ color: "", size_xs: 0, size_s: 0, size_m: 0, size_l: 0, size_xl: 0, size_xxl: 0 }] 
      });
    }
  };

  // deno-lint-ignore no-explicit-any
  const updateRow = (index: number, field: string, value: any) => {
    const newRows = [...rows];
    newRows[index][field] = value;
    setAllData({ ...allData, [activeStage]: newRows });
  };

  const save = async () => {
    await fetch("/api/size-breakdown", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cutId, allData })
    });
    onSaved();
  };

  // deno-lint-ignore no-explicit-any
  const getTotal = (stageRows: any[]) => stageRows.reduce((sum, r) =>
    sum + activeSizeColumns.reduce((s, col) => s + (r[`size_${col.id}`] || 0), 0), 0);

  // deno-lint-ignore no-explicit-any
  const getRowTotal = (row: any) => activeSizeColumns.reduce((sum, col) => sum + (row[`size_${col.id}`] || 0), 0);

  if (loading) {
    return (
      <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center">
        <div class="bg-white p-4 rounded">Loading...</div>
      </div>
    );
  }

  return (
    <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div class="bg-white rounded-lg p-6 w-auto max-w-3xl">
        <h3 class="text-lg font-bold mb-4">Size Matrix - Quantities by Stage</h3>

        {/* Stage tabs */}
        <div class="flex gap-1 mb-4 border-b">
          {SIZE_STAGES.map(s => (
            <button key={s} type="button"
              onClick={() => setActiveStage(s)}
              class={`px-3 py-2 text-sm font-medium ${activeStage === s ? 'border-b-2 border-blue-500 text-blue-600' : 'text-gray-500'}`}>
              {SIZE_STAGE_LABELS[s]} ({getTotal(allData[s] || [])})
            </button>
          ))}
        </div>

        <table class="w-full text-sm mb-4">
          <thead><tr class="bg-gray-100">
            <th class="p-2">Variant</th>
            {activeSizeColumns.map(col => <th key={col.id} class="p-2 w-14">{sizeLabels[col.id] || col.label}</th>)}
            <th class="p-2 w-14">Total</th>
          </tr></thead>
          <tbody>
            {rows.map((row, i) => {
              return (
                <tr key={i}>
                  <td><input value={row.color} onChange={e => updateRow(i, "color", (e.target as HTMLInputElement).value)} class="border p-1 w-24" /></td>
                  {activeSizeColumns.map(col => (
                    <td key={col.id}><input type="number" value={row[`size_${col.id}`] || 0} onChange={e => updateRow(i, `size_${col.id}`, parseInt((e.target as HTMLInputElement).value) || 0)} class="border p-1 w-12 text-center" /></td>
                  ))}
                  <td class="text-center font-bold">{getRowTotal(row)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div class="flex justify-between">
          <div class="flex gap-2">
            <button type="button" onClick={addRow} class="text-blue-500">+ Add Color</button>
            {activeStage !== "order" && (
              <button type="button" onClick={copyFromPrevious} class="text-green-500">Copy from Previous Stage</button>
            )}
          </div>
          <div class="flex gap-2">
            <button type="button" onClick={onClose} class="px-4 py-2 border rounded">Cancel</button>
            <button type="button" onClick={save} class="px-4 py-2 bg-blue-500 text-white rounded">Save</button>
          </div>
        </div>
      </div>
    </div>
  );
}

