import { useState, useEffect } from "preact/hooks";
import { Cut } from "../../utils/supabase.ts";
import { BomItem, DEFAULT_MATERIALS } from "../utils/constants.ts";

// Color variant interface with dynamic sizes (supports up to 13 sizes)
interface ColorVariant {
  color: string;
  styleNumber?: string;
  sizes: Record<string, number>; // Dynamic size map e.g. { xs: 1, s: 2, "1": 3, "2": 4 }
  fob?: number;
}

// Dynamic size column type
interface SizeColumn { id: string; label: string; }
interface DynamicVariant { color: string; styleNumber: string; sizes: Record<string, number>; fob: number; }

interface AddCutModalProps {
  onClose: () => void;
  onSubmit: (data: Partial<Cut>, variants: ColorVariant[], isEdit?: boolean) => void;
  editData?: Cut | null; // If provided, modal is in edit mode
}

export default function AddCutModal({ onClose, onSubmit, editData }: AddCutModalProps) {
  const isEditMode = !!editData;
  const [brand, setBrand] = useState(editData?.brand || "");
  const [style, setStyle] = useState(editData?.style || "");
  const [styleNumber, setStyleNumber] = useState(editData?.style_number || "");
  const [dueDate, setDueDate] = useState(editData?.due_date || "");
  const [notes, setNotes] = useState(editData?.notes || "");

  // Dynamic size columns
  const [sizeColumns, setSizeColumns] = useState<SizeColumn[]>([
    { id: "xs", label: "XS" },
    { id: "s", label: "S" },
    { id: "m", label: "M" },
    { id: "l", label: "L" },
    { id: "xl", label: "XL" },
    { id: "xxl", label: "XXL" }
  ]);

  // Color variants with dynamic sizes
  const [dynamicVariants, setDynamicVariants] = useState<DynamicVariant[]>([
    { color: "", styleNumber: "", sizes: { xs: 0, s: 0, m: 0, l: 0, xl: 0, xxl: 0 }, fob: 0 }
  ]);

  // Variants with dynamic sizes
  const variants: ColorVariant[] = dynamicVariants.map(dv => ({
    color: dv.color,
    styleNumber: dv.styleNumber || '',
    sizes: dv.sizes,
    fob: dv.fob || 0
  }));

  // BOM items with size specs - initialize from editData if available
  interface BomItemData {
    id: string;
    material: string;
    use?: string; // fabric use e.g. "self", "contrast 1", "RIB", "LINING"
    width?: string; // fabric width e.g. "60\"", "45\""
    supplier: string;
    unit: string;
    qty: number;
    cost: number;
    category: 'fabric' | 'trim';
    sizeSpecs?: Record<string, string>; // e.g., { xs: "25\"", s: "26\"", m: "27\"" } - for trims
    variantFabrics?: Record<string, { material: string; cost: number }>; // per-variant fabric/cost - for fabrics
    expanded?: boolean; // show size specs row (trims) or variant fabrics (fabrics)
  }
  const FABRIC_USE_OPTIONS = ['self', 'contrast 1', 'contrast 2', 'RIB', 'LINING'];
  const getInitialBomItems = (): BomItemData[] => {
    if (editData?.bom_data) {
      try {
        const parsed = JSON.parse(editData.bom_data);
        if (parsed.length > 0) return parsed.map((item: BomItemData) => ({
          ...item,
          id: crypto.randomUUID(),
          expanded: false,
          use: item.use || '',
          width: item.width || '',
          category: item.category || 'fabric' // default to fabric for legacy data
        }));
      } catch { /* ignore */ }
    }
    return [{ id: crypto.randomUUID(), material: '', use: '', width: '', supplier: '', unit: 'yds', qty: 0, cost: 0, category: 'fabric', sizeSpecs: {}, expanded: false }];
  };
  const [bomItems, setBomItems] = useState<BomItemData[]>(getInitialBomItems);
  const [previousMaterials, setPreviousMaterials] = useState<BomItem[]>(DEFAULT_MATERIALS);
  const [previousSuppliers, setPreviousSuppliers] = useState<string[]>([]);
  const [activeBomAutocomplete, setActiveBomAutocomplete] = useState<string | null>(null);
  const [activeBomSupplierAutocomplete, setActiveBomSupplierAutocomplete] = useState<string | null>(null);
  const [bomSearchTerm, setBomSearchTerm] = useState("");
  const [bomSupplierSearchTerm, setBomSupplierSearchTerm] = useState("");
  const [showAllMaterials, setShowAllMaterials] = useState(true); // Show all on focus, filter on type

  // Fetch previous BOM materials on mount and merge with defaults
  useEffect(() => {
    fetch('/api/cuts').then(r => r.json()).then((cuts: Cut[]) => {
      const allItems: BomItem[] = [...DEFAULT_MATERIALS];
      const seenMaterials = new Set<string>(DEFAULT_MATERIALS.map(m => m.material.toLowerCase()));
      const seenSuppliers = new Set<string>();

      // Add default suppliers
      DEFAULT_MATERIALS.forEach(m => {
        if (m.supplier && m.supplier.trim()) {
          seenSuppliers.add(m.supplier.toLowerCase().trim());
        }
      });

      cuts.forEach(c => {
        try {
          const bomData = JSON.parse(c.bom_data || '[]');
          bomData.forEach((item: BomItem) => {
            const materialKey = item.material.toLowerCase().trim();
            if (materialKey && !seenMaterials.has(materialKey)) {
              seenMaterials.add(materialKey);
              allItems.push(item);
            }
            if (item.supplier && item.supplier.trim()) {
              seenSuppliers.add(item.supplier.toLowerCase().trim());
            }
          });
        } catch { /* ignore */ }
      });
      setPreviousMaterials(allItems);
      // Build suppliers list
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
  }, []);

  // All 13 size column IDs that map to database columns
  const ALL_SIZE_IDS = ["xs", "s", "m", "l", "xl", "xxl", "1", "2", "3", "4", "5", "6", "7"];

  // Load size breakdown and size labels when editing
  useEffect(() => {
    if (editData?.id) {
      // First, load the size labels from the cut record
      let labels: Record<string, string> = {};
      if (editData.size_labels) {
        try {
          labels = JSON.parse(editData.size_labels);
        } catch { /* ignore */ }
      }

      // Update size columns with custom labels if they exist
      // Only include columns that have labels defined in the size_labels JSON
      if (Object.keys(labels).length > 0) {
        const columns: SizeColumn[] = [];

        for (const id of ALL_SIZE_IDS) {
          if (labels[id]) {
            // Only add column if it has a label defined
            columns.push({ id, label: labels[id] });
          }
        }

        // If we have columns, use them; otherwise fall back to defaults
        if (columns.length > 0) {
          setSizeColumns(columns);
        }
      }

      // Then load the size breakdown
      fetch(`/api/size-breakdown?cut_id=${editData.id}`)
        .then(r => r.json())
        .then((breakdown: Record<string, unknown>[]) => {
          if (breakdown && breakdown.length > 0) {
            const variants: DynamicVariant[] = breakdown.map(row => {
              // Build sizes object from all 13 columns
              const sizes: Record<string, number> = {};
              ALL_SIZE_IDS.forEach(id => {
                sizes[id] = (row[`size_${id}`] as number) || 0;
              });
              return {
                color: (row.color as string) || '',
                styleNumber: (row.style_number as string) || '',
                sizes,
                fob: (row.fob as number) || 0
              };
            });
            setDynamicVariants(variants);
          }
        })
        .catch(() => { /* ignore */ });
    }
  }, [editData?.id]);

  // Get filtered materials based on the active item's current material value
  const getFilteredMaterials = (searchTerm: string) => {
    if (searchTerm.trim() === '') return previousMaterials;
    return previousMaterials
      .filter(m => m.material.toLowerCase().includes(searchTerm.toLowerCase()))
      .sort((a, b) => {
        const searchLower = searchTerm.toLowerCase();
        const aStarts = a.material.toLowerCase().startsWith(searchLower);
        const bStarts = b.material.toLowerCase().startsWith(searchLower);
        if (aStarts && !bStarts) return -1;
        if (!aStarts && bStarts) return 1;
        return 0;
      });
  };

  // Show all materials if showAllMaterials is true (just focused), otherwise filter based on search term
  const filteredBomMaterials = showAllMaterials
    ? previousMaterials
    : getFilteredMaterials(bomSearchTerm);

  const selectBomMaterial = (itemId: string, prev: BomItem) => {
    setBomItems(bomItems.map(i => i.id === itemId ? { ...i, material: prev.material, supplier: prev.supplier, unit: prev.unit, cost: prev.cost } : i));
    setActiveBomAutocomplete(null);
    setBomSearchTerm("");
    setShowAllMaterials(true);
  };

  // Process data with order - initialize from editData if available
  const getInitialProcesses = () => {
    const defaultProcesses = [
      { id: "cut", name: "Cut", cost: editData?.cut_cost || 0, days: editData?.cutting_days || 0, start: editData?.cutting_start || "", icon: "fa-scissors" },
      { id: "sew", name: "Sew", cost: editData?.sew_cost || 0, days: editData?.sewing_days || 0, start: editData?.sewing_start || "", icon: "fa-shirt" },
      { id: "wash", name: "Wash", cost: editData?.wash_cost || 0, days: editData?.washing_days || 0, start: editData?.washing_start || "", icon: "fa-droplet" },
      { id: "print", name: "Print", cost: editData?.print_cost || 0, days: editData?.printing_days || 0, start: editData?.printing_start || "", icon: "fa-print" },
      { id: "finish", name: "Finish", cost: editData?.finish_cost || 0, days: editData?.finishing_days || 0, start: editData?.finishing_start || "", icon: "fa-flag-checkered" }
    ];
    // Reorder based on process_order if available
    if (editData?.process_order) {
      try {
        const order = JSON.parse(editData.process_order);
        if (Array.isArray(order)) {
          return order.map((id: string) => defaultProcesses.find(p => p.id === id)).filter(Boolean) as typeof defaultProcesses;
        }
      } catch { /* ignore */ }
    }
    return defaultProcesses;
  };
  const [processes, setProcesses] = useState(getInitialProcesses);
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);

  const updateProcess = (index: number, field: string, value: number | string) => {
    const newProcesses = [...processes];
    (newProcesses[index] as Record<string, unknown>)[field] = value;

    // Auto-calculate subsequent start dates when start or days changes
    if (field === 'start' || field === 'days') {
      for (let i = index; i < newProcesses.length - 1; i++) {
        const currentStart = newProcesses[i].start;
        const currentDays = newProcesses[i].days;
        if (currentStart && currentDays > 0) {
          const startDate = new Date(currentStart);
          startDate.setDate(startDate.getDate() + currentDays);
          const nextStart = startDate.toISOString().split('T')[0];
          newProcesses[i + 1].start = nextStart;
        }
      }
    }

    setProcesses(newProcesses);
  };

  const handleDragStart = (index: number) => {
    setDraggedIdx(index);
  };

  const handleDragOver = (e: DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIdx === null || draggedIdx === index) return;
    const newProcesses = [...processes];
    const dragged = newProcesses[draggedIdx];
    newProcesses.splice(draggedIdx, 1);
    newProcesses.splice(index, 0, dragged);
    setProcesses(newProcesses);
    setDraggedIdx(index);
  };

  const handleDragEnd = () => {
    setDraggedIdx(null);
  };

  // Helper to get process by id
  const getProcess = (id: string) => processes.find(p => p.id === id);

  // Size column helpers
  const addSizeColumn = () => {
    // Find the next available size column ID (from the 13 available: xs, s, m, l, xl, xxl, 1-7)
    const usedIds = new Set(sizeColumns.map(c => c.id));
    const availableId = ALL_SIZE_IDS.find(id => !usedIds.has(id));

    if (!availableId) {
      alert("Maximum of 13 size columns reached");
      return;
    }

    setSizeColumns([...sizeColumns, { id: availableId, label: "" }]);
    setDynamicVariants(dynamicVariants.map(v => ({ ...v, sizes: { ...v.sizes, [availableId]: 0 } })));
  };

  const removeSizeColumn = (colId: string) => {
    if (sizeColumns.length > 1) {
      setSizeColumns(sizeColumns.filter(c => c.id !== colId));
      setDynamicVariants(dynamicVariants.map(v => {
        const newSizes = { ...v.sizes };
        delete newSizes[colId];
        return { ...v, sizes: newSizes };
      }));
    }
  };

  const updateSizeLabel = (colId: string, label: string) => {
    setSizeColumns(sizeColumns.map(c => c.id === colId ? { ...c, label } : c));
  };

  const addVariant = () => {
    const emptySizes: Record<string, number> = {};
    sizeColumns.forEach(c => emptySizes[c.id] = 0);
    setDynamicVariants([...dynamicVariants, { color: "", styleNumber: "", sizes: emptySizes, fob: 0 }]);
  };

  const removeVariant = (index: number) => {
    if (dynamicVariants.length > 1) {
      setDynamicVariants(dynamicVariants.filter((_, i) => i !== index));
    }
  };

  const updateVariantColor = (index: number, color: string) => {
    const newVariants = [...dynamicVariants];
    newVariants[index].color = color;
    setDynamicVariants(newVariants);
  };

  const updateVariantStyleNumber = (index: number, styleNumber: string) => {
    const newVariants = [...dynamicVariants];
    newVariants[index].styleNumber = styleNumber;
    setDynamicVariants(newVariants);
  };

  const updateVariantSize = (index: number, sizeId: string, value: number) => {
    const newVariants = [...dynamicVariants];
    newVariants[index].sizes[sizeId] = value;
    setDynamicVariants(newVariants);
  };

  const updateVariantFob = (index: number, fob: number) => {
    const newVariants = [...dynamicVariants];
    newVariants[index].fob = fob;
    setDynamicVariants(newVariants);
  };

  const getRowTotal = (v: DynamicVariant) => Object.values(v.sizes).reduce((sum, val) => sum + val, 0);
  const totalQty = dynamicVariants.reduce((sum, v) => sum + getRowTotal(v), 0);
  const colorsStr = dynamicVariants.map(v => v.color).filter(c => c).join(", ");

  // Calculate total revenue from per-variant FOB (qty * fob for each variant)
  const totalRevenue = dynamicVariants.reduce((sum, v) => sum + (getRowTotal(v) * (v.fob || 0)), 0);
  // Weighted average FOB price
  const avgFob = totalQty > 0 ? totalRevenue / totalQty : 0;

  // Build size_labels object for saving
  const sizeLabels: Record<string, string> = {};
  sizeColumns.forEach(c => sizeLabels[c.id] = c.label);

  // BOM helpers
  const addBomItem = (category: 'fabric' | 'trim') => {
    const defaultUnit = category === 'fabric' ? 'yds' : 'pcs';
    setBomItems([...bomItems, { id: crypto.randomUUID(), material: '', width: '', supplier: '', unit: defaultUnit, qty: 0, cost: 0, category, sizeSpecs: {}, expanded: false }]);
  };
  const removeBomItem = (id: string) => {
    if (bomItems.length > 1) setBomItems(bomItems.filter(i => i.id !== id));
  };
  const updateBomItem = (id: string, field: string, value: string | number | boolean) => {
    setBomItems(bomItems.map(i => i.id === id ? { ...i, [field]: value } : i));
  };
  const updateBomSizeSpec = (id: string, sizeId: string, value: string) => {
    setBomItems(bomItems.map(i => i.id === id ? { ...i, sizeSpecs: { ...(i.sizeSpecs || {}), [sizeId]: value } } : i));
  };
  const updateBomVariantFabric = (id: string, variantColor: string, field: 'material' | 'cost', value: string | number) => {
    setBomItems(bomItems.map(i => {
      if (i.id !== id) return i;
      const existing = i.variantFabrics?.[variantColor] || { material: i.material, cost: i.cost };
      return {
        ...i,
        variantFabrics: {
          ...(i.variantFabrics || {}),
          [variantColor]: { ...existing, [field]: value }
        }
      };
    }));
  };
  const toggleBomExpanded = (id: string) => {
    setBomItems(bomItems.map(i => i.id === id ? { ...i, expanded: !i.expanded } : i));
  };
  const selectBomSupplier = (itemId: string, supplier: string) => {
    setBomItems(bomItems.map(i => i.id === itemId ? { ...i, supplier } : i));
    setActiveBomSupplierAutocomplete(null);
    setBomSupplierSearchTerm("");
  };
  const filteredBomSuppliers = bomSupplierSearchTerm.trim() === ''
    ? previousSuppliers
    : previousSuppliers.filter(s => s.toLowerCase().startsWith(bomSupplierSearchTerm.toLowerCase()) ||
        s.toLowerCase().includes(bomSupplierSearchTerm.toLowerCase()));

  // Split BOM items into fabrics and trims
  const fabricItems = bomItems.filter(i => i.category === 'fabric');
  const trimItems = bomItems.filter(i => i.category === 'trim');
  const fabricTotal = fabricItems.reduce((sum, i) => sum + (i.qty * i.cost), 0);
  const trimTotal = trimItems.reduce((sum, i) => sum + (i.qty * i.cost), 0);
  const bomTotal = fabricTotal + trimTotal;

  // Overages percentage
  const [overagePercent, setOveragePercent] = useState(editData?.overage_percent || 0);

  // Cost calculations
  const processTotal = processes.reduce((sum, p) => sum + p.cost, 0);
  const overageFactor = 1 + (overagePercent / 100);
  const processCostWithOverages = processTotal * overageFactor;
  // BOM qty is per-unit, so bomTotal is already cost per unit (no division needed)
  const bomCostPerUnit = bomTotal;
  const bomCostWithOverages = bomCostPerUnit * overageFactor;
  const finalCostPerUnit = processCostWithOverages + bomCostWithOverages;
  const totalCost = finalCostPerUnit * totalQty;

  const handleSubmit = () => {
    const cut = getProcess("cut");
    const sew = getProcess("sew");
    const wash = getProcess("wash");
    const print = getProcess("print");
    const finish = getProcess("finish");

    // Save process order as JSON string
    const processOrder = JSON.stringify(processes.map(p => p.id));

    const data: Partial<Cut> = {
      brand, style, style_number: styleNumber, colors: colorsStr, due_date: dueDate, price: avgFob, notes,
      quantity: totalQty,
      cut_cost: cut?.cost || 0, cutting_days: cut?.days || 0, cutting_start: cut?.start || null,
      sew_cost: sew?.cost || 0, sewing_days: sew?.days || 0, sewing_start: sew?.start || null,
      wash_cost: wash?.cost || 0, washing_days: wash?.days || 0, washing_start: wash?.start || null,
      print_cost: print?.cost || 0, printing_days: print?.days || 0, printing_start: print?.start || null,
      finish_cost: finish?.cost || 0, finishing_days: finish?.days || 0, finishing_start: finish?.start || null,
      process_order: processOrder,
      size_labels: JSON.stringify(sizeLabels),
      bom_data: JSON.stringify(bomItems.filter(i => i.material.trim() !== '')),
      overage_percent: overagePercent
    };

    // If editing, include the id
    if (editData?.id) {
      data.id = editData.id;
    }

    onSubmit(data, variants, isEditMode);
  };

  return (
    <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={onClose}>
      <div class="bg-white rounded-lg shadow-xl p-5 w-[900px] max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <h2 class="text-lg font-bold mb-4 text-center">{isEditMode ? `Edit Cut: ${editData?.cut_number}` : "Add New Cut"}</h2>

        {/* Basic Info */}
        <div class="grid grid-cols-4 gap-2 mb-4">
          <div>
            <label class="block text-xs text-gray-600 mb-1">Brand *</label>
            <input type="text" value={brand} onChange={e => setBrand((e.target as HTMLInputElement).value)}
              class="w-full border rounded px-2 py-1 text-sm" placeholder="Nike" />
          </div>
          <div>
            <label class="block text-xs text-gray-600 mb-1">Style</label>
            <input type="text" value={style} onChange={e => setStyle((e.target as HTMLInputElement).value)}
              class="w-full border rounded px-2 py-1 text-sm" />
          </div>
          <div>
            <label class="block text-xs text-gray-600 mb-1">Style #</label>
            <input type="text" value={styleNumber} onChange={e => setStyleNumber((e.target as HTMLInputElement).value)}
              class="w-full border rounded px-2 py-1 text-sm" />
          </div>
          <div>
            <label class="block text-xs text-gray-600 mb-1">Due Date</label>
            <input type="date" value={dueDate} onChange={e => setDueDate((e.target as HTMLInputElement).value)}
              class="w-full border rounded px-2 py-1 text-sm" />
          </div>
        </div>

        {/* Size Matrix by Color */}
        <div class="mb-4">
          <div class="flex justify-between items-center mb-2">
            <label class="text-xs text-gray-600 font-semibold">Size Matrix by Color (Total: {totalQty})</label>
            <div class="flex gap-2">
              <button type="button" onClick={addSizeColumn} class="text-xs text-green-600 hover:underline">+ Add Size</button>
              <button type="button" onClick={addVariant} class="text-xs text-blue-600 hover:underline">+ Add Color</button>
            </div>
          </div>
          <div class="border rounded overflow-x-auto">
            <table class="w-full text-xs">
              <thead class="bg-gray-100">
                <tr>
                  <th class="p-1 text-left w-24">Color</th>
                  <th class="p-1 text-left w-20">Style #</th>
                  {sizeColumns.map(col => (
                    <th key={col.id} class="p-1 text-center w-14">
                      <div class="flex items-center gap-0.5">
                        <input type="text" value={col.label} onChange={e => updateSizeLabel(col.id, (e.target as HTMLInputElement).value)}
                          class="w-full border rounded px-1 py-0.5 text-xs text-center font-semibold bg-white" placeholder="Size" />
                        {sizeColumns.length > 1 && (
                          <button type="button" onClick={() => removeSizeColumn(col.id)} class="text-red-400 hover:text-red-600 text-[10px]">
                            <i class="fa-solid fa-times"></i>
                          </button>
                        )}
                      </div>
                    </th>
                  ))}
                  <th class="p-1 text-center w-14">Total</th>
                  <th class="p-1 text-center w-16 bg-green-50">FOB</th>
                  <th class="p-1 w-8"></th>
                </tr>
              </thead>
              <tbody>
                {dynamicVariants.map((v, i) => (
                  <tr key={i} class="border-t">
                    <td class="p-1">
                      <input type="text" value={v.color} onChange={e => updateVariantColor(i, (e.target as HTMLInputElement).value)}
                        class="w-full border rounded px-1 py-0.5 text-xs" placeholder="Color" />
                    </td>
                    <td class="p-1">
                      <input type="text" value={v.styleNumber || ''} onChange={e => updateVariantStyleNumber(i, (e.target as HTMLInputElement).value)}
                        class="w-full border rounded px-1 py-0.5 text-xs" placeholder="Style #" />
                    </td>
                    {sizeColumns.map(col => (
                      <td key={col.id} class="p-1">
                        <input type="number" value={v.sizes[col.id] || 0}
                          onChange={e => updateVariantSize(i, col.id, parseInt((e.target as HTMLInputElement).value) || 0)}
                          class="w-full border rounded px-1 py-0.5 text-xs text-center" />
                      </td>
                    ))}
                    <td class="p-1 text-center font-medium">{getRowTotal(v)}</td>
                    <td class="p-1 bg-green-50">
                      <div class="flex items-center">
                        <span class="text-gray-400 text-xs">$</span>
                        <input type="number" step="0.01" value={v.fob || 0}
                          onChange={e => updateVariantFob(i, parseFloat((e.target as HTMLInputElement).value) || 0)}
                          class="w-full border rounded px-1 py-0.5 text-xs text-right" />
                      </div>
                    </td>
                    <td class="p-1 text-center">
                      {dynamicVariants.length > 1 && (
                        <button type="button" onClick={() => removeVariant(i)} class="text-red-500 hover:text-red-700">
                          <i class="fa-solid fa-times"></i>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bill of Materials */}
        <div class="mb-4">
          <div class="flex justify-between items-center mb-2">
            <label class="text-xs text-gray-600 font-semibold">Bill of Materials (Total: ${bomTotal.toFixed(2)})</label>
          </div>

          {/* Fabrics Section */}
          <div class="border rounded overflow-hidden mb-3">
            <div class="flex justify-between items-center bg-blue-100 px-2 py-1">
              <span class="text-xs font-semibold text-blue-800">
                <i class="fa-solid fa-scroll mr-1"></i>Fabrics (${fabricTotal.toFixed(2)})
              </span>
              <button type="button" onClick={() => addBomItem('fabric')} class="text-xs text-blue-600 hover:underline">+ Add Fabric</button>
            </div>
            <table class="w-full text-xs">
              <thead class="bg-gray-100">
                <tr>
                  <th class="p-1 text-left">Material</th>
                  <th class="p-1 text-center w-20">USE</th>
                  <th class="p-1 text-center w-14">Width</th>
                  <th class="p-1 text-left w-24">Supplier</th>
                  <th class="p-1 text-center w-14">YLD</th>
                  <th class="p-1 text-right w-16">$/Yd</th>
                  <th class="p-1 text-right w-16">Total</th>
                  <th class="p-1 w-6"></th>
                </tr>
              </thead>
              <tbody>
                {fabricItems.length === 0 ? (
                  <tr><td colSpan={8} class="p-2 text-center text-gray-400 text-xs">No fabrics added</td></tr>
                ) : fabricItems.map(item => (
                  <>
                    <tr key={item.id} class="border-t">
                      <td class="p-1 relative">
                        <div class="flex items-center gap-1">
                          <button type="button" onClick={() => toggleBomExpanded(item.id)}
                            class="text-gray-400 hover:text-blue-500" title="Size specs">
                            <i class={`fa-solid ${item.expanded ? 'fa-chevron-down' : 'fa-chevron-right'} text-[9px]`}></i>
                          </button>
                          <input type="text" value={item.material}
                            onFocus={(e) => { (e.target as HTMLInputElement).select(); setActiveBomAutocomplete(item.id); setBomSearchTerm(''); setShowAllMaterials(true); }}
                            onBlur={() => setTimeout(() => { setActiveBomAutocomplete(null); setShowAllMaterials(true); }, 150)}
                            onInput={e => { const val = (e.target as HTMLInputElement).value; updateBomItem(item.id, 'material', val); setBomSearchTerm(val); setShowAllMaterials(false); }}
                            class="w-full border rounded px-1 py-0.5 text-xs" placeholder="e.g. Cotton Jersey, Fleece" />
                        </div>
                        {activeBomAutocomplete === item.id && filteredBomMaterials.length > 0 && (
                          <div class="absolute z-50 left-0 right-0 mt-1 bg-white border rounded shadow-lg max-h-28 overflow-y-auto">
                            {filteredBomMaterials.slice(0, 6).map(prev => (
                              <div key={prev.id}
                                onMouseDown={() => selectBomMaterial(item.id, prev)}
                                class="px-2 py-1 text-xs hover:bg-blue-50 cursor-pointer border-b last:border-b-0 flex justify-between">
                                <span class="font-medium">{prev.material}</span>
                                <span class="text-gray-400">{prev.supplier} • ${prev.cost.toFixed(2)}/yd</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td class="p-1">
                        <select value={item.use || ''} onChange={e => updateBomItem(item.id, 'use', (e.target as HTMLSelectElement).value)}
                          class="w-full border border-gray-300 rounded px-1 py-0.5 text-xs bg-white cursor-pointer hover:border-blue-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none appearance-none"
                          style={{ backgroundImage: "url(\"data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e\")", backgroundPosition: "right 2px center", backgroundRepeat: "no-repeat", backgroundSize: "16px 16px", paddingRight: "18px" }}>
                          <option value="">--</option>
                          {FABRIC_USE_OPTIONS.map(opt => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </td>
                      <td class="p-1">
                        <input type="text" value={item.width || ''} onChange={e => updateBomItem(item.id, 'width', (e.target as HTMLInputElement).value)}
                          class="w-full border rounded px-1 py-0.5 text-xs text-center" placeholder='60"' />
                      </td>
                      <td class="p-1 relative">
                        <input type="text" value={item.supplier}
                          onFocus={() => { setActiveBomSupplierAutocomplete(item.id); setBomSupplierSearchTerm(''); }}
                          onBlur={() => setTimeout(() => setActiveBomSupplierAutocomplete(null), 150)}
                          onChange={e => { updateBomItem(item.id, 'supplier', (e.target as HTMLInputElement).value); setBomSupplierSearchTerm((e.target as HTMLInputElement).value); }}
                          class="w-full border rounded px-1 py-0.5 text-xs" placeholder="Supplier" />
                        {activeBomSupplierAutocomplete === item.id && filteredBomSuppliers.length > 0 && (
                          <div class="absolute z-50 left-0 right-0 mt-1 bg-white border rounded shadow-lg max-h-32 overflow-y-auto">
                            {filteredBomSuppliers.slice(0, 8).map((supplier, idx) => (
                              <div key={idx}
                                onMouseDown={() => selectBomSupplier(item.id, supplier)}
                                class="px-2 py-1 text-xs hover:bg-blue-50 cursor-pointer border-b last:border-b-0">
                                {supplier}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td class="p-1">
                        <input type="number" value={item.qty} onChange={e => updateBomItem(item.id, 'qty', parseFloat((e.target as HTMLInputElement).value) || 0)}
                          class="w-full border rounded px-1 py-0.5 text-xs text-center" step="0.01" />
                      </td>
                      <td class="p-1">
                        <input type="number" step="0.01" value={item.cost.toFixed(2)}
                          onChange={e => updateBomItem(item.id, 'cost', parseFloat((e.target as HTMLInputElement).value) || 0)}
                          class="w-full border rounded px-1 py-0.5 text-xs text-right" />
                      </td>
                      <td class="p-1 text-right font-medium text-xs">${(item.qty * item.cost).toFixed(2)}</td>
                      <td class="p-1 text-center">
                        <button type="button" onClick={() => removeBomItem(item.id)} class="text-red-500 hover:text-red-700">
                          <i class="fa-solid fa-times text-xs"></i>
                        </button>
                      </td>
                    </tr>
                    {item.expanded && (
                      <tr class="bg-blue-50">
                        <td colSpan={8} class="p-2">
                          <div class="text-[10px] text-gray-500 mb-1 font-medium">Variant Fabrics & Costs (optional - leave blank to use default)</div>
                          <div class="grid grid-cols-2 md:grid-cols-3 gap-2">
                            {dynamicVariants.filter((v: DynamicVariant) => v.color.trim()).map((variant: DynamicVariant) => (
                              <div key={variant.color} class="flex items-center gap-1 bg-white rounded px-2 py-1 border">
                                <span class="text-[10px] font-medium text-gray-700 w-20 truncate" title={variant.color}>{variant.color}:</span>
                                <input type="text"
                                  value={item.variantFabrics?.[variant.color]?.material || ''}
                                  onChange={e => updateBomVariantFabric(item.id, variant.color, 'material', (e.target as HTMLInputElement).value)}
                                  class="flex-1 min-w-0 border rounded px-1 py-0.5 text-[10px]"
                                  placeholder={item.material || 'Fabric'} />
                                <span class="text-[10px] text-gray-500">$</span>
                                <input type="number" step="0.01"
                                  value={item.variantFabrics?.[variant.color]?.cost ?? ''}
                                  onChange={e => updateBomVariantFabric(item.id, variant.color, 'cost', parseFloat((e.target as HTMLInputElement).value) || 0)}
                                  class="w-14 border rounded px-1 py-0.5 text-[10px] text-right"
                                  placeholder={item.cost.toFixed(2)} />
                              </div>
                            ))}
                            {dynamicVariants.filter((v: DynamicVariant) => v.color.trim()).length === 0 && (
                              <div class="text-[10px] text-gray-400 italic">Add color variants above to set per-variant fabrics</div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                ))}
              </tbody>
            </table>
          </div>

          {/* Trims Section */}
          <div class="border rounded overflow-hidden">
            <div class="flex justify-between items-center bg-amber-100 px-2 py-1">
              <span class="text-xs font-semibold text-amber-800">
                <i class="fa-solid fa-scissors mr-1"></i>Trims (${trimTotal.toFixed(2)})
              </span>
              <button type="button" onClick={() => addBomItem('trim')} class="text-xs text-amber-700 hover:underline">+ Add Trim</button>
            </div>
            <table class="w-full text-xs">
              <thead class="bg-gray-100">
                <tr>
                  <th class="p-1 text-left">Material</th>
                  <th class="p-1 text-left w-24">Supplier</th>
                  <th class="p-1 text-center w-14">Unit</th>
                  <th class="p-1 text-center w-12">Qty</th>
                  <th class="p-1 text-right w-16">$/Unit</th>
                  <th class="p-1 text-right w-16">Total</th>
                  <th class="p-1 w-6"></th>
                </tr>
              </thead>
              <tbody>
                {trimItems.length === 0 ? (
                  <tr><td colSpan={7} class="p-2 text-center text-gray-400 text-xs">No trims added</td></tr>
                ) : trimItems.map(item => (
                  <>
                    <tr key={item.id} class="border-t">
                      <td class="p-1 relative">
                        <div class="flex items-center gap-1">
                          <button type="button" onClick={() => toggleBomExpanded(item.id)}
                            class="text-gray-400 hover:text-blue-500" title="Size specs">
                            <i class={`fa-solid ${item.expanded ? 'fa-chevron-down' : 'fa-chevron-right'} text-[9px]`}></i>
                          </button>
                          <input type="text" value={item.material}
                            onFocus={(e) => { (e.target as HTMLInputElement).select(); setActiveBomAutocomplete(item.id); setBomSearchTerm(''); setShowAllMaterials(true); }}
                            onBlur={() => setTimeout(() => { setActiveBomAutocomplete(null); setShowAllMaterials(true); }, 150)}
                            onInput={e => { const val = (e.target as HTMLInputElement).value; updateBomItem(item.id, 'material', val); setBomSearchTerm(val); setShowAllMaterials(false); }}
                            class="w-full border rounded px-1 py-0.5 text-xs" placeholder="e.g. Zipper, Buttons, Labels" />
                        </div>
                        {activeBomAutocomplete === item.id && filteredBomMaterials.length > 0 && (
                          <div class="absolute z-50 left-0 right-0 mt-1 bg-white border rounded shadow-lg max-h-28 overflow-y-auto">
                            {filteredBomMaterials.slice(0, 6).map(prev => (
                              <div key={prev.id}
                                onMouseDown={() => selectBomMaterial(item.id, prev)}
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
                          onFocus={() => { setActiveBomSupplierAutocomplete(item.id); setBomSupplierSearchTerm(''); }}
                          onBlur={() => setTimeout(() => setActiveBomSupplierAutocomplete(null), 150)}
                          onChange={e => { updateBomItem(item.id, 'supplier', (e.target as HTMLInputElement).value); setBomSupplierSearchTerm((e.target as HTMLInputElement).value); }}
                          class="w-full border rounded px-1 py-0.5 text-xs" placeholder="Supplier" />
                        {activeBomSupplierAutocomplete === item.id && filteredBomSuppliers.length > 0 && (
                          <div class="absolute z-50 left-0 right-0 mt-1 bg-white border rounded shadow-lg max-h-32 overflow-y-auto">
                            {filteredBomSuppliers.slice(0, 8).map((supplier, idx) => (
                              <div key={idx}
                                onMouseDown={() => selectBomSupplier(item.id, supplier)}
                                class="px-2 py-1 text-xs hover:bg-blue-50 cursor-pointer border-b last:border-b-0">
                                {supplier}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td class="p-1">
                        <select value={item.unit} onChange={e => updateBomItem(item.id, 'unit', (e.target as HTMLSelectElement).value)}
                          class="w-full border border-gray-300 rounded px-1 py-0.5 text-xs bg-white cursor-pointer hover:border-blue-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none appearance-none"
                          style={{ backgroundImage: "url(\"data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e\")", backgroundPosition: "right 2px center", backgroundRepeat: "no-repeat", backgroundSize: "16px 16px", paddingRight: "18px" }}>
                          <option value="pcs">pcs</option>
                          <option value="yds">yds</option>
                          <option value="m">m</option>
                          <option value="in">in</option>
                          <option value="cm">cm</option>
                          <option value="rolls">rolls</option>
                        </select>
                      </td>
                      <td class="p-1">
                        <input type="number" value={item.qty} onChange={e => updateBomItem(item.id, 'qty', parseFloat((e.target as HTMLInputElement).value) || 0)}
                          class="w-full border rounded px-1 py-0.5 text-xs text-center" />
                      </td>
                      <td class="p-1">
                        <input type="number" step="0.01" value={item.cost.toFixed(2)}
                          onChange={e => updateBomItem(item.id, 'cost', parseFloat((e.target as HTMLInputElement).value) || 0)}
                          class="w-full border rounded px-1 py-0.5 text-xs text-right" />
                      </td>
                      <td class="p-1 text-right font-medium text-xs">${(item.qty * item.cost).toFixed(2)}</td>
                      <td class="p-1 text-center">
                        <button type="button" onClick={() => removeBomItem(item.id)} class="text-red-500 hover:text-red-700">
                          <i class="fa-solid fa-times text-xs"></i>
                        </button>
                      </td>
                    </tr>
                    {item.expanded && (
                      <tr class="bg-blue-50">
                        <td colSpan={7} class="p-2">
                          <div class="text-[10px] text-gray-500 mb-1 font-medium">Size Specifications (e.g., 25" for S, 26" for M)</div>
                          <div class="flex flex-wrap gap-2">
                            {sizeColumns.map(col => (
                              <div key={col.id} class="flex items-center gap-1">
                                <span class="text-[10px] text-gray-500 w-8">{col.label || col.id.toUpperCase()}:</span>
                                <input type="text"
                                  value={item.sizeSpecs?.[col.id] || ''}
                                  onChange={e => updateBomSizeSpec(item.id, col.id, (e.target as HTMLInputElement).value)}
                                  class="w-16 border rounded px-1 py-0.5 text-[10px]"
                                  placeholder={`e.g., 25"`} />
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Production Processes */}
        <div class="mb-4">
          <div class="flex justify-between items-center mb-1">
            <label class="text-xs text-gray-600 font-semibold">Production Processes</label>
            <span class="text-xs text-gray-400">Drag to reorder</span>
          </div>
          <div class="border rounded overflow-hidden">
            <div class="grid gap-1 text-xs text-gray-500 bg-gray-100 px-2 py-1" style="grid-template-columns: 1fr 70px 45px 130px;">
              <div></div>
              <div class="text-center">$/Unit</div>
              <div class="text-center">Days</div>
              <div class="text-center">Start Date</div>
            </div>
            {processes.map((p, idx) => (
              <div
                key={p.id}
                draggable
                onDragStart={() => handleDragStart(idx)}
                onDragOver={(e) => handleDragOver(e as DragEvent, idx)}
                onDragEnd={handleDragEnd}
                class={`grid gap-1 items-center px-2 py-1 border-t cursor-move hover:bg-blue-50 ${draggedIdx === idx ? 'bg-blue-100' : ''}`}
                style="grid-template-columns: 1fr 70px 45px 130px;"
              >
                <div class="flex items-center gap-2">
                  <i class="fa-solid fa-grip-vertical text-gray-300 text-xs"></i>
                  <i class={`fa-solid ${p.icon} text-gray-600 w-4 text-xs`}></i>
                  <span class="text-xs font-medium">{p.name}</span>
                </div>
                <div class="flex items-center">
                  <span class="text-xs text-gray-500 mr-0.5">$</span>
                  <input type="text" value={p.cost.toFixed(2)}
                    onChange={e => updateProcess(idx, 'cost', parseFloat((e.target as HTMLInputElement).value) || 0)}
                    class="w-full border rounded px-1 py-0.5 text-xs text-right" placeholder="0.00" />
                </div>
                <div>
                  <input type="number" value={p.days}
                    onChange={e => updateProcess(idx, 'days', parseInt((e.target as HTMLInputElement).value) || 0)}
                    class="w-full border rounded px-1 py-0.5 text-xs" placeholder="0" />
                </div>
                <div>
                  <input type="date" value={p.start}
                    onChange={e => updateProcess(idx, 'start', (e.target as HTMLInputElement).value)}
                    disabled={idx > 0}
                    class={`w-full border rounded px-1 py-0.5 text-xs ${idx > 0 ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : ''}`}
                    title={idx > 0 ? 'Auto-calculated from previous process' : ''} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Notes */}
        <div class="mb-4">
          <label class="block text-xs text-gray-600 mb-1">Notes</label>
          <input type="text" value={notes} onChange={e => setNotes((e.target as HTMLInputElement).value)}
            class="w-full border rounded px-2 py-1 text-sm" />
        </div>

        {/* Cost Summary */}
        <div class="border-t pt-3 mt-3">
          <div class="bg-gray-50 rounded-lg p-3 mb-3">
            <div class="text-xs font-semibold text-gray-600 mb-2">Cost Summary</div>
            <div class="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
              <div class="flex justify-between">
                <span class="text-gray-500">Process Costs:</span>
                <span class="font-medium">${processTotal.toFixed(2)}/unit</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-500">BOM Cost:</span>
                <span class="font-medium">${bomCostPerUnit.toFixed(2)}/unit</span>
              </div>
              <div class="flex justify-between col-span-2 border-t pt-1 mt-1">
                <span class="text-gray-500">Subtotal:</span>
                <span class="font-medium">${(processTotal + bomCostPerUnit).toFixed(2)}/unit</span>
              </div>
              <div class="flex justify-between items-center col-span-2">
                <div class="flex items-center gap-2">
                  <span class="text-gray-500">Overages:</span>
                  <input type="number" value={overagePercent} onChange={e => setOveragePercent(parseFloat((e.target as HTMLInputElement).value) || 0)}
                    class="w-14 border rounded px-1 py-0.5 text-xs text-center" min="0" max="100" step="0.5" />
                  <span class="text-gray-400">%</span>
                </div>
                <span class="font-medium text-orange-600">+${((processTotal + bomCostPerUnit) * overagePercent / 100).toFixed(2)}/unit</span>
              </div>
              <div class="flex justify-between col-span-2 border-t pt-1 mt-1">
                <span class="text-gray-700 font-semibold">Final Cost/Unit:</span>
                <span class="text-lg font-bold text-green-600">${finalCostPerUnit.toFixed(2)}</span>
              </div>
              <div class="flex justify-between col-span-2">
                <span class="text-gray-500">Total Order Cost ({totalQty} units):</span>
                <span class="font-semibold text-blue-600">${totalCost.toFixed(2)}</span>
              </div>
              <div class="flex justify-between items-center col-span-2 border-t pt-2 mt-2">
                <div class="flex items-center gap-2">
                  <span class="text-gray-700 font-semibold">Avg FOB:</span>
                  <span class="text-lg font-bold text-purple-600">${avgFob.toFixed(2)}</span>
                  <span class="text-xs text-gray-400">(from matrix)</span>
                </div>
                <div class="text-right">
                  <span class="text-gray-500 mr-2">Margin:</span>
                  <span class={`text-lg font-bold ${avgFob > finalCostPerUnit ? 'text-green-600' : avgFob < finalCostPerUnit ? 'text-red-600' : 'text-gray-600'}`}>
                    {avgFob > 0 ? `${(((avgFob - finalCostPerUnit) / avgFob) * 100).toFixed(1)}%` : '-'}
                  </span>
                </div>
              </div>
              <div class="flex justify-between col-span-2">
                <span class="text-gray-500">Profit/Unit (avg):</span>
                <span class={`font-semibold ${avgFob >= finalCostPerUnit ? 'text-green-600' : 'text-red-600'}`}>
                  ${(avgFob - finalCostPerUnit).toFixed(2)}
                </span>
              </div>
              <div class="flex justify-between col-span-2">
                <span class="text-gray-500">Total Revenue ({totalQty} units):</span>
                <span class="font-semibold text-purple-600">${totalRevenue.toFixed(2)}</span>
              </div>
              <div class="flex justify-between col-span-2">
                <span class="text-gray-700 font-semibold">Total Profit:</span>
                <span class={`text-lg font-bold ${totalRevenue - totalCost >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  ${(totalRevenue - totalCost).toFixed(2)}
                </span>
              </div>
            </div>
          </div>
          <div class="flex justify-end gap-2">
            <button type="button" onClick={onClose} class="px-4 py-2 border rounded text-sm">Cancel</button>
            <button type="button" onClick={handleSubmit} class="px-4 py-2 bg-blue-500 text-white rounded text-sm">{isEditMode ? "Save Changes" : "Add Cut"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
