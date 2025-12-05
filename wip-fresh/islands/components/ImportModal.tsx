import { useState, useRef } from "preact/hooks";

interface PreviewRow {
  "Cut #": string;
  "Style": string;
  "Variants": number;
  "Total Qty": number;
  "Price": number;
  "Overage %": number;
}

interface ImportModalProps {
  onClose: () => void;
  onImported: () => void;
}

export default function ImportModal({ onClose, onImported }: ImportModalProps) {
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewRow[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Additional fields to fill in
  const [brand, setBrand] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [dyeType, setDyeType] = useState<"garment" | "piece">("piece");

  const handleFileSelect = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;

    // Check file type
    const validTypes = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
      'application/vnd.ms-excel', // .xls
      'text/csv'
    ];

    if (!validTypes.includes(file.type) && !file.name.match(/\.(xlsx|xls|csv)$/i)) {
      setError("Please upload an Excel file (.xlsx, .xls) or CSV file");
      return;
    }

    setError(null);

    // Read and parse the file
    const formData = new FormData();
    formData.append("file", file);
    formData.append("preview", "true");

    try {
      const res = await fetch("/api/import", { method: "POST", body: formData });
      const result = await res.json();

      if (result.error) {
        setError(result.error);
      } else {
        // Add Overage % field to each row with default value 0
        const rowsWithOverage = (result.rows || []).map((row: PreviewRow) => ({
          ...row,
          "Overage %": 0
        }));
        setPreview(rowsWithOverage);
      }
    } catch (err) {
      setError("Failed to read file: " + (err as Error).message);
    }
  };

  const updateOverage = (index: number, value: number) => {
    if (!preview) return;
    const updated = [...preview];
    updated[index] = { ...updated[index], "Overage %": value };
    setPreview(updated);
  };

  const handleImport = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file) return;

    setImporting(true);
    setError(null);

    // Build overage map: cut number -> overage percent
    const overageMap: Record<string, number> = {};
    preview?.forEach(row => {
      overageMap[row["Cut #"]] = row["Overage %"] || 0;
    });

    const formData = new FormData();
    formData.append("file", file);
    formData.append("preview", "false");
    formData.append("brand", brand);
    formData.append("dueDate", dueDate);
    formData.append("dyeType", dyeType);
    formData.append("overageMap", JSON.stringify(overageMap));

    try {
      const res = await fetch("/api/import", { method: "POST", body: formData });
      const result = await res.json();

      if (result.error) {
        setError(result.error);
      } else {
        onImported();
      }
    } catch (err) {
      setError("Import failed: " + (err as Error).message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div class="fixed inset-0 bg-black bg-opacity-50 flex items-start justify-center z-50 overflow-y-auto py-8">
      <div class="bg-white rounded-lg shadow-xl w-full max-w-2xl mx-4 my-auto">
        <div class="flex justify-between items-center p-4 border-b">
          <h2 class="text-lg font-semibold">Import from Excel</h2>
          <button type="button" onClick={onClose} class="text-gray-500 hover:text-gray-700">
            <i class="fa-solid fa-times"></i>
          </button>
        </div>

        <div class="p-4">
          <div class="mb-4">
            <label class="block text-sm font-medium text-gray-700 mb-2">
              Select Excel File (.xlsx, .xls, .csv)
            </label>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileSelect}
              class="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
            />
          </div>

          {error && (
            <div class="mb-4 p-3 bg-red-50 text-red-700 rounded text-sm">
              <i class="fa-solid fa-exclamation-circle mr-2"></i>{error}
            </div>
          )}

          {preview && preview.length > 0 && (
            <>
              {/* Additional fields */}
              <div class="mb-4 p-3 bg-blue-50 rounded border border-blue-200">
                <h3 class="text-sm font-medium text-blue-800 mb-3">
                  <i class="fa-solid fa-edit mr-2"></i>Fill in additional details for all cuts:
                </h3>
                <div class="grid grid-cols-3 gap-3">
                  <div>
                    <label class="block text-xs font-medium text-gray-700 mb-1">Brand Name</label>
                    <input
                      type="text"
                      value={brand}
                      onInput={(e) => setBrand((e.target as HTMLInputElement).value)}
                      placeholder="Brand..."
                      class="w-full px-2 py-1.5 text-sm border rounded focus:outline-none focus:ring-1 focus:ring-blue-400"
                    />
                  </div>
                  <div>
                    <label class="block text-xs font-medium text-gray-700 mb-1">Due Date</label>
                    <input
                      type="date"
                      value={dueDate}
                      onInput={(e) => setDueDate((e.target as HTMLInputElement).value)}
                      class="w-full px-2 py-1.5 text-sm border rounded focus:outline-none focus:ring-1 focus:ring-blue-400"
                    />
                  </div>
                  <div>
                    <label class="block text-xs font-medium text-gray-700 mb-1">Dye Type</label>
                    <select
                      value={dyeType}
                      onChange={(e) => setDyeType((e.target as HTMLSelectElement).value as "garment" | "piece")}
                      class="w-full px-2 py-1.5 text-sm border rounded focus:outline-none focus:ring-1 focus:ring-blue-400"
                    >
                      <option value="piece">Piece Dye</option>
                      <option value="garment">Garment Dye (PFD)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Preview table with editable Overage % */}
              <div class="mb-4">
                <h3 class="text-sm font-medium text-gray-700 mb-2">
                  Preview ({preview.length} cuts) - Set Overage % per cut
                </h3>
                <div class="border rounded overflow-auto max-h-48">
                  <table class="w-full text-xs">
                    <thead class="bg-gray-100 sticky top-0">
                      <tr>
                        <th class="p-2 text-left font-medium whitespace-nowrap">Cut #</th>
                        <th class="p-2 text-left font-medium whitespace-nowrap">Style</th>
                        <th class="p-2 text-left font-medium whitespace-nowrap">Variants</th>
                        <th class="p-2 text-left font-medium whitespace-nowrap">Total Qty</th>
                        <th class="p-2 text-left font-medium whitespace-nowrap">Price</th>
                        <th class="p-2 text-left font-medium whitespace-nowrap bg-yellow-50">Overage %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.map((row, i) => (
                        <tr key={i} class="border-t hover:bg-gray-50">
                          <td class="p-2 whitespace-nowrap font-medium">{row["Cut #"]}</td>
                          <td class="p-2 whitespace-nowrap">{row["Style"]}</td>
                          <td class="p-2 whitespace-nowrap">{row["Variants"]}</td>
                          <td class="p-2 whitespace-nowrap">{row["Total Qty"]}</td>
                          <td class="p-2 whitespace-nowrap">${row["Price"]?.toFixed(2) || "0.00"}</td>
                          <td class="p-1 whitespace-nowrap bg-yellow-50">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="1"
                              value={row["Overage %"]}
                              onInput={(e) => updateOverage(i, parseInt((e.target as HTMLInputElement).value) || 0)}
                              class="w-16 px-2 py-1 text-xs border rounded focus:outline-none focus:ring-1 focus:ring-blue-400"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        <div class="flex justify-end gap-2 p-4 border-t bg-gray-50">
          <button type="button" onClick={onClose} class="px-4 py-2 text-sm text-gray-600 hover:text-gray-800">
            Cancel
          </button>
          <button
            type="button"
            onClick={handleImport}
            disabled={importing || !preview || preview.length === 0}
            class="px-4 py-2 text-sm bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50"
          >
            {importing ? "Importing..." : `Import ${preview?.length || 0} Cuts`}
          </button>
        </div>
      </div>
    </div>
  );
}

