import { useState, useEffect, useRef } from "preact/hooks";
import { Cut } from "../../utils/supabase.ts";
import MarkerRequestModal from "./MarkerRequestModal.tsx";

// Declare global types for OpenCV and jscanify
declare const cv: { Mat: unknown };
declare const jscanify: new () => { extractPaper: (canvas: HTMLCanvasElement, w: number, h: number) => HTMLCanvasElement };

interface ProcessModalProps {
  stageName: string;
  stageField: string;
  daysField: string;
  cutData: Cut;
  isLocked: boolean;
  onClose: () => void;
  onSaved: () => void;
  canStart?: boolean; // Whether the previous process is complete
  hidePrices?: boolean; // Whether to hide prices for this process (role-based)
  canEditDates?: boolean; // Whether the user can edit start/end dates (for contractor roles)
}

export default function ProcessModal({ stageName, stageField, daysField, cutData, isLocked, onClose, onSaved, canStart = true, hidePrices = false, canEditDates = false }: ProcessModalProps) {
  // Extract prefix from daysField (e.g., "cut_days" -> "cut", "marking_days" -> "marking")
  const prefix = daysField.replace('_days', '');
  const startDateField = `${prefix}_start_date` as keyof Cut;
  const endDateField = `${prefix}_end_date` as keyof Cut;
  const costField = `${prefix}_cost` as keyof Cut;
  const actualField = `${prefix}_actual` as keyof Cut;
  const variantCostsField = `${prefix}_variant_costs` as keyof Cut;

  const [days, setDays] = useState(cutData[daysField as keyof Cut] as number || 0);
  const [completed, setCompleted] = useState(cutData[stageField as keyof Cut] as boolean || false);
  const [startDate, setStartDate] = useState(cutData[startDateField] as string || '');
  const [endDate, setEndDate] = useState(cutData[endDateField] as string || '');
  const [cost, setCost] = useState(cutData[costField] as number || 0);
  const [actualCost, setActualCost] = useState(cutData[actualField] as number || 0);

  // Per-variant costs
  const variants = (cutData.colors || '').split(',').map(c => c.trim()).filter(c => c);
  const parseVariantCosts = (): Record<string, number> => {
    try {
      const data = cutData[variantCostsField] as string;
      return data ? JSON.parse(data) : {};
    } catch {
      return {};
    }
  };
  const [variantCosts, setVariantCosts] = useState<Record<string, number>>(parseVariantCosts());
  const [showVariantCosts, setShowVariantCosts] = useState(Object.keys(parseVariantCosts()).length > 0);

  // Calculate actual cost from variant costs when using per-variant pricing
  const calculatedActualFromVariants = (): number => {
    if (!showVariantCosts || Object.keys(variantCosts).length === 0) return 0;
    const values = Object.values(variantCosts);
    if (values.length === 0) return 0;
    return values.reduce((sum, v) => sum + v, 0) / values.length;
  };

  // Effective actual cost - either from variants or manual entry
  const effectiveActualCost = showVariantCosts && Object.keys(variantCosts).length > 0
    ? calculatedActualFromVariants()
    : actualCost;

  // Check if this is a production process (has actual cost tracking)
  const hasActualTracking = ["Cut", "Sew", "Wash", "Print", "Finish"].includes(stageName);
  const totalQtyForCalc = cutData.quantity || 1;

  // For M&G stage - price, budget, actual, invoice
  const isMGStage = stageName === "Marking & Grading";
  const totalQty = cutData.quantity || 0;
  const [mgPrice, setMgPrice] = useState(cutData.marking_price || 0);
  const [mgActualTotal, setMgActualTotal] = useState(cutData.marking_actual_total || 0);
  const [mgInvoiceUrl, setMgInvoiceUrl] = useState(cutData.marking_invoice_url || '');
  const [uploadingInvoice, setUploadingInvoice] = useState(false);

  // Pattern upload state
  const [patternUrl, setPatternUrl] = useState(cutData.pattern_url || '');
  const [patternCardUrl, setPatternCardUrl] = useState(cutData.pattern_card_url || '');
  const [uploadingPattern, setUploadingPattern] = useState(false);
  const [uploadingPatternCard, setUploadingPatternCard] = useState(false);
  const [showMarkerModal, setShowMarkerModal] = useState(false);

  // Calculated values (per unit)
  const mgBudget = totalQty > 0 ? mgPrice / totalQty : 0;
  const mgActual = totalQty > 0 ? mgActualTotal / totalQty : 0;

  // For Cut stage - cutter's must upload with jscanify
  const isCutStage = stageName === "Cut";
  const [cuttersMustUrl, setCuttersMustUrl] = useState(cutData.cutters_must_url || '');
  const [uploading, setUploading] = useState(false);
  const [scanMode, setScanMode] = useState<'idle' | 'camera' | 'preview'>('idle');
  const [scannedImage, setScannedImage] = useState<string | null>(null);
  const [opencvReady, setOpencvReady] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Process order reordering
  const isProductionProcess = ["Cut", "Sew", "Wash", "Print", "Finish"].includes(stageName);
  const processIconMap: Record<string, string> = { cut: "fa-scissors", sew: "fa-shirt", wash: "fa-droplet", print: "fa-paintbrush", finish: "fa-box" };
  const processNameMap: Record<string, string> = { cut: "Cut", sew: "Sew", wash: "Wash", print: "Print", finish: "Finish" };

  const getInitialOrder = () => {
    try {
      return JSON.parse(cutData.process_order || '["cut","sew","wash","print","finish"]');
    } catch {
      return ["cut", "sew", "wash", "print", "finish"];
    }
  };
  const [processOrder, setProcessOrder] = useState<string[]>(getInitialOrder());
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [showReorder, setShowReorder] = useState(false);

  const handleProcessDragStart = (index: number) => setDraggedIdx(index);
  const handleProcessDragOver = (e: DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIdx === null || draggedIdx === index) return;
    const newOrder = [...processOrder];
    const dragged = newOrder[draggedIdx];
    newOrder.splice(draggedIdx, 1);
    newOrder.splice(index, 0, dragged);
    setProcessOrder(newOrder);
    setDraggedIdx(index);
  };
  const handleProcessDragEnd = () => setDraggedIdx(null);

  const saveProcessOrder = async () => {
    await fetch(`/api/cuts/${cutData.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ process_order: JSON.stringify(processOrder) })
    });
    setShowReorder(false);
    onSaved();
  };

  // Lazy-load OpenCV and jscanify only for Cut stage
  useEffect(() => {
    if (!isCutStage) return;

    // Function to load a script dynamically
    const loadScript = (src: string): Promise<void> => {
      return new Promise((resolve, reject) => {
        // Check if already loaded
        const existing = document.querySelector(`script[src="${src}"]`);
        if (existing) {
          resolve();
          return;
        }
        const script = document.createElement('script');
        script.src = src;
        script.async = true;
        script.onload = () => resolve();
        script.onerror = reject;
        document.head.appendChild(script);
      });
    };

    const loadScanningLibs = async () => {
      try {
        // Load OpenCV first (required by jscanify)
        await loadScript('https://docs.opencv.org/4.7.0/opencv.js');
        // Then load jscanify
        await loadScript('https://cdn.jsdelivr.net/gh/ColonelParrot/jscanify@master/src/jscanify.min.js');

        // Check if OpenCV is ready
        const checkOpencv = () => {
          if (typeof cv !== 'undefined' && cv.Mat) {
            setOpencvReady(true);
          } else {
            setTimeout(checkOpencv, 100);
          }
        };
        checkOpencv();
      } catch (err) {
        console.error('Failed to load scanning libraries:', err);
      }
    };

    loadScanningLibs();

    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, [isCutStage]);

  // Recalculate end date when start date or days change
  const recalculateEndDate = (start: string, numDays: number) => {
    if (start && numDays > 0) {
      const end = new Date(start);
      end.setDate(end.getDate() + numDays);
      setEndDate(end.toISOString().split('T')[0]);
    }
  };

  const handleDaysChange = (newDays: number) => {
    setDays(newDays);
    recalculateEndDate(startDate, newDays);
  };

  const handleStartDateChange = (newStart: string) => {
    setStartDate(newStart);
    recalculateEndDate(newStart, days);
  };

  const startNow = () => {
    const today = new Date().toISOString().split('T')[0];
    setStartDate(today);
    recalculateEndDate(today, days);
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
      setScanMode('camera');
    } catch (err) {
      console.error("Camera error:", err);
      alert("Could not access camera. Please use file upload instead.");
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    processImage(canvas);
  };

  // Direct upload without scanning
  const handleDirectUpload = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("cutId", cutData.id);
      formData.append("field", "cutters_must_url");

      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const result = await res.json();

      if (result.error) {
        console.error("Upload error:", result.error);
        alert("Upload failed: " + result.error);
      } else if (result.url) {
        setCuttersMustUrl(result.url);
      }
    } catch (err) {
      console.error("Upload error:", err);
      alert("Upload failed: " + (err as Error).message);
    } finally {
      setUploading(false);
      if (input) input.value = '';
    }
  };

  // Upload with scanning
  const handleFileUpload = (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const img = new Image();
    img.onload = () => {
      if (!canvasRef.current) return;
      const canvas = canvasRef.current;
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      processImage(canvas);
    };
    img.src = URL.createObjectURL(file);
  };

  const processImage = (canvas: HTMLCanvasElement) => {
    // Stop camera if running
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    try {
      // Use jscanify to extract paper if available
      if (opencvReady && typeof jscanify !== 'undefined') {
        const scanner = new jscanify();
        const resultCanvas = scanner.extractPaper(canvas, 800, 1100);
        setScannedImage(resultCanvas.toDataURL('image/png'));
      } else {
        // Fallback: just use the original image
        setScannedImage(canvas.toDataURL('image/png'));
      }
      setScanMode('preview');
    } catch (err) {
      console.error("Scan error:", err);
      setScannedImage(canvas.toDataURL('image/png'));
      setScanMode('preview');
    }
  };

  const uploadScannedImage = async () => {
    if (!scannedImage) return;
    setUploading(true);
    try {
      // Convert base64 data URL to blob
      const base64Data = scannedImage.split(',')[1];
      const byteCharacters = atob(base64Data);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: 'image/png' });

      // Create a File object with proper name
      const file = new File([blob], "cutters_must.png", { type: 'image/png' });

      const formData = new FormData();
      formData.append("file", file);
      formData.append("cutId", cutData.id);
      formData.append("field", "cutters_must_url");

      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const result = await res.json();

      if (result.error) {
        console.error("Upload error:", result.error);
        alert("Upload failed: " + result.error);
      } else if (result.url) {
        setCuttersMustUrl(result.url);
        setScannedImage(null);
        setScanMode('idle');
      }
    } catch (err) {
      console.error("Upload error:", err);
      alert("Upload failed: " + (err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const retakeScan = () => {
    setScannedImage(null);
    setScanMode('idle');
  };

  // Upload invoice for M&G
  const handleInvoiceUpload = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    setUploadingInvoice(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("cutId", cutData.id);
      formData.append("field", "marking_invoice_url");

      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const result = await res.json();

      if (result.error) {
        alert("Upload failed: " + result.error);
      } else if (result.url) {
        setMgInvoiceUrl(result.url);
      }
    } catch (err) {
      alert("Upload failed: " + (err as Error).message);
    } finally {
      setUploadingInvoice(false);
      if (input) input.value = '';
    }
  };

  // Upload pattern file
  const handlePatternUpload = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    setUploadingPattern(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("cutId", cutData.id);
      formData.append("field", "pattern_url");

      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const result = await res.json();

      if (result.error) {
        alert("Upload failed: " + result.error);
      } else if (result.url) {
        setPatternUrl(result.url);
      }
    } catch (err) {
      alert("Upload failed: " + (err as Error).message);
    } finally {
      setUploadingPattern(false);
      if (input) input.value = '';
    }
  };

  // Upload pattern card
  const handlePatternCardUpload = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    setUploadingPatternCard(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("cutId", cutData.id);
      formData.append("field", "pattern_card_url");

      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const result = await res.json();

      if (result.error) {
        alert("Upload failed: " + result.error);
      } else if (result.url) {
        setPatternCardUrl(result.url);
      }
    } catch (err) {
      alert("Upload failed: " + (err as Error).message);
    } finally {
      setUploadingPatternCard(false);
      if (input) input.value = '';
    }
  };

  const save = async () => {
    const updateData: Record<string, unknown> = {
      id: cutData.id,
      [daysField]: days,
      [stageField]: completed,
      [startDateField]: startDate || null,
      [endDateField]: endDate || null,
      [costField]: cost
    };

    // Add actual cost for production processes
    if (hasActualTracking) {
      // Use effective actual cost (from variants or manual entry)
      updateData[actualField] = effectiveActualCost;
      // Save per-variant costs if any are set
      if (showVariantCosts && Object.keys(variantCosts).length > 0) {
        updateData[variantCostsField] = JSON.stringify(variantCosts);
      } else {
        // Clear variant costs if not using per-variant pricing
        updateData[variantCostsField] = null;
      }
    }

    // Add M&G specific fields
    if (isMGStage) {
      updateData.marking_price = mgPrice;
      updateData.marking_budget = mgBudget;
      updateData.marking_actual = mgActual;
      updateData.marking_actual_total = mgActualTotal;
      updateData.marking_invoice_url = mgInvoiceUrl;
    }

    await fetch("/api/cuts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updateData)
    });
    onSaved();
  };

  // Suppress unused variable warning
  void handleFileUpload;

  return (
    <div class="fixed inset-0 flex items-center justify-center z-50" onClick={onClose}>
      <div class={`bg-white rounded shadow-lg p-3 text-xs ${isCutStage || isMGStage ? 'w-96' : 'w-72'}`} onClick={e => e.stopPropagation()}>
        {/* Cut Info Header */}
        <div class="bg-gray-100 -m-3 mb-2 p-2 rounded-t text-gray-600">
          <div class="flex justify-between">
            <span><b>Cut #:</b> {cutData.cut_number}</span>
            <span><b>Style:</b> {cutData.style}</span>
          </div>
          <div class="flex justify-between">
            <span><b>Style #:</b> {cutData.style_number}</span>
            <span><b>Colors:</b> {cutData.colors}</span>
          </div>
        </div>

        <h3 class="text-sm font-bold mb-2 text-center">{stageName}</h3>

        {/* Budget vs Actual for production processes - hidden if hidePrices is true */}
        {hasActualTracking && !hidePrices ? (
          <div class="mb-2">
            <div class={`grid ${showVariantCosts ? 'grid-cols-2' : 'grid-cols-3'} gap-2 mb-1`}>
              <div>
                <label class="block text-xs text-gray-500">Budget $/Unit</label>
                <input type="number" step="0.01" value={cost} onChange={e => setCost(parseFloat((e.target as HTMLInputElement).value) || 0)} disabled={isLocked} class={`border p-1 w-full rounded text-xs ${isLocked ? 'bg-gray-100' : ''}`} />
              </div>
              {!showVariantCosts && (
                <div>
                  <label class="block text-xs text-gray-500">Actual $/Unit</label>
                  <input type="number" step="0.01" value={actualCost} onChange={e => setActualCost(parseFloat((e.target as HTMLInputElement).value) || 0)} class="border p-1 w-full rounded text-xs" />
                </div>
              )}
              <div>
                <label class="block text-xs text-gray-500">Days</label>
                <input type="number" value={days} onChange={e => handleDaysChange(parseInt((e.target as HTMLInputElement).value) || 0)} class="border p-1 w-full rounded text-xs" />
              </div>
            </div>
            {/* Variance display */}
            {(cost > 0 || effectiveActualCost > 0) && (
              <div class="text-xs flex justify-between bg-gray-50 rounded px-2 py-1">
                <span>
                  Budget Total: <b>${(cost * totalQtyForCalc).toFixed(2)}</b>
                </span>
                <span>
                  Actual Total: <b>${(effectiveActualCost * totalQtyForCalc).toFixed(2)}</b>
                  {showVariantCosts && <span class="text-gray-400 ml-1">(avg)</span>}
                </span>
                <span class={effectiveActualCost <= cost ? 'text-green-600' : 'text-red-600'}>
                  {effectiveActualCost <= cost ? (
                    <><i class="fa-solid fa-arrow-down mr-1"></i>-${((cost - effectiveActualCost) * totalQtyForCalc).toFixed(2)}</>
                  ) : (
                    <><i class="fa-solid fa-arrow-up mr-1"></i>+${((effectiveActualCost - cost) * totalQtyForCalc).toFixed(2)}</>
                  )}
                </span>
              </div>
            )}

            {/* Per-variant costs toggle */}
            {variants.length > 1 && (
              <div class="mt-2 border-t pt-2">
                <button
                  type="button"
                  onClick={() => setShowVariantCosts(!showVariantCosts)}
                  class="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1"
                >
                  <i class={`fa-solid ${showVariantCosts ? 'fa-chevron-down' : 'fa-chevron-right'} text-[10px]`}></i>
                  <i class="fa-solid fa-palette mr-1"></i>
                  {showVariantCosts ? 'Hide' : 'Set'} Per-Variant Costs
                </button>

                {showVariantCosts && (
                  <div class="mt-2 bg-gray-50 rounded p-2 max-h-32 overflow-y-auto">
                    <div class="text-[10px] text-gray-400 mb-1">Set different costs for each variant:</div>
                    {variants.map((variant) => (
                      <div key={variant} class="flex items-center gap-2 mb-1">
                        <span class="text-xs w-24 truncate" title={variant}>{variant}</span>
                        <span class="text-xs text-gray-400">$</span>
                        <input
                          type="number"
                          step="0.01"
                          value={variantCosts[variant] ?? cost}
                          onChange={e => {
                            const val = parseFloat((e.target as HTMLInputElement).value) || 0;
                            setVariantCosts(prev => ({ ...prev, [variant]: val }));
                          }}
                          class="flex-1 border p-1 rounded text-xs text-right"
                          placeholder={cost.toFixed(2)}
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        const newCosts: Record<string, number> = {};
                        variants.forEach(v => { newCosts[v] = cost; });
                        setVariantCosts(newCosts);
                      }}
                      class="text-[10px] text-gray-500 hover:text-gray-700 mt-1"
                    >
                      <i class="fa-solid fa-copy mr-1"></i>Apply default to all
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : hasActualTracking && hidePrices ? (
          /* Show only Days field when prices are hidden */
          <div class="grid grid-cols-1 gap-2 mb-2">
            <div>
              <label class="block text-xs text-gray-500">Days</label>
              <input type="number" value={days} onChange={e => handleDaysChange(parseInt((e.target as HTMLInputElement).value) || 0)} class="border p-1 w-full rounded text-xs" />
            </div>
          </div>
        ) : !hidePrices ? (
          <div class="grid grid-cols-2 gap-2 mb-2">
            <div>
              <label class="block text-xs text-gray-500">$/Unit</label>
              <input type="number" step="0.01" value={cost} onChange={e => setCost(parseFloat((e.target as HTMLInputElement).value) || 0)} disabled={isLocked} class={`border p-1 w-full rounded text-xs ${isLocked ? 'bg-gray-100' : ''}`} />
            </div>
            <div>
              <label class="block text-xs text-gray-500">Days</label>
              <input type="number" value={days} onChange={e => handleDaysChange(parseInt((e.target as HTMLInputElement).value) || 0)} class="border p-1 w-full rounded text-xs" />
            </div>
          </div>
        ) : (
          /* Show only Days field when prices are hidden for non-production processes */
          <div class="grid grid-cols-1 gap-2 mb-2">
            <div>
              <label class="block text-xs text-gray-500">Days</label>
              <input type="number" value={days} onChange={e => handleDaysChange(parseInt((e.target as HTMLInputElement).value) || 0)} class="border p-1 w-full rounded text-xs" />
            </div>
          </div>
        )}

        <div class="grid grid-cols-2 gap-2 mb-2">
          <div>
            <label class="block text-xs text-gray-500">Start</label>
            <input type="date" value={startDate} onChange={e => handleStartDateChange((e.target as HTMLInputElement).value)} class="border p-1 w-full rounded text-xs" />
          </div>
          <div>
            <label class="block text-xs text-gray-500">End {!canEditDates && <span class="text-gray-400">(auto)</span>}</label>
            <input
              type="date"
              value={endDate}
              disabled={!canEditDates}
              onChange={e => setEndDate((e.target as HTMLInputElement).value)}
              class={`border p-1 w-full rounded text-xs ${!canEditDates ? 'bg-gray-50' : ''}`}
            />
          </div>
        </div>

        <div class="flex justify-between items-center mb-3 gap-2">
          {!startDate ? (
            <button
              type="button"
              onClick={startNow}
              disabled={!canStart}
              class={`flex-1 py-2 px-4 rounded font-medium text-sm ${
                canStart
                  ? 'bg-green-500 text-white hover:bg-green-600'
                  : 'bg-gray-200 text-gray-400 cursor-not-allowed'
              }`}
              title={!canStart ? 'Previous process must be completed first' : ''}
            >
              <i class="fa-solid fa-play mr-2"></i>Start Now
            </button>
          ) : (
            <div class="flex-1 text-xs text-gray-500">
              <i class="fa-solid fa-check text-green-500 mr-1"></i>Started {startDate}
            </div>
          )}
          <button
            type="button"
            onClick={() => setCompleted(!completed)}
            disabled={!startDate && !completed}
            class={`flex-1 py-2 px-4 rounded font-medium text-sm ${
              completed
                ? 'bg-blue-500 text-white hover:bg-blue-600'
                : startDate
                  ? 'bg-gray-100 text-gray-700 hover:bg-gray-200 border border-gray-300'
                  : 'bg-gray-100 text-gray-400 cursor-not-allowed'
            }`}
            title={!startDate && !completed ? 'Must start first' : ''}
          >
            <i class={`fa-solid ${completed ? 'fa-check-circle' : 'fa-circle'} mr-2`}></i>
            {completed ? 'Completed' : 'Mark Complete'}
          </button>
        </div>

        {/* M&G specific fields - Actions, Price, Budget, Actual, Invoice */}
        {isMGStage && (
          <div class="border-t pt-2 mt-2">
            {/* M&G Actions - Upload Pattern, Pattern Card, Send Marker Request */}
            <div class="mb-3">
              <div class="text-xs text-gray-600 font-semibold mb-2">M&G Actions</div>

              {/* Action 1: Upload Pattern */}
              <div class="flex items-center gap-2 mb-2">
                <div class="w-24 text-xs text-gray-600">Pattern:</div>
                {patternUrl ? (
                  <div class="flex-1 flex items-center gap-2">
                    <a href={patternUrl} target="_blank" class="text-blue-500 hover:underline text-xs flex items-center gap-1">
                      <i class="fa-solid fa-file-zipper"></i> View Pattern
                    </a>
                    <label class="text-xs text-gray-500 hover:underline cursor-pointer">
                      <i class="fa-solid fa-refresh mr-1"></i>{uploadingPattern ? 'Uploading...' : 'Replace'}
                      <input type="file" accept=".zip,.rar,.dxf,.pdf" class="hidden" onChange={handlePatternUpload} disabled={uploadingPattern} />
                    </label>
                  </div>
                ) : (
                  <label class="flex-1 flex items-center justify-center p-1.5 border-2 border-dashed rounded cursor-pointer hover:border-purple-400 hover:bg-purple-50">
                    <i class="fa-solid fa-upload text-purple-400 mr-2"></i>
                    <span class="text-xs text-gray-500">{uploadingPattern ? 'Uploading...' : 'Upload Pattern (.zip, .dxf)'}</span>
                    <input type="file" accept=".zip,.rar,.dxf,.pdf" class="hidden" onChange={handlePatternUpload} disabled={uploadingPattern} />
                  </label>
                )}
              </div>

              {/* Action 2: Upload Pattern Card */}
              <div class="flex items-center gap-2 mb-2">
                <div class="w-24 text-xs text-gray-600">Pattern Card:</div>
                {patternCardUrl ? (
                  <div class="flex-1 flex items-center gap-2">
                    <a href={patternCardUrl} target="_blank" class="text-blue-500 hover:underline text-xs flex items-center gap-1">
                      <i class="fa-solid fa-image"></i> View Pattern Card
                    </a>
                    <label class="text-xs text-gray-500 hover:underline cursor-pointer">
                      <i class="fa-solid fa-refresh mr-1"></i>{uploadingPatternCard ? 'Uploading...' : 'Replace'}
                      <input type="file" accept="image/*,.pdf" class="hidden" onChange={handlePatternCardUpload} disabled={uploadingPatternCard} />
                    </label>
                  </div>
                ) : (
                  <label class="flex-1 flex items-center justify-center p-1.5 border-2 border-dashed rounded cursor-pointer hover:border-green-400 hover:bg-green-50">
                    <i class="fa-solid fa-image text-green-400 mr-2"></i>
                    <span class="text-xs text-gray-500">{uploadingPatternCard ? 'Uploading...' : 'Upload Pattern Card'}</span>
                    <input type="file" accept="image/*,.pdf" class="hidden" onChange={handlePatternCardUpload} disabled={uploadingPatternCard} />
                  </label>
                )}
              </div>

              {/* Action 3: Send Marker Request */}
              <button
                type="button"
                onClick={() => setShowMarkerModal(true)}
                class="w-full flex items-center justify-center gap-2 p-2 bg-blue-500 text-white rounded hover:bg-blue-600 text-xs font-medium"
              >
                <i class="fa-solid fa-file-pdf"></i>
                Send Marker Request Form
              </button>
            </div>

            <div class="text-xs text-gray-500 mb-1 border-t pt-2">M&G Pricing <span class="text-gray-400">(Total Qty: {totalQty})</span></div>

            <div class="grid grid-cols-2 gap-2 mb-2">
              <div>
                <label class="block text-xs text-gray-500">Budget Total ($)</label>
                <input type="number" step="0.01" value={mgPrice}
                  onChange={e => setMgPrice(parseFloat((e.target as HTMLInputElement).value) || 0)}
                  disabled={isLocked}
                  class={`border p-1 w-full rounded text-xs ${isLocked ? 'bg-gray-100' : ''}`} />
              </div>
              <div>
                <label class="block text-xs text-gray-500">Budget/Unit</label>
                <input type="text" value={`$${mgBudget.toFixed(4)}`} disabled
                  class="border p-1 w-full rounded text-xs bg-gray-50" />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2 mb-2">
              <div>
                <label class="block text-xs text-gray-500">Actual Total ($)</label>
                <input type="number" step="0.01" value={mgActualTotal || ''}
                  placeholder="Enter actual invoice total"
                  onChange={e => setMgActualTotal(parseFloat((e.target as HTMLInputElement).value) || 0)}
                  disabled={isLocked}
                  class={`border p-1 w-full rounded text-xs ${isLocked ? 'bg-gray-100' : ''}`} />
              </div>
              <div>
                <label class="block text-xs text-gray-500">Actual/Unit</label>
                <input type="text" value={`$${mgActual.toFixed(4)}`} disabled
                  class="border p-1 w-full rounded text-xs bg-gray-50" />
              </div>
            </div>

            <div class="border-t pt-2">
              <label class="block text-xs text-gray-500 mb-1">Invoice</label>
              {mgInvoiceUrl ? (
                <div class="flex items-center gap-2">
                  <a href={mgInvoiceUrl} target="_blank" class="text-blue-500 hover:underline text-xs flex items-center gap-1">
                    <i class="fa-solid fa-file-invoice"></i> View Invoice
                  </a>
                  <label class="text-xs text-gray-500 hover:underline cursor-pointer">
                    <i class="fa-solid fa-upload mr-1"></i>{uploadingInvoice ? 'Uploading...' : 'Replace'}
                    <input type="file" accept="image/*,.pdf" class="hidden" onChange={handleInvoiceUpload} disabled={uploadingInvoice} />
                  </label>
                </div>
              ) : (
                <label class="flex items-center justify-center p-2 border-2 border-dashed rounded cursor-pointer hover:border-blue-400 hover:bg-blue-50">
                  <i class="fa-solid fa-upload text-gray-400 mr-2"></i>
                  <span class="text-xs text-gray-500">{uploadingInvoice ? 'Uploading...' : 'Upload Invoice'}</span>
                  <input type="file" accept="image/*,.pdf" class="hidden" onChange={handleInvoiceUpload} disabled={uploadingInvoice} />
                </label>
              )}
            </div>
          </div>
        )}

        {/* Marker Request Modal */}
        {showMarkerModal && (
          <MarkerRequestModal
            cutData={cutData}
            onClose={() => setShowMarkerModal(false)}
            onSaved={() => {
              setShowMarkerModal(false);
              onSaved();
            }}
          />
        )}

        {/* Cutter's Must section - only for Cut stage with jscanify */}
        {isCutStage && (
          <div class="border-t pt-2 mt-2">
            <label class="block text-xs text-gray-500 mb-1">
              Cutter's Must
              {!opencvReady && <span class="ml-2 text-yellow-600"><i class="fa-solid fa-spinner fa-spin"></i> Loading scanner...</span>}
            </label>

            {/* Already uploaded */}
            {cuttersMustUrl && scanMode === 'idle' && (
              <div class="flex items-center gap-2">
                <img src={cuttersMustUrl} alt="Cutter's Must" class="h-16 border rounded cursor-pointer" onClick={() => globalThis.open(cuttersMustUrl, '_blank')} />
                <div class="flex flex-col gap-1">
                  <button type="button" onClick={startCamera} class="text-xs text-blue-500 hover:underline">
                    <i class="fa-solid fa-camera mr-1"></i>Scan
                  </button>
                  <label class="text-xs text-gray-500 hover:underline cursor-pointer">
                    <i class="fa-solid fa-upload mr-1"></i>{uploading ? 'Uploading...' : 'Replace'}
                    <input type="file" accept="image/*" class="hidden" onChange={handleDirectUpload} disabled={uploading} />
                  </label>
                </div>
              </div>
            )}

            {/* No image yet - show options */}
            {!cuttersMustUrl && scanMode === 'idle' && (
              <div class="space-y-2">
                <div class="flex gap-2">
                  <button type="button" onClick={startCamera}
                    class="flex-1 flex flex-col items-center justify-center p-3 border-2 border-dashed rounded cursor-pointer hover:border-blue-400 hover:bg-blue-50">
                    <i class="fa-solid fa-camera text-gray-400 text-xl mb-1"></i>
                    <span class="text-xs text-gray-500">Scan Doc</span>
                  </button>
                  <label class="flex-1 flex flex-col items-center justify-center p-3 border-2 border-dashed rounded cursor-pointer hover:border-green-400 hover:bg-green-50">
                    <i class="fa-solid fa-upload text-gray-400 text-xl mb-1"></i>
                    <span class="text-xs text-gray-500">{uploading ? 'Uploading...' : 'Upload'}</span>
                    <input type="file" accept="image/*" class="hidden" onChange={handleDirectUpload} disabled={uploading} />
                  </label>
                </div>
              </div>
            )}

            {/* Camera mode */}
            {scanMode === 'camera' && (
              <div class="relative bg-black rounded overflow-hidden">
                <video ref={videoRef} autoPlay playsInline class="w-full max-h-40 object-contain" />
                <div class="absolute bottom-2 left-0 right-0 flex justify-center gap-2">
                  <button type="button" onClick={capturePhoto}
                    class="w-10 h-10 bg-white rounded-full border-2 border-gray-300 hover:border-blue-500 flex items-center justify-center">
                    <i class="fa-solid fa-camera text-gray-700"></i>
                  </button>
                  <button type="button" onClick={retakeScan}
                    class="w-10 h-10 bg-gray-200 rounded-full flex items-center justify-center">
                    <i class="fa-solid fa-times text-gray-600"></i>
                  </button>
                </div>
              </div>
            )}

            {/* Preview mode */}
            {scanMode === 'preview' && scannedImage && (
              <div>
                <div class="bg-gray-100 rounded p-1 mb-2">
                  <img src={scannedImage} alt="Scanned" class="max-h-32 mx-auto" />
                </div>
                <div class="flex justify-end gap-2">
                  <button type="button" onClick={retakeScan} class="px-2 py-1 border rounded text-xs">Retake</button>
                  <button type="button" onClick={uploadScannedImage} disabled={uploading}
                    class="px-2 py-1 bg-green-500 text-white rounded text-xs disabled:opacity-50">
                    {uploading ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            )}

            <canvas ref={canvasRef} class="hidden" />
          </div>
        )}

        {/* Reorder Processes Section - only show for production processes */}
        {isProductionProcess && (
          <div class="border-t pt-2 mt-2">
            <button type="button" onClick={() => setShowReorder(!showReorder)} class="text-xs text-gray-600 hover:text-gray-800 flex items-center gap-1">
              <i class="fa-solid fa-grip-vertical"></i>
              {showReorder ? 'Hide' : 'Reorder'} Processes
              <i class={`fa-solid ${showReorder ? 'fa-chevron-up' : 'fa-chevron-down'} text-[10px]`}></i>
            </button>

            {showReorder && (
              <div class="mt-2 bg-gray-50 rounded p-2">
                <div class="text-[10px] text-gray-400 mb-1">Drag to reorder:</div>
                {processOrder.map((procId, idx) => (
                  <div
                    key={procId}
                    draggable
                    onDragStart={() => handleProcessDragStart(idx)}
                    onDragOver={(e) => handleProcessDragOver(e as DragEvent, idx)}
                    onDragEnd={handleProcessDragEnd}
                    class={`flex items-center gap-2 p-1.5 mb-1 bg-white rounded border cursor-move ${draggedIdx === idx ? 'bg-blue-100 border-blue-400' : ''}`}
                  >
                    <i class="fa-solid fa-grip-vertical text-gray-400 text-[10px]"></i>
                    <span class="w-4 h-4 flex items-center justify-center text-[10px] bg-gray-200 rounded">{idx + 1}</span>
                    <i class={`fa-solid ${processIconMap[procId]} text-gray-600 text-[10px]`}></i>
                    <span class="text-xs">{processNameMap[procId]}</span>
                  </div>
                ))}
                <button type="button" onClick={saveProcessOrder} class="mt-1 px-2 py-1 bg-green-500 text-white rounded text-xs w-full">
                  Save Order
                </button>
              </div>
            )}
          </div>
        )}

        <div class="flex justify-end gap-1 mt-2">
          <button type="button" onClick={onClose} class="px-2 py-1 border rounded text-xs">Cancel</button>
          <button type="button" onClick={save} class="px-2 py-1 bg-blue-500 text-white rounded text-xs">Save</button>
        </div>
      </div>
    </div>
  );
}
