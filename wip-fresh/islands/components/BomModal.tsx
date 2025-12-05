import { useState, useEffect } from "preact/hooks";
import { Cut } from "../../utils/supabase.ts";
import { BomItem, DEFAULT_MATERIALS } from "../utils/constants.ts";

interface BomModalProps {
  cutData: Cut;
  onClose: () => void;
  onSaved: () => void;
}

export default function BomModal({ cutData, onClose, onSaved }: BomModalProps) {
  const [items, setItems] = useState<BomItem[]>([]);
  const [isComplete, setIsComplete] = useState(cutData.bom_complete || false);
  const [previousMaterials, setPreviousMaterials] = useState<BomItem[]>(DEFAULT_MATERIALS);
  const [previousSuppliers, setPreviousSuppliers] = useState<string[]>([]);
  const [activeAutocomplete, setActiveAutocomplete] = useState<string | null>(null);
  const [activeSupplierAutocomplete, setActiveSupplierAutocomplete] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [supplierSearchTerm, setSupplierSearchTerm] = useState("");

  useEffect(() => {
    try {
      const parsed = JSON.parse(cutData.bom_data || '[]');
      setItems(parsed.length > 0 ? parsed : [{ id: crypto.randomUUID(), material: '', supplier: '', unit: 'pcs', qty: 0, cost: 0 }]);
    } catch {
      setItems([{ id: crypto.randomUUID(), material: '', supplier: '', unit: 'pcs', qty: 0, cost: 0 }]);
    }
    // Fetch all previous BOM items and merge with defaults
    fetch('/api/cuts').then(r => r.json()).then((cuts: Cut[]) => {
      const allItems: BomItem[] = [...DEFAULT_MATERIALS];
      const seenMaterials = new Set<string>(DEFAULT_MATERIALS.map(m => m.material.toLowerCase()));
      const seenSuppliers = new Set<string>();

      // Add default suppliers from DEFAULT_MATERIALS
      DEFAULT_MATERIALS.forEach(m => {
        if (m.supplier && m.supplier.trim()) {
          seenSuppliers.add(m.supplier.toLowerCase().trim());
        }
      });

      cuts.forEach(c => {
        try {
          const bomItems = JSON.parse(c.bom_data || '[]');
          bomItems.forEach((item: BomItem) => {
            const materialKey = item.material.toLowerCase().trim();
            if (materialKey && !seenMaterials.has(materialKey)) {
              seenMaterials.add(materialKey);
              allItems.push(item);
            }
            // Collect unique suppliers
            if (item.supplier && item.supplier.trim()) {
              const supplierKey = item.supplier.toLowerCase().trim();
              seenSuppliers.add(supplierKey);
            }
          });
        } catch { /* ignore */ }
      });
      setPreviousMaterials(allItems);
      // Convert to array with original casing (get first occurrence)
      const suppliersList: string[] = [];
      const addedSuppliers = new Set<string>();
      [...DEFAULT_MATERIALS, ...allItems].forEach(item => {
        if (item.supplier && item.supplier.trim()) {
          const key = item.supplier.toLowerCase().trim();
          if (!addedSuppliers.has(key)) {
            addedSuppliers.add(key);
            suppliersList.push(item.supplier);
          }
        }
      });
      setPreviousSuppliers(suppliersList);
    });
  }, [cutData]);

  const addItem = () => {
    setItems([...items, { id: crypto.randomUUID(), material: '', supplier: '', unit: 'pcs', qty: 0, cost: 0 }]);
  };

  const removeItem = (id: string) => {
    if (items.length > 1) setItems(items.filter(i => i.id !== id));
  };

  const updateItem = (id: string, field: keyof BomItem, value: string | number) => {
    setItems(items.map(i => i.id === id ? { ...i, [field]: value } : i));
  };

  const selectPreviousMaterial = (itemId: string, prev: BomItem) => {
    setItems(items.map(i => i.id === itemId ? { ...i, material: prev.material, supplier: prev.supplier, unit: prev.unit, cost: prev.cost } : i));
    setActiveAutocomplete(null);
    setSearchTerm("");
  };

  const selectSupplier = (itemId: string, supplier: string) => {
    setItems(items.map(i => i.id === itemId ? { ...i, supplier } : i));
    setActiveSupplierAutocomplete(null);
    setSupplierSearchTerm("");
  };

  // Filter materials - show all when empty, or filter by first letter
  const filteredMaterials = searchTerm.trim() === ''
    ? previousMaterials
    : previousMaterials.filter(m => m.material.toLowerCase().startsWith(searchTerm.toLowerCase()) ||
        m.material.toLowerCase().includes(searchTerm.toLowerCase()));

  // Filter suppliers - show all when empty, or filter by first letter
  const filteredSuppliers = supplierSearchTerm.trim() === ''
    ? previousSuppliers
    : previousSuppliers.filter(s => s.toLowerCase().startsWith(supplierSearchTerm.toLowerCase()) ||
        s.toLowerCase().includes(supplierSearchTerm.toLowerCase()));

  const totalCost = items.reduce((sum, i) => sum + (i.qty * i.cost), 0);

  const handleSave = async () => {
    await fetch(`/api/cuts/${cutData.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bom_data: JSON.stringify(items), bom_complete: isComplete })
    });
    onSaved();
  };

  return (
    <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={onClose}>
      <div class="bg-white rounded-lg shadow-xl p-5 w-[650px] max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div class="flex justify-between items-center mb-4">
          <h2 class="text-lg font-bold">Bill of Materials</h2>
          <span class="text-sm text-gray-500">Cut #{cutData.cut_number || cutData.id.slice(0, 8)}</span>
        </div>

        <div class="border rounded overflow-hidden mb-4">
          <table class="w-full text-xs">
            <thead class="bg-gray-100">
              <tr>
                <th class="p-2 text-left">Material</th>
                <th class="p-2 text-left w-28">Supplier</th>
                <th class="p-2 text-center w-16">Unit</th>
                <th class="p-2 text-center w-16">Qty</th>
                <th class="p-2 text-right w-20">$/Unit</th>
                <th class="p-2 text-right w-20">Total</th>
                <th class="p-2 w-8"></th>
              </tr>
            </thead>
            <tbody>
              {items.map(item => (
                <tr key={item.id} class="border-t">
                  <td class="p-1 relative">
                    <input type="text" value={item.material}
                      onFocus={() => { setActiveAutocomplete(item.id); setSearchTerm(''); }}
                      onBlur={() => setTimeout(() => setActiveAutocomplete(null), 150)}
                      onChange={e => { updateItem(item.id, 'material', (e.target as HTMLInputElement).value); setSearchTerm((e.target as HTMLInputElement).value); }}
                      class="w-full border rounded px-2 py-1 text-xs" placeholder="e.g. Fabric, Thread" />
                    {activeAutocomplete === item.id && filteredMaterials.length > 0 && (
                      <div class="absolute z-50 left-0 right-0 mt-1 bg-white border rounded shadow-lg max-h-32 overflow-y-auto">
                        {filteredMaterials.slice(0, 8).map(prev => (
                          <div key={prev.id}
                            onMouseDown={() => selectPreviousMaterial(item.id, prev)}
                            class="px-2 py-1 text-xs hover:bg-blue-50 cursor-pointer border-b last:border-b-0 flex justify-between">
                            <span class="font-medium">{prev.material}</span>
                            <span class="text-gray-400">{prev.supplier} • ${prev.cost.toFixed(2)}/{prev.unit}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                  <td class="p-1 relative">
                    <input type="text" value={item.supplier}
                      onFocus={() => { setActiveSupplierAutocomplete(item.id); setSupplierSearchTerm(''); }}
                      onBlur={() => setTimeout(() => setActiveSupplierAutocomplete(null), 150)}
                      onChange={e => { updateItem(item.id, 'supplier', (e.target as HTMLInputElement).value); setSupplierSearchTerm((e.target as HTMLInputElement).value); }}
                      class="w-full border rounded px-2 py-1 text-xs" placeholder="Supplier" />
                    {activeSupplierAutocomplete === item.id && filteredSuppliers.length > 0 && (
                      <div class="absolute z-50 left-0 right-0 mt-1 bg-white border rounded shadow-lg max-h-32 overflow-y-auto">
                        {filteredSuppliers.slice(0, 8).map((supplier, idx) => (
                          <div key={idx}
                            onMouseDown={() => selectSupplier(item.id, supplier)}
                            class="px-2 py-1 text-xs hover:bg-blue-50 cursor-pointer border-b last:border-b-0">
                            {supplier}
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                  <td class="p-1">
                    <select value={item.unit} onChange={e => updateItem(item.id, 'unit', (e.target as HTMLSelectElement).value)}
                      class="w-full border rounded px-1 py-1 text-xs">
                      <option value="pcs">pcs</option>
                      <option value="yds">yds</option>
                      <option value="m">m</option>
                      <option value="kg">kg</option>
                      <option value="lbs">lbs</option>
                      <option value="rolls">rolls</option>
                    </select>
                  </td>
                  <td class="p-1">
                    <input type="number" value={item.qty} onChange={e => updateItem(item.id, 'qty', parseFloat((e.target as HTMLInputElement).value) || 0)}
                      class="w-full border rounded px-2 py-1 text-xs text-center" />
                  </td>
                  <td class="p-1">
                    <input type="number" step="0.01" value={item.cost.toFixed(2)}
                      onChange={e => updateItem(item.id, 'cost', parseFloat((e.target as HTMLInputElement).value) || 0)}
                      class="w-full border rounded px-2 py-1 text-xs text-right" />
                  </td>
                  <td class="p-1 text-right font-medium">${(item.qty * item.cost).toFixed(2)}</td>
                  <td class="p-1 text-center">
                    {items.length > 1 && (
                      <button type="button" onClick={() => removeItem(item.id)} class="text-red-500 hover:text-red-700">
                        <i class="fa-solid fa-times"></i>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <button type="button" onClick={addItem} class="text-sm text-blue-600 hover:underline mb-4">+ Add Material</button>

        <div class="flex justify-between items-center border-t pt-3">
          <div class="flex items-center gap-4">
            <label class="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={isComplete} onChange={e => setIsComplete((e.target as HTMLInputElement).checked)} />
              Mark as Complete
            </label>
            <span class="text-sm">Total: <b class="text-green-600">${totalCost.toFixed(2)}</b></span>
          </div>
          <div class="flex gap-2">
            <button type="button" onClick={onClose} class="px-4 py-2 border rounded text-sm">Cancel</button>
            <button type="button" onClick={handleSave} class="px-4 py-2 bg-blue-500 text-white rounded text-sm">Save</button>
          </div>
        </div>
      </div>
    </div>
  );
}

