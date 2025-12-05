import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL") || "https://pkvrpqrtsehsenoirhrf.supabase.co";
const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY") || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBrdnJwcXJ0c2Voc2Vub2lyaHJmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQxMTQyNTIsImV4cCI6MjA3OTY5MDI1Mn0.bfmVXgD41AIF2NInNdT-6yMoCQZ8exiZ0V_Jc62BRyA";

export const supabase = createClient(supabaseUrl, supabaseKey);

// Types
export interface Cut {
  id: string;
  price: number;
  cut_number: string;
  brand: string;
  style: string;
  style_number: string;
  colors: string;
  quantity: number;
  due_date: string;
  notes: string;
  photo_url: string;
  cutters_must_url: string;
  // Size matrix
  size_xs: number;
  size_s: number;
  size_m: number;
  size_l: number;
  size_xl: number;
  size_xxl: number;
  // Process timing
  cutting_days: number;
  cutting_start: string | null;
  sewing_days: number;
  sewing_start: string | null;
  washing_days: number;
  washing_start: string | null;
  printing_days: number;
  printing_start: string | null;
  finishing_days: number;
  finishing_start: string | null;
  // Pre-Production stages
  stage_marking: boolean;
  marking_days: number;
  marking_start_date: string;
  marking_end_date: string;
  marking_cost: number;
  marking_price: number;
  marking_budget: number;
  marking_actual: number;
  marking_actual_total: number;
  marking_invoice_url: string;
  stage_materials: boolean;
  materials_days: number;
  materials_start_date: string;
  materials_end_date: string;
  stage_top: boolean;
  top_sewn: boolean;
  top_days: number;
  top_start_date: string;
  top_end_date: string;
  // Production stages
  stage_cut: boolean;
  stage_sew: boolean;
  stage_wash: boolean;
  stage_print: boolean;
  stage_iron: boolean;
  cut_days: number;
  sew_days: number;
  wash_days: number;
  print_days: number;
  finish_days: number;
  cut_start_date: string;
  cut_end_date: string;
  sew_start_date: string;
  sew_end_date: string;
  wash_start_date: string;
  wash_end_date: string;
  print_start_date: string;
  print_end_date: string;
  finish_start_date: string;
  finish_end_date: string;
  cut_cost: number;
  sew_cost: number;
  wash_cost: number;
  print_cost: number;
  finish_cost: number;
  // Actual costs (for budget vs actual comparison)
  cut_actual: number;
  sew_actual: number;
  wash_actual: number;
  print_actual: number;
  finish_actual: number;
  // Per-variant costs (JSON objects like {"BLACK": 5.00, "WHITE": 4.50})
  cut_variant_costs: string;
  sew_variant_costs: string;
  wash_variant_costs: string;
  print_variant_costs: string;
  finish_variant_costs: string;
  process_order: string; // JSON array of process ids in order, e.g. ["cut","sew","wash","print","finish"]
  // Size labels (customizable, e.g., "XS", "S", "M" or "32", "33", "34")
  size_labels: string; // JSON object like {"xs":"XS","s":"S","m":"M","l":"L","xl":"XL","xxl":"XXL"}
  // Dye type: "garment" or "piece" - affects how cut ticket shows sizes
  dye_type: string; // "garment" = cut PFD (all together), "piece" = cut per variant
  // Overage percentage to compensate for loss
  overage_percent: number; // e.g., 10 for 10%
  // BOM (Bill of Materials)
  bom_data: string; // JSON array of BOM items
  bom_complete: boolean;
  created_at: string;
  // Status field
  status: string; // "In Progress", "Complete", etc.
  // Pattern uploads for M&G
  pattern_url: string; // URL to uploaded pattern file (.zip, .dxf)
  pattern_card_url: string; // URL to uploaded pattern card image
  marker_request_data: string; // JSON object with marker request form data
  // Link to source development
  source_development_id: string | null;
  archived: boolean;
}

export interface SizeBreakdown {
  id: string;
  cut_id: string;
  color: string;
  size_xs: number;
  size_s: number;
  size_m: number;
  size_l: number;
  size_xl: number;
  size_xxl: number;
}

