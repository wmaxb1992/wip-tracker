// Shared constants and configurations

// BOM Item interface
export interface BomItem {
  id: string;
  material: string;
  supplier: string;
  unit: string;
  qty: number;
  cost: number;
}

// Default/common materials for suggestions
export const DEFAULT_MATERIALS: BomItem[] = [
  { id: 'def-1', material: 'Fabric', supplier: '', unit: 'yds', qty: 0, cost: 0 },
  { id: 'def-2', material: 'Thread', supplier: '', unit: 'pcs', qty: 0, cost: 0 },
  { id: 'def-3', material: 'Buttons', supplier: '', unit: 'pcs', qty: 0, cost: 0 },
  { id: 'def-4', material: 'Zipper', supplier: '', unit: 'pcs', qty: 0, cost: 0 },
  { id: 'def-5', material: 'Labels', supplier: '', unit: 'pcs', qty: 0, cost: 0 },
  { id: 'def-6', material: 'Hang Tags', supplier: '', unit: 'pcs', qty: 0, cost: 0 },
  { id: 'def-7', material: 'Elastic', supplier: '', unit: 'yds', qty: 0, cost: 0 },
  { id: 'def-8', material: 'Interfacing', supplier: '', unit: 'yds', qty: 0, cost: 0 },
  { id: 'def-9', material: 'Polybag', supplier: '', unit: 'pcs', qty: 0, cost: 0 },
  { id: 'def-10', material: 'Carton Box', supplier: '', unit: 'pcs', qty: 0, cost: 0 },
];

// Process configuration
export const PROCESS_CONFIG: Record<string, { 
  name: string; 
  icon: string; 
  stageField: string; 
  daysField: string; 
  costField: string; 
  startField: string; 
  endField: string; 
}> = {
  cut: { 
    name: "Cut", 
    icon: "fa-scissors", 
    stageField: "stage_cut", 
    daysField: "cut_days", 
    costField: "cut_cost", 
    startField: "cut_start_date", 
    endField: "cut_end_date" 
  },
  sew: { 
    name: "Sew", 
    icon: "fa-shirt", 
    stageField: "stage_sew", 
    daysField: "sew_days", 
    costField: "sew_cost", 
    startField: "sew_start_date", 
    endField: "sew_end_date" 
  },
  wash: { 
    name: "Wash", 
    icon: "fa-droplet", 
    stageField: "stage_wash", 
    daysField: "wash_days", 
    costField: "wash_cost", 
    startField: "wash_start_date", 
    endField: "wash_end_date" 
  },
  print: { 
    name: "Print", 
    icon: "fa-paintbrush", 
    stageField: "stage_print", 
    daysField: "print_days", 
    costField: "print_cost", 
    startField: "print_start_date", 
    endField: "print_end_date" 
  },
  finish: { 
    name: "Finish", 
    icon: "fa-box", 
    stageField: "stage_iron", 
    daysField: "finish_days", 
    costField: "finish_cost", 
    startField: "finish_start_date", 
    endField: "finish_end_date" 
  }
};

// Default process order
export const DEFAULT_PROCESS_ORDER = ["cut", "sew", "wash", "print", "finish"];

// Size breakdown stages
export const SIZE_STAGES = ["order", "cut", "sew", "wash", "print", "finish"];
export const SIZE_STAGE_LABELS: Record<string, string> = { 
  order: "Order", 
  cut: "Cut", 
  sew: "Sew", 
  wash: "Wash", 
  print: "Print", 
  finish: "Finish" 
};

