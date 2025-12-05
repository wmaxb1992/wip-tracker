import { useEffect, useRef, useState } from "preact/hooks";
import { Cut, Development } from "../utils/supabase.ts";
import Footer from "./components/Footer.tsx";
import MobileCardView from "./components/MobileCardView.tsx";
import UploadModal from "./components/UploadModal.tsx";
import SizeMatrixModal from "./components/SizeMatrixModal.tsx";
import ProcessModal from "./components/ProcessModal.tsx";
import BomModal from "./components/BomModal.tsx";
import AddCutModal from "./components/AddCutModal.tsx";
import ImportModal from "./components/ImportModal.tsx";
import MarkerRequestModal from "./components/MarkerRequestModal.tsx";
import AddDevelopmentModal from "./components/AddDevelopmentModal.tsx";

interface DataTableProps {
  initialCuts: Cut[];
  isAdmin: boolean;
}

declare global {
  interface Window {
    // deno-lint-ignore no-explicit-any
    Tabulator: any;
    // deno-lint-ignore no-explicit-any
    jspdf: any;
    // deno-lint-ignore no-explicit-any
    refreshTableData: () => Promise<void>;
    // deno-lint-ignore no-explicit-any
    THREE: any;
    // deno-lint-ignore no-explicit-any
    DxfParser: any;
    // deno-lint-ignore no-explicit-any
    ThreeDxf: any;
  }
}