export interface Development {
  id: string;
  style_name: string;
  style_number: string;
  brand: string;
  dxf: string;
  pattern_card: string;
  tech_pack: string;
  development_bom: string;
  // Cost tracking - budget vs actual
  pattern_fee_budget: number;
  pattern_fee_actual: number;
  sample_sew_budget: number;
  sample_sew_actual: number;
  fabric_cost_budget: number;
  fabric_cost_actual: number;
  material_cost_budget: number;
  material_cost_actual: number;
  wash_cost_budget: number;
  wash_cost_actual: number;
  other_fees_budget: number;
  other_fees_actual: number;
  // Pricing & margin
  target_cost: number;
  sell_price: number;
  // Timeline
  start_date: string;
  due_date: string;
  status: string;
  // Sample stages
  stage_sms_sample: boolean;
  stage_pps: boolean;
  stage_sample: boolean;
  // Workflow
  approved: boolean;
  archived: boolean;
  notes: string;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  field_name: string;
  old_value: string;
  new_value: string;
  created_at: string;
}

// Database functions
export async function getCuts() {
  const { data, error } = await supabase
    .from("cuts")
    .select("*")
    .order("created_at", { ascending: false });
  
  if (error) throw error;
  return data as Cut[];
}

export async function updateCut(id: string, updates: Partial<Cut>) {
  const { error } = await supabase
    .from("cuts")
    .update(updates)
    .eq("id", id);
  
  if (error) throw error;
}

export async function createCut(cut: Partial<Cut>) {
  const { data, error } = await supabase
    .from("cuts")
    .insert(cut)
    .select()
    .single();
  
  if (error) throw error;
  return data as Cut;
}

export async function deleteCut(id: string) {
  // Delete size breakdowns first
  await supabase.from("size_breakdown").delete().eq("cut_id", id);
  
  const { error } = await supabase
    .from("cuts")
    .delete()
    .eq("id", id);
  
  if (error) throw error;
}

export async function getSizeBreakdown(cutId: string) {
  const { data, error } = await supabase
    .from("size_breakdown")
    .select("*")
    .eq("cut_id", cutId);
  
  if (error) throw error;
  return data as SizeBreakdown[];
}

export async function saveSizeBreakdown(cutId: string, rows: Partial<SizeBreakdown>[]) {
  // Delete existing
  await supabase.from("size_breakdown").delete().eq("cut_id", cutId);

  // Insert new
  if (rows.length > 0) {
    const { error } = await supabase
      .from("size_breakdown")
      .insert(rows.map(r => ({ ...r, cut_id: cutId })));

    if (error) throw error;
  }
}

// Development functions
export async function getDevelopments() {
  const { data, error } = await supabase
    .from("developments")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data as Development[];
}

export async function createDevelopment(development: Partial<Development>) {
  const { data, error } = await supabase
    .from("developments")
    .insert(development)
    .select()
    .single();

  if (error) throw error;
  return data as Development;
}

export async function updateDevelopment(id: string, updates: Partial<Development>) {
  const { error } = await supabase
    .from("developments")
    .update(updates)
    .eq("id", id);

  if (error) throw error;
}

export async function deleteDevelopment(id: string) {
  const { error } = await supabase
    .from("developments")
    .delete()
    .eq("id", id);

  if (error) throw error;
}

export async function approveDevelopment(id: string) {
  const { error } = await supabase
    .from("developments")
    .update({ approved: true, status: "Approved" })
    .eq("id", id);

  if (error) throw error;
}

// Activity Log functions
export async function getActivityLog(entityType: string, entityId: string) {
  const { data, error } = await supabase
    .from("activity_log")
    .select("*")
    .eq("entity_type", entityType)
    .eq("entity_id", entityId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data as ActivityLog[];
}

export async function logActivity(
  entityType: string,
  entityId: string,
  action: string,
  fieldName?: string,
  oldValue?: string,
  newValue?: string
) {
  const { error } = await supabase
    .from("activity_log")
    .insert({
      entity_type: entityType,
      entity_id: entityId,
      action,
      field_name: fieldName || null,
      old_value: oldValue || null,
      new_value: newValue || null,
    });

  if (error) throw error;
}

// Create cut from development
export async function createCutFromDevelopment(developmentId: string, cutData: Partial<Cut>) {
  const { data, error } = await supabase
    .from("cuts")
    .insert({
      ...cutData,
      source_development_id: developmentId,
    })
    .select()
    .single();

  if (error) throw error;

  // Log the activity
  await logActivity("development", developmentId, "created_cut", undefined, undefined, data.cut_number);

  return data as Cut;
}
