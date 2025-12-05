import { useState } from "preact/hooks";
import { Development } from "../../utils/supabase.ts";

interface AddDevelopmentModalProps {
  onClose: () => void;
  onSubmit: (data: Partial<Development>) => void;
  editData?: Development | null;
}

export default function AddDevelopmentModal({ onClose, onSubmit, editData }: AddDevelopmentModalProps) {
  const isEditMode = !!editData;

  // Identity
  const [styleName, setStyleName] = useState(editData?.style_name || "");
  const [styleNumber, setStyleNumber] = useState(editData?.style_number || "");
  const [brand, setBrand] = useState(editData?.brand || "");

  // Files
  const [dxf, setDxf] = useState(editData?.dxf || "");
  const [patternCard, setPatternCard] = useState(editData?.pattern_card || "");
  const [techPack, setTechPack] = useState(editData?.tech_pack || "");
  const [developmentBom, setDevelopmentBom] = useState(editData?.development_bom || "");

  // Cost tracking - Budget
  const [patternFeeBudget, setPatternFeeBudget] = useState(editData?.pattern_fee_budget || 0);
  const [sampleSewBudget, setSampleSewBudget] = useState(editData?.sample_sew_budget || 0);
  const [fabricCostBudget, setFabricCostBudget] = useState(editData?.fabric_cost_budget || 0);
  const [materialCostBudget, setMaterialCostBudget] = useState(editData?.material_cost_budget || 0);
  const [washCostBudget, setWashCostBudget] = useState(editData?.wash_cost_budget || 0);
  const [otherFeesBudget, setOtherFeesBudget] = useState(editData?.other_fees_budget || 0);

  // Pricing
  const [targetCost, setTargetCost] = useState(editData?.target_cost || 0);
  const [sellPrice, setSellPrice] = useState(editData?.sell_price || 0);

  // Dates
  const [startDate, setStartDate] = useState(editData?.start_date || "");
  const [dueDate, setDueDate] = useState(editData?.due_date || "");

  // Notes
  const [notes, setNotes] = useState(editData?.notes || "");

  // Calculations
  const totalBudget = patternFeeBudget + sampleSewBudget + fabricCostBudget + materialCostBudget + washCostBudget + otherFeesBudget;
  const daysTillDelivery = dueDate ? Math.ceil((new Date(dueDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)) : 0;
  const marginPercent = sellPrice > 0 ? ((sellPrice - targetCost) / sellPrice) * 100 : 0;

  const handleSubmit = () => {
    if (!styleName.trim()) {
      alert("Style Name is required");
      return;
    }

    const data: Partial<Development> = {
      style_name: styleName,
      style_number: styleNumber,
      brand,
      dxf,
      pattern_card: patternCard,
      tech_pack: techPack,
      development_bom: developmentBom,
      pattern_fee_budget: patternFeeBudget,
      sample_sew_budget: sampleSewBudget,
      fabric_cost_budget: fabricCostBudget,
      material_cost_budget: materialCostBudget,
      wash_cost_budget: washCostBudget,
      other_fees_budget: otherFeesBudget,
      target_cost: targetCost,
      sell_price: sellPrice,
      start_date: startDate,
      due_date: dueDate,
      notes,
      status: "In Development",
    };

    if (editData?.id) {
      data.id = editData.id;
    }

    onSubmit(data);
  };

  const CostInput = ({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) => (
    <div>
      <label class="block text-xs text-gray-500 mb-1">{label}</label>
      <div class="flex items-center">
        <span class="text-gray-400 text-xs mr-1">$</span>
        <input type="number" step="1" value={value || ""}
          onChange={e => onChange(parseFloat((e.target as HTMLInputElement).value) || 0)}
          class="w-full border rounded px-2 py-1 text-sm" placeholder="0" />
      </div>
    </div>
  );

  return (
    <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={onClose}>
      <div class="bg-white rounded-lg shadow-xl p-5 w-[700px] max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <h2 class="text-lg font-bold mb-4 text-center" style="color: #9333ea;">
          <i class="fa-solid fa-flask mr-2"></i>
          {isEditMode ? "Edit Development" : "New Style Development"}
        </h2>

        {/* Identity Section */}
        <div class="bg-gray-50 rounded-lg p-4 mb-4">
          <h3 class="text-sm font-semibold text-gray-700 mb-3"><i class="fa-solid fa-tag mr-2"></i>Style Information</h3>
          <div class="grid grid-cols-3 gap-4">
            <div>
              <label class="block text-xs text-gray-500 mb-1">Style Name *</label>
              <input type="text" value={styleName} onChange={e => setStyleName((e.target as HTMLInputElement).value)}
                class="w-full border rounded px-2 py-1 text-sm" placeholder="e.g. Classic Hoodie" />
            </div>
            <div>
              <label class="block text-xs text-gray-500 mb-1">Style #</label>
              <input type="text" value={styleNumber} onChange={e => setStyleNumber((e.target as HTMLInputElement).value)}
                class="w-full border rounded px-2 py-1 text-sm" placeholder="e.g. STY-001" />
            </div>
            <div>
              <label class="block text-xs text-gray-500 mb-1">Brand</label>
              <select value={brand} onChange={e => setBrand((e.target as HTMLSelectElement).value)}
                class="w-full border rounded px-2 py-1 text-sm">
                <option value="">Select Brand</option>
                <option value="Clementine">Clementine</option>
                <option value="Rad-ish">Rad-ish</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>
        </div>

        {/* Design Files Section */}
        <div class="bg-gray-50 rounded-lg p-4 mb-4">
          <h3 class="text-sm font-semibold text-gray-700 mb-3"><i class="fa-solid fa-folder-open mr-2"></i>Design Files</h3>
          <div class="grid grid-cols-4 gap-4">
            <div>
              <label class="block text-xs text-gray-500 mb-1">DXF File</label>
              <input type="text" value={dxf} onChange={e => setDxf((e.target as HTMLInputElement).value)}
                class="w-full border rounded px-2 py-1 text-sm" placeholder="URL" />
            </div>
            <div>
              <label class="block text-xs text-gray-500 mb-1">Pattern Card</label>
              <input type="text" value={patternCard} onChange={e => setPatternCard((e.target as HTMLInputElement).value)}
                class="w-full border rounded px-2 py-1 text-sm" placeholder="URL" />
            </div>
            <div>
              <label class="block text-xs text-gray-500 mb-1">Tech Pack</label>
              <input type="text" value={techPack} onChange={e => setTechPack((e.target as HTMLInputElement).value)}
                class="w-full border rounded px-2 py-1 text-sm" placeholder="URL" />
            </div>
            <div>
              <label class="block text-xs text-gray-500 mb-1">BOM</label>
              <input type="text" value={developmentBom} onChange={e => setDevelopmentBom((e.target as HTMLInputElement).value)}
                class="w-full border rounded px-2 py-1 text-sm" placeholder="URL" />
            </div>
          </div>
        </div>

        {/* Development Costs Section */}
        <div class="bg-purple-50 rounded-lg p-4 mb-4">
          <h3 class="text-sm font-semibold text-purple-700 mb-3"><i class="fa-solid fa-receipt mr-2"></i>Development Costs (Budget)</h3>
          <div class="grid grid-cols-6 gap-3">
            <CostInput label="Pattern Fee" value={patternFeeBudget} onChange={setPatternFeeBudget} />
            <CostInput label="Sample Sew" value={sampleSewBudget} onChange={setSampleSewBudget} />
            <CostInput label="Fabric" value={fabricCostBudget} onChange={setFabricCostBudget} />
            <CostInput label="Materials" value={materialCostBudget} onChange={setMaterialCostBudget} />
            <CostInput label="Wash" value={washCostBudget} onChange={setWashCostBudget} />
            <CostInput label="Other Fees" value={otherFeesBudget} onChange={setOtherFeesBudget} />
          </div>
          <div class="mt-3 pt-3 border-t border-purple-200 flex justify-end">
            <div class="text-sm">
              <span class="text-gray-600">Total Budget:</span>
              <span class="font-bold text-purple-700 ml-2">${totalBudget.toFixed(0)}</span>
            </div>
          </div>
        </div>

        {/* Pricing & Margin Section */}
        <div class="bg-green-50 rounded-lg p-4 mb-4">
          <h3 class="text-sm font-semibold text-green-700 mb-3"><i class="fa-solid fa-calculator mr-2"></i>Pricing & Margin</h3>
          <div class="grid grid-cols-3 gap-4">
            <div>
              <label class="block text-xs text-gray-500 mb-1">Target Cost (per unit)</label>
              <div class="flex items-center">
                <span class="text-gray-400 text-xs mr-1">$</span>
                <input type="number" step="0.01" value={targetCost || ""}
                  onChange={e => setTargetCost(parseFloat((e.target as HTMLInputElement).value) || 0)}
                  class="w-full border rounded px-2 py-1 text-sm" placeholder="0.00" />
              </div>
            </div>
            <div>
              <label class="block text-xs text-gray-500 mb-1">Sell Price</label>
              <div class="flex items-center">
                <span class="text-gray-400 text-xs mr-1">$</span>
                <input type="number" step="0.01" value={sellPrice || ""}
                  onChange={e => setSellPrice(parseFloat((e.target as HTMLInputElement).value) || 0)}
                  class="w-full border rounded px-2 py-1 text-sm" placeholder="0.00" />
              </div>
            </div>
            <div>
              <label class="block text-xs text-gray-500 mb-1">Margin</label>
              <div class={`px-3 py-1 text-sm font-bold rounded text-center ${marginPercent >= 50 ? 'bg-green-200 text-green-800' : marginPercent >= 30 ? 'bg-yellow-200 text-yellow-800' : 'bg-red-200 text-red-800'}`}>
                {marginPercent.toFixed(1)}%
              </div>
            </div>
          </div>
        </div>

        {/* Timeline Section */}
        <div class="bg-blue-50 rounded-lg p-4 mb-4">
          <h3 class="text-sm font-semibold text-blue-700 mb-3"><i class="fa-solid fa-calendar mr-2"></i>Timeline</h3>
          <div class="grid grid-cols-3 gap-4">
            <div>
              <label class="block text-xs text-gray-500 mb-1">Start Date</label>
              <input type="date" value={startDate} onChange={e => setStartDate((e.target as HTMLInputElement).value)}
                class="w-full border rounded px-2 py-1 text-sm" />
            </div>
            <div>
              <label class="block text-xs text-gray-500 mb-1">Due Date</label>
              <input type="date" value={dueDate} onChange={e => setDueDate((e.target as HTMLInputElement).value)}
                class="w-full border rounded px-2 py-1 text-sm" />
            </div>
            <div>
              <label class="block text-xs text-gray-500 mb-1">Days Remaining</label>
              <div class={`px-3 py-1 text-sm font-bold rounded text-center ${daysTillDelivery < 0 ? 'bg-red-200 text-red-800' : daysTillDelivery <= 7 ? 'bg-yellow-200 text-yellow-800' : 'bg-green-200 text-green-800'}`}>
                {daysTillDelivery} days
              </div>
            </div>
          </div>
        </div>

        {/* Notes Section */}
        <div class="mb-4">
          <label class="block text-xs text-gray-500 mb-1"><i class="fa-solid fa-note-sticky mr-1"></i>Notes</label>
          <textarea value={notes} onChange={e => setNotes((e.target as HTMLTextAreaElement).value)}
            class="w-full border rounded px-2 py-2 text-sm" rows={2} placeholder="Additional notes..."></textarea>
        </div>

        {/* Info */}
        <div class="bg-gray-100 rounded p-3 mb-4 text-xs text-gray-500">
          <i class="fa-solid fa-info-circle mr-1"></i>
          Sample stages (SMS, PPS, Sample) and actual costs will be tracked in the table after creation.
        </div>

        {/* Buttons */}
        <div class="flex justify-end gap-2">
          <button type="button" onClick={onClose}
            class="px-4 py-2 text-sm text-gray-600 hover:text-gray-800">Cancel</button>
          <button type="button" onClick={handleSubmit}
            class="px-4 py-2 text-sm bg-purple-600 text-white rounded hover:bg-purple-700">
            <i class="fa-solid fa-plus mr-1"></i>
            {isEditMode ? "Save Changes" : "Add Development"}
          </button>
        </div>
      </div>
    </div>
  );
}