export default function DataTable({ initialCuts, isAdmin: _isAdmin }: DataTableProps) {
  const tableRef = useRef<HTMLDivElement>(null);
  // deno-lint-ignore no-explicit-any
  const tableInstanceRef = useRef<any>(null);
  const activeTabRef = useRef<"development" | "production" | "completed">("production");
  const [cuts, setCuts] = useState<Cut[]>(initialCuts);
  // deno-lint-ignore no-explicit-any
  const [table, setTable] = useState<any>(null);
  const [tableReady, setTableReady] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showSizeModal, setShowSizeModal] = useState(false);
  const [showProcessModal, setShowProcessModal] = useState(false);
  const [showAddCutModal, setShowAddCutModal] = useState(false);
  const [editCutData, setEditCutData] = useState<Cut | null>(null);
  const [showBomModal, setShowBomModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showMarkerRequestModal, setShowMarkerRequestModal] = useState(false);
  const [markerRequestCutData, setMarkerRequestCutData] = useState<Cut | null>(null);
  const [currentCutId, setCurrentCutId] = useState<string | null>(null);
  const [currentField, setCurrentField] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [bomData, setBomData] = useState<Cut | null>(null);
  // Start as null (unknown) until we check on client side
  const [isMobile, setIsMobile] = useState<boolean | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [activeTab, setActiveTab] = useState<"development" | "production" | "completed">("production");
  const [selectedRows, setSelectedRows] = useState<string[]>([]);
  // Development state
  const [developments, setDevelopments] = useState<Development[]>([]);
  const [showAddDevelopmentModal, setShowAddDevelopmentModal] = useState(false);
  const [editDevelopmentData, setEditDevelopmentData] = useState<Development | null>(null);
  // deno-lint-ignore no-explicit-any
  const [devTable, setDevTable] = useState<any>(null);
  // Context menu state
  const [contextMenu, setContextMenu] = useState<{x: number, y: number, cut: Cut | null, development: Development | null} | null>(null);
  // Activity log modal state
  const [showActivityLog, setShowActivityLog] = useState(false);
  const [activityLogData, setActivityLogData] = useState<{entityType: string, entityId: string, entityName: string} | null>(null);
  // deno-lint-ignore no-explicit-any
  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const devTableRef = useRef<HTMLDivElement>(null);

  // Role-based access control
  type UserRole = "admin" | "viewer" | "marking" | "materials" | "cut" | "sew" | "wash" | "print" | "finish";
  const [currentRole, setCurrentRole] = useState<UserRole>("admin");
  const [showRightSidebar, setShowRightSidebar] = useState(false);
  const [contractorFilter, setContractorFilter] = useState("");

  // Login state
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [currentUser, setCurrentUser] = useState<{username: string, name: string, role: UserRole} | null>(null);
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  // User accounts (in production, this would be in Supabase)
  const users: Record<string, {password: string, name: string, role: UserRole}> = {
    "max": { password: "max", name: "Max", role: "admin" },
    "renee": { password: "renee", name: "Renee", role: "viewer" as UserRole },
  };

  const handleLogin = () => {
    const user = users[loginUsername.toLowerCase()];
    if (user && user.password === loginPassword) {
      setCurrentUser({ username: loginUsername.toLowerCase(), name: user.name, role: user.role });
      setCurrentRole(user.role);
      setIsLoggedIn(true);
      setLoginError("");
      // Save to localStorage
      localStorage.setItem("wip_user", JSON.stringify({ username: loginUsername.toLowerCase(), name: user.name, role: user.role }));
    } else {
      setLoginError("Invalid username or password");
    }
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    setCurrentUser(null);
    setCurrentRole("admin");
    setLoginUsername("");
    setLoginPassword("");
    localStorage.removeItem("wip_user");
  };

  // Check for saved session on mount
  useEffect(() => {
    const savedUser = localStorage.getItem("wip_user");
    if (savedUser) {
      try {
        const user = JSON.parse(savedUser);
        setCurrentUser(user);
        setCurrentRole(user.role);
        setIsLoggedIn(true);
      } catch {
        localStorage.removeItem("wip_user");
      }
    }
  }, []);

  // Role configuration - what each role can see
  const roleConfig: Record<UserRole, { name: string; icon: string; color: string; visibleStages: string[]; hideCosts: boolean; hideInvoice: boolean; hideCog: boolean; hideMargin: boolean; visibleProcessPrices: string[] }> = {
    admin: { name: "Admin", icon: "fa-crown", color: "#f59e0b", visibleStages: ["all"], hideCosts: false, hideInvoice: false, hideCog: false, hideMargin: false, visibleProcessPrices: ["all"] },
    viewer: { name: "Viewer", icon: "fa-eye", color: "#6b7280", visibleStages: ["all"], hideCosts: false, hideInvoice: true, hideCog: true, hideMargin: true, visibleProcessPrices: ["cut", "sew", "finish"] },
    marking: { name: "M&G", icon: "fa-ruler", color: "#6366f1", visibleStages: ["marking"], hideCosts: true, hideInvoice: true, hideCog: true, hideMargin: true, visibleProcessPrices: [] },
    materials: { name: "Materials", icon: "fa-boxes-stacked", color: "#8b5cf6", visibleStages: ["materials"], hideCosts: true, hideInvoice: true, hideCog: true, hideMargin: true, visibleProcessPrices: [] },
    cut: { name: "Cutting", icon: "fa-scissors", color: "#ec4899", visibleStages: ["cut"], hideCosts: true, hideInvoice: true, hideCog: true, hideMargin: true, visibleProcessPrices: ["cut"] },
    sew: { name: "Sewing", icon: "fa-shirt", color: "#14b8a6", visibleStages: ["sew"], hideCosts: true, hideInvoice: true, hideCog: true, hideMargin: true, visibleProcessPrices: ["sew"] },
    wash: { name: "Washing", icon: "fa-droplet", color: "#3b82f6", visibleStages: ["wash"], hideCosts: true, hideInvoice: true, hideCog: true, hideMargin: true, visibleProcessPrices: ["wash"] },
    print: { name: "Printing", icon: "fa-paintbrush", color: "#f97316", visibleStages: ["print"], hideCosts: true, hideInvoice: true, hideCog: true, hideMargin: true, visibleProcessPrices: ["print"] },
    finish: { name: "Finishing", icon: "fa-box", color: "#22c55e", visibleStages: ["finish"], hideCosts: true, hideInvoice: true, hideCog: true, hideMargin: true, visibleProcessPrices: ["finish"] },
  };


  // Keep refs in sync
  useEffect(() => { tableInstanceRef.current = table; }, [table]);
  useEffect(() => { activeTabRef.current = activeTab; }, [activeTab]);
  const selectedRowsRef = useRef<string[]>([]);
  useEffect(() => { selectedRowsRef.current = selectedRows; }, [selectedRows]);

  // Function to refresh data from the server (uses refs to avoid stale closures)
  const refreshData = async () => {
    try {
      // Add cache-busting to ensure fresh data
      const res = await fetch("/api/cuts?t=" + Date.now(), { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setCuts(data);
        // Update table data if table exists (use ref for latest instance)
        const tbl = tableInstanceRef.current;
        if (tbl) {
          await tbl.replaceData(data);
          // Force redraw all rows to update custom formatters
          tbl.redraw(true);
          // Reapply filter based on current tab (use ref for latest value)
          if (activeTabRef.current === "development") {
            tbl.setFilter(() => false); // Hide all cuts on development tab
          } else if (activeTabRef.current === "production") {
            tbl.setFilter((row: Cut) => row.status !== "Complete");
          } else {
            tbl.setFilter((row: Cut) => row.status === "Complete");
          }
        }
      }
    } catch (err) {
      console.error("Failed to refresh data:", err);
    }
  };

  // Expose refreshData globally so event handlers can always access the latest version
  useEffect(() => {
    window.refreshTableData = refreshData;
  }, []);

  // Function to refresh developments data
  const refreshDevelopments = async () => {
    try {
      const res = await fetch("/api/developments?t=" + Date.now(), { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setDevelopments(data);
        if (devTable) {
          await devTable.replaceData(data);
          devTable.redraw(true);
        }
      }
    } catch (err) {
      console.error("Failed to refresh developments:", err);
    }
  };

  // Load developments on mount
  useEffect(() => {
    refreshDevelopments();
  }, []);

  // Detect mobile screen size on mount and resize
  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
    };
    // Check immediately on mount
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Handle table initialization/destruction based on isMobile
  useEffect(() => {
    if (isMobile === null) return; // Wait until we know

    const handleViewChange = async () => {
      // Destroy table when switching to mobile
      if (isMobile && table) {
        table.destroy();
        setTable(null);
        setTableReady(false);
      }
      // Load scripts and reinitialize table when on desktop
      if (!isMobile && !table) {
        // Load Tabulator if not loaded
        if (!window.Tabulator) {
          // Load Tabulator CSS
          if (!document.querySelector('link[href*="tabulator"]')) {
            const link = document.createElement("link");
            link.rel = "stylesheet";
            link.href = "https://unpkg.com/tabulator-tables@5.5.0/dist/css/tabulator.min.css";
            document.head.appendChild(link);
          }
          await loadScript("https://unpkg.com/tabulator-tables@5.5.0/dist/js/tabulator.min.js");
        }
        if (!window.jspdf) {
          await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js");
          await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.1/jspdf.plugin.autotable.min.js");
        }
        initTable();
      }
    };
    handleViewChange();
  }, [isMobile, table]);

  // Initialize development table when switching to development tab
  useEffect(() => {
    if (activeTab === "development" && !devTable && window.Tabulator && devTableRef.current) {
      initDevTable();
    }
  }, [activeTab, devTable]);

  // Refresh development table data when developments change
  useEffect(() => {
    if (devTable && developments.length > 0) {
      devTable.replaceData(developments);
    }
  }, [developments, devTable]);

  // Use a ref to track the current role for buildColumns (avoids stale closures)
  const currentRoleRef = useRef<UserRole>(currentRole);
  useEffect(() => { currentRoleRef.current = currentRole; }, [currentRole]);

  // Reinitialize table when role changes (to update column visibility)
  useEffect(() => {
    if (currentRole && table && isLoggedIn) {
      // Destroy existing table and reinitialize with new columns
      table.destroy();
      setTable(null);
      // Small delay to allow state to update, then reinitialize
      setTimeout(() => {
        initTable();
      }, 100);
    }
  }, [currentRole, isLoggedIn]);

  // Initialize table after login (since table container doesn't exist before login)
  useEffect(() => {
    if (isLoggedIn && !table && tableRef.current && window.Tabulator) {
      // Make sure the ref is updated before initializing
      currentRoleRef.current = currentRole;
      // Small delay to ensure DOM is ready
      setTimeout(() => {
        initTable();
      }, 100);
    }
  }, [isLoggedIn, table]);

  const toggleLock = () => {
    if (isLocked) {
      const password = prompt("Enter password to unlock:");
      if (password === "admin") {
        setIsLocked(false);
      } else if (password !== null) {
        alert("Incorrect password");
      }
    } else {
      setIsLocked(true);
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger shortcuts when typing in inputs
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') {
        // Allow Escape to blur inputs
        if (e.key === 'Escape') {
          target.blur();
        }
        return;
      }

      // Cmd/Ctrl + N = New item (Cut or Development based on active tab)
      if ((e.metaKey || e.ctrlKey) && e.key === 'n') {
        e.preventDefault();
        if (activeTab === 'development') {
          setShowAddDevelopmentModal(true);
        } else {
          setShowAddCutModal(true);
        }
      }

      // Cmd/Ctrl + F = Focus search
      if ((e.metaKey || e.ctrlKey) && e.key === 'f') {
        e.preventDefault();
        const searchInput = document.querySelector('input[placeholder="Search..."]') as HTMLInputElement;
        if (searchInput) searchInput.focus();
      }

      // Cmd/Ctrl + 1 = Development tab
      if ((e.metaKey || e.ctrlKey) && e.key === '1') {
        e.preventDefault();
        setActiveTab('development');
        if (table) table.setFilter(() => false);
      }

      // Cmd/Ctrl + 2 = Production tab
      if ((e.metaKey || e.ctrlKey) && e.key === '2') {
        e.preventDefault();
        setActiveTab('production');
        if (table) table.setFilter((data: Cut) => data.status !== 'Complete');
      }

      // Cmd/Ctrl + 3 = Completed tab
      if ((e.metaKey || e.ctrlKey) && e.key === '3') {
        e.preventDefault();
        setActiveTab('completed');
        if (table) table.setFilter((data: Cut) => data.status === 'Complete');
      }

      // Escape = Close any open modal or context menu
      if (e.key === 'Escape') {
        setContextMenu(null);
        setShowAddCutModal(false);
        setShowAddDevelopmentModal(false);
        setShowBomModal(false);
        setShowSizeModal(false);
        setShowProcessModal(false);
        setShowUploadModal(false);
        setShowImportModal(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [activeTab, table]);

  // Close context menu when clicking outside
  useEffect(() => {
    const handleClickOutside = () => setContextMenu(null);
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  useEffect(() => {
    // Load external scripts
    const loadScripts = async () => {
      // Load Font Awesome (needed for both mobile and desktop)
      if (!document.querySelector('link[href*="fontawesome"]')) {
        const fa = document.createElement("link");
        fa.rel = "stylesheet";
        fa.href = "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css";
        document.head.appendChild(fa);
      }

      // Only load Tabulator on desktop
      if (window.innerWidth >= 768) {
        // Load Tabulator CSS
        if (!document.querySelector('link[href*="tabulator"]')) {
          const link = document.createElement("link");
          link.rel = "stylesheet";
          link.href = "https://unpkg.com/tabulator-tables@5.5.0/dist/css/tabulator.min.css";
          document.head.appendChild(link);
        }

        // Load Tabulator JS
        if (!window.Tabulator) {
          await loadScript("https://unpkg.com/tabulator-tables@5.5.0/dist/js/tabulator.min.js");
        }

        // Load jsPDF
        if (!window.jspdf) {
          await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js");
          await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.1/jspdf.plugin.autotable.min.js");
        }

        initTable();
      }
    };

    loadScripts();
  }, []);

  // Reinitialize table when lock state changes
  useEffect(() => {
    if (table) {
      table.destroy();
      initTable();
    }
  }, [isLocked]);

  const loadScript = (src: string): Promise<void> => {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = () => resolve();
      script.onerror = reject;
      document.head.appendChild(script);
    });
  };

  const initTable = () => {
    if (!tableRef.current || !window.Tabulator) return;

    const columns = buildColumns();

    const tbl = new window.Tabulator(tableRef.current, {
      data: cuts,
      layout: "fitDataStretch",
      height: "100%",
      columns: columns,
      rowHeight: 30,
      initialSort: [{ column: "cut_number", dir: "asc" }],
      // Performance optimizations
      renderHorizontal: "virtual", // Virtual DOM for horizontal scrolling
      renderVertical: "virtual", // Virtual DOM for vertical scrolling
      progressiveRender: true, // Render visible rows first
      progressiveRenderSize: 20, // Render 20 rows at a time
      progressiveRenderMargin: 100, // Pre-render 100px margin
      reactiveData: true, // Enable reactive data updates
      rowFormatter: function(row: any) {
        const el = row.getElement();
        el.style.minHeight = "30px";
        el.style.height = "30px";

        // Add status color to row based on due date
        const data = row.getData();
        if (data.due_date) {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const dueDate = new Date(data.due_date);
          dueDate.setHours(0, 0, 0, 0);
          const diffDays = Math.ceil((dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

          // Use inset box-shadow for left border + bottom border in darker hue
          if (diffDays < 0) {
            el.style.boxShadow = "inset 4px 0 0 0 #ef4444"; // red - overdue
            el.style.backgroundColor = "rgba(239, 68, 68, 0.05)";
            el.style.borderBottom = "1px solid rgba(239, 68, 68, 0.3)";
          } else if (diffDays === 0) {
            el.style.boxShadow = "inset 4px 0 0 0 #ef4444"; // red - due today
            el.style.backgroundColor = "rgba(239, 68, 68, 0.05)";
            el.style.borderBottom = "1px solid rgba(239, 68, 68, 0.3)";
          } else if (diffDays <= 3) {
            el.style.boxShadow = "inset 4px 0 0 0 #f97316"; // orange - urgent
            el.style.backgroundColor = "rgba(249, 115, 22, 0.03)";
            el.style.borderBottom = "1px solid rgba(249, 115, 22, 0.25)";
          } else if (diffDays <= 7) {
            el.style.boxShadow = "inset 4px 0 0 0 #eab308"; // yellow - at risk
            el.style.backgroundColor = "rgba(234, 179, 8, 0.03)";
            el.style.borderBottom = "1px solid rgba(234, 179, 8, 0.25)";
          } else {
            el.style.boxShadow = "inset 4px 0 0 0 #22c55e"; // green - on time
            el.style.borderBottom = "1px solid rgba(34, 197, 94, 0.2)";
          }
        } else {
          // No due date - default light gray border
          el.style.borderBottom = "1px solid #e5e7eb";
        }
      }
    });

    // Mark table as ready once built and add drag handlers
    tbl.on("tableBuilt", () => {
      setTableReady(true);

      // Apply initial filter to show "Production" cuts (all non-complete cuts)
      tbl.setFilter((data: Cut) => data.status !== "Complete");

      // Add drag and drop handlers for process reordering (works when unlocked)
      if (tableRef.current) {
        let dragState: { rowId: string; fromPos: number } | null = null;

        tableRef.current.addEventListener('dragstart', (e: DragEvent) => {
          const target = (e.target as HTMLElement).closest('.process-drag-cell') as HTMLElement;
          if (!target) return;
          const rowId = target.dataset.rowId;
          const position = parseInt(target.dataset.position || '0');
          if (rowId) {
            dragState = { rowId, fromPos: position };
            target.style.opacity = '0.5';
          }
        });

        tableRef.current.addEventListener('dragover', (e: DragEvent) => {
          const target = (e.target as HTMLElement).closest('.process-drag-cell') as HTMLElement;
          if (!target || !dragState) return;
          if (target.dataset.rowId === dragState.rowId) {
            e.preventDefault();
            target.style.background = '#e0f2fe';
          }
        });

        tableRef.current.addEventListener('dragleave', (e: DragEvent) => {
          const target = (e.target as HTMLElement).closest('.process-drag-cell') as HTMLElement;
          if (target) target.style.background = '';
        });

        tableRef.current.addEventListener('drop', async (e: DragEvent) => {
          e.preventDefault();
          const target = (e.target as HTMLElement).closest('.process-drag-cell') as HTMLElement;
          if (!target || !dragState) {
            console.log('Drop: no target or dragState');
            return;
          }
          target.style.background = '';

          const rowId = target.dataset.rowId;
          const toPos = parseInt(target.dataset.position || '0');
          console.log('Drop:', { rowId, toPos, dragState });

          if (rowId !== dragState.rowId) {
            console.log('Drop: different row, ignoring');
            dragState = null;
            return;
          }

          if (toPos === dragState.fromPos) {
            console.log('Drop: same position, ignoring');
            dragState = null;
            return;
          }

          // Find the row by searching through all rows
          const allRows = tbl.getRows();
          const row = allRows.find((r: any) => r.getData().id === rowId);
          if (!row) {
            console.log('Drop: row not found for id', rowId);
            dragState = null;
            return;
          }

          const data = row.getData();
          let order: string[];
          try {
            order = JSON.parse(data.process_order || '["cut","sew","wash","print","finish"]');
          } catch {
            order = ["cut", "sew", "wash", "print", "finish"];
          }

          console.log('Before reorder:', order);
          const [moved] = order.splice(dragState.fromPos, 1);
          order.splice(toPos, 0, moved);
          console.log('After reorder:', order);

          await fetch(`/api/cuts/${rowId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ process_order: JSON.stringify(order) })
          });

          row.update({ process_order: JSON.stringify(order) });
          dragState = null;
        });

        tableRef.current.addEventListener('dragend', (e: DragEvent) => {
          const target = (e.target as HTMLElement).closest('.process-drag-cell') as HTMLElement;
          if (target) target.style.opacity = '1';
          dragState = null;
        });
      }
    });

    // Handle cell edits
    tbl.on("cellEdited", async (cell: any) => {
      const field = cell.getField();
      const value = cell.getValue();
      const id = cell.getRow().getData().id;

      await fetch("/api/cuts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, [field]: value })
      });
    });

    tableInstanceRef.current = tbl;
    setTable(tbl);

    // Add select-all checkbox handler after table is built
    setTimeout(() => {
      const selectAllCheckbox = document.getElementById('select-all-checkbox') as HTMLInputElement;
      if (selectAllCheckbox) {
        selectAllCheckbox.addEventListener('change', () => {
          const visibleRows = tbl.getRows("visible");
          const allCheckboxes = document.querySelectorAll('.row-select-checkbox') as NodeListOf<HTMLInputElement>;
          if (selectAllCheckbox.checked) {
            const allIds = visibleRows.map((row: any) => row.getData().id);
            setSelectedRows(allIds);
            allCheckboxes.forEach(cb => cb.checked = true);
          } else {
            setSelectedRows([]);
            allCheckboxes.forEach(cb => cb.checked = false);
          }
        });
      }
    }, 100);

    // Add right-click context menu handler
    tbl.on("rowContext", (e: MouseEvent, row: any) => {
      e.preventDefault();
      const cutData = row.getData() as Cut;
      setContextMenu({ x: e.clientX, y: e.clientY, cut: cutData, development: null });
    });
  };

  // Initialize development table
  const initDevTable = () => {
    if (!devTableRef.current || !window.Tabulator) return;

    // Helper to create cost column pair (budget/actual)
    const costColumnPair = (title: string, budgetField: string, actualField: string) => ([
      {
        title: `${title} Bud`, field: budgetField, width: 80, hozAlign: "right", editor: "number",
        formatter: "money", formatterParams: { symbol: "$", precision: 0 }
      },
      {
        title: `${title} Act`, field: actualField, width: 80, hozAlign: "right", editor: "number",
        formatter: (cell: any) => {
          const actual = cell.getValue() || 0;
          const budget = cell.getRow().getData()[budgetField] || 0;
          const color = actual > budget ? "#ef4444" : actual < budget ? "#22c55e" : "#333";
          return `<span style="color:${color};">$${actual.toFixed(0)}</span>`;
        }
      }
    ]);

    const devColumns = [
      // Identity columns
      { title: "Style Name", field: "style_name", frozen: true, width: 160, editor: "input" },
      { title: "Style #", field: "style_number", width: 100, editor: "input" },
      { title: "Brand", field: "brand", width: 100, editor: "list", editorParams: { values: ["Clementine", "Rad-ish", "Other"] } },
      // Design files
      {
        title: "DXF", field: "dxf", width: 50, hozAlign: "center",
        formatter: (cell: any) => cell.getValue() ? '<i class="fa-solid fa-file text-blue-500"></i>' : '<i class="fa-solid fa-upload text-gray-300"></i>',
      },
      {
        title: "Pattern", field: "pattern_card", width: 60, hozAlign: "center",
        formatter: (cell: any) => cell.getValue() ? '<i class="fa-solid fa-file-image text-blue-500"></i>' : '<i class="fa-solid fa-upload text-gray-300"></i>',
      },
      {
        title: "Tech Pack", field: "tech_pack", width: 70, hozAlign: "center",
        formatter: (cell: any) => cell.getValue() ? '<i class="fa-solid fa-file-lines text-blue-500"></i>' : '<i class="fa-solid fa-upload text-gray-300"></i>',
      },
      {
        title: "BOM", field: "development_bom", width: 50, hozAlign: "center",
        formatter: (cell: any) => cell.getValue() ? '<i class="fa-solid fa-list-check text-blue-500"></i>' : '<i class="fa-solid fa-upload text-gray-300"></i>',
      },
      // Cost columns - Budget vs Actual
      ...costColumnPair("Pattern", "pattern_fee_budget", "pattern_fee_actual"),
      ...costColumnPair("Sew", "sample_sew_budget", "sample_sew_actual"),
      ...costColumnPair("Fabric", "fabric_cost_budget", "fabric_cost_actual"),
      ...costColumnPair("Material", "material_cost_budget", "material_cost_actual"),
      ...costColumnPair("Wash", "wash_cost_budget", "wash_cost_actual"),
      ...costColumnPair("Other", "other_fees_budget", "other_fees_actual"),
      // Total Dev Cost (calculated)
      {
        title: "Total Bud", field: "total_budget", width: 85, hozAlign: "right",
        formatter: (cell: any) => {
          const d = cell.getRow().getData();
          const total = (d.pattern_fee_budget || 0) + (d.sample_sew_budget || 0) + (d.fabric_cost_budget || 0) +
                        (d.material_cost_budget || 0) + (d.wash_cost_budget || 0) + (d.other_fees_budget || 0);
          return `<strong>$${total.toFixed(0)}</strong>`;
        }
      },
      {
        title: "Total Act", field: "total_actual", width: 85, hozAlign: "right",
        formatter: (cell: any) => {
          const d = cell.getRow().getData();
          const totalBud = (d.pattern_fee_budget || 0) + (d.sample_sew_budget || 0) + (d.fabric_cost_budget || 0) +
                           (d.material_cost_budget || 0) + (d.wash_cost_budget || 0) + (d.other_fees_budget || 0);
          const totalAct = (d.pattern_fee_actual || 0) + (d.sample_sew_actual || 0) + (d.fabric_cost_actual || 0) +
                           (d.material_cost_actual || 0) + (d.wash_cost_actual || 0) + (d.other_fees_actual || 0);
          const color = totalAct > totalBud ? "#ef4444" : totalAct < totalBud ? "#22c55e" : "#333";
          return `<strong style="color:${color};">$${totalAct.toFixed(0)}</strong>`;
        }
      },
      // Pricing & Margin
      { title: "Target $", field: "target_cost", width: 80, hozAlign: "right", editor: "number", formatter: "money", formatterParams: { symbol: "$", precision: 2 } },
      { title: "Sell $", field: "sell_price", width: 80, hozAlign: "right", editor: "number", formatter: "money", formatterParams: { symbol: "$", precision: 2 } },
      {
        title: "Margin %", field: "margin", width: 80, hozAlign: "center",
        formatter: (cell: any) => {
          const d = cell.getRow().getData();
          const sellPrice = d.sell_price || 0;
          const targetCost = d.target_cost || 0;
          if (sellPrice === 0) return "-";
          const margin = ((sellPrice - targetCost) / sellPrice) * 100;
          const color = margin >= 50 ? "#22c55e" : margin >= 30 ? "#f97316" : "#ef4444";
          return `<span style="color:${color};font-weight:600;">${margin.toFixed(1)}%</span>`;
        }
      },
      // Timeline
      { title: "Start", field: "start_date", width: 100, editor: "date" },
      { title: "Due", field: "due_date", width: 100, editor: "date" },
      {
        title: "Days", field: "days_remaining", width: 55, hozAlign: "center",
        formatter: (cell: any) => {
          const dueDate = cell.getRow().getData().due_date;
          if (!dueDate) return "-";
          const days = Math.ceil((new Date(dueDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
          const color = days < 0 ? "#ef4444" : days <= 3 ? "#f97316" : days <= 7 ? "#eab308" : "#22c55e";
          return `<span style="color:${color};font-weight:600;">${days}</span>`;
        }
      },
      // Sample stages with progress indicator
      {
        title: "SMS", field: "stage_sms_sample", width: 50, hozAlign: "center",
        formatter: (cell: any) => cell.getValue() ? '<i class="fa-solid fa-check" style="color:#22c55e;"></i>' : '<i class="fa-regular fa-circle" style="color:#d1d5db;"></i>',
        cellClick: async (_e: any, cell: any) => {
          const row = cell.getRow();
          const id = row.getData().id;
          const newVal = !cell.getValue();
          await fetch("/api/developments", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, stage_sms_sample: newVal }) });
          row.update({ stage_sms_sample: newVal });
        }
      },
      {
        title: "PPS", field: "stage_pps", width: 50, hozAlign: "center",
        formatter: (cell: any) => cell.getValue() ? '<i class="fa-solid fa-check" style="color:#22c55e;"></i>' : '<i class="fa-regular fa-circle" style="color:#d1d5db;"></i>',
        cellClick: async (_e: any, cell: any) => {
          const row = cell.getRow();
          const id = row.getData().id;
          const newVal = !cell.getValue();
          await fetch("/api/developments", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, stage_pps: newVal }) });
          row.update({ stage_pps: newVal });
        }
      },
      {
        title: "Sample", field: "stage_sample", width: 60, hozAlign: "center",
        formatter: (cell: any) => cell.getValue() ? '<i class="fa-solid fa-check" style="color:#22c55e;"></i>' : '<i class="fa-regular fa-circle" style="color:#d1d5db;"></i>',
        cellClick: async (_e: any, cell: any) => {
          const row = cell.getRow();
          const id = row.getData().id;
          const newVal = !cell.getValue();
          await fetch("/api/developments", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, stage_sample: newVal }) });
          row.update({ stage_sample: newVal });
        }
      },
      // Notes column
      {
        title: "Notes", field: "notes", width: 60, hozAlign: "center", headerSort: false,
        formatter: (cell: any) => {
          const notes = cell.getValue() || '';
          const hasNotes = notes.trim().length > 0;
          return `<i class="fa-solid fa-sticky-note ${hasNotes ? 'text-yellow-500' : 'text-gray-300'}" style="cursor:pointer;" title="${hasNotes ? notes.substring(0, 100) : 'Add note'}"></i>`;
        },
        cellClick: async (_e: any, cell: any) => {
          const data = cell.getRow().getData();
          const currentNotes = data.notes || '';
          const newNotes = prompt('Notes:', currentNotes);
          if (newNotes !== null && newNotes !== currentNotes) {
            await fetch('/api/developments', {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id: data.id, notes: newNotes })
            });
            await refreshDevelopments();
          }
        }
      },
      // Progress bar
      {
        title: "Progress", field: "progress", width: 80, hozAlign: "center",
        formatter: (cell: any) => {
          const d = cell.getRow().getData();
          const stages = [d.stage_sms_sample, d.stage_pps, d.stage_sample].filter(Boolean).length;
          const pct = Math.round((stages / 3) * 100);
          const color = pct === 100 ? "#22c55e" : pct >= 66 ? "#3b82f6" : pct >= 33 ? "#f97316" : "#d1d5db";
          return `<div style="width:100%;background:#e5e7eb;border-radius:4px;height:8px;"><div style="width:${pct}%;background:${color};height:100%;border-radius:4px;"></div></div>`;
        }
      },
      // Actions
      {
        title: "Actions", field: "actions", width: 140, hozAlign: "center",
        formatter: (cell: any) => {
          const data = cell.getRow().getData();
          const allStagesComplete = data.stage_sms_sample && data.stage_pps && data.stage_sample;
          if (data.approved) {
            return `<button class="create-cut-btn" style="background:#0078d4;color:white;padding:2px 8px;border-radius:4px;font-size:11px;cursor:pointer;"><i class="fa-solid fa-plus mr-1"></i>Create Cut</button>`;
          }
          const btnStyle = allStagesComplete
            ? "background:#9333ea;color:white;cursor:pointer;"
            : "background:#d1d5db;color:#6b7280;cursor:not-allowed;";
          return `<button class="approve-btn" style="${btnStyle}padding:2px 8px;border-radius:4px;font-size:11px;" ${allStagesComplete ? '' : 'disabled'}><i class="fa-solid fa-check mr-1"></i>Approve</button>`;
        },
        cellClick: async (e: any, cell: any) => {
          const target = e.target as HTMLElement;
          const row = cell.getRow();
          const data = row.getData();

          if (target.closest('.approve-btn') && !data.approved) {
            const allStagesComplete = data.stage_sms_sample && data.stage_pps && data.stage_sample;
            if (!allStagesComplete) return;
            const confirmed = confirm(`Approve "${data.style_name}" for production?`);
            if (!confirmed) return;
            await fetch("/api/developments", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: data.id, approved: true, status: "Approved" }) });
            row.update({ approved: true, status: "Approved" });
            refreshDevelopments();
          }

          if (target.closest('.create-cut-btn')) {
            // Open Add Cut modal pre-filled with development data
            setEditCutData({
              style: data.style_name,
              style_number: data.style_number,
              brand: data.brand,
              source_development_id: data.id,
            } as Cut);
            setShowAddCutModal(true);
          }
        }
      }
    ];

    const devTbl = new window.Tabulator(devTableRef.current, {
      data: developments,
      layout: "fitDataStretch",
      height: "100%",
      columns: devColumns,
      rowHeight: 32,
      placeholder: "No developments yet. Click + to add one.",
      initialSort: [{ column: "due_date", dir: "asc" }],
      rowFormatter: (row: any) => {
        const data = row.getData();
        const dueDate = data.due_date;
        if (dueDate) {
          const days = Math.ceil((new Date(dueDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
          if (days < 0) {
            row.getElement().style.backgroundColor = "#fef2f2"; // Light red for overdue
          }
        }
      }
    });

    devTbl.on("cellEdited", async (cell: any) => {
      const field = cell.getField();
      const value = cell.getValue();
      const id = cell.getRow().getData().id;
      await fetch("/api/developments", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, [field]: value }) });
    });

    // Add right-click context menu handler for developments
    devTbl.on("rowContext", (e: MouseEvent, row: any) => {
      e.preventDefault();
      const devData = row.getData() as Development;
      setContextMenu({ x: e.clientX, y: e.clientY, cut: null, development: devData });
    });

    setDevTable(devTbl);
  };

  // Delete selected rows
  const deleteSelectedRows = async () => {
    const idsToDelete = [...selectedRowsRef.current]; // Copy the current selection
    if (idsToDelete.length === 0) return;

    const confirmed = confirm(`Are you sure you want to delete ${idsToDelete.length} cut(s)? This action cannot be undone.`);
    if (!confirmed) return;

    try {
      // Delete all selected rows in parallel
      await Promise.all(idsToDelete.map(id =>
        fetch('/api/cuts', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id })
        })
      ));

      // Clear selection and refresh
      setSelectedRows([]);
      await refreshData();
    } catch (err) {
      console.error('Failed to delete cuts:', err);
      alert('Failed to delete some cuts. Please try again.');
    }
  };

  const buildColumns = () => {
    // Use the ref to get the current role (avoids stale closures)
    const role = currentRoleRef.current;
    const roleConf = roleConfig[role];

    // Pre-production formatter - just X or checkmark (kept for reference)
    const _preProductionFormatter = (cell: any, stageField: string) => {
      const data = cell.getRow().getData();
      const isComplete = data[stageField];

      if (isComplete) {
        return `<div class="stage-cell"><i class="fa-solid fa-check text-green-500" style="font-size:16px;cursor:pointer;"></i></div>`;
      } else {
        return `<div class="stage-cell"><i class="fa-solid fa-xmark text-red-400" style="font-size:16px;cursor:pointer;"></i></div>`;
      }
    };
    void _preProductionFormatter; // suppress unused warning

    // Pre-production dropdown creator with grey-out logic
    const createPreProductionDropdown = (cell: any, stageField: string, prefix: string, stageName: string) => {
      const data = cell.getRow().getData();
      const isComplete = data[stageField];
      const startDateField = `${prefix}_start_date`;
      const endDateField = `${prefix}_end_date`;
      const startDate = data[startDateField] || '';
      const endDate = data[endDateField] || '';

      // Viewer role cannot edit pre-production
      const isViewerRole = role === 'viewer';

      // Determine if this stage should be greyed out (previous stages not complete)
      const stageOrder = ['stage_marking', 'stage_materials', 'stage_top'];
      const stageIndex = stageOrder.indexOf(stageField);
      let canActivate = true;
      for (let i = 0; i < stageIndex; i++) {
        if (!data[stageOrder[i]]) {
          canActivate = false;
          break;
        }
      }
      const isGreyed = !canActivate && !isComplete;
      const isActive = canActivate && !isComplete;

      const el = document.createElement('div');
      el.className = 'stage-cell';

      // Get the cell element and apply background to fill entire cell
      const cellEl = cell.getElement();
      cellEl.style.padding = '0';

      // Apply styling based on state - fill the entire cell
      if (isComplete) {
        cellEl.style.backgroundColor = 'rgba(34,197,94,0.3)';
        el.style.cssText = `cursor:${isViewerRole ? 'default' : 'pointer'};padding:4px;width:100%;height:100%;display:flex;align-items:center;justify-content:center;`;
        el.innerHTML = `<i class="fa-solid fa-check text-green-600" style="font-size:16px;"></i>`;
      } else if (isGreyed) {
        cellEl.style.backgroundColor = '';
        el.style.cssText = 'cursor:not-allowed;opacity:0.35;filter:grayscale(100%);padding:4px;width:100%;height:100%;display:flex;align-items:center;justify-content:center;';
        el.innerHTML = `<i class="fa-solid fa-xmark text-gray-400" style="font-size:16px;"></i>`;
      } else if (isActive) {
        cellEl.style.backgroundColor = 'rgba(59,130,246,0.12)';
        el.style.cssText = `cursor:${isViewerRole ? 'default' : 'pointer'};padding:4px;width:100%;height:100%;display:flex;align-items:center;justify-content:center;`;
        el.innerHTML = `<i class="fa-solid fa-xmark text-red-400" style="font-size:16px;"></i>`;
      } else {
        cellEl.style.backgroundColor = '';
        el.style.cssText = `cursor:${isViewerRole ? 'default' : 'pointer'};padding:4px;width:100%;height:100%;display:flex;align-items:center;justify-content:center;`;
        el.innerHTML = `<i class="fa-solid fa-xmark text-red-400" style="font-size:16px;"></i>`;
      }

      // Viewer role cannot interact with pre-production dropdowns
      if (!isGreyed && !isViewerRole) {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          document.querySelectorAll('.stage-dropdown-floating').forEach(d => d.remove());

          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
          const dropdown = document.createElement('div');
          dropdown.className = 'stage-dropdown-floating';

          // Add PDF form options only for Marking & Grading
          const markerPdfUrl = data.marker_request_pdf_url;
          const miniMarkerUrl = data.mini_marker_url;
          let pdfOptions = '';
          if (stageField === 'stage_marking') {
            if (markerPdfUrl) {
              pdfOptions = `
                <div class="stage-dropdown-option" data-action="view-pdf">
                  <i class="fa-solid fa-eye text-blue-500"></i>
                  View Marker Request
                </div>
                <div class="stage-dropdown-option" data-action="send-pdf">
                  <i class="fa-solid fa-envelope text-green-500"></i>
                  Send Marker Request
                </div>
                <div class="stage-dropdown-option" data-action="pdf">
                  <i class="fa-solid fa-file-pdf text-red-500"></i>
                  Regenerate Form
                </div>
                <div class="stage-dropdown-divider"></div>`;
            } else {
              pdfOptions = `
                <div class="stage-dropdown-option" data-action="pdf">
                  <i class="fa-solid fa-file-pdf text-red-500"></i>
                  Generate Marker Request
                </div>
                <div class="stage-dropdown-divider"></div>`;
            }
            // Add Mini Marker options
            if (miniMarkerUrl) {
              pdfOptions += `
                <div class="stage-dropdown-option" data-action="view-mini-marker">
                  <i class="fa-solid fa-ruler-combined text-purple-500"></i>
                  View Mini Marker
                </div>
                <div class="stage-dropdown-option" data-action="upload-mini-marker">
                  <i class="fa-solid fa-upload text-orange-500"></i>
                  Replace Mini Marker
                </div>
                <div class="stage-dropdown-divider"></div>`;
            } else {
              pdfOptions += `
                <div class="stage-dropdown-option" data-action="upload-mini-marker">
                  <i class="fa-solid fa-ruler-combined text-purple-500"></i>
                  Upload Mini Marker
                </div>
                <div class="stage-dropdown-divider"></div>`;
            }
          }

          dropdown.innerHTML = `
            <div class="stage-dropdown-header">
              <span class="font-medium">${stageName}</span>
            </div>
            ${pdfOptions}
            <div class="stage-dropdown-option ${isComplete ? 'active' : ''}" data-action="toggle">
              <i class="fa-solid ${isComplete ? 'fa-check-circle text-green-500' : 'fa-circle text-gray-300'}"></i>
              ${isComplete ? 'Completed' : 'Mark Complete'}
            </div>
            <div class="stage-dropdown-divider"></div>
            <div class="stage-dropdown-row">
              <label>Start</label>
              <input type="date" class="stage-date-input" data-field="${startDateField}" value="${startDate}" />
            </div>
            <div class="stage-dropdown-row">
              <label>End</label>
              <input type="date" class="stage-date-input" data-field="${endDateField}" value="${endDate}" />
            </div>
          `;
          dropdown.style.cssText = `position:fixed; top:${rect.bottom + 5}px; left:${rect.left - 60}px; background:white; border:1px solid #ddd; border-radius:6px; box-shadow:0 4px 12px rgba(0,0,0,0.15); z-index:9999; min-width:180px;`;

          // Handle View PDF click (for M&G only)
          dropdown.querySelector('[data-action="view-pdf"]')?.addEventListener('click', () => {
            dropdown.remove();
            if (markerPdfUrl) {
              window.open(markerPdfUrl, '_blank');
            }
          });

          // Handle Send PDF via email click (for M&G only)
          dropdown.querySelector('[data-action="send-pdf"]')?.addEventListener('click', async () => {
            dropdown.remove();
            if (markerPdfUrl) {
              // Get pattern name from pattern_url
              const patternUrl = data.pattern_url || '';
              const patternFileName = patternUrl.split('/').pop() || 'pattern';
              const patternName = patternFileName.replace(/\.[^/.]+$/, '');

              // Fetch email history
              let lastEmail = '';
              let commonEmails: string[] = [];
              try {
                const historyResp = await fetch('/api/email-history');
                if (historyResp.ok) {
                  const history = await historyResp.json();
                  lastEmail = history.lastEmail || '';
                  commonEmails = history.commonEmails || [];
                }
              } catch { /* ignore */ }

              // Create email modal
              const modal = document.createElement('div');
              modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:10000;';

              // Build dropdown options
              const dropdownOptions = commonEmails.length > 0
                ? commonEmails.map(email => `<div class="email-option" style="padding:10px 12px;cursor:pointer;border-bottom:1px solid #f3f4f6;transition:background 0.15s;" onmouseover="this.style.background='#f3f4f6'" onmouseout="this.style.background='white'">${email}</div>`).join('')
                : '<div style="padding:10px 12px;color:#9ca3af;font-size:13px;">No recent emails</div>';

              modal.innerHTML = `
                <div style="background:white;border-radius:12px;padding:24px;width:400px;max-width:90vw;box-shadow:0 20px 40px rgba(0,0,0,0.2);">
                  <h3 style="margin:0 0 8px 0;font-size:18px;color:#111827;">Send Marker Request</h3>
                  <p style="margin:0 0 16px 0;font-size:14px;color:#6b7280;">Cut #${data.cut_number} - ${patternName}</p>
                  <div style="position:relative;margin-bottom:16px;">
                    <input type="email" id="email-recipient" placeholder="Enter recipient email" value="${lastEmail}"
                      style="width:100%;padding:12px;padding-right:36px;border:1px solid #d1d5db;border-radius:8px;font-size:14px;box-sizing:border-box;" />
                    <button id="email-dropdown-btn" type="button" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);background:none;border:none;cursor:pointer;padding:4px 8px;color:#6b7280;">
                      <i class="fa-solid fa-chevron-down"></i>
                    </button>
                    <div id="email-dropdown" style="display:none;position:absolute;top:100%;left:0;right:0;background:white;border:1px solid #d1d5db;border-radius:8px;margin-top:4px;box-shadow:0 4px 12px rgba(0,0,0,0.1);z-index:10;max-height:200px;overflow-y:auto;">
                      ${dropdownOptions}
                    </div>
                  </div>
                  <div style="display:flex;gap:12px;justify-content:flex-end;">
                    <button id="email-cancel" style="padding:10px 20px;border:1px solid #d1d5db;background:white;border-radius:8px;cursor:pointer;font-size:14px;">Cancel</button>
                    <button id="email-send" style="padding:10px 20px;border:none;background:#2563eb;color:white;border-radius:8px;cursor:pointer;font-size:14px;font-weight:500;">
                      <i class="fa-solid fa-paper-plane"></i> Send Email
                    </button>
                  </div>
                  <p id="email-status" style="margin:12px 0 0 0;font-size:13px;color:#6b7280;text-align:center;display:none;"></p>
                </div>
              `;
              document.body.appendChild(modal);

              const emailInput = modal.querySelector('#email-recipient') as HTMLInputElement;
              const sendBtn = modal.querySelector('#email-send') as HTMLButtonElement;
              const cancelBtn = modal.querySelector('#email-cancel') as HTMLButtonElement;
              const statusEl = modal.querySelector('#email-status') as HTMLParagraphElement;
              const dropdownBtn = modal.querySelector('#email-dropdown-btn') as HTMLButtonElement;
              const dropdownEl = modal.querySelector('#email-dropdown') as HTMLDivElement;

              // Toggle dropdown
              dropdownBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                dropdownEl.style.display = dropdownEl.style.display === 'none' ? 'block' : 'none';
              });

              // Select email from dropdown
              dropdownEl.querySelectorAll('.email-option').forEach(opt => {
                opt.addEventListener('click', () => {
                  emailInput.value = opt.textContent || '';
                  dropdownEl.style.display = 'none';
                });
              });

              // Close dropdown when clicking outside
              modal.addEventListener('click', () => {
                dropdownEl.style.display = 'none';
              });

              emailInput.focus();
              if (lastEmail) emailInput.select();

              cancelBtn.addEventListener('click', () => modal.remove());
              modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });

              sendBtn.addEventListener('click', async () => {
                const toEmail = emailInput.value.trim();
                if (!toEmail || !toEmail.includes('@')) {
                  statusEl.style.display = 'block';
                  statusEl.style.color = '#dc2626';
                  statusEl.textContent = 'Please enter a valid email address';
                  return;
                }

                sendBtn.disabled = true;
                sendBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sending...';
                statusEl.style.display = 'block';
                statusEl.style.color = '#6b7280';
                statusEl.textContent = 'Sending email with PDF attachment...';

                try {
                  const resp = await fetch('/api/send-marker-request', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      to: toEmail,
                      cutId: data.id,
                      cutNumber: data.cut_number,
                      styleName: data.style_name,
                      patternName: patternName,
                      markerPdfUrl: markerPdfUrl,
                      patternUrl: patternUrl,
                      patternCardUrl: data.pattern_card_url
                    })
                  });

                  if (resp.ok) {
                    statusEl.style.color = '#16a34a';
                    statusEl.textContent = '✓ Email sent successfully!';
                    setTimeout(() => modal.remove(), 1500);
                  } else {
                    const err = await resp.json();
                    throw new Error(err.error || 'Failed to send email');
                  }
                } catch (err) {
                  statusEl.style.color = '#dc2626';
                  statusEl.textContent = `Error: ${(err as Error).message}`;
                  sendBtn.disabled = false;
                  sendBtn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Send Email';
                }
              });

              // Allow Enter key to send
              emailInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') sendBtn.click();
              });
            }
          });

          // Handle PDF form click (for M&G only)
          dropdown.querySelector('[data-action="pdf"]')?.addEventListener('click', () => {
            dropdown.remove();
            setMarkerRequestCutData(data);
            setShowMarkerRequestModal(true);
          });

          // Handle View Mini Marker click
          dropdown.querySelector('[data-action="view-mini-marker"]')?.addEventListener('click', () => {
            dropdown.remove();
            if (miniMarkerUrl) {
              window.open(miniMarkerUrl, '_blank');
            }
          });

          // Handle Upload Mini Marker click
          dropdown.querySelector('[data-action="upload-mini-marker"]')?.addEventListener('click', () => {
            dropdown.remove();
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = '.pdf,.png,.jpg,.jpeg,.plt,.zip';
            input.onchange = async () => {
              if (input.files && input.files[0]) {
                const formData = new FormData();
                formData.append('file', input.files[0]);
                formData.append('cutId', data.id);
                formData.append('field', 'mini_marker_url');
                try {
                  const resp = await fetch('/api/upload', { method: 'POST', body: formData });
                  if (resp.ok) {
                    await window.refreshTableData();
                  } else {
                    alert('Upload failed');
                  }
                } catch {
                  alert('Upload failed');
                }
              }
            };
            input.click();
          });

          // Handle toggle click
          dropdown.querySelector('[data-action="toggle"]')?.addEventListener('click', async () => {
            await fetch(`/api/cuts/${data.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ [stageField]: !isComplete })
            });
            dropdown.remove();
            await window.refreshTableData();
          });

          // Handle date changes
          dropdown.querySelectorAll('.stage-date-input').forEach(input => {
            input.addEventListener('change', async (evt) => {
              const field = (evt.target as HTMLInputElement).dataset.field;
              const value = (evt.target as HTMLInputElement).value;
              await fetch(`/api/cuts/${data.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ [field!]: value || null })
              });
              await window.refreshTableData();
            });
          });

          // Close when clicking outside
          const closeHandler = (evt: MouseEvent) => {
            if (!dropdown.contains(evt.target as Node)) {
              dropdown.remove();
              document.removeEventListener('click', closeHandler);
            }
          };
          setTimeout(() => document.addEventListener('click', closeHandler), 0);

          document.body.appendChild(dropdown);
        });
      }

      return el;
    };

    // Process configuration map
    const processConfig: Record<string, { name: string; icon: string; stageField: string; daysField: string; costField: string; startField: string; endField: string }> = {
      cut: { name: "Cut", icon: "fa-scissors", stageField: "stage_cut", daysField: "cut_days", costField: "cut_cost", startField: "cut_start_date", endField: "cut_end_date" },
      sew: { name: "Sew", icon: "fa-shirt", stageField: "stage_sew", daysField: "sew_days", costField: "sew_cost", startField: "sew_start_date", endField: "sew_end_date" },
      wash: { name: "Wash", icon: "fa-droplet", stageField: "stage_wash", daysField: "wash_days", costField: "wash_cost", startField: "wash_start_date", endField: "wash_end_date" },
      print: { name: "Print", icon: "fa-paintbrush", stageField: "stage_print", daysField: "print_days", costField: "print_cost", startField: "print_start_date", endField: "print_end_date" },
      finish: { name: "Finish", icon: "fa-box", stageField: "stage_iron", daysField: "finish_days", costField: "finish_cost", startField: "finish_start_date", endField: "finish_end_date" }
    };

    // Helper to check if pre-production is complete
    const isPreProductionComplete = (data: Cut): boolean => {
      return data.stage_marking === true && data.stage_materials === true && data.stage_top === true;
    };

    // Helper to find current active process position
    const getCurrentActivePosition = (data: Cut): number => {
      const orderStr = data.process_order || 'cut,sew,wash,print,finish';
      const order = orderStr.split(',');

      // Pre-production must be complete first
      if (!isPreProductionComplete(data)) return -1;

      for (let i = 0; i < order.length; i++) {
        const processId = order[i];
        const config = processConfig[processId];
        if (config && !data[config.stageField as keyof Cut]) {
          return i; // First incomplete process is active
        }
      }
      return order.length; // All complete
    };

    // Production stage formatter - icons with status colors and hover dialog
    const stageFormatterByPosition = (cell: any, position: number) => {
      const data = cell.getRow().getData();
      const orderStr = data.process_order || '["cut","sew","wash","print","finish"]';
      let order: string[];
      try {
        order = JSON.parse(orderStr);
      } catch {
        order = ["cut", "sew", "wash", "print", "finish"];
      }

      const processId = order[position];
      if (!processId || !processConfig[processId]) return '';

      const config = processConfig[processId];
      const isComplete = data[config.stageField];
      const startDate = data[config.startField];
      const endDate = data[config.endField];
      const daysNeeded = data[config.daysField] || 0;
      const cost = data[config.costField] || 0;

      const startStr = startDate ? new Date(startDate).toLocaleDateString() : '-';
      const endStr = endDate ? new Date(endDate).toLocaleDateString() : '-';

      // Check if price should be hidden for this process based on role
      const roleConf = roleConfig[role];
      const visiblePrices = roleConf.visibleProcessPrices;
      const hidePriceForProcess = visiblePrices[0] !== 'all' && !visiblePrices.includes(processId);

      // Determine if this position is active, greyed, or complete
      const preProductionDone = isPreProductionComplete(data);
      const activePosition = getCurrentActivePosition(data);
      const isActive = position === activePosition;
      const isGreyed = !preProductionDone || position > activePosition;

      // Color based on status: green=complete, yellow=started, gray=not started
      let colorClass = "text-gray-400";
      let iconColor = "#9ca3af";
      if (isComplete) {
        colorClass = "text-green-600";
        iconColor = "#16a34a";
      } else if (startDate) {
        colorClass = "text-yellow-500";
        iconColor = "#eab308";
      }

      // Apply background to the cell element itself for full cell coverage
      const cellEl = cell.getElement();
      cellEl.style.padding = '0';
      if (isComplete) {
        cellEl.style.backgroundColor = 'rgba(34,197,94,0.3)';
      } else if (isActive) {
        cellEl.style.backgroundColor = 'rgba(59,130,246,0.12)';
      } else {
        cellEl.style.backgroundColor = '';
      }

      let containerClass = 'stage-hover-wrapper process-drag-cell';
      if (isGreyed) {
        containerClass += ' process-greyed';
      }

      const priceStr = parseFloat(cost).toFixed(2);
      const canDrag = !isLocked && !isGreyed;
      const draggable = canDrag ? 'draggable="true"' : '';
      const cursorStyle = isGreyed ? 'cursor:not-allowed;' : (canDrag ? 'cursor:grab;' : 'cursor:pointer;');

      // Show price only if not hidden for this role/process
      const priceDisplay = hidePriceForProcess ? '' : `<span style="font-size:8px;color:#666;pointer-events:none;">$${priceStr}</span>`;
      const priceInDialog = hidePriceForProcess ? '' : `<div>$/Unit: <b>$${priceStr}</b></div>`;

      return `<div class="${containerClass}" data-row-id="${data.id}" data-position="${position}" ${draggable} style="display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;${cursorStyle}padding:4px;width:100%;height:100%;">
        <i class="fa-solid ${config.icon}" style="font-size:14px;pointer-events:none;color:${iconColor};"></i>
        ${priceDisplay}
        <div class="stage-hover-dialog">
          <div style="font-weight:bold;margin-bottom:4px;">${config.name}</div>
          ${priceInDialog}
          <div>Days: <b>${daysNeeded}</b></div>
          <div>Start: <b>${startStr}</b></div>
          <div>End: <b>${endStr}</b></div>
          <div style="margin-top:4px;color:#666;font-size:9px;">${isGreyed ? 'Complete previous steps first' : (canDrag ? 'Drag to reorder • ' : '')}Click to edit</div>
        </div>
      </div>`;
    };

    const getProcessAtPosition = (data: Cut, position: number) => {
      const orderStr = data.process_order || '["cut","sew","wash","print","finish"]';
      let order: string[];
      try {
        order = JSON.parse(orderStr);
      } catch {
        order = ["cut", "sew", "wash", "print", "finish"];
      }
      const processId = order[position];
      return processId && processConfig[processId] ? { id: processId, ...processConfig[processId] } : null;
    };

    // Helper to map color names to hex codes
    const colorNameToHex = (colorName: string): string => {
      const name = colorName.toLowerCase().trim();
      const colorMap: Record<string, string> = {
        'white': '#FFFFFF', 'black': '#000000', 'navy': '#1E3A5F', 'blue': '#3B82F6',
        'red': '#EF4444', 'green': '#22C55E', 'yellow': '#EAB308', 'orange': '#F97316',
        'pink': '#EC4899', 'purple': '#A855F7', 'brown': '#92400E', 'grey': '#6B7280',
        'gray': '#6B7280', 'khaki': '#C3B091', 'slate': '#64748B', 'heather': '#9CA3AF',
        'faded': '#4B5563', 'pfd': '#F5F5DC', 'light': '#E5E7EB', 'dark': '#374151',
        'slate blue': '#6A8CAF', 'light pink': '#FFC0CB', 'light blue': '#ADD8E6',
        'faded black': '#3D3D3D', 'off white': '#FAF9F6', 'charcoal': '#36454F',
        'olive': '#808000', 'cream': '#FFFDD0', 'tan': '#D2B48C', 'beige': '#F5F5DC',
        'burgundy': '#800020', 'maroon': '#800000', 'teal': '#008080', 'mint': '#98FF98',
        'coral': '#FF7F50', 'lavender': '#E6E6FA', 'indigo': '#4B0082', 'sage': '#9DC183',
        'rust': '#B7410E', 'sand': '#C2B280', 'denim': '#1560BD', 'wash': '#6B8BAE'
      };
      // Try exact match first
      if (colorMap[name]) return colorMap[name];
      // Try partial match
      for (const [key, val] of Object.entries(colorMap)) {
        if (name.includes(key)) return val;
      }
      // Generate from hash
      let hash = 0;
      for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
      return `#${((hash >> 0) & 0xFFFFFF).toString(16).padStart(6, '0')}`;
    };

    // Helper to get complementary color
    const getComplementaryColor = (hex: string): string => {
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      const brightness = (r * 299 + g * 587 + b * 114) / 1000;
      return brightness > 128 ? '#374151' : '#E5E7EB';
    };

    const columns: any[] = [
      // Checkbox column - hidden for viewer role
      ...(role === 'viewer' ? [] : [{
        title: `<input type="checkbox" id="select-all-checkbox" style="cursor:pointer;" />`,
        field: "selected",
        width: 30,
        hozAlign: "center",
        headerSort: false,
        frozen: true,
        formatter: (cell: any) => {
          const data = cell.getRow().getData();
          const isSelected = selectedRowsRef.current.includes(data.id);
          return `<input type="checkbox" class="row-select-checkbox" data-id="${data.id}" ${isSelected ? 'checked' : ''} style="cursor:pointer;" />`;
        },
        cellClick: (e: any, cell: any) => {
          const checkbox = e.target as HTMLInputElement;
          if (checkbox.type === 'checkbox') {
            const rowId = cell.getRow().getData().id;
            const isCurrentlySelected = selectedRowsRef.current.includes(rowId);
            // Toggle the checkbox visually immediately
            checkbox.checked = !isCurrentlySelected;
            setSelectedRows(prev => {
              if (prev.includes(rowId)) {
                return prev.filter(id => id !== rowId);
              } else {
                return [...prev, rowId];
              }
            });
          }
        }
      }]),
      {
        title: "Cut #", field: "cut_number", width: 90, frozen: true,
        formatter: (cell: any) => {
          const val = cell.getValue() || '';
          const data = cell.getRow().getData();
          const dataJson = JSON.stringify(data).replace(/"/g, '&quot;');
          // Hide edit icon for viewer role
          if (role === 'viewer') {
            return `<div style="display:flex;align-items:center;gap:4px;"><span>${val}</span></div>`;
          }
          return `<div style="display:flex;align-items:center;gap:4px;"><span>${val}</span><i class="fa-solid fa-gear edit-cut-icon" data-cut='${dataJson}' style="font-size:12px;color:#9ca3af;cursor:pointer;" title="Edit Cut"></i></div>`;
        },
        cellClick: (e: any, cell: any) => {
          if (role === 'viewer') return; // Viewer can't edit
          if ((e.target as HTMLElement).classList.contains('edit-cut-icon')) {
            const cutData = cell.getRow().getData();
            setEditCutData(cutData);
            setShowAddCutModal(true);
          } else if (!isLocked) {
            cell.edit();
          }
        }
      },
      { title: "Style", field: "style", width: 100, editor: (isLocked || role === 'viewer') ? false : "input" },
      {
        title: "Photo", field: "photo_url", width: 55, hozAlign: "center",
        formatter: (cell: any) => {
          const url = cell.getValue();
          if (url) {
            return `<div style="display:flex;justify-content:center;align-items:center;width:100%;height:100%;margin:-4px 0;"><img src="${url}" style="height:28px;cursor:${role === 'viewer' ? 'default' : 'pointer'};" /></div>`;
          }
          return ``;
        },
        cellClick: (_e: any, cell: any) => { if (!isLocked && role !== 'viewer') openUploadModal(cell.getRow().getData().id, "photo_url"); }
      },
      {
        title: "Variant", field: "colors", width: 120, hozAlign: "center",
        formatter: (cell: any) => {
          const colors = cell.getValue() || '';
          if (!colors) return '';
          const colorList = colors.split(',').map((c: string) => c.trim()).filter((c: string) => c);
          if (colorList.length === 0) return '';

          const cutId = cell.getRow().getData().id;
          const circles = colorList.slice(0, 5).map((color: string, idx: number) => {
            const hex = colorNameToHex(color);
            const borderColor = getComplementaryColor(hex);
            return `<div class="variant-circle" data-cut-id="${cutId}" data-variant="${color}" data-idx="${idx}"
              style="width:18px;height:18px;border-radius:50%;background:${hex};border:2px solid ${borderColor};cursor:pointer;margin:-1px;"
              title="${color}"></div>`;
          }).join('');

          const more = colorList.length > 5 ? `<span style="font-size:10px;color:#6b7280;margin-left:2px;">+${colorList.length - 5}</span>` : '';
          return `<div style="display:flex;align-items:center;justify-content:center;gap:2px;flex-wrap:nowrap;">${circles}${more}</div>`;
        },
        cellClick: (e: any, _cell: any) => {
          // Viewer cannot edit variants
          if (role === 'viewer') return;

          const target = e.target as HTMLElement;
          if (target.classList.contains('variant-circle')) {
            e.stopPropagation();
            const cutId = target.dataset.cutId;
            const variant = target.dataset.variant;
            document.querySelectorAll('.variant-dropdown').forEach(d => d.remove());

            const rect = target.getBoundingClientRect();
            const dropdown = document.createElement('div');
            dropdown.className = 'variant-dropdown';
            dropdown.innerHTML = `
              <div style="padding:8px 12px;background:#f9fafb;border-bottom:1px solid #e5e7eb;font-weight:500;font-size:12px;">${variant}</div>
              <div class="variant-option" data-action="color">
                <i class="fa-solid fa-palette" style="width:16px;color:#6b7280;"></i>
                <span>Change Color</span>
                <input type="color" class="variant-color-picker" value="${colorNameToHex(variant || '')}" style="position:absolute;opacity:0;width:0;height:0;"/>
              </div>
              <div class="variant-option" data-action="photo">
                <i class="fa-solid fa-camera" style="width:16px;color:#6b7280;"></i>
                <span>Upload Photo</span>
              </div>
            `;
            dropdown.style.cssText = `position:fixed;top:${rect.bottom+5}px;left:${rect.left-50}px;background:white;border:1px solid #ddd;border-radius:6px;box-shadow:0 4px 12px rgba(0,0,0,0.15);z-index:9999;min-width:140px;font-size:12px;`;

            // Color picker
            const colorOption = dropdown.querySelector('[data-action="color"]');
            const colorInput = dropdown.querySelector('.variant-color-picker') as HTMLInputElement;
            colorOption?.addEventListener('click', () => colorInput?.click());
            colorInput?.addEventListener('change', async (evt) => {
              const newHex = (evt.target as HTMLInputElement).value;
              await fetch(`/api/size-breakdown/color`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ cut_id: cutId, color: variant, color_hex: newHex })
              });
              dropdown.remove();
              await window.refreshTableData();
            });

            // Photo upload
            dropdown.querySelector('[data-action="photo"]')?.addEventListener('click', () => {
              openUploadModal(cutId!, `variant_photo_${variant}`);
              dropdown.remove();
            });

            const closeHandler = (evt: MouseEvent) => {
              if (!dropdown.contains(evt.target as Node)) {
                dropdown.remove();
                document.removeEventListener('click', closeHandler);
              }
            };
            setTimeout(() => document.addEventListener('click', closeHandler), 0);
            document.body.appendChild(dropdown);
          }
        }
      },
      {
        title: "Qty", field: "quantity", width: 55, hozAlign: "center",
        editor: (isLocked || role === 'viewer') ? false : "number",
        editorParams: { min: 0, step: 1 },
        formatter: (cell: any) => {
          const qty = cell.getValue() || 0;
          return `<span style="cursor:${role === 'viewer' ? 'default' : 'pointer'}" title="${role === 'viewer' ? '' : 'Click to edit, double-click for size matrix'}">${qty}</span>`;
        },
        cellDblClick: (_e: any, cell: any) => { if (!isLocked && role !== 'viewer') openSizeModal(cell.getRow().getData().id); }
      },
      // BOM column - with dropdown
      {
        title: "BOM", field: "bom_complete", width: 45, hozAlign: "center", headerSort: false,
        formatter: (cell: any) => {
          const data = cell.getRow().getData();
          const bomData = data.bom_data;
          const isComplete = data.bom_complete;
          let itemCount = 0;
          let totalCost = 0;
          try {
            const items = JSON.parse(bomData || '[]');
            itemCount = items.length;
            totalCost = items.reduce((sum: number, i: { qty: number; cost: number }) => sum + (i.qty * i.cost), 0);
          } catch { /* ignore */ }

          const el = document.createElement('div');
          el.className = 'stage-cell';
          el.style.cursor = role === 'viewer' ? 'default' : 'pointer';

          if (isComplete) {
            el.innerHTML = `<i class="fa-solid fa-clipboard-check text-green-500" style="font-size:14px;"></i>`;
          } else if (itemCount > 0) {
            el.innerHTML = `<i class="fa-solid fa-clipboard-list text-yellow-500" style="font-size:14px;"></i><span style="font-size:8px;color:#666;">${itemCount}</span>`;
          } else {
            el.innerHTML = `<i class="fa-solid fa-clipboard text-gray-400" style="font-size:14px;"></i>`;
          }

          // Viewer cannot interact with BOM
          if (role === 'viewer') return el;

          el.addEventListener('click', (e) => {
            e.stopPropagation();
            document.querySelectorAll('.stage-dropdown-floating').forEach(d => d.remove());

            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
            const dropdown = document.createElement('div');
            dropdown.className = 'stage-dropdown-floating';
            dropdown.innerHTML = `
              <div class="stage-dropdown-header">
                <span class="font-medium">Bill of Materials</span>
                <span class="text-gray-400 text-xs">${itemCount} items • $${totalCost.toFixed(2)}</span>
              </div>
              <div class="stage-dropdown-option ${isComplete ? 'active' : ''}" data-action="toggle">
                <i class="fa-solid ${isComplete ? 'fa-check-circle text-green-500' : 'fa-circle text-gray-300'}"></i>
                ${isComplete ? 'Marked Complete' : 'Mark as Complete'}
              </div>
              <div class="stage-dropdown-option" data-action="edit">
                <i class="fa-solid fa-edit text-blue-500"></i>
                Edit Materials
              </div>
            `;
            dropdown.style.cssText = `position:fixed; top:${rect.bottom + 5}px; left:${rect.left - 80}px; background:white; border:1px solid #ddd; border-radius:6px; box-shadow:0 4px 12px rgba(0,0,0,0.15); z-index:9999; min-width:180px;`;

            const closeDropdown = () => dropdown.remove();
            dropdown.addEventListener('mouseleave', closeDropdown);

            dropdown.querySelectorAll('.stage-dropdown-option').forEach(opt => {
              opt.addEventListener('click', async () => {
                const action = (opt as HTMLElement).dataset.action;
                if (action === 'toggle') {
                  await fetch(`/api/cuts/${data.id}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ bom_complete: !isComplete })
                  });
                  await window.refreshTableData();
                } else if (action === 'edit') {
                  openBomModal(data);
                }
                closeDropdown();
              });
            });

            document.body.appendChild(dropdown);
          });

          return el;
        }
      },
      // DXF Pattern column - upload pattern file or show preview
      {
        title: "DXF", field: "pattern_url", width: 45, hozAlign: "center", headerSort: false,
        formatter: (cell: any) => {
          const data = cell.getRow().getData();
          const patternUrl = data.pattern_url;

          const el = document.createElement('div');
          el.className = 'stage-cell';
          el.style.cursor = role === 'viewer' ? 'default' : 'pointer';
          el.style.display = 'flex';
          el.style.alignItems = 'center';
          el.style.justifyContent = 'center';

          if (patternUrl) {
            // Show green icon - clicking opens preview popover (view-only for viewers)
            el.innerHTML = `<i class="fa-solid fa-vector-square text-green-500" style="font-size:14px;" title="${role === 'viewer' ? 'Pattern uploaded' : 'Click to preview pattern'}"></i>`;

            // Viewer can only view, not edit
            if (role === 'viewer') return el;

            el.addEventListener('click', (e) => {
              e.stopPropagation();

              // Remove any existing popovers
              document.querySelectorAll('.dxf-preview-popover').forEach(p => p.remove());

              const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
              const popover = document.createElement('div');
              popover.className = 'dxf-preview-popover';
              popover.style.cssText = `
                position: fixed;
                top: ${rect.bottom + 10}px;
                left: ${Math.max(10, rect.left - 200)}px;
                width: 450px;
                height: 350px;
                background: white;
                border: 1px solid #ddd;
                border-radius: 8px;
                box-shadow: 0 8px 24px rgba(0,0,0,0.2);
                z-index: 10000;
                display: flex;
                flex-direction: column;
              `;

              // Header with title and buttons
              const header = document.createElement('div');
              header.style.cssText = 'padding: 10px 14px; border-bottom: 1px solid #eee; display: flex; justify-content: space-between; align-items: center;';
              const patternCardExists = data.pattern_card_url ? true : false;
              header.innerHTML = `
                <span style="font-weight: 500; font-size: 13px;">Pattern Preview - ${data.cut_number || 'DXF'}</span>
                <div style="display: flex; gap: 8px;">
                  <button class="dxf-download-btn" style="padding: 4px 10px; font-size: 11px; background: #10b981; color: white; border: none; border-radius: 4px; cursor: pointer;">
                    <i class="fa-solid fa-download"></i> Download
                  </button>
                  <button class="dxf-replace-btn" style="padding: 4px 10px; font-size: 11px; background: #8b5cf6; color: white; border: none; border-radius: 4px; cursor: pointer;">
                    <i class="fa-solid fa-upload"></i> Replace
                  </button>
                  <button class="dxf-card-btn" style="padding: 4px 10px; font-size: 11px; background: ${patternCardExists ? '#f59e0b' : '#6366f1'}; color: white; border: none; border-radius: 4px; cursor: pointer;" title="${patternCardExists ? 'View/Replace Pattern Card' : 'Upload Pattern Card'}">
                    <i class="fa-solid fa-id-card"></i> ${patternCardExists ? 'Card' : '+ Card'}
                  </button>
                  <button class="dxf-close-btn" style="padding: 4px 8px; font-size: 11px; background: #f3f4f6; border: none; border-radius: 4px; cursor: pointer;">
                    <i class="fa-solid fa-times"></i>
                  </button>
                </div>
              `;
              popover.appendChild(header);

              // Preview container
              const previewContainer = document.createElement('div');
              previewContainer.style.cssText = 'flex: 1; position: relative; overflow: hidden;';
              previewContainer.innerHTML = `<div style="position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: #999;"><i class="fa-solid fa-spinner fa-spin"></i> Loading preview...</div>`;
              popover.appendChild(previewContainer);

              document.body.appendChild(popover);

              // Load and render DXF
              // Load and render DXF with filled colors and piece names
              (async () => {
                try {
                  previewContainer.innerHTML = '<div style="position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: #999;"><i class="fa-solid fa-spinner fa-spin"></i> Loading...</div>';

                  const response = await fetch(patternUrl);
                  if (!response.ok) throw new Error('Failed to fetch');
                  const dxf = await response.text();
                  const lines = dxf.split('\n');

                  // Parse BLOCKS - each BLOCK has a name and contains a POLYLINE
                  const pieces: {name: string, points: {x: number, y: number}[]}[] = [];
                  let currentBlockName = '';
                  let currentPoly: {x: number, y: number}[] = [];
                  let inBlock = false, inPolyline = false;

                  for (let i = 0; i < lines.length; i++) {
                    const line = lines[i].trim();

                    if (line === 'BLOCK') {
                      inBlock = true;
                      currentBlockName = '';
                      // Get block name (group code 2)
                      for (let j = i + 1; j < Math.min(i + 15, lines.length); j++) {
                        if (lines[j].trim() === '2' && j + 1 < lines.length) {
                          currentBlockName = lines[j + 1].trim();
                          break;
                        }
                        if (lines[j].trim() === '0') break;
                      }
                    } else if (line === 'ENDBLK') {
                      inBlock = false;
                      currentBlockName = '';
                    } else if (line === 'POLYLINE') {
                      inPolyline = true;
                      currentPoly = [];
                    } else if (line === 'SEQEND' && inPolyline) {
                      if (currentPoly.length > 1) {
                        pieces.push({ name: currentBlockName || `Piece ${pieces.length + 1}`, points: currentPoly });
                      }
                      currentPoly = [];
                      inPolyline = false;
                    } else if (line === 'VERTEX' && inPolyline) {
                      let x: number | null = null, y: number | null = null;
                      for (let j = i + 1; j < Math.min(i + 20, lines.length); j++) {
                        const code = lines[j].trim();
                        if (code === '0') break;
                        if (code === '10' && j + 1 < lines.length) x = parseFloat(lines[j + 1].trim());
                        if (code === '20' && j + 1 < lines.length) y = parseFloat(lines[j + 1].trim());
                        if (x !== null && y !== null) break;
                      }
                      if (x !== null && y !== null && !isNaN(x) && !isNaN(y)) currentPoly.push({ x, y });
                    }
                  }

                  if (pieces.length === 0) throw new Error('No geometry found');

                  // Setup canvas
                  previewContainer.innerHTML = '';
                  const canvas = document.createElement('canvas');
                  canvas.width = 430;
                  canvas.height = 260;
                  canvas.style.cssText = 'width: 100%; height: 100%; background: #1a1a2e;';
                  previewContainer.appendChild(canvas);

                  const ctx = canvas.getContext('2d');
                  if (!ctx) throw new Error('Canvas error');

                  // Calculate bounds
                  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
                  pieces.forEach(p => p.points.forEach(pt => {
                    minX = Math.min(minX, pt.x); maxX = Math.max(maxX, pt.x);
                    minY = Math.min(minY, pt.y); maxY = Math.max(maxY, pt.y);
                  }));

                  const padding = 15;
                  const scaleX = (canvas.width - padding * 2) / (maxX - minX || 1);
                  const scaleY = (canvas.height - padding * 2) / (maxY - minY || 1);
                  const scale = Math.min(scaleX, scaleY);
                  const offsetX = padding + (canvas.width - padding * 2 - (maxX - minX) * scale) / 2;
                  const offsetY = padding + (canvas.height - padding * 2 - (maxY - minY) * scale) / 2;

                  const toX = (x: number) => offsetX + (x - minX) * scale;
                  const toY = (y: number) => canvas.height - (offsetY + (y - minY) * scale);

                  // Color palette
                  const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1'];

                  // Draw filled pieces with labels
                  pieces.forEach((piece, idx) => {
                    const poly = piece.points;
                    ctx.beginPath();
                    ctx.moveTo(toX(poly[0].x), toY(poly[0].y));
                    for (let i = 1; i < poly.length; i++) ctx.lineTo(toX(poly[i].x), toY(poly[i].y));
                    ctx.closePath();
                    ctx.fillStyle = colors[idx % colors.length] + '50';
                    ctx.fill();
                    ctx.strokeStyle = colors[idx % colors.length];
                    ctx.lineWidth = 1.5;
                    ctx.stroke();


                  });



                } catch (err) {
                  console.error('DXF preview error:', err);
                  previewContainer.innerHTML = `<div style="position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; color: #666; padding: 20px; text-align: center;">
                    <i class="fa-solid fa-vector-square" style="font-size: 48px; color: #10b981; margin-bottom: 10px;"></i>
                    <div style="font-size: 14px; font-weight: 500; color: #333;">DXF Pattern File</div>
                    <div style="font-size: 11px; color: #999; margin-top: 4px;">${(err as Error).message || 'Preview error'}</div>
                  </div>`;
                }
              })();

              // Event handlers
              header.querySelector('.dxf-close-btn')?.addEventListener('click', () => popover.remove());
              header.querySelector('.dxf-download-btn')?.addEventListener('click', () => {
                const link = document.createElement('a');
                link.href = patternUrl;
                link.download = `pattern-${data.cut_number || 'file'}.dxf`;
                link.click();
              });
              header.querySelector('.dxf-replace-btn')?.addEventListener('click', () => {
                const input = document.createElement('input');
                input.type = 'file';
                input.accept = '.dxf,.zip,.pdf';
                input.onchange = async () => {
                  if (input.files && input.files[0]) {
                    const formData = new FormData();
                    formData.append('file', input.files[0]);
                    formData.append('cutId', data.id);
                    formData.append('field', 'pattern_url');
                    popover.remove();
                    try {
                      const resp = await fetch('/api/upload', { method: 'POST', body: formData });
                      if (resp.ok) await window.refreshTableData();
                      else alert('Upload failed');
                    } catch { alert('Upload failed'); }
                  }
                };
                input.click();
              });

              // Pattern Card button handler
              header.querySelector('.dxf-card-btn')?.addEventListener('click', () => {
                if (data.pattern_card_url) {
                  // Show dropdown with view/replace options
                  const cardDropdown = document.createElement('div');
                  cardDropdown.style.cssText = 'position: absolute; top: 45px; right: 80px; background: white; border: 1px solid #ddd; border-radius: 6px; box-shadow: 0 4px 12px rgba(0,0,0,0.15); z-index: 10001; min-width: 150px;';
                  cardDropdown.innerHTML = `
                    <div class="card-option" data-action="view" style="padding: 8px 12px; cursor: pointer; display: flex; align-items: center; gap: 8px; font-size: 12px; border-bottom: 1px solid #eee;">
                      <i class="fa-solid fa-eye text-blue-500"></i> View Pattern Card
                    </div>
                    <div class="card-option" data-action="replace" style="padding: 8px 12px; cursor: pointer; display: flex; align-items: center; gap: 8px; font-size: 12px;">
                      <i class="fa-solid fa-upload text-purple-500"></i> Replace Card
                    </div>
                  `;
                  popover.appendChild(cardDropdown);

                  cardDropdown.querySelector('[data-action="view"]')?.addEventListener('click', () => {
                    window.open(data.pattern_card_url, '_blank');
                    cardDropdown.remove();
                  });

                  cardDropdown.querySelector('[data-action="replace"]')?.addEventListener('click', () => {
                    cardDropdown.remove();
                    const cardInput = document.createElement('input');
                    cardInput.type = 'file';
                    cardInput.accept = '.pdf,.png,.jpg,.jpeg';
                    cardInput.onchange = async () => {
                      if (cardInput.files && cardInput.files[0]) {
                        const cardFormData = new FormData();
                        cardFormData.append('file', cardInput.files[0]);
                        cardFormData.append('cutId', data.id);
                        cardFormData.append('field', 'pattern_card_url');
                        popover.remove();
                        try {
                          const resp = await fetch('/api/upload', { method: 'POST', body: cardFormData });
                          if (resp.ok) await window.refreshTableData();
                          else alert('Upload failed');
                        } catch { alert('Upload failed'); }
                      }
                    };
                    cardInput.click();
                  });

                  // Close dropdown on outside click
                  setTimeout(() => {
                    const closeCardDropdown = (e: MouseEvent) => {
                      if (!cardDropdown.contains(e.target as Node)) {
                        cardDropdown.remove();
                        document.removeEventListener('click', closeCardDropdown);
                      }
                    };
                    document.addEventListener('click', closeCardDropdown);
                  }, 0);
                } else {
                  // No card - upload new one
                  const cardInput = document.createElement('input');
                  cardInput.type = 'file';
                  cardInput.accept = '.pdf,.png,.jpg,.jpeg';
                  cardInput.onchange = async () => {
                    if (cardInput.files && cardInput.files[0]) {
                      const cardFormData = new FormData();
                      cardFormData.append('file', cardInput.files[0]);
                      cardFormData.append('cutId', data.id);
                      cardFormData.append('field', 'pattern_card_url');
                      popover.remove();
                      try {
                        const resp = await fetch('/api/upload', { method: 'POST', body: cardFormData });
                        if (resp.ok) await window.refreshTableData();
                        else alert('Upload failed');
                      } catch { alert('Upload failed'); }
                    }
                  };
                  cardInput.click();
                }
              });

              // Close on click outside
              const closeOnOutside = (evt: MouseEvent) => {
                if (!popover.contains(evt.target as Node)) {
                  popover.remove();
                  document.removeEventListener('click', closeOnOutside);
                }
              };
              setTimeout(() => document.addEventListener('click', closeOnOutside), 0);
            });
          } else {
            // No pattern - show gray icon that opens file picker
            el.innerHTML = `<i class="fa-solid fa-vector-square text-gray-400" style="font-size:14px;" title="${role === 'viewer' ? 'No pattern' : 'Click to upload pattern'}"></i>`;

            // Viewer cannot upload patterns
            if (role === 'viewer') return el;

            // Create hidden file input
            const fileInput = document.createElement('input');
            fileInput.type = 'file';
            fileInput.accept = '.dxf,.zip,.pdf';
            fileInput.style.display = 'none';
            fileInput.addEventListener('change', async () => {
              if (fileInput.files && fileInput.files[0]) {
                const formData = new FormData();
                formData.append('file', fileInput.files[0]);
                formData.append('cutId', data.id);
                formData.append('field', 'pattern_url');
                try {
                  const response = await fetch('/api/upload', { method: 'POST', body: formData });
                  if (response.ok) await window.refreshTableData();
                  else alert('Upload failed: ' + (await response.json()).error);
                } catch (err) { alert('Upload failed: ' + (err as Error).message); }
              }
            });
            el.appendChild(fileInput);

            el.addEventListener('click', (e) => {
              e.stopPropagation();
              fileInput.click();
            });
          }

          return el;
        }
      },
      // Pre-Production group - with dropdowns
      {
        title: "Pre-Production",
        columns: [
          {
            title: "M&G", field: "stage_marking", width: 30, hozAlign: "center", headerSort: false,
            formatter: (cell: any) => createPreProductionDropdown(cell, "stage_marking", "marking", "Marking & Grading"),
          },
          {
            title: "Mat", field: "stage_materials", width: 30, hozAlign: "center", headerSort: false,
            formatter: (cell: any) => createPreProductionDropdown(cell, "stage_materials", "materials", "Materials in-fty"),
          },
          {
            title: "TOP", field: "stage_top", width: 30, hozAlign: "center", headerSort: false,
            formatter: (cell: any) => createPreProductionDropdown(cell, "stage_top", "top", "TOP Approval"),
          },
        ]
      },
      // Production Processes group - numbered columns that respect process_order
      {
        title: "Production Processes",
        columns: [
          {
            title: "1", field: "process_1", width: 35, hozAlign: "center", headerSort: false,
            formatter: (cell: any) => stageFormatterByPosition(cell, 0),
            cellClick: (_e: any, cell: any) => {
              const proc = getProcessAtPosition(cell.getRow().getData(), 0);
              if (proc) openProcessModal(cell.getRow().getData(), proc.name, proc.stageField, proc.daysField);
            }
          },
          {
            title: "2", field: "process_2", width: 35, hozAlign: "center", headerSort: false,
            formatter: (cell: any) => stageFormatterByPosition(cell, 1),
            cellClick: (_e: any, cell: any) => {
              const proc = getProcessAtPosition(cell.getRow().getData(), 1);
              if (proc) openProcessModal(cell.getRow().getData(), proc.name, proc.stageField, proc.daysField);
            }
          },
          {
            title: "3", field: "process_3", width: 35, hozAlign: "center", headerSort: false,
            formatter: (cell: any) => stageFormatterByPosition(cell, 2),
            cellClick: (_e: any, cell: any) => {
              const proc = getProcessAtPosition(cell.getRow().getData(), 2);
              if (proc) openProcessModal(cell.getRow().getData(), proc.name, proc.stageField, proc.daysField);
            }
          },
          {
            title: "4", field: "process_4", width: 35, hozAlign: "center", headerSort: false,
            formatter: (cell: any) => stageFormatterByPosition(cell, 3),
            cellClick: (_e: any, cell: any) => {
              const proc = getProcessAtPosition(cell.getRow().getData(), 3);
              if (proc) openProcessModal(cell.getRow().getData(), proc.name, proc.stageField, proc.daysField);
            }
          },
          {
            title: "5", field: "process_5", width: 35, hozAlign: "center", headerSort: false,
            formatter: (cell: any) => stageFormatterByPosition(cell, 4),
            cellClick: (_e: any, cell: any) => {
              const proc = getProcessAtPosition(cell.getRow().getData(), 4);
              if (proc) openProcessModal(cell.getRow().getData(), proc.name, proc.stageField, proc.daysField);
            }
          },
          {
            title: "Days", field: "total_days", width: 30, hozAlign: "center", headerSort: false,
            formatter: (cell: any) => {
              const data = cell.getRow().getData();
              const total = (data.cut_days || 0) + (data.sew_days || 0) + (data.wash_days || 0) +
                           (data.print_days || 0) + (data.finish_days || 0);
              return total > 0 ? `<span class="font-bold">${total}</span>` : '';
            }
          },
        ]
      },
      { title: "Due", field: "due_date", width: 85, editor: (isLocked || role === 'viewer') ? false : "date", hozAlign: "center",
        formatter: (cell: any) => {
          const val = cell.getValue();
          if (!val) return '';
          const date = new Date(val);
          const dateStr = `${date.getMonth() + 1}/${date.getDate()}`;
          return dateStr;
        }
      },
      // Days till due column
      { title: "Days", field: "days_till_due", width: 50, hozAlign: "center", headerSort: false,
        formatter: (cell: any) => {
          const val = cell.getRow().getData().due_date;
          if (!val) return '-';
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const dueDate = new Date(val);
          dueDate.setHours(0, 0, 0, 0);
          const diffDays = Math.ceil((dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

          let color = '#22c55e'; // green - on time (7+ days)
          if (diffDays < 0) {
            color = '#ef4444'; // red - overdue
          } else if (diffDays === 0) {
            color = '#ef4444'; // red - due today
          } else if (diffDays <= 3) {
            color = '#f97316'; // orange - urgent (1-3 days)
          } else if (diffDays <= 7) {
            color = '#eab308'; // yellow - at risk (4-7 days)
          }

          return `<span style="color:${color};font-weight:600;">${diffDays}</span>`;
        }
      },
      // COGs column - hidden for viewer role
      ...(roleConf.hideCog ? [] : [{
        title: "COGs", field: "cogs", width: 80, hozAlign: "right",
        formatter: (cell: any) => {
          const data = cell.getRow().getData();
          const qty = parseInt(data.quantity) || 0;

          // Calculate BOM cost per unit
          let bomCostPerUnit = 0;
          try {
            const items = JSON.parse(data.bom_data || '[]');
            bomCostPerUnit = items.reduce((sum: number, i: { qty: number; cost: number }) => sum + (i.qty * i.cost), 0);
          } catch { /* ignore */ }

          // Calculate process costs per unit
          const processCost = (parseFloat(data.cut_cost) || 0) +
                              (parseFloat(data.sew_cost) || 0) +
                              (parseFloat(data.wash_cost) || 0) +
                              (parseFloat(data.print_cost) || 0) +
                              (parseFloat(data.finish_cost) || 0);

          // Apply overages (same as modal calculation)
          const overagePercent = parseFloat(data.overage_percent) || 0;
          const overageFactor = 1 + (overagePercent / 100);
          const costPerUnit = (bomCostPerUnit + processCost) * overageFactor;
          const totalCogs = costPerUnit * qty;
          return `$${totalCogs.toFixed(2)}`;
        }
      }]),
      // Invoice column - hidden for viewer role
      ...(roleConf.hideInvoice ? [] : [{
        title: "Invoice", field: "invoice_value", width: 80, hozAlign: "right",
        formatter: (cell: any) => {
          const data = cell.getRow().getData();
          // Invoice = sell price × quantity
          const price = parseFloat(data.price) || 0;
          const qty = parseInt(data.quantity) || 0;
          return `$${(price * qty).toFixed(2)}`;
        }
      }]),
      // Margin column - hidden for viewer role
      ...(roleConf.hideMargin ? [] : [{
        title: "Margin %", field: "margin_percent", width: 70, hozAlign: "center",
        // Mutator calculates margin from other fields so sorting/filtering works
        mutator: (_value: any, data: any) => {
          const price = parseFloat(data.price) || 0;
          const qty = parseInt(data.quantity) || 0;
          const revenue = price * qty;

          // Calculate BOM cost per unit
          let bomCostPerUnit = 0;
          try {
            const items = JSON.parse(data.bom_data || '[]');
            bomCostPerUnit = items.reduce((sum: number, i: { qty: number; cost: number }) => sum + (i.qty * i.cost), 0);
          } catch { /* ignore */ }

          // Calculate process costs per unit
          const processCost = (parseFloat(data.cut_cost) || 0) +
                              (parseFloat(data.sew_cost) || 0) +
                              (parseFloat(data.wash_cost) || 0) +
                              (parseFloat(data.print_cost) || 0) +
                              (parseFloat(data.finish_cost) || 0);

          // Apply overages (same as modal calculation)
          const overagePercent = parseFloat(data.overage_percent) || 0;
          const overageFactor = 1 + (overagePercent / 100);
          const costPerUnit = (bomCostPerUnit + processCost) * overageFactor;
          const totalCogs = costPerUnit * qty;

          if (revenue === 0) return null;
          return ((revenue - totalCogs) / revenue) * 100;
        },
        sorter: "number",
        formatter: (cell: any) => {
          const margin = cell.getValue();
          if (margin === null || margin === undefined) return '-';
          const data = cell.getRow().getData();
          const price = parseFloat(data.price) || 0;
          const qty = parseInt(data.quantity) || 0;
          const revenue = price * qty;

          // Recalculate profit for tooltip
          let bomCostPerUnit = 0;
          try {
            const items = JSON.parse(data.bom_data || '[]');
            bomCostPerUnit = items.reduce((sum: number, i: { qty: number; cost: number }) => sum + (i.qty * i.cost), 0);
          } catch { /* ignore */ }
          const processCost = (parseFloat(data.cut_cost) || 0) +
                              (parseFloat(data.sew_cost) || 0) +
                              (parseFloat(data.wash_cost) || 0) +
                              (parseFloat(data.print_cost) || 0) +
                              (parseFloat(data.finish_cost) || 0);
          const overagePercent = parseFloat(data.overage_percent) || 0;
          const overageFactor = 1 + (overagePercent / 100);
          const costPerUnit = (bomCostPerUnit + processCost) * overageFactor;
          const totalCogs = costPerUnit * qty;
          const profit = revenue - totalCogs;

          const color = margin >= 30 ? '#22c55e' : margin >= 15 ? '#eab308' : '#ef4444';
          return `<span style="color:${color};font-weight:500;cursor:help;" title="Profit: $${profit.toFixed(2)}">${margin.toFixed(1)}%</span>`;
        }
      }]),
      // Actions column - shows next step in workflow
      {
        title: "Action", field: "next_action", width: 120, hozAlign: "center", headerSort: false,
        formatter: (cell: any) => {
          const data = cell.getRow().getData();
          const processOrder = data.process_order ? data.process_order.split(',') : ['cut', 'sew', 'wash', 'print', 'finish'];

          // Define action buttons with colors
          const getActionButton = (text: string, color: string, icon: string) => {
            return `<button class="action-btn" style="background:${color};color:white;border:none;padding:2px 6px;border-radius:4px;font-size:10px;cursor:pointer;white-space:nowrap;">
              <i class="fa-solid ${icon}" style="margin-right:3px;"></i>${text}
            </button>`;
          };

          // Check pre-production stages first
          if (!data.stage_marking) {
            return getActionButton("Start M&G", "#6366f1", "fa-ruler");
          }
          if (!data.stage_materials) {
            return getActionButton("Receive Materials", "#8b5cf6", "fa-boxes-stacked");
          }
          if (!data.top_sewn) {
            return getActionButton("Sew TOP", "#a855f7", "fa-shirt");
          }
          if (!data.stage_top) {
            return getActionButton("Approve TOP", "#7c3aed", "fa-stamp");
          }

          // Check production processes in order
          const stageFields: Record<string, string> = {
            cut: "stage_cut",
            sew: "stage_sew",
            wash: "stage_wash",
            print: "stage_print",
            finish: "stage_iron"
          };
          const actionLabels: Record<string, { start: string; complete: string; icon: string; color: string }> = {
            cut: { start: "Start Cut", complete: "Complete Cut", icon: "fa-scissors", color: "#ef4444" },
            sew: { start: "Start Sew", complete: "Complete Sew", icon: "fa-shirt", color: "#f97316" },
            wash: { start: "Send to Wash", complete: "Receive Wash", icon: "fa-water", color: "#3b82f6" },
            print: { start: "Send to Print", complete: "Receive Print", icon: "fa-print", color: "#10b981" },
            finish: { start: "Start Finish", complete: "Complete", icon: "fa-check-double", color: "#22c55e" }
          };

          for (const proc of processOrder) {
            const stageField = stageFields[proc];
            if (!stageField) continue;

            const isComplete = data[stageField];
            if (!isComplete) {
              const labels = actionLabels[proc];
              // Check if previous process is complete (or it's the first process)
              const procIndex = processOrder.indexOf(proc);
              const prevComplete = procIndex === 0 || (procIndex > 0 && data[stageFields[processOrder[procIndex - 1]]]);

              if (prevComplete) {
                return getActionButton(labels.start, labels.color, labels.icon);
              }
            }
          }

          // All stages complete
          if (data.status === "Complete") {
            return `<span style="color:#22c55e;font-size:11px;"><i class="fa-solid fa-circle-check"></i> Done</span>`;
          }
          return getActionButton("Mark Complete", "#22c55e", "fa-check");
        },
        cellClick: async (_e: any, cell: any) => {
          // Viewer cannot trigger actions
          if (role === 'viewer') return;

          // Prevent double-clicks - check if already processing
          const cellElement = cell.getElement();
          if (cellElement.dataset.processing === "true") {
            return;
          }
          cellElement.dataset.processing = "true";

          try {
            // Get fresh row data at click time
            const row = cell.getRow();
            const data = row.getData();
            const cutId = data.id;

            if (!cutId) {
              console.error("No cut ID found for row");
              return;
            }

            const processOrder = data.process_order ? data.process_order.split(',') : ['cut', 'sew', 'wash', 'print', 'finish'];

            const stageFields: Record<string, string> = {
              cut: "stage_cut", sew: "stage_sew", wash: "stage_wash", print: "stage_print", finish: "stage_iron"
            };

            let fieldToUpdate: string | null = null;
            let newValue: boolean | string = true;

            // Check pre-production first
            if (!data.stage_marking) {
              fieldToUpdate = "stage_marking";
            } else if (!data.stage_materials) {
              fieldToUpdate = "stage_materials";
            } else if (!data.top_sewn) {
              fieldToUpdate = "top_sewn";
            } else if (!data.stage_top) {
              fieldToUpdate = "stage_top";
            } else {
              // Check production processes
              for (const proc of processOrder) {
                const stageField = stageFields[proc];
                if (stageField && !data[stageField]) {
                  const procIndex = processOrder.indexOf(proc);
                  const prevComplete = procIndex === 0 || (procIndex > 0 && data[stageFields[processOrder[procIndex - 1]]]);
                  if (prevComplete) {
                    fieldToUpdate = stageField;
                    break;
                  }
                }
              }
            }

            // If all stages done, mark status as Complete
            if (!fieldToUpdate) {
              fieldToUpdate = "status";
              newValue = "Complete";
            }

            if (fieldToUpdate) {
              const updateData: Record<string, boolean | string> = { [fieldToUpdate]: newValue };

              const response = await fetch(`/api/cuts/${cutId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(updateData)
              });

              if (response.ok) {
                // Use global refresh to update entire table with fresh data
                await window.refreshTableData();
              } else {
                console.error("Failed to update cut:", await response.text());
              }
            }
          } catch (err) {
            console.error("Failed to update:", err);
          } finally {
            // Allow clicks again after processing
            cellElement.dataset.processing = "false";
          }
        }
      },
    ];

    // Print column
    columns.push({
      title: "", field: "print", width: 40, hozAlign: "center",
      formatter: (cell: any) => {
        const el = document.createElement('div');
        el.className = 'print-icon-wrapper';
        el.innerHTML = `<i class="fa-solid fa-print text-gray-500 cursor-pointer hover:text-gray-700"></i>`;

        el.addEventListener('mouseenter', (e) => {
          // Remove any existing dropdown
          document.querySelectorAll('.print-dropdown-floating').forEach(d => d.remove());

          const rect = (e.target as HTMLElement).getBoundingClientRect();
          const dropdown = document.createElement('div');
          dropdown.className = 'print-dropdown-floating';
          dropdown.innerHTML = `
            <div class="print-option" data-action="cut-ticket"><i class="fa-solid fa-scissors"></i> Print Cut Ticket</div>
            <div class="print-option" data-action="purchase-order"><i class="fa-solid fa-file-invoice"></i> Print Purchase Order</div>
            <div class="print-option" data-action="cost-sheet"><i class="fa-solid fa-dollar-sign"></i> Print Cost Sheet</div>
            <div class="print-option" data-action="qty-damage"><i class="fa-solid fa-clipboard-list"></i> Print Qty & Damage Report</div>
          `;
          dropdown.style.cssText = `position:fixed; top:${rect.bottom + 5}px; left:${rect.left - 160}px; background:white; border:1px solid #ddd; border-radius:6px; box-shadow:0 4px 12px rgba(0,0,0,0.15); z-index:9999; min-width:200px;`;

          dropdown.addEventListener('mouseleave', () => dropdown.remove());
          dropdown.querySelectorAll('.print-option').forEach(opt => {
            opt.addEventListener('click', () => {
              const action = (opt as HTMLElement).dataset.action;
              handlePrintAction(action, cell.getRow().getData());
              dropdown.remove();
            });
          });

          document.body.appendChild(dropdown);
        });

        el.addEventListener('mouseleave', () => {
          setTimeout(() => {
            const dropdown = document.querySelector('.print-dropdown-floating:hover');
            if (!dropdown) {
              document.querySelectorAll('.print-dropdown-floating').forEach(d => d.remove());
            }
          }, 100);
        });

        return el;
      }
    });

    // Notes column
    columns.push({
      title: "Notes", field: "notes", width: 80, hozAlign: "center", headerSort: false,
      formatter: (cell: any) => {
        const notes = cell.getValue() || '';
        const hasNotes = notes.trim().length > 0;
        return `<i class="fa-solid fa-sticky-note ${hasNotes ? 'text-yellow-500' : 'text-gray-300'}" style="cursor:${role === 'viewer' ? 'default' : 'pointer'};" title="${hasNotes ? notes.substring(0, 100) : (role === 'viewer' ? '' : 'Add note')}"></i>`;
      },
      cellClick: async (_e: any, cell: any) => {
        // Viewer cannot edit notes
        if (role === 'viewer') return;

        const data = cell.getRow().getData();
        const currentNotes = data.notes || '';
        const newNotes = prompt('Notes:', currentNotes);
        if (newNotes !== null && newNotes !== currentNotes) {
          await fetch('/api/cuts', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: data.id, notes: newNotes })
          });
          await refreshData();
        }
      }
    });

    // Delete column - hidden for viewer role
    if (role !== 'viewer') {
      columns.push({
        title: "", field: "delete", width: 40, hozAlign: "center",
        formatter: () => `<i class="fa-solid fa-trash text-red-400 cursor-pointer hover:text-red-600"></i>`,
        cellClick: async (_e: any, cell: any) => {
          if (confirm("Delete this cut?")) {
            await fetch(`/api/cuts/${cell.getRow().getData().id}`, { method: "DELETE" });
            cell.getRow().delete();
          }
        }
      });
    }

    return columns;
  };

  const openUploadModal = (cutId: string, field: string) => {
    setCurrentCutId(cutId);
    setCurrentField(field);
    setShowUploadModal(true);
  };

  const openSizeModal = (cutId: string) => {
    setCurrentCutId(cutId);
    setShowSizeModal(true);
  };

  const openProcessModal = (cutData: Cut, stageName: string, stageField: string, daysField: string) => {
    setCurrentCutId(cutData.id);

    // Calculate canStart based on previous process completion
    let canStart = true;
    // process_order is a comma-separated string, not JSON
    const processOrder = cutData.process_order ? cutData.process_order.split(',') : ['cut', 'sew', 'wash', 'print', 'finish'];
    const stageFields: Record<string, string> = {
      cut: "stage_cut", sew: "stage_sew", wash: "stage_wash", print: "stage_print", finish: "stage_iron"
    };

    // For pre-production stages
    if (stageField === "stage_marking") {
      canStart = true; // First stage, always can start
    } else if (stageField === "stage_materials") {
      canStart = cutData.stage_marking === true;
    } else if (stageField === "stage_top") {
      canStart = cutData.stage_materials === true;
    } else {
      // For production processes, check if previous production process is complete
      // Also check that all pre-production is complete
      const preProductionComplete = cutData.stage_marking && cutData.stage_materials && cutData.stage_top;

      if (!preProductionComplete) {
        canStart = false;
      } else {
        // Find the position of this process in the order
        const processId = Object.entries(stageFields).find(([_, field]) => field === stageField)?.[0];
        if (processId) {
          const position = processOrder.indexOf(processId);
          if (position === 0) {
            canStart = true; // First production process after pre-production
          } else if (position > 0) {
            // Check if previous process is complete
            const prevProcessId = processOrder[position - 1];
            const prevStageField = stageFields[prevProcessId] as keyof Cut;
            canStart = cutData[prevStageField] === true;
          }
        }
      }
    }

    setCurrentField(JSON.stringify({ stageName, stageField, daysField, cutData, canStart }));
    setShowProcessModal(true);
  };

  const openBomModal = (cutData: Cut) => {
    setBomData(cutData);
    setShowBomModal(true);
  };

  const handlePrintAction = (action: string | undefined, data: Cut) => {
    switch (action) {
      case 'cut-ticket':
        generatePDF(data);
        break;
      case 'purchase-order':
        generatePurchaseOrderPDF(data);
        break;
      case 'cost-sheet':
        generateCostSheetPDF(data);
        break;
      case 'qty-damage':
        generateQtyDamageReportPDF(data);
        break;
    }
  };

  const generatePDF = async (cutData: Cut) => {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const leftCol = 15;
    const rightCol = 110;

    // Fetch size breakdown data
    let sizeData: any[] = [];
    try {
      const res = await fetch(`/api/size-breakdown?cut_id=${cutData.id}`);
      sizeData = await res.json();
    } catch (e) {
      console.log("Could not fetch size data");
    }

    // Header
    doc.setFontSize(20);
    doc.setFont("helvetica", "bold");
    doc.text("CUT TICKET", 105, 20, { align: "center" });

    // Cut number box
    doc.setFontSize(24);
    doc.rect(140, 10, 60, 20);
    doc.text(`#${cutData.cut_number || ""}`, 170, 24, { align: "center" });

    let yPos = 45;

    // Photo if exists
    if (cutData.photo_url) {
      try {
        const img = new Image();
        img.crossOrigin = "anonymous";
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
          img.src = cutData.photo_url!;
        });
        const maxWidth = 40;
        const maxHeight = 50;
        const ratio = Math.min(maxWidth / img.width, maxHeight / img.height);
        const imgWidth = img.width * ratio;
        const imgHeight = img.height * ratio;
        doc.addImage(img, "JPEG", leftCol, yPos, imgWidth, imgHeight);
      } catch (_e) {
        console.log("Could not load image for PDF");
      }
    }

    // Info section - all labels in CAPS
    const infoCol = cutData.photo_url ? 60 : leftCol;
    const labelWidth = 35;
    doc.setFontSize(11);

    // Row 1: STYLE and MARKER NAME
    doc.setFont("helvetica", "bold");
    doc.text("STYLE:", infoCol, yPos);
    doc.setFont("helvetica", "normal");
    doc.text((cutData.style || "-").toUpperCase(), infoCol + labelWidth, yPos);

    doc.setFont("helvetica", "bold");
    doc.text("MARKER NAME:", rightCol, yPos);
    doc.setFont("helvetica", "normal");
    doc.text("-", rightCol + 45, yPos);

    // Row 2: BRAND NAME and TOTAL QTY
    yPos += 10;
    doc.setFont("helvetica", "bold");
    doc.text("BRAND NAME:", infoCol, yPos);
    doc.setFont("helvetica", "normal");
    doc.text((cutData.brand || "-").toUpperCase(), infoCol + 40, yPos);

    doc.setFont("helvetica", "bold");
    doc.text("TOTAL QTY:", rightCol, yPos);
    doc.setFont("helvetica", "normal");
    doc.text(String(cutData.quantity || 0), rightCol + 35, yPos);

    // Row 3: VARIANT and DYE TYPE
    yPos += 10;
    const variantCount = sizeData?.length || (cutData.colors ? cutData.colors.split(",").length : 0);
    doc.setFont("helvetica", "bold");
    doc.text("VARIANT:", infoCol, yPos);
    doc.setFont("helvetica", "normal");
    doc.text(`${variantCount} VARIANT${variantCount !== 1 ? "S" : ""}`, infoCol + labelWidth, yPos);

    doc.setFont("helvetica", "bold");
    doc.text("DYE TYPE:", rightCol, yPos);
    doc.setFont("helvetica", "normal");
    const dyeTypeLabel = (cutData as any).dye_type === "garment" ? "GARMENT DYE (PFD)" : "PIECE DYE";
    doc.text(dyeTypeLabel, rightCol + 32, yPos);

    // Row 4: DUE DATE
    yPos += 10;
    doc.setFont("helvetica", "bold");
    doc.text("DUE DATE:", infoCol, yPos);
    doc.setFont("helvetica", "normal");
    const dueDate = cutData.due_date ? new Date(cutData.due_date).toLocaleDateString() : "-";
    doc.text(dueDate, infoCol + labelWidth, yPos);

    if (cutData.photo_url) {
      yPos = Math.max(yPos, 45 + 55);
    }

    // Size breakdown tables
    yPos += 15;
    const isGarmentDye = (cutData as any).dye_type === "garment";

    // Parse size labels from cut data
    let sizeLabels: Record<string, string> = {};
    try {
      if ((cutData as any).size_labels) {
        sizeLabels = JSON.parse((cutData as any).size_labels);
      }
    } catch { /* ignore */ }

    // Default size columns
    const defaultSizeColumns = [
      { id: "xs", label: "XS" },
      { id: "s", label: "S" },
      { id: "m", label: "M" },
      { id: "l", label: "L" },
      { id: "xl", label: "XL" },
      { id: "xxl", label: "XXL" }
    ];

    if (sizeData && sizeData.length > 0) {
      // Determine which size columns have data
      const activeSizeColumns = defaultSizeColumns.filter(col => {
        return sizeData.some((row: any) => (row[`size_${col.id}`] || 0) > 0);
      }).map(col => ({
        id: col.id,
        label: sizeLabels[col.id] || col.label
      }));

      // If no columns have data, show at least one column
      const sizeCols = activeSizeColumns.length > 0 ? activeSizeColumns : [{ id: "xs", label: sizeLabels.xs || "OS" }];

      // Calculate totals only for active columns
      const totals: Record<string, number> = { total: 0 };
      sizeCols.forEach(col => totals[col.id] = 0);
      sizeData.forEach((row: any) => {
        sizeCols.forEach(col => {
          totals[col.id] += row[`size_${col.id}`] || 0;
        });
        sizeCols.forEach(col => {
          totals.total += row[`size_${col.id}`] || 0;
        });
      });
      // Fix: recalculate total properly (above adds multiple times)
      totals.total = sizeCols.reduce((sum, col) => sum + totals[col.id], 0);

      // Common table settings for consistent width
      const tableMargin = { left: 15, right: 15 };
      const overagePercent = (cutData as Cut & { overage_percent?: number }).overage_percent || 0;

      // For Garment Dye: Show CUT TOTAL first (all cut PFD)
      if (isGarmentDye) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        doc.text("CUT TOTAL (PFD)", 105, yPos, { align: "center" });
        yPos += 5;

        // Calculate overages (round up)
        const overages: Record<string, number> = { total: 0 };
        sizeCols.forEach(col => {
          overages[col.id] = Math.ceil(totals[col.id] * overagePercent / 100);
          overages.total += overages[col.id];
        });

        // Total cut = order qty + overages
        const totalCut: Record<string, number> = { total: totals.total + overages.total };
        sizeCols.forEach(col => {
          totalCut[col.id] = totals[col.id] + overages[col.id];
        });

        // Build table header
        const cutTotalHead = ["", ...sizeCols.map(c => c.label), "TOTAL"];

        // Build table body - show 3 rows if there's overage, otherwise just 1
        const cutTotalBody = overagePercent > 0
          ? [
              ["ORDER QTY", ...sizeCols.map(c => totals[c.id]), totals.total],
              [`OVERAGE (+${overagePercent}%)`, ...sizeCols.map(c => `+${overages[c.id]}`), `+${overages.total}`],
              ["TOTAL CUT", ...sizeCols.map(c => totalCut[c.id]), totalCut.total]
            ]
          : [["TOTAL CUT", ...sizeCols.map(c => totals[c.id]), totals.total]];

        doc.autoTable({
          startY: yPos,
          head: [cutTotalHead],
          body: cutTotalBody,
          theme: "grid",
          headStyles: { fillColor: [60, 60, 60], fontSize: 10 },
          bodyStyles: { fontSize: 10, halign: "center" },
          columnStyles: { 0: { halign: "left", fontStyle: "bold" } },
          margin: tableMargin,
          tableWidth: 180,
          didParseCell: function(data: { row: { index: number }; cell: { styles: { fillColor?: number[]; fontStyle?: string } } }) {
            // Highlight the TOTAL CUT row
            if (data.row.index === cutTotalBody.length - 1) {
              data.cell.styles.fillColor = [200, 200, 200];
              data.cell.styles.fontStyle = "bold";
            }
          }
        });
        yPos = doc.lastAutoTable.finalY + 10;
      }

      // Size breakdown per variant
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text("SIZE BREAKDOWN PER VARIANT", 105, yPos, { align: "center" });
      yPos += 5;

      const styleNum = cutData.style_number || "-";

      // Build table header with active size columns
      const variantHead = ["VARIANT", "STYLE #", ...sizeCols.map(c => c.label), "TOTAL"];

      const tableData = sizeData.map((row: any) => {
        const rowTotal = sizeCols.reduce((sum, col) => sum + (row[`size_${col.id}`] || 0), 0);
        return [
          row.color,
          styleNum,
          ...sizeCols.map(c => row[`size_${c.id}`] || 0),
          rowTotal
        ];
      });

      // Add totals row
      tableData.push(["TOTAL", "", ...sizeCols.map(c => totals[c.id]), totals.total]);

      doc.autoTable({
        startY: yPos,
        head: [variantHead],
        body: tableData,
        theme: "grid",
        headStyles: { fillColor: [60, 60, 60], fontSize: 9 },
        bodyStyles: { fontSize: 9, halign: "center" },
        columnStyles: { 0: { halign: "left" }, 1: { halign: "left" } },
        margin: tableMargin,
        tableWidth: 180,
        didParseCell: function(data: any) {
          if (data.row.index === tableData.length - 1) {
            data.cell.styles.fillColor = [200, 200, 200];
            data.cell.styles.fontStyle = "bold";
          }
        }
      });
      yPos = doc.lastAutoTable.finalY + 15;
    } else {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text("SIZE BREAKDOWN", 105, yPos, { align: "center" });
      yPos += 10;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text("No size breakdown data", 105, yPos, { align: "center" });
      yPos += 15;
    }

    // Notes section
    if (cutData.notes) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text("NOTES", leftCol, yPos);
      yPos += 7;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      const splitNotes = doc.splitTextToSize(cutData.notes, 180);
      doc.text(splitNotes, leftCol, yPos);
    }

    // Footer
    doc.setFontSize(8);
    doc.setFont("helvetica", "italic");
    doc.text(`Generated: ${new Date().toLocaleString()}`, 105, 285, { align: "center" });

    doc.save(`Cut_Ticket_${cutData.cut_number || cutData.id}.pdf`);
  };

  const generatePurchaseOrderPDF = async (cutData: Cut) => {
    const { jsPDF } = (globalThis as any).jspdf;
    const doc = new jsPDF();

    doc.setFontSize(18);
    doc.setFont("helvetica", "bold");
    doc.text("PURCHASE ORDER", 105, 20, { align: "center" });

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(`PO #: ${cutData.cut_number || cutData.id}`, 15, 35);
    doc.text(`Date: ${new Date().toLocaleDateString()}`, 15, 42);
    doc.text(`Brand: ${cutData.brand || "-"}`, 15, 49);
    doc.text(`Style: ${cutData.style || "-"}`, 15, 56);
    doc.text(`Style #: ${cutData.style_number || "-"}`, 15, 63);
    doc.text(`Due Date: ${cutData.due_date ? new Date(cutData.due_date).toLocaleDateString() : "-"}`, 140, 35);

    let sizeData: any[] = [];
    try {
      const res = await fetch(`/api/size-breakdown?cut_id=${cutData.id}`);
      sizeData = await res.json();
    } catch (e) { console.error(e); }

    let yPos = 80;
    if (sizeData && sizeData.length > 0) {
      const tableData = sizeData.map((row: any) => [
        row.color, row.size_xs || 0, row.size_s || 0, row.size_m || 0,
        row.size_l || 0, row.size_xl || 0, row.size_xxl || 0,
        (row.size_xs||0)+(row.size_s||0)+(row.size_m||0)+(row.size_l||0)+(row.size_xl||0)+(row.size_xxl||0)
      ]);
      doc.autoTable({
        startY: yPos,
        head: [["COLOR", "XS", "S", "M", "L", "XL", "XXL", "TOTAL"]],
        body: tableData,
        theme: "grid",
        headStyles: { fillColor: [60, 60, 60], fontSize: 9 },
        bodyStyles: { fontSize: 9, halign: "center" },
        columnStyles: { 0: { halign: "left" } }
      });
      yPos = doc.lastAutoTable.finalY + 15;
    }

    doc.setFont("helvetica", "bold");
    doc.text(`Total Quantity: ${cutData.quantity || 0}`, 15, yPos);
    doc.text(`Price/Unit: $${(cutData.price || 0).toFixed(2)}`, 15, yPos + 10);
    doc.text(`PO Value: $${((cutData.price || 0) * (cutData.quantity || 0)).toFixed(2)}`, 15, yPos + 20);

    doc.setFontSize(8);
    doc.setFont("helvetica", "italic");
    doc.text(`Generated: ${new Date().toLocaleString()}`, 105, 285, { align: "center" });
    doc.save(`Purchase_Order_${cutData.cut_number || cutData.id}.pdf`);
  };

  const generateCostSheetPDF = async (cutData: Cut) => {
    const { jsPDF } = (globalThis as any).jspdf;
    const doc = new jsPDF();
    const qty = cutData.quantity || 1;
    let yPos = 60;

    // Header
    doc.setFontSize(18);
    doc.setFont("helvetica", "bold");
    doc.text("COST SHEET", 105, 20, { align: "center" });

    // Cut details
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(`Cut #: ${cutData.cut_number || cutData.id}`, 15, 35);
    doc.text(`Style: ${cutData.style || "-"} (${cutData.style_number || "-"})`, 15, 42);
    doc.text(`Brand: ${cutData.brand || "-"}`, 120, 35);
    doc.text(`Quantity: ${qty}`, 120, 42);
    doc.text(`Due Date: ${cutData.due_date ? new Date(cutData.due_date).toLocaleDateString() : "-"}`, 15, 49);

    // Parse BOM data
    let bomItems: { material: string; supplier: string; unit: string; qty: number; cost: number }[] = [];
    try {
      bomItems = JSON.parse(cutData.bom_data || '[]');
    } catch { /* ignore */ }

    // Filter out items with no cost
    const validBomItems = bomItems.filter(item => item.qty > 0 || item.cost > 0);
    const materialsSubtotal = validBomItems.reduce((sum, item) => sum + (item.qty * item.cost), 0);

    // BOM / Materials Section
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("MATERIALS (Bill of Materials)", 15, yPos);
    yPos += 5;

    // Standard table width: 180mm (page width 210 - 15 left margin - 15 right margin)
    const tableWidth = 180;

    if (validBomItems.length > 0) {
      const bomTableData = validBomItems.map(item => [
        item.material,
        item.supplier || "-",
        `${item.qty} ${item.unit}`,
        `$${item.cost.toFixed(2)}`,
        `$${(item.qty * item.cost).toFixed(2)}`
      ]);
      bomTableData.push(["MATERIALS SUBTOTAL", "", "", "", `$${materialsSubtotal.toFixed(2)}`]);

      doc.autoTable({
        startY: yPos,
        head: [["MATERIAL", "SUPPLIER", "QTY", "$/UNIT", "TOTAL"]],
        body: bomTableData,
        theme: "grid",
        headStyles: { fillColor: [80, 80, 80], fontSize: 9 },
        bodyStyles: { fontSize: 9 },
        tableWidth: tableWidth,
        margin: { left: 15 },
        columnStyles: {
          0: { cellWidth: 55 },
          1: { cellWidth: 45 },
          2: { cellWidth: 25, halign: "center" },
          3: { cellWidth: 25, halign: "right" },
          4: { cellWidth: 30, halign: "right" }
        },
        didParseCell: function(data: any) {
          if (data.row.index === bomTableData.length - 1) {
            data.cell.styles.fillColor = [220, 220, 220];
            data.cell.styles.fontStyle = "bold";
          }
        }
      });
      yPos = doc.lastAutoTable.finalY + 10;
    } else {
      doc.setFont("helvetica", "italic");
      doc.setFontSize(9);
      doc.text("No materials added", 15, yPos + 5);
      yPos += 15;
    }

    // Process Costs Section - Budget vs Actual
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("PROCESS COSTS (Budget vs Actual)", 15, yPos);
    yPos += 5;

    const processes = [
      { name: "Cutting", budget: cutData.cut_cost || 0, actual: cutData.cut_actual || 0 },
      { name: "Sewing", budget: cutData.sew_cost || 0, actual: cutData.sew_actual || 0 },
      { name: "Washing", budget: cutData.wash_cost || 0, actual: cutData.wash_actual || 0 },
      { name: "Printing", budget: cutData.print_cost || 0, actual: cutData.print_actual || 0 },
      { name: "Finishing", budget: cutData.finish_cost || 0, actual: cutData.finish_actual || 0 }
    ];
    const budgetSubtotal = processes.reduce((sum, p) => sum + p.budget, 0);
    const actualSubtotal = processes.reduce((sum, p) => sum + p.actual, 0);
    const varianceSubtotal = budgetSubtotal - actualSubtotal;

    const processData = processes.map(p => {
      const variance = p.budget - p.actual;
      const varianceStr = variance >= 0 ? `-$${variance.toFixed(2)}` : `+$${Math.abs(variance).toFixed(2)}`;
      return [
        p.name,
        `$${p.budget.toFixed(2)}`,
        `$${p.actual.toFixed(2)}`,
        varianceStr,
        `$${(p.budget * qty).toFixed(2)}`,
        `$${(p.actual * qty).toFixed(2)}`
      ];
    });
    const varianceSubtotalStr = varianceSubtotal >= 0 ? `-$${varianceSubtotal.toFixed(2)}` : `+$${Math.abs(varianceSubtotal).toFixed(2)}`;
    processData.push([
      "SUBTOTAL",
      `$${budgetSubtotal.toFixed(2)}`,
      `$${actualSubtotal.toFixed(2)}`,
      varianceSubtotalStr,
      `$${(budgetSubtotal * qty).toFixed(2)}`,
      `$${(actualSubtotal * qty).toFixed(2)}`
    ]);

    doc.autoTable({
      startY: yPos,
      head: [["PROCESS", "BUDGET/UNIT", "ACTUAL/UNIT", "VAR", "BUDGET TOTAL", "ACTUAL TOTAL"]],
      body: processData,
      theme: "grid",
      headStyles: { fillColor: [80, 80, 80], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      tableWidth: tableWidth,
      margin: { left: 15 },
      columnStyles: {
        0: { cellWidth: 30 },
        1: { cellWidth: 30, halign: "right" },
        2: { cellWidth: 30, halign: "right" },
        3: { cellWidth: 25, halign: "right" },
        4: { cellWidth: 32.5, halign: "right" },
        5: { cellWidth: 32.5, halign: "right" }
      },
      didParseCell: function(data: any) {
        // Style the subtotal row
        if (data.row.index === processData.length - 1) {
          data.cell.styles.fillColor = [220, 220, 220];
          data.cell.styles.fontStyle = "bold";
        }
        // Color the variance column
        if (data.column.index === 3 && data.row.index < processData.length) {
          const cellText = data.cell.raw as string;
          if (cellText.startsWith('-')) {
            data.cell.styles.textColor = [34, 139, 34]; // Green for under budget
          } else if (cellText.startsWith('+')) {
            data.cell.styles.textColor = [220, 20, 60]; // Red for over budget
          }
        }
      }
    });
    yPos = doc.lastAutoTable.finalY + 10;

    // Grand Total Section - showing both budget and actual
    const budgetTotalPerUnit = materialsSubtotal + budgetSubtotal;
    const actualTotalPerUnit = materialsSubtotal + actualSubtotal;
    const budgetTotal = materialsSubtotal + (budgetSubtotal * qty);
    const actualTotal = materialsSubtotal + (actualSubtotal * qty);
    const sellingPrice = cutData.price || 0;
    const budgetMargin = sellingPrice - budgetTotalPerUnit;
    const actualMargin = sellingPrice - actualTotalPerUnit;
    const budgetMarginPercent = sellingPrice > 0 ? ((budgetMargin / sellingPrice) * 100) : 0;
    const actualMarginPercent = sellingPrice > 0 ? ((actualMargin / sellingPrice) * 100) : 0;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("SUMMARY", 15, yPos);
    yPos += 5;

    const summaryData = [
      ["Materials Cost", `$${materialsSubtotal.toFixed(2)}`, `$${materialsSubtotal.toFixed(2)}`],
      ["Process Cost (per unit)", `$${budgetSubtotal.toFixed(2)}`, `$${actualSubtotal.toFixed(2)}`],
      ["TOTAL COST (per unit)", `$${budgetTotalPerUnit.toFixed(2)}`, `$${actualTotalPerUnit.toFixed(2)}`],
      ["TOTAL COST (all units)", `$${budgetTotal.toFixed(2)}`, `$${actualTotal.toFixed(2)}`],
      ["Selling Price", `$${sellingPrice.toFixed(2)}`, `$${sellingPrice.toFixed(2)}`],
      ["Margin (per unit)", `$${budgetMargin.toFixed(2)} (${budgetMarginPercent.toFixed(1)}%)`, `$${actualMargin.toFixed(2)} (${actualMarginPercent.toFixed(1)}%)`]
    ];

    doc.autoTable({
      startY: yPos,
      head: [["", "BUDGET", "ACTUAL"]],
      body: summaryData,
      theme: "grid",
      headStyles: { fillColor: [60, 60, 60], fontSize: 9 },
      bodyStyles: { fontSize: 9 },
      tableWidth: tableWidth,
      margin: { left: 15 },
      columnStyles: {
        0: { cellWidth: 70, fontStyle: "bold" },
        1: { cellWidth: 55, halign: "right" },
        2: { cellWidth: 55, halign: "right" }
      },
      didParseCell: function(data: any) {
        // Highlight total cost rows
        if (data.row.index === 2 || data.row.index === 3) {
          data.cell.styles.fillColor = [220, 220, 220];
          data.cell.styles.fontStyle = "bold";
        }
        // Color margin based on positive/negative
        if (data.row.index === 5) {
          if (data.column.index === 1) {
            data.cell.styles.textColor = budgetMargin >= 0 ? [34, 139, 34] : [220, 20, 60];
            data.cell.styles.fontStyle = "bold";
          }
          if (data.column.index === 2) {
            data.cell.styles.textColor = actualMargin >= 0 ? [34, 139, 34] : [220, 20, 60];
            data.cell.styles.fontStyle = "bold";
          }
        }
      }
    });

    // Footer
    doc.setFontSize(8);
    doc.setFont("helvetica", "italic");
    doc.text(`Generated: ${new Date().toLocaleString()}`, 105, 285, { align: "center" });
    doc.save(`Cost_Sheet_${cutData.cut_number || cutData.id}.pdf`);
  };

  const generateQtyDamageReportPDF = async (cutData: Cut) => {
    const { jsPDF } = (globalThis as any).jspdf;
    const doc = new jsPDF();

    doc.setFontSize(18);
    doc.setFont("helvetica", "bold");
    doc.text("QUANTITY & DAMAGE REPORT", 105, 20, { align: "center" });

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(`Cut #: ${cutData.cut_number || cutData.id}`, 15, 35);
    doc.text(`Style: ${cutData.style || "-"}`, 15, 42);
    doc.text(`Colors: ${cutData.colors || "-"}`, 15, 49);
    doc.text(`Date: ${new Date().toLocaleDateString()}`, 140, 35);

    let sizeData: any[] = [];
    try {
      const res = await fetch(`/api/size-breakdown?cut_id=${cutData.id}`);
      sizeData = await res.json();
    } catch (e) { console.error(e); }

    let yPos = 65;
    if (sizeData && sizeData.length > 0) {
      const tableData = sizeData.map((row: any) => [
        row.color, row.size_xs||0, row.size_s||0, row.size_m||0, row.size_l||0, row.size_xl||0, row.size_xxl||0,
        (row.size_xs||0)+(row.size_s||0)+(row.size_m||0)+(row.size_l||0)+(row.size_xl||0)+(row.size_xxl||0),
        "", "" // Received, Damaged columns (blank for filling in)
      ]);
      doc.autoTable({
        startY: yPos,
        head: [["COLOR", "XS", "S", "M", "L", "XL", "XXL", "ORDER", "RECV", "DMG"]],
        body: tableData,
        theme: "grid",
        headStyles: { fillColor: [60, 60, 60], fontSize: 8 },
        bodyStyles: { fontSize: 8, halign: "center" },
        columnStyles: { 0: { halign: "left" }, 8: { cellWidth: 20 }, 9: { cellWidth: 20 } }
      });
      yPos = doc.lastAutoTable.finalY + 15;
    }

    doc.setFont("helvetica", "bold");
    doc.text(`Total Ordered: ${cutData.quantity || 0}`, 15, yPos);
    doc.text("Total Received: _______", 15, yPos + 10);
    doc.text("Total Damaged: _______", 15, yPos + 20);

    yPos += 40;
    doc.text("Notes:", 15, yPos);
    doc.setDrawColor(0);
    doc.line(15, yPos + 5, 195, yPos + 5);
    doc.line(15, yPos + 15, 195, yPos + 15);
    doc.line(15, yPos + 25, 195, yPos + 25);

    doc.setFontSize(8);
    doc.setFont("helvetica", "italic");
    doc.text(`Generated: ${new Date().toLocaleString()}`, 105, 285, { align: "center" });
    doc.save(`Qty_Damage_Report_${cutData.cut_number || cutData.id}.pdf`);
  };

  const addNewCut = async () => {
    setEditCutData(null); // Ensure we're in "add" mode, not "edit" mode
    setShowAddCutModal(true);
  };

  const handleAddCutSubmit = async (cutData: Partial<Cut>, variants: { color: string; styleNumber?: string; sizes: Record<string, number>; fob?: number }[], isEdit?: boolean) => {
    // Helper to convert variant sizes to database format
    const buildSizeBreakdownRow = (v: { color: string; styleNumber?: string; sizes: Record<string, number>; fob?: number }, cutId: string) => {
      const row: Record<string, unknown> = {
        cut_id: cutId,
        color: v.color,
        style_number: v.styleNumber || '',
        fob: v.fob || 0
      };
      // Map all size columns (xs, s, m, l, xl, xxl, 1, 2, 3, 4, 5, 6, 7)
      const allSizeIds = ["xs", "s", "m", "l", "xl", "xxl", "1", "2", "3", "4", "5", "6", "7"];
      allSizeIds.forEach(id => {
        row[`size_${id}`] = v.sizes[id] || 0;
      });
      return row;
    };

    try {
      if (isEdit && cutData.id) {
        // Update existing cut
        const res = await fetch("/api/cuts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(cutData)
        });

        if (!res.ok) {
          const error = await res.json();
          throw new Error(error.error || "Failed to update cut");
        }

        // Update size_breakdown - delete old and insert new
        if (variants.length > 0) {
          const sizeBreakdowns = variants.map(v => buildSizeBreakdownRow(v, cutData.id!));
          await fetch("/api/size-breakdown", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ cutId: cutData.id, rows: sizeBreakdowns })
          });
        }
      } else {
        // Create new cut
        const res = await fetch("/api/cuts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(cutData)
        });

        if (!res.ok) {
          const error = await res.json();
          throw new Error(error.error || "Failed to create cut");
        }

        const newCut = await res.json();
        console.log("New cut created:", newCut);

        // Save color variants to size_breakdown table
        if (newCut && newCut.id && variants.length > 0) {
          const sizeBreakdowns = variants.map(v => buildSizeBreakdownRow(v, newCut.id));
          await fetch("/api/size-breakdown", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ cutId: newCut.id, rows: sizeBreakdowns })
          });
        }
      }

      setShowAddCutModal(false);
      setEditCutData(null);
      // Refresh data to show changes
      await refreshData();
    } catch (err) {
      console.error("Error saving cut:", err);
      alert("Error saving cut: " + (err as Error).message);
    }
  };

  // Attach add button handler to navbar button
  useEffect(() => {
    const btn = document.getElementById("add-cut-btn");
    if (btn) {
      btn.onclick = addNewCut;
    }
  }, [table]);

  // Calculate totals
  const totalUnits = cuts.reduce((sum, cut) => sum + (parseInt(String(cut.quantity)) || 0), 0);
  const totalValue = cuts.reduce((sum, cut) => {
    const price = parseFloat(String(cut.price)) || 0;
    const qty = parseInt(String(cut.quantity)) || 0;
    return sum + (price * qty);
  }, 0);
  const totalPOs = cuts.length;

  // Calculate total profit (Invoice - COGs) for all cuts
  const totalProfit = cuts.reduce((sum, cut) => {
    const price = parseFloat(String(cut.price)) || 0;
    const qty = parseInt(String(cut.quantity)) || 0;
    const revenue = price * qty;

    // Calculate BOM cost per unit
    let bomCostPerUnit = 0;
    try {
      const items = JSON.parse(cut.bom_data || '[]');
      bomCostPerUnit = items.reduce((s: number, i: { qty: number; cost: number }) => s + ((i.qty || 0) * (i.cost || 0)), 0);
    } catch { /* ignore */ }

    // Calculate process costs per unit
    const processCost = (parseFloat(String(cut.cut_cost)) || 0) +
                        (parseFloat(String(cut.sew_cost)) || 0) +
                        (parseFloat(String(cut.wash_cost)) || 0) +
                        (parseFloat(String(cut.print_cost)) || 0) +
                        (parseFloat(String(cut.finish_cost)) || 0);

    // Apply overages
    const overagePercent = parseFloat(String(cut.overage_percent)) || 0;
    const overageFactor = 1 + (overagePercent / 100);
    const costPerUnit = (bomCostPerUnit + processCost) * overageFactor;
    const totalCogs = costPerUnit * qty;

    return sum + (revenue - totalCogs);
  }, 0);

  // Apply combined filters (search + brand + status)
  const applyFilters = (term: string, brand: string, status: string) => {
    if (!table) return;

    // Build filter function that combines all criteria
    table.setFilter((data: Cut) => {
      // Tab filter first
      if (activeTab === "production" && data.status === "Complete") return false;
      if (activeTab === "completed" && data.status !== "Complete") return false;

      // Brand filter
      if (brand && data.brand !== brand) return false;

      // Status filter
      if (status && data.status !== status) return false;

      // Search filter
      if (term.trim()) {
        const searchLower = term.toLowerCase();
        const matchesSearch =
          (data.cut_number || "").toLowerCase().includes(searchLower) ||
          (data.style || "").toLowerCase().includes(searchLower) ||
          (data.style_number || "").toLowerCase().includes(searchLower) ||
          (data.colors || "").toLowerCase().includes(searchLower) ||
          (data.brand || "").toLowerCase().includes(searchLower) ||
          (data.notes || "").toLowerCase().includes(searchLower);
        if (!matchesSearch) return false;
      }

      return true;
    });
  };

  // Login Screen
  if (!isLoggedIn) {
    return (
      <div class="flex items-center justify-center" style="background: #f3f3f3; height: calc(100vh - 32px);">
        <div class="p-8 rounded-lg shadow-lg" style="background: #fff; width: 360px; border: 1px solid #e0e0e0;">
          <div class="text-center mb-6">
            <div class="w-16 h-16 rounded-full mx-auto mb-4 flex items-center justify-center" style="background: #0078d4;">
              <i class="fa-solid fa-scissors text-2xl text-white"></i>
            </div>
            <h1 class="text-xl font-bold" style="color: #333;">WIP Tracker</h1>
            <p class="text-sm" style="color: #666;">Sign in to continue</p>
          </div>

          <div class="space-y-4">
            <div>
              <label class="block text-sm font-medium mb-1" style="color: #333;">Username</label>
              <input
                type="text"
                value={loginUsername}
                onInput={(e) => setLoginUsername((e.target as HTMLInputElement).value)}
                onKeyDown={(e) => e.key === "Enter" && handleLogin()}
                placeholder="Enter username"
                class="w-full px-3 py-2 rounded border"
                style="background: #fff; border-color: #ddd;"
              />
            </div>
            <div>
              <label class="block text-sm font-medium mb-1" style="color: #333;">Password</label>
              <input
                type="password"
                value={loginPassword}
                onInput={(e) => setLoginPassword((e.target as HTMLInputElement).value)}
                onKeyDown={(e) => e.key === "Enter" && handleLogin()}
                placeholder="Enter password"
                class="w-full px-3 py-2 rounded border"
                style="background: #fff; border-color: #ddd;"
              />
            </div>

            {loginError && (
              <div class="p-2 rounded text-sm" style="background: #fee2e2; color: #dc2626;">
                <i class="fa-solid fa-exclamation-circle mr-1"></i>
                {loginError}
              </div>
            )}

            <button
              type="button"
              onClick={handleLogin}
              class="w-full py-2 rounded font-medium"
              style="background: #0078d4; color: #fff;"
            >
              Sign In
            </button>
          </div>

          <div class="mt-6 pt-4" style="border-top: 1px solid #e0e0e0;">
            <p class="text-xs text-center mb-2" style="color: #999;">Accounts:</p>
            <div class="flex flex-col gap-1 text-xs" style="color: #666;">
              <div class="p-1.5 rounded text-center" style="background: #fef3c7;"><strong>max</strong> / max (Admin - Full Access)</div>
              <div class="p-1.5 rounded text-center" style="background: #f5f5f5;"><strong>renee</strong> / renee (Limited View)</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div class="flex w-full" style="background: #f3f3f3; height: calc(100vh - 32px); overflow: hidden;">
      {/* Activity Bar (VS Code style - light) */}
      {isMobile === false && (
        <div class="w-12 flex-shrink-0 flex flex-col items-center py-2 gap-0.5" style="background: #e8e8e8; border-right: 1px solid #d0d0d0;">
          {/* Role indicator at top */}
          <div
            class="w-10 h-10 flex items-center justify-center rounded mb-2"
            style={`background: ${roleConfig[currentRole].color}20; color: ${roleConfig[currentRole].color};`}
            title={`Current Role: ${roleConfig[currentRole].name} (${currentUser?.name})`}
          >
            <i class={`fa-solid ${roleConfig[currentRole].icon} text-lg`}></i>
          </div>
          <div class="w-8 border-b border-gray-300 mb-2"></div>
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            class="w-10 h-10 flex items-center justify-center rounded"
            style="color: #616161;"
            title="Import"
            onMouseOver={(e) => (e.currentTarget as HTMLElement).style.background = '#d4d4d4'}
            onMouseOut={(e) => (e.currentTarget as HTMLElement).style.background = 'transparent'}
          >
            <i class="fa-solid fa-file-import text-lg"></i>
          </button>
          <button
            type="button"
            onClick={() => {
              if (activeTab === "development") {
                setShowAddDevelopmentModal(true);
              } else {
                addNewCut();
              }
            }}
            class="w-10 h-10 flex items-center justify-center rounded"
            style="color: #616161;"
            title={activeTab === "development" ? "Add Development" : "Add Cut"}
            onMouseOver={(e) => (e.currentTarget as HTMLElement).style.background = '#d4d4d4'}
            onMouseOut={(e) => (e.currentTarget as HTMLElement).style.background = 'transparent'}
          >
            <i class="fa-solid fa-plus text-lg"></i>
          </button>
          <button
            type="button"
            class="w-10 h-10 flex items-center justify-center rounded"
            style="color: #616161;"
            title="Export"
            onMouseOver={(e) => (e.currentTarget as HTMLElement).style.background = '#d4d4d4'}
            onMouseOut={(e) => (e.currentTarget as HTMLElement).style.background = 'transparent'}
          >
            <i class="fa-solid fa-file-export text-lg"></i>
          </button>
          <button
            type="button"
            class="w-10 h-10 flex items-center justify-center rounded"
            style="color: #616161;"
            title="Print"
            onMouseOver={(e) => (e.currentTarget as HTMLElement).style.background = '#d4d4d4'}
            onMouseOut={(e) => (e.currentTarget as HTMLElement).style.background = 'transparent'}
          >
            <i class="fa-solid fa-print text-lg"></i>
          </button>
          <div class="flex-1"></div>
          {/* Toggle right sidebar */}
          <button
            type="button"
            onClick={() => setShowRightSidebar(!showRightSidebar)}
            class="w-10 h-10 flex items-center justify-center rounded"
            style={showRightSidebar ? `background: ${roleConfig[currentRole].color}20; color: ${roleConfig[currentRole].color};` : "color: #616161;"}
            title="Contractor View"
            onMouseOver={(e) => !showRightSidebar && ((e.currentTarget as HTMLElement).style.background = '#d4d4d4')}
            onMouseOut={(e) => !showRightSidebar && ((e.currentTarget as HTMLElement).style.background = 'transparent')}
          >
            <i class="fa-solid fa-user-gear text-lg"></i>
          </button>
          <button
            type="button"
            class="w-10 h-10 flex items-center justify-center rounded"
            style="color: #616161;"
            title="Settings"
            onMouseOver={(e) => (e.currentTarget as HTMLElement).style.background = '#d4d4d4'}
            onMouseOut={(e) => (e.currentTarget as HTMLElement).style.background = 'transparent'}
          >
            <i class="fa-solid fa-gear text-lg"></i>
          </button>
          {/* Logout button */}
          <button
            type="button"
            onClick={handleLogout}
            class="w-10 h-10 flex items-center justify-center rounded"
            style="color: #dc2626;"
            title={`Logout (${currentUser?.name})`}
            onMouseOver={(e) => (e.currentTarget as HTMLElement).style.background = '#fee2e2'}
            onMouseOut={(e) => (e.currentTarget as HTMLElement).style.background = 'transparent'}
          >
            <i class="fa-solid fa-right-from-bracket text-lg"></i>
          </button>
        </div>
      )}

      {/* Main Content */}
      <div class="flex flex-col flex-1 min-w-0" style="background: #f3f3f3;">
        {/* Tab Bar (VS Code style - light) */}
        {isMobile === false && (
          <div class="flex items-center flex-shrink-0" style="background: #ececec; height: 35px; border-bottom: 1px solid #d0d0d0;">
            {/* Tabs */}
            <div class="flex h-full flex-shrink-0">
              {/* Development Tab - Shows developments (style samples) */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab("development");
                  // Development tab shows developments table, not cuts
                  if (table) table.setFilter(() => false); // Hide all cuts
                }}
                class="flex items-center gap-2 px-3 h-full text-sm"
                style={activeTab === "development"
                  ? "background: #ffffff; color: #333333; border-top: 2px solid #9333ea; border-left: 1px solid #d0d0d0; border-right: 1px solid #d0d0d0;"
                  : "background: #ececec; color: #616161; border-top: 2px solid transparent;"}
              >
                <i class="fa-solid fa-flask text-xs" style="color: #9333ea;"></i>
                Development
                <span class="text-xs px-1.5 py-0.5 rounded" style="background: #9333ea; color: #fff;">
                  {developments.length}
                </span>
              </button>
              {/* Production Tab - All cuts that are not complete */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab("production");
                  if (table) table.setFilter((data: Cut) => data.status !== "Complete");
                }}
                class="flex items-center gap-2 px-3 h-full text-sm"
                style={activeTab === "production"
                  ? "background: #ffffff; color: #333333; border-top: 2px solid #0078d4; border-left: 1px solid #d0d0d0; border-right: 1px solid #d0d0d0;"
                  : "background: #ececec; color: #616161; border-top: 2px solid transparent;"}
              >
                <i class="fa-solid fa-industry text-xs" style="color: #0078d4;"></i>
                Production
                <span class="text-xs px-1.5 py-0.5 rounded" style="background: #0078d4; color: #fff;">
                  {cuts.filter(c => c.status !== "Complete").length}
                </span>
              </button>
              {/* Completed Tab */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab("completed");
                  if (table) table.setFilter((data: Cut) => data.status === "Complete");
                }}
                class="flex items-center gap-2 px-3 h-full text-sm"
                style={activeTab === "completed"
                  ? "background: #ffffff; color: #333333; border-top: 2px solid #16825d; border-left: 1px solid #d0d0d0; border-right: 1px solid #d0d0d0;"
                  : "background: #ececec; color: #616161; border-top: 2px solid transparent;"}
              >
                <i class="fa-solid fa-check-circle text-xs" style="color: #16825d;"></i>
                Completed
                <span class="text-xs px-1.5 py-0.5 rounded" style="background: #16825d; color: #fff;">
                  {cuts.filter(c => c.status === "Complete").length}
                </span>
              </button>
            </div>

            {/* Search & Filters */}
            <div class="ml-auto flex items-center gap-2 pr-2 flex-shrink-0">
              {/* Brand Filter */}
              <select
                value={brandFilter}
                onChange={(e) => {
                  const val = (e.target as HTMLSelectElement).value;
                  setBrandFilter(val);
                  applyFilters(searchTerm, val, statusFilter);
                }}
                class="px-2 py-1 text-xs rounded"
                style="background: #ffffff; border: 1px solid #d0d0d0; color: #333333;"
              >
                <option value="">All Brands</option>
                <option value="Clementine">Clementine</option>
                <option value="Rad-ish">Rad-ish</option>
                <option value="Other">Other</option>
              </select>

              {/* Status Filter - only for Production/Completed tabs */}
              {activeTab !== "development" && (
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    const val = (e.target as HTMLSelectElement).value;
                    setStatusFilter(val);
                    applyFilters(searchTerm, brandFilter, val);
                  }}
                  class="px-2 py-1 text-xs rounded"
                  style="background: #ffffff; border: 1px solid #d0d0d0; color: #333333;"
                >
                  <option value="">All Status</option>
                  <option value="In Progress">In Progress</option>
                  <option value="On Hold">On Hold</option>
                  <option value="Complete">Complete</option>
                </select>
              )}

              {/* Search */}
              <div class="relative">
                <i class="fa-solid fa-search absolute left-2 top-1/2 -translate-y-1/2 text-xs" style="color: #616161;"></i>
                <input
                  type="text"
                  placeholder="Search..."
                  value={searchTerm}
                  onInput={(e) => {
                    const term = (e.target as HTMLInputElement).value;
                    setSearchTerm(term);
                    applyFilters(term, brandFilter, statusFilter);
                  }}
                  class="pl-7 pr-2 py-1 text-xs rounded"
                  style="width: 150px; background: #ffffff; border: 1px solid #d0d0d0; color: #333333;"
                />
              </div>

              {/* Clear Filters */}
              {(searchTerm || brandFilter || statusFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm("");
                    setBrandFilter("");
                    setStatusFilter("");
                    if (table) {
                      if (activeTab === "production") {
                        table.setFilter((data: Cut) => data.status !== "Complete");
                      } else if (activeTab === "completed") {
                        table.setFilter((data: Cut) => data.status === "Complete");
                      } else {
                        table.clearFilter();
                      }
                    }
                  }}
                  class="px-2 py-1 text-xs rounded hover:bg-gray-200"
                  style="color: #616161;"
                  title="Clear filters"
                >
                  <i class="fa-solid fa-times"></i>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Loading indicator - show only while detecting mobile */}
        {isMobile === null && (
          <div class="absolute inset-0 flex items-center justify-center z-10" style="background: #f3f3f3;">
            <div style="color: #616161;">
              <i class="fa-solid fa-spinner fa-spin mr-2"></i>
              Loading...
            </div>
          </div>
        )}

        {/* Mobile Card View */}
        {isMobile === true ? (
          <MobileCardView cuts={cuts} />
        ) : (
          <div class="flex-1 overflow-hidden flex flex-col" style="padding-bottom: 22px;">
            {/* Development Table - reserve space for dashboard at bottom */}
            <div ref={devTableRef} class="w-full" style={activeTab === "development" ? "flex: 1 1 auto; min-height: 0; max-height: calc(100% - 90px);" : "display: none;"}></div>

            {/* Cuts Table */}
            <div ref={tableRef} class="w-full flex-1" style={activeTab !== "development" ? "" : "display: none;"}></div>

            {/* Dashboard Summary - shown on Development tab - BELOW the table */}
            {activeTab === "development" && (
              <div class="flex gap-2 px-3 py-2 flex-shrink-0" style="background: #f3f3f3; height: 80px;">
                {/* In Development */}
                <div class="flex-1 rounded-lg p-2 shadow-sm" style="background: #ffffff; border-left: 3px solid #9333ea;">
                  <div class="text-[10px] text-gray-500 uppercase">In Development</div>
                  <div class="text-lg font-bold" style="color: #9333ea;">{developments.filter(d => !d.approved).length}</div>
                  <div class="text-[10px] text-gray-400">styles</div>
                </div>
                {/* Approved */}
                <div class="flex-1 rounded-lg p-2 shadow-sm" style="background: #ffffff; border-left: 3px solid #22c55e;">
                  <div class="text-[10px] text-gray-500 uppercase">Approved</div>
                  <div class="text-lg font-bold" style="color: #22c55e;">{developments.filter(d => d.approved).length}</div>
                  <div class="text-[10px] text-gray-400">ready for production</div>
                </div>
                {/* Due This Week */}
                <div class="flex-1 rounded-lg p-2 shadow-sm" style="background: #ffffff; border-left: 3px solid #f97316;">
                  <div class="text-[10px] text-gray-500 uppercase">Due This Week</div>
                  <div class="text-lg font-bold" style="color: #f97316;">
                    {developments.filter(d => {
                      if (!d.due_date) return false;
                      const days = Math.ceil((new Date(d.due_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
                      return days >= 0 && days <= 7;
                    }).length}
                  </div>
                  <div class="text-[10px] text-gray-400">need attention</div>
                </div>
                {/* Overdue */}
                <div class="flex-1 rounded-lg p-2 shadow-sm" style="background: #ffffff; border-left: 3px solid #ef4444;">
                  <div class="text-[10px] text-gray-500 uppercase">Overdue</div>
                  <div class="text-lg font-bold" style="color: #ef4444;">
                    {developments.filter(d => {
                      if (!d.due_date) return false;
                      const days = Math.ceil((new Date(d.due_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
                      return days < 0;
                    }).length}
                  </div>
                  <div class="text-[10px] text-gray-400">past due</div>
                </div>
                {/* Total Dev Cost */}
                <div class="flex-1 rounded-lg p-2 shadow-sm" style="background: #ffffff; border-left: 3px solid #0078d4;">
                  <div class="text-[10px] text-gray-500 uppercase">Total Investment</div>
                  <div class="text-lg font-bold" style="color: #0078d4;">
                    ${developments.reduce((sum, d) => sum + (d.pattern_fee_actual || 0) + (d.sample_sew_actual || 0) + (d.fabric_cost_actual || 0) + (d.material_cost_actual || 0) + (d.wash_cost_actual || 0) + (d.other_fees_actual || 0), 0).toLocaleString()}
                  </div>
                  <div class="text-[10px] text-gray-400">actual spent</div>
                </div>
                {/* Avg Margin */}
                <div class="flex-1 rounded-lg p-2 shadow-sm" style="background: #ffffff; border-left: 3px solid #16825d;">
                  <div class="text-[10px] text-gray-500 uppercase">Avg Margin</div>
                  <div class="text-lg font-bold" style="color: #16825d;">
                    {(() => {
                      const withMargin = developments.filter(d => d.sell_price && d.sell_price > 0);
                      if (withMargin.length === 0) return "—";
                      const avgMargin = withMargin.reduce((sum, d) => sum + ((d.sell_price! - (d.target_cost || 0)) / d.sell_price!) * 100, 0) / withMargin.length;
                      return `${avgMargin.toFixed(1)}%`;
                    })()}
                  </div>
                  <div class="text-[10px] text-gray-400">target margin</div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer with summary stats - responsive */}
        <Footer
          totalPOs={totalPOs}
          totalUnits={totalUnits}
          totalValue={totalValue}
          totalProfit={totalProfit}
          isLocked={isLocked}
          onToggleLock={toggleLock}
        />
      </div>

      {/* Right Sidebar - Contractor/Role View Panel */}
      {showRightSidebar && isMobile === false && (
        <div class="flex-shrink-0 flex flex-col" style="width: 280px; background: #f8f8f8; border-left: 1px solid #d0d0d0;">
          {/* Sidebar Header */}
          <div class="flex items-center justify-between px-3 py-2" style="background: #ececec; border-bottom: 1px solid #d0d0d0;">
            <span class="text-sm font-medium" style="color: #333;">Contractor View</span>
            <button
              type="button"
              onClick={() => setShowRightSidebar(false)}
              class="w-6 h-6 flex items-center justify-center rounded hover:bg-gray-200"
              style="color: #616161;"
            >
              <i class="fa-solid fa-times text-sm"></i>
            </button>
          </div>

          {/* Role Selector */}
          <div class="px-3 py-3" style="border-bottom: 1px solid #e0e0e0;">
            <label class="text-xs text-gray-500 uppercase mb-2 block">View As</label>
            <div class="grid grid-cols-2 gap-2">
              {(Object.keys(roleConfig) as UserRole[]).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setCurrentRole(role)}
                  class="flex items-center gap-2 px-2 py-1.5 rounded text-xs"
                  style={currentRole === role
                    ? `background: ${roleConfig[role].color}20; color: ${roleConfig[role].color}; border: 1px solid ${roleConfig[role].color};`
                    : "background: #fff; color: #666; border: 1px solid #ddd;"
                  }
                >
                  <i class={`fa-solid ${roleConfig[role].icon}`}></i>
                  {roleConfig[role].name}
                </button>
              ))}
            </div>
          </div>

          {/* Current Role Info */}
          <div class="px-3 py-3" style="border-bottom: 1px solid #e0e0e0;">
            <div class="flex items-center gap-2 mb-2">
              <div
                class="w-8 h-8 rounded flex items-center justify-center"
                style={`background: ${roleConfig[currentRole].color}20; color: ${roleConfig[currentRole].color};`}
              >
                <i class={`fa-solid ${roleConfig[currentRole].icon}`}></i>
              </div>
              <div>
                <div class="text-sm font-medium" style="color: #333;">{roleConfig[currentRole].name}</div>
                <div class="text-xs text-gray-500">
                  {currentRole === "admin" ? "Full access" : "Stage manager view"}
                </div>
              </div>
            </div>
            {currentRole !== "admin" && (
              <div class="mt-2 p-2 rounded text-xs" style="background: #fff3cd; color: #856404;">
                <i class="fa-solid fa-info-circle mr-1"></i>
                Sensitive data hidden
              </div>
            )}
          </div>

          {/* Contractor Filter */}
          <div class="px-3 py-3" style="border-bottom: 1px solid #e0e0e0;">
            <label class="text-xs text-gray-500 uppercase mb-2 block">Filter by Contractor</label>
            <input
              type="text"
              value={contractorFilter}
              onInput={(e) => setContractorFilter((e.target as HTMLInputElement).value)}
              placeholder="Search contractor..."
              class="w-full px-2 py-1.5 text-sm border rounded"
              style="background: #fff; border-color: #ddd;"
            />
          </div>

          {/* Quick Stats for Current Role */}
          <div class="px-3 py-3 flex-1">
            <label class="text-xs text-gray-500 uppercase mb-2 block">Your Tasks</label>
            {currentRole === "admin" ? (
              <div class="text-xs text-gray-500">Viewing all data as Admin</div>
            ) : (
              <div class="space-y-2">
                <div class="flex items-center justify-between p-2 rounded" style="background: #fff;">
                  <span class="text-sm" style="color: #333;">Pending</span>
                  <span class="text-sm font-bold" style={`color: ${roleConfig[currentRole].color};`}>
                    {cuts.filter(c => {
                      const stageField = `stage_${currentRole}` as keyof Cut;
                      return c[stageField] === false && c.status !== "Complete";
                    }).length}
                  </span>
                </div>
                <div class="flex items-center justify-between p-2 rounded" style="background: #fff;">
                  <span class="text-sm" style="color: #333;">Completed</span>
                  <span class="text-sm font-bold" style="color: #22c55e;">
                    {cuts.filter(c => {
                      const stageField = `stage_${currentRole}` as keyof Cut;
                      return c[stageField] === true;
                    }).length}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Apply Filter Button */}
          {currentRole !== "admin" && (
            <div class="px-3 py-3" style="border-top: 1px solid #e0e0e0;">
              <button
                type="button"
                onClick={() => {
                  // Filter table to show only relevant rows for this role
                  if (table) {
                    table.setFilter((data: Cut) => {
                      // Show cuts that need this stage OR have this stage complete
                      const stageField = `stage_${currentRole}` as keyof Cut;
                      return data.status !== "Complete"; // Show all production cuts for now
                    });
                  }
                }}
                class="w-full py-2 rounded text-sm font-medium"
                style={`background: ${roleConfig[currentRole].color}; color: #fff;`}
              >
                <i class="fa-solid fa-filter mr-1"></i>
                Show My Tasks Only
              </button>
            </div>
          )}
        </div>
      )}

      {/* Upload Modal */}
      {showUploadModal && (
        <UploadModal
          cutId={currentCutId!}
          field={currentField!}
          onClose={() => setShowUploadModal(false)}
          onUploaded={async () => {
            setShowUploadModal(false);
            await refreshData();
          }}
        />
      )}

      {/* Size Matrix Modal */}
      {showSizeModal && (
        <SizeMatrixModal
          cutId={currentCutId!}
          onClose={() => setShowSizeModal(false)}
          onSaved={async () => {
            setShowSizeModal(false);
            await refreshData();
          }}
        />
      )}

      {/* Process Modal */}
      {showProcessModal && currentField && (() => {
        const modalData = JSON.parse(currentField);
        const stageKey = modalData.stageName?.toLowerCase() || '';
        // Use currentRole state directly since it's in render scope
        const role = currentRole;
        const visiblePrices = roleConfig[role].visibleProcessPrices;
        const hidePrices = visiblePrices[0] !== 'all' && !visiblePrices.includes(stageKey);
        // Viewer role can edit dates for Cut, Sew, and Finish only
        const editableDateProcesses = ['cut', 'sew', 'finish'];
        const canEditDates = role === 'viewer' && editableDateProcesses.includes(stageKey);
        console.log('ProcessModal Debug:', { stageName: modalData.stageName, stageKey, role, visiblePrices, hidePrices, canEditDates });
        return (
          <ProcessModal
            {...modalData}
            isLocked={isLocked}
            hidePrices={hidePrices}
            canEditDates={canEditDates}
            onClose={() => setShowProcessModal(false)}
            onSaved={async () => {
              setShowProcessModal(false);
              await refreshData();
            }}
          />
        );
      })()}

      {/* Add/Edit Cut Modal */}
      {showAddCutModal && (
        <AddCutModal
          onClose={() => { setShowAddCutModal(false); setEditCutData(null); }}
          onSubmit={handleAddCutSubmit}
          editData={editCutData}
        />
      )}

      {/* BOM Modal */}
      {showBomModal && bomData && (
        <BomModal
          cutData={bomData}
          onClose={() => setShowBomModal(false)}
          onSaved={async () => {
            setShowBomModal(false);
            await refreshData();
          }}
        />
      )}

      {showImportModal && (
        <ImportModal
          onClose={() => setShowImportModal(false)}
          onImported={async () => {
            setShowImportModal(false);
            await refreshData();
          }}
        />
      )}

      {/* Marker Request Modal */}
      {showMarkerRequestModal && markerRequestCutData && (
        <MarkerRequestModal
          cutData={markerRequestCutData}
          onClose={() => {
            setShowMarkerRequestModal(false);
            setMarkerRequestCutData(null);
          }}
          onSaved={async () => {
            setShowMarkerRequestModal(false);
            setMarkerRequestCutData(null);
            await refreshData();
          }}
        />
      )}

      {/* Add Development Modal */}
      {showAddDevelopmentModal && (
        <AddDevelopmentModal
          onClose={() => {
            setShowAddDevelopmentModal(false);
            setEditDevelopmentData(null);
          }}
          onSubmit={async (data) => {
            try {
              if (editDevelopmentData?.id) {
                await fetch("/api/developments", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ id: editDevelopmentData.id, ...data })
                });
              } else {
                await fetch("/api/developments", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(data)
                });
              }
              setShowAddDevelopmentModal(false);
              setEditDevelopmentData(null);
              await refreshDevelopments();
            } catch (err) {
              console.error("Failed to save development:", err);
              alert("Failed to save development");
            }
          }}
          editData={editDevelopmentData}
        />
      )}

      {/* Activity Log Modal */}
      {showActivityLog && activityLogData && (
        <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div class="bg-white rounded-lg shadow-xl w-[500px] max-h-[600px] flex flex-col">
            <div class="flex items-center justify-between px-4 py-3 border-b border-gray-200">
              <h3 class="text-lg font-semibold text-gray-800">
                <i class="fa-solid fa-clock-rotate-left mr-2 text-gray-500"></i>
                Activity History - {activityLogData.entityName}
              </h3>
              <button
                type="button"
                class="text-gray-400 hover:text-gray-600"
                onClick={() => { setShowActivityLog(false); setActivityLogData(null); setActivityLogs([]); }}
              >
                <i class="fa-solid fa-times"></i>
              </button>
            </div>
            <div class="flex-1 overflow-y-auto p-4">
              {activityLogs.length === 0 ? (
                <div class="text-center text-gray-500 py-8">
                  <i class="fa-solid fa-inbox text-4xl mb-2"></i>
                  <p>No activity recorded yet</p>
                </div>
              ) : (
                <div class="space-y-3">
                  {activityLogs.map((log, idx) => (
                    <div key={idx} class="flex gap-3 text-sm">
                      <div class="flex-shrink-0 w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
                        <i class={`fa-solid ${
                          log.action === 'created' ? 'fa-plus text-green-500' :
                          log.action === 'updated' ? 'fa-pen text-blue-500' :
                          log.action === 'deleted' ? 'fa-trash text-red-500' :
                          log.action === 'created_cut' ? 'fa-scissors text-purple-500' :
                          'fa-circle text-gray-400'
                        }`}></i>
                      </div>
                      <div class="flex-1">
                        <div class="text-gray-800">
                          {log.action === 'created' && 'Created'}
                          {log.action === 'updated' && `Updated ${log.field_name || 'field'}`}
                          {log.action === 'deleted' && 'Deleted'}
                          {log.action === 'created_cut' && `Created cut ${log.new_value || ''}`}
                          {log.old_value && log.new_value && (
                            <span class="text-gray-500 ml-1">
                              from <span class="text-red-500">{log.old_value}</span> to <span class="text-green-500">{log.new_value}</span>
                            </span>
                          )}
                        </div>
                        <div class="text-xs text-gray-400">
                          {new Date(log.created_at).toLocaleString()}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div class="px-4 py-3 border-t border-gray-200 flex justify-end">
              <button
                type="button"
                class="px-4 py-2 bg-gray-100 text-gray-700 rounded hover:bg-gray-200"
                onClick={() => { setShowActivityLog(false); setActivityLogData(null); setActivityLogs([]); }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Context Menu */}
      {contextMenu && (
        <div
          class="fixed bg-white border border-gray-200 rounded-lg shadow-lg py-1 z-50"
          style={{ left: contextMenu.x, top: contextMenu.y, minWidth: '180px' }}
          onClick={() => setContextMenu(null)}
        >
          {contextMenu.cut && (
            <>
              <button
                type="button"
                class="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 flex items-center gap-2"
                onClick={() => { setEditCutData(contextMenu.cut); setShowAddCutModal(true); setContextMenu(null); }}
              >
                <i class="fa-solid fa-pen text-gray-500 w-4"></i> Edit Cut
              </button>
              <button
                type="button"
                class="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 flex items-center gap-2"
                onClick={async () => {
                  const cut = contextMenu.cut!;
                  const newCut = { ...cut, id: undefined, cut_number: `${cut.cut_number}-COPY` };
                  await fetch('/api/cuts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newCut) });
                  await refreshData();
                  setContextMenu(null);
                }}
              >
                <i class="fa-solid fa-copy text-gray-500 w-4"></i> Duplicate
              </button>
              <button
                type="button"
                class="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 flex items-center gap-2"
                onClick={async () => {
                  const cut = contextMenu.cut!;
                  try {
                    const res = await fetch(`/api/activity-log?entity_type=cut&entity_id=${cut.id}`);
                    const logs = await res.json();
                    setActivityLogs(logs);
                    setActivityLogData({ entityType: 'cut', entityId: cut.id, entityName: cut.cut_number });
                    setShowActivityLog(true);
                  } catch (e) {
                    console.error('Failed to fetch activity log:', e);
                  }
                  setContextMenu(null);
                }}
              >
                <i class="fa-solid fa-clock-rotate-left text-gray-500 w-4"></i> View History
              </button>
              <div class="border-t border-gray-200 my-1"></div>
              <button
                type="button"
                class="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 flex items-center gap-2"
                onClick={async () => {
                  const cut = contextMenu.cut!;
                  await fetch('/api/cuts', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: cut.id, status: 'Archived' }) });
                  await refreshData();
                  setContextMenu(null);
                }}
              >
                <i class="fa-solid fa-box-archive text-gray-500 w-4"></i> Archive
              </button>
              <button
                type="button"
                class="w-full px-4 py-2 text-left text-sm hover:bg-red-50 text-red-600 flex items-center gap-2"
                onClick={async () => {
                  if (confirm('Delete this cut? This cannot be undone.')) {
                    await fetch(`/api/cuts/${contextMenu.cut!.id}`, { method: 'DELETE' });
                    await refreshData();
                  }
                  setContextMenu(null);
                }}
              >
                <i class="fa-solid fa-trash w-4"></i> Delete
              </button>
            </>
          )}
          {contextMenu.development && (
            <>
              <button
                type="button"
                class="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 flex items-center gap-2"
                onClick={() => { setEditDevelopmentData(contextMenu.development); setShowAddDevelopmentModal(true); setContextMenu(null); }}
              >
                <i class="fa-solid fa-pen text-gray-500 w-4"></i> Edit Development
              </button>
              <button
                type="button"
                class="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 flex items-center gap-2"
                onClick={async () => {
                  const dev = contextMenu.development!;
                  const newDev = { ...dev, id: undefined, style_name: `${dev.style_name}-COPY` };
                  await fetch('/api/developments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newDev) });
                  await refreshDevelopments();
                  setContextMenu(null);
                }}
              >
                <i class="fa-solid fa-copy text-gray-500 w-4"></i> Duplicate
              </button>
              <button
                type="button"
                class="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 flex items-center gap-2"
                onClick={async () => {
                  const dev = contextMenu.development!;
                  try {
                    const res = await fetch(`/api/activity-log?entity_type=development&entity_id=${dev.id}`);
                    const logs = await res.json();
                    setActivityLogs(logs);
                    setActivityLogData({ entityType: 'development', entityId: dev.id, entityName: dev.style_name });
                    setShowActivityLog(true);
                  } catch (e) {
                    console.error('Failed to fetch activity log:', e);
                  }
                  setContextMenu(null);
                }}
              >
                <i class="fa-solid fa-clock-rotate-left text-gray-500 w-4"></i> View History
              </button>
              <div class="border-t border-gray-200 my-1"></div>
              <button
                type="button"
                class="w-full px-4 py-2 text-left text-sm hover:bg-red-50 text-red-600 flex items-center gap-2"
                onClick={async () => {
                  if (confirm('Delete this development? This cannot be undone.')) {
                    await fetch(`/api/developments/${contextMenu.development!.id}`, { method: 'DELETE' });
                    await refreshDevelopments();
                  }
                  setContextMenu(null);
                }}
              >
                <i class="fa-solid fa-trash w-4"></i> Delete
              </button>
            </>
          )}
        </div>
      )}

      {/* Custom styles */}
      <style>{`
        .stage-cell { position: relative; display: flex; align-items: center; justify-content: center; }
        .days-badge { position: absolute; top: -8px; font-size: 10px; font-weight: bold; color: #333; }
        .tabulator { font-size: 12px; background-color: white !important; }
        .tabulator .tabulator-tableholder { background-color: white !important; }
        .tabulator-cell { padding: 4px 8px !important; }
        .print-icon-wrapper { cursor: pointer; }
        .print-dropdown-floating .print-option {
          padding: 10px 14px; cursor: pointer; font-size: 12px;
          display: flex; align-items: center; gap: 10px;
        }
        .print-dropdown-floating .print-option:hover { background: #f3f4f6; }
        .print-dropdown-floating .print-option:first-child { border-radius: 6px 6px 0 0; }
        .print-dropdown-floating .print-option:last-child { border-radius: 0 0 6px 6px; }
        .print-dropdown-floating .print-option i { width: 16px; color: #666; }

        /* Stage dropdown styles */
        .stage-dropdown-floating { background: white; border: 1px solid #ddd; border-radius: 6px; box-shadow: 0 4px 12px rgba(0,0,0,0.15); z-index: 9999; min-width: 180px; }
        .stage-dropdown-header { padding: 10px 14px; border-bottom: 1px solid #eee; display: flex; justify-content: space-between; align-items: center; }
        .stage-dropdown-option { padding: 10px 14px; cursor: pointer; font-size: 12px; display: flex; align-items: center; gap: 10px; }
        .stage-dropdown-option:hover { background: #f3f4f6; }
        .stage-dropdown-option i { width: 16px; }
        .stage-dropdown-divider { border-top: 1px solid #eee; margin: 4px 0; }
        .stage-dropdown-row { padding: 8px 14px; display: flex; align-items: center; gap: 8px; font-size: 12px; }
        .stage-dropdown-row label { width: 40px; color: #666; }
        .stage-date-input { flex: 1; padding: 4px 8px; border: 1px solid #ddd; border-radius: 4px; font-size: 12px; }

        /* Custom scrollbar - fluorescent yellow at 60% opacity */
        .tabulator .tabulator-tableholder::-webkit-scrollbar { width: 10px; height: 10px; }
        .tabulator .tabulator-tableholder::-webkit-scrollbar-track { background: rgba(255, 255, 255, 0.3); border-radius: 5px; }
        .tabulator .tabulator-tableholder::-webkit-scrollbar-thumb { background: rgba(204, 255, 0, 0.6); border-radius: 5px; }
        .tabulator .tabulator-tableholder::-webkit-scrollbar-thumb:hover { background: rgba(204, 255, 0, 0.8); }
        .tabulator .tabulator-tableholder { scrollbar-color: rgba(204, 255, 0, 0.6) rgba(255, 255, 255, 0.3); scrollbar-width: thin; }
      `}</style>
    </div>
  );
}

