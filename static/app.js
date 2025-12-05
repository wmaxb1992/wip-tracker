// App State
let currentUser = null;
let table = null;

// DOM Elements
const loginScreen = document.getElementById('login-screen');
const appScreen = document.getElementById('app-screen');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
const logoutBtn = document.getElementById('logout-btn');
const userNameEl = document.getElementById('user-name');
const userRoleEl = document.getElementById('user-role');
const adminControls = document.getElementById('admin-controls');
const addCutBtn = document.getElementById('add-cut-btn');
const uploadModal = document.getElementById('upload-modal');
const uploadBtn = document.getElementById('upload-btn');
const closeModalBtns = document.querySelectorAll('.close-modal');
const sizeModal = document.getElementById('size-modal');
const sizeMatrixBody = document.getElementById('size-matrix-body');
const addColorRowBtn = document.getElementById('add-color-row');
const saveSizeMatrixBtn = document.getElementById('save-size-matrix');
const processModal = document.getElementById('process-modal');
const saveProcessBtn = document.getElementById('save-process');

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
    checkSession();
    setupEventListeners();
});

function setupEventListeners() {
    loginForm.addEventListener('submit', handleLogin);
    logoutBtn.addEventListener('click', handleLogout);
    addCutBtn.addEventListener('click', addNewRow);
    uploadBtn.addEventListener('click', handleFileUpload);
    addColorRowBtn.addEventListener('click', addSizeMatrixRow);
    saveSizeMatrixBtn.addEventListener('click', saveSizeMatrix);
    saveProcessBtn.addEventListener('click', () => window.saveProcessFromModal());
    closeModalBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            uploadModal.classList.add('hidden');
            sizeModal.classList.add('hidden');
            processModal.classList.add('hidden');
        });
    });
}

async function addNewRow() {
    // Create a new empty cut in database
    const { data, error } = await supabase
        .from('cuts')
        .insert([{
            cut_number: '',
            style: '',
            progress: 0,
            status: 'Pending',
            created_by: currentUser.id
        }])
        .select()
        .single();

    if (error) {
        alert('Error adding row: ' + error.message);
        return;
    }

    // Add to table and focus on first editable cell
    const row = table.addRow(data, true);
    row.then((r) => {
        const firstCell = r.getCell('cut_number');
        if (firstCell) firstCell.edit();
    });
}

function checkSession() {
    const savedUser = localStorage.getItem('wip_user');
    if (savedUser) {
        currentUser = JSON.parse(savedUser);
        showApp();
    }
}

async function handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    
    try {
        const { data, error } = await supabase
            .from('users')
            .select('*')
            .eq('username', username)
            .eq('password', password)
            .single();
        
        if (error || !data) {
            loginError.textContent = 'Invalid username or password';
            return;
        }
        
        currentUser = data;
        localStorage.setItem('wip_user', JSON.stringify(currentUser));
        showApp();
    } catch (err) {
        loginError.textContent = 'Login failed. Please try again.';
        console.error(err);
    }
}

function handleLogout() {
    currentUser = null;
    localStorage.removeItem('wip_user');
    loginScreen.classList.remove('hidden');
    appScreen.classList.add('hidden');
    loginForm.reset();
}

function showApp() {
    loginScreen.classList.add('hidden');
    appScreen.classList.remove('hidden');
    
    userNameEl.textContent = currentUser.name;
    userRoleEl.textContent = currentUser.role;
    userRoleEl.className = 'role-badge ' + currentUser.role;
    
    if (currentUser.role === 'admin') {
        adminControls.classList.remove('hidden');
    }

    initTable();
}

function showModal(modal) {
    modal.classList.remove('hidden');
}

// Calculate time until due (returns object with weeks and days)
function weeksUntilDue(dueDate) {
    if (!dueDate) return null;
    const due = new Date(dueDate);
    const now = new Date();
    const diffTime = due - now;
    const totalDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    const weeks = Math.floor(Math.abs(totalDays) / 7);
    const days = Math.abs(totalDays) % 7;
    return { totalDays, weeks, days, isOverdue: totalDays < 0 };
}

function formatTimeTillDue(timeObj) {
    if (!timeObj) return '';
    const { weeks, days, isOverdue } = timeObj;

    let text = '';
    if (weeks > 0) text += `${weeks} week${weeks !== 1 ? 's' : ''}`;
    if (weeks > 0 && days > 0) text += ' and ';
    if (days > 0 || weeks === 0) text += `${days} day${days !== 1 ? 's' : ''}`;

    if (isOverdue) text += ' overdue';
    return text;
}

// File formatter for table cells
function fileFormatter(cell, formatterParams, onRendered) {
    const value = cell.getValue();
    const field = cell.getField();
    const rowData = cell.getRow().getData();
    
    if (value) {
        return `<a href="${value}" target="_blank" class="file-link">View</a>`;
    }
    return `<button class="file-upload-btn" onclick="openUploadModal('${rowData.id}', '${field}')">Upload</button>`;
}

window.openUploadModal = function(cutId, field) {
    document.getElementById('upload-cut-id').value = cutId;
    document.getElementById('upload-field').value = field;
    document.getElementById('file-input').value = '';
    document.getElementById('upload-status').textContent = '';
    showModal(uploadModal);
};

async function initTable() {
    const isAdmin = currentUser.role === 'admin';

    // Stage icon formatter with days on top and status color
    const stageFormatterWithDays = (cell) => {
        const val = cell.getValue(); // completed?
        const icon = cell.getColumn().getDefinition().icon;
        const daysField = cell.getColumn().getDefinition().daysField;
        const rowData = cell.getRow().getData();
        const days = rowData[daysField] || 0;
        const dueDate = rowData.due_date ? new Date(rowData.due_date) : null;

        // Stage order and their completion fields
        const stageOrder = ['cut_days', 'sew_days', 'wash_days', 'print_days', 'finish_days'];
        const stageComplete = ['stage_cut', 'stage_sew', 'stage_wash', 'stage_print', 'stage_iron'];
        const stageIndex = stageOrder.indexOf(daysField);

        // Check if previous stage is complete (or if this is the first stage)
        const prevStageComplete = stageIndex === 0 ? true : rowData[stageComplete[stageIndex - 1]];

        // Determine status color
        let statusClass = '';

        if (val) {
            // This stage is complete - green
            statusClass = 'stage-status-done';
        } else if (prevStageComplete && dueDate) {
            // Previous stage is done, this stage is active - check timing
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            // Calculate when this stage should be done (due date minus remaining stages after this one)
            let remainingDays = 0;
            for (let i = stageIndex + 1; i < stageOrder.length; i++) {
                remainingDays += rowData[stageOrder[i]] || 0;
            }
            const stageDueDate = new Date(dueDate);
            stageDueDate.setDate(stageDueDate.getDate() - remainingDays);

            const daysUntilDue = Math.ceil((stageDueDate - today) / (1000 * 60 * 60 * 24));

            if (daysUntilDue < 0) {
                statusClass = 'stage-status-late'; // behind - red
            } else if (daysUntilDue <= 3) {
                statusClass = 'stage-status-warning'; // close - orange
            } else {
                statusClass = 'stage-status-ok'; // on time - green
            }
        }
        // If previous stage not complete, no color (statusClass stays empty)

        const iconClass = val ? 'stage-done' : 'stage-pending';
        const daysDisplay = days > 0 ? `<span class="stage-days">${days}</span>` : '';
        return `<div class="stage-cell ${statusClass}">${daysDisplay}<i class="${icon} ${iconClass}"></i></div>`;
    };

    // Store current cell for process modal
    let currentProcessCell = null;

    // Setup process modal date/days sync
    const processDaysInput = document.getElementById('process-days');
    const processDateInput = document.getElementById('process-complete-date');

    processDaysInput.addEventListener('input', () => {
        const days = parseInt(processDaysInput.value) || 0;
        if (days > 0) {
            const completeDate = new Date();
            completeDate.setDate(completeDate.getDate() + days);
            processDateInput.value = completeDate.toISOString().split('T')[0];
        }
    });

    processDateInput.addEventListener('input', () => {
        const selectedDate = new Date(processDateInput.value);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const diffTime = selectedDate - today;
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        processDaysInput.value = diffDays > 0 ? diffDays : 0;
    });

    // Open process modal
    window.openProcessModal = function(cell, stageName, stageField, daysField) {
        currentProcessCell = cell;
        const rowData = cell.getRow().getData();

        document.getElementById('process-modal-title').textContent = `${stageName} Process`;
        document.getElementById('process-cut-id').value = rowData.id;
        document.getElementById('process-stage-field').value = stageField;
        document.getElementById('process-days-field').value = daysField;
        processDaysInput.value = rowData[daysField] || '';
        document.getElementById('process-completed').checked = rowData[stageField] || false;

        // Calculate completion date from today + days
        const days = rowData[daysField] || 0;
        if (days > 0) {
            const completeDate = new Date();
            completeDate.setDate(completeDate.getDate() + days);
            processDateInput.value = completeDate.toISOString().split('T')[0];
        } else {
            processDateInput.value = '';
        }

        processModal.classList.remove('hidden');
    };

    // Save process (exposed to window for event listener)
    window.saveProcessFromModal = async function() {
        const cutId = document.getElementById('process-cut-id').value;
        const stageField = document.getElementById('process-stage-field').value;
        const daysField = document.getElementById('process-days-field').value;
        const days = parseInt(document.getElementById('process-days').value) || 0;
        const completed = document.getElementById('process-completed').checked;

        await supabase.from('cuts').update({
            [stageField]: completed,
            [daysField]: days
        }).eq('id', cutId);

        if (currentProcessCell) {
            currentProcessCell.getRow().update({
                [stageField]: completed,
                [daysField]: days
            });
        }

        processModal.classList.add('hidden');
    };

    // Photo formatter
    const photoFormatter = (cell) => {
        const url = cell.getValue();
        if (url) {
            return `<img src="${url}" style="height:30px; cursor:pointer;" onclick="window.open('${url}')">`;
        }
        return `<button class="file-upload-btn" onclick="openUploadModal('${cell.getRow().getData().id}', 'photo_url')"><i class="fa-solid fa-camera"></i></button>`;
    };

    // Define columns based on role
    const columns = [
        {title:"Cut #", field:"cut_number", editor: isAdmin ? "input" : false, frozen: true, width: 80},
        {title:"Photo", field:"photo_url", formatter: photoFormatter, hozAlign:"center", width: 70},
        {title:"Style", field:"style", editor: isAdmin ? "input" : false, width: 100},
        {title:"Style #", field:"style_number", editor: isAdmin ? "input" : false, width: 80},
        {title:"Colors", field:"colors", editor: isAdmin ? "input" : false, width: 100},
        // Production stages grouped
        {title:"Processes", columns: [
            {title:"Cut", field:"stage_cut", icon:"fa-solid fa-scissors", daysField:"cut_days", formatter: stageFormatterWithDays, hozAlign:"center", width: 50, headerSort: false,
                cellClick: (_e, cell) => openProcessModal(cell, 'Cut', 'stage_cut', 'cut_days')},
            {title:"Sew", field:"stage_sew", icon:"fa-solid fa-shirt", daysField:"sew_days", formatter: stageFormatterWithDays, hozAlign:"center", width: 50, headerSort: false,
                cellClick: (_e, cell) => openProcessModal(cell, 'Sew', 'stage_sew', 'sew_days')},
            {title:"Wash", field:"stage_wash", icon:"fa-solid fa-droplet", daysField:"wash_days", formatter: stageFormatterWithDays, hozAlign:"center", width: 55, headerSort: false,
                cellClick: (_e, cell) => openProcessModal(cell, 'Wash', 'stage_wash', 'wash_days')},
            {title:"Print", field:"stage_print", icon:"fa-solid fa-print", daysField:"print_days", formatter: stageFormatterWithDays, hozAlign:"center", width: 50, headerSort: false,
                cellClick: (_e, cell) => openProcessModal(cell, 'Print', 'stage_print', 'print_days')},
            {title:"Finish", field:"stage_iron", icon:"fa-solid fa-temperature-high", daysField:"finish_days", formatter: stageFormatterWithDays, hozAlign:"center", width: 55, headerSort: false,
                cellClick: (_e, cell) => openProcessModal(cell, 'Finish', 'stage_iron', 'finish_days')},
            {title:"<span class='vertical-header'>Total Days</span>", field:"total_days", hozAlign:"center", width: 35, headerSort: false,
                mutator: (_value, data) => {
                    return (data.cut_days || 0) + (data.sew_days || 0) + (data.wash_days || 0) + (data.print_days || 0) + (data.finish_days || 0);
                },
                formatter: (cell) => {
                    const val = cell.getValue();
                    return val > 0 ? val : '';
                }},
        ]},
        {title:"Est. Complete", field:"est_complete", width: 90, hozAlign:"center",
            mutator: (_value, data) => {
                const totalDays = (data.cut_days || 0) + (data.sew_days || 0) + (data.wash_days || 0) + (data.print_days || 0) + (data.finish_days || 0);
                if (totalDays === 0) return null;
                const today = new Date();
                today.setDate(today.getDate() + totalDays);
                return today;
            },
            formatter: (cell) => {
                const date = cell.getValue();
                if (!date) return '';
                return `${date.getMonth() + 1}/${date.getDate()}`;
            }},
        {title:"Due", field:"due_date", editor: isAdmin ? "date" : false, width: 60, hozAlign:"center",
            formatter: (cell) => {
                const val = cell.getValue();
                if (!val) return '';
                const date = new Date(val);
                return `${date.getMonth() + 1}/${date.getDate()}`;
            },
            sorter: (a, b) => {
                if (!a) return 1;
                if (!b) return -1;
                return new Date(a) - new Date(b);
            }},
        {title:"Time Till Due", field:"weeks_till_due", width: 140, mutator: (_value, data) => weeksUntilDue(data.due_date),
            formatter: (cell) => {
                const timeObj = cell.getValue();
                if (!timeObj) return '';
                const text = formatTimeTillDue(timeObj);
                if (timeObj.isOverdue) return `<span style="color:red">${text}</span>`;
                if (timeObj.totalDays <= 14) return `<span style="color:orange">${text}</span>`;
                return text;
            }},
        {title:"Qty", field:"quantity", width: 70, hozAlign:"center",
            formatter: (cell) => {
                const qty = cell.getValue() || 0;
                return `<span style="cursor:pointer" onclick="openSizeMatrix('${cell.getRow().getData().id}')">${qty} <i class="fa-solid fa-table-cells" style="font-size:10px;color:#666"></i></span>`;
            }},
        {title:"Cut Ticket", field:"cut_ticket_url", formatter: fileFormatter, width: 100},
        {title:"Notes", field:"notes", editor:"textarea", width: 200},
        {title:"Status", field:"status", editor:"list", width: 110,
            editorParams:{values:["Pending", "In Progress", "Complete", "On Hold"]}},
    ];

    // Add PDF print column at the beginning
    columns.unshift({
        title:"PDF", field:"print_pdf",
        formatter: (cell) => {
            const data = cell.getRow().getData();
            return `<i class='fa-solid fa-file-pdf print-btn'
                data-cut='${JSON.stringify(data).replace(/'/g, "&#39;")}'
                style='font-size:16px;color:#e74c3c;'></i>`;
        },
        width: 45, hozAlign:"center", headerSort: false, frozen: true,
        cellClick: (_e, cell) => generateCutTicketPDF(cell.getRow().getData()),
        cellMouseEnter: (_e, cell) => showPdfPreview(_e, cell.getRow().getData()),
        cellMouseLeave: () => hidePdfPreview()
    });

    // Add delete column for admin
    if (isAdmin) {
        columns.push({
            title:"", field:"delete", formatter:"buttonCross", width: 50, hozAlign:"center",
            cellClick: async (_e, cell) => {
                if (confirm('Delete this cut?')) {
                    const id = cell.getRow().getData().id;
                    await supabase.from('cuts').delete().eq('id', id);
                    cell.getRow().delete();
                }
            }
        });
    }

    // Fetch cuts first
    console.log('Fetching cuts before table init...');
    const { data: cutsData, error: cutsError } = await supabase
        .from('cuts')
        .select('*');

    console.log('Cuts fetched:', cutsData, 'Error:', cutsError);

    table = new Tabulator("#cuts-table", {
        data: cutsData || [],  // Load data directly
        layout: "fitColumns",
        responsiveLayout: "hide",
        addRowPos: "top",
        history: true,
        pagination: "local",
        paginationSize: 15,
        paginationCounter: "rows",
        movableColumns: true,
        initialSort: [{column: "due_date", dir: "asc"}],
        columnDefaults: {tooltip: true},
        columns: columns,
        renderHorizontal: "virtual",
        headerVisible: true,
    });

    console.log('Table initialized with', cutsData?.length || 0, 'rows');

    // Cell edit handler
    table.on("cellEdited", async (cell) => {
        const rowData = cell.getRow().getData();
        const field = cell.getField();
        const value = cell.getValue();

        // If due_date changed, recalculate weeks till due
        if (field === 'due_date') {
            const weeks = weeksUntilDue(value);
            cell.getRow().update({ weeks_till_due: weeks });
        }

        await supabase
            .from('cuts')
            .update({[field]: value, updated_at: new Date().toISOString()})
            .eq('id', rowData.id);
    });


    // Subscribe to real-time updates
    supabase
        .channel('cuts-changes')
        .on('postgres_changes',
            { event: '*', schema: 'public', table: 'cuts' },
            (payload) => {
                console.log('Real-time update:', payload);
                handleRealtimeUpdate(payload);
            }
        )
        .subscribe();
}

function handleRealtimeUpdate(payload) {
    const { eventType, new: newRecord, old: oldRecord } = payload;

    if (eventType === 'INSERT') {
        // Add new row to table
        const rowData = { ...newRecord, weeks_till_due: weeksUntilDue(newRecord.due_date) };
        table.addRow(rowData, true); // true = add to top
    } else if (eventType === 'UPDATE') {
        // Update existing row
        const row = table.getRows().find(r => r.getData().id === newRecord.id);
        if (row) {
            const rowData = { ...newRecord, weeks_till_due: weeksUntilDue(newRecord.due_date) };
            row.update(rowData);
        }
    } else if (eventType === 'DELETE') {
        // Remove row from table
        const row = table.getRows().find(r => r.getData().id === oldRecord.id);
        if (row) {
            row.delete();
        }
    }
}

async function loadCuts() {
    console.log('Loading cuts...');
    const { data, error } = await supabase
        .from('cuts')
        .select('*');

    console.log('Cuts data:', data);
    console.log('Cuts error:', error);

    if (error) {
        console.error('Error loading cuts:', error);
        alert('Error loading cuts: ' + error.message);
        return;
    }

    table.replaceData(data || []);
    console.log('Table updated with', data?.length || 0, 'rows');
}

async function handleFileUpload() {
    const fileInput = document.getElementById('file-input');
    const cutId = document.getElementById('upload-cut-id').value;
    const field = document.getElementById('upload-field').value;
    const statusEl = document.getElementById('upload-status');

    if (!fileInput.files.length) {
        statusEl.textContent = 'Please select a file';
        return;
    }

    const file = fileInput.files[0];
    const fileName = `${cutId}/${field}_${Date.now()}_${file.name}`;

    statusEl.textContent = 'Uploading...';

    const { data, error } = await supabase.storage
        .from('cut-files')
        .upload(fileName, file);

    if (error) {
        statusEl.textContent = 'Upload failed: ' + error.message;
        return;
    }

    // Get public URL
    const { data: urlData } = supabase.storage
        .from('cut-files')
        .getPublicUrl(fileName);

    // Update the cut record
    await supabase
        .from('cuts')
        .update({[field]: urlData.publicUrl})
        .eq('id', cutId);

    // Refresh table
    await loadCuts();

    uploadModal.classList.add('hidden');
    statusEl.textContent = '';
}

// Size Matrix Functions
window.openSizeMatrix = async function(cutId) {
    document.getElementById('size-cut-id').value = cutId;
    sizeMatrixBody.innerHTML = '';

    // Load existing size breakdown
    const { data } = await supabase.from('size_breakdown').select('*').eq('cut_id', cutId);

    if (data && data.length > 0) {
        data.forEach(row => addSizeMatrixRow(row));
    } else {
        addSizeMatrixRow(); // Add one empty row
    }

    updateSizeMatrixTotals();
    sizeModal.classList.remove('hidden');
}

function addSizeMatrixRow(existingData = null) {
    const row = document.createElement('tr');
    row.innerHTML = `
        <td><input type="text" class="color-input" value="${existingData?.color || ''}" placeholder="Color"></td>
        <td><input type="number" class="size-xs" value="${existingData?.size_xs || 0}" min="0"></td>
        <td><input type="number" class="size-s" value="${existingData?.size_s || 0}" min="0"></td>
        <td><input type="number" class="size-m" value="${existingData?.size_m || 0}" min="0"></td>
        <td><input type="number" class="size-l" value="${existingData?.size_l || 0}" min="0"></td>
        <td><input type="number" class="size-xl" value="${existingData?.size_xl || 0}" min="0"></td>
        <td><input type="number" class="size-xxl" value="${existingData?.size_xxl || 0}" min="0"></td>
        <td class="row-total">0</td>
        <td><button class="delete-row-btn" onclick="this.closest('tr').remove(); updateSizeMatrixTotals();">×</button></td>
    `;
    if (existingData?.id) row.dataset.id = existingData.id;
    sizeMatrixBody.appendChild(row);

    // Add event listeners for auto-calculation
    row.querySelectorAll('input[type="number"]').forEach(input => {
        input.addEventListener('input', () => {
            updateRowTotal(row);
            updateSizeMatrixTotals();
        });
    });

    updateRowTotal(row);
}

function updateRowTotal(row) {
    const sizes = ['xs', 's', 'm', 'l', 'xl', 'xxl'];
    let total = 0;
    sizes.forEach(size => {
        total += parseInt(row.querySelector(`.size-${size}`).value) || 0;
    });
    row.querySelector('.row-total').textContent = total;
}

window.updateSizeMatrixTotals = function() {
    const sizes = ['xs', 's', 'm', 'l', 'xl', 'xxl'];
    let grandTotal = 0;

    sizes.forEach(size => {
        let colTotal = 0;
        sizeMatrixBody.querySelectorAll(`.size-${size}`).forEach(input => {
            colTotal += parseInt(input.value) || 0;
        });
        document.getElementById(`total-${size}`).textContent = colTotal;
        grandTotal += colTotal;
    });

    document.getElementById('total-all').textContent = grandTotal;
}

async function saveSizeMatrix() {
    const cutId = document.getElementById('size-cut-id').value;

    // Delete existing rows for this cut
    await supabase.from('size_breakdown').delete().eq('cut_id', cutId);

    // Collect all rows
    const rows = [];
    sizeMatrixBody.querySelectorAll('tr').forEach(tr => {
        const color = tr.querySelector('.color-input').value.trim();
        if (!color) return;

        rows.push({
            cut_id: cutId,
            color: color,
            size_xs: parseInt(tr.querySelector('.size-xs').value) || 0,
            size_s: parseInt(tr.querySelector('.size-s').value) || 0,
            size_m: parseInt(tr.querySelector('.size-m').value) || 0,
            size_l: parseInt(tr.querySelector('.size-l').value) || 0,
            size_xl: parseInt(tr.querySelector('.size-xl').value) || 0,
            size_xxl: parseInt(tr.querySelector('.size-xxl').value) || 0,
        });
    });

    if (rows.length > 0) {
        await supabase.from('size_breakdown').insert(rows);
    }

    // Update quantity in cuts table with total
    const totalQty = parseInt(document.getElementById('total-all').textContent) || 0;
    await supabase.from('cuts').update({ quantity: totalQty }).eq('id', cutId);

    await loadCuts();
    sizeModal.classList.add('hidden');
}

// PDF Preview Popover Functions
function showPdfPreview(e, data) {
    let popover = document.getElementById('pdf-preview-popover');
    if (!popover) {
        popover = document.createElement('div');
        popover.id = 'pdf-preview-popover';
        popover.className = 'pdf-preview-popover';
        document.body.appendChild(popover);
    }

    const photoHtml = data.photo_url ? `<img src="${data.photo_url}" style="width:60px;height:60px;object-fit:cover;border-radius:4px;">` : '';
    const dueDate = data.due_date ? new Date(data.due_date).toLocaleDateString() : '-';

    popover.innerHTML = `
        <div class="pdf-preview-header">CUT TICKET #${data.cut_number || ''}</div>
        <div class="pdf-preview-content">
            ${photoHtml}
            <div class="pdf-preview-info">
                <div><strong>Style:</strong> ${data.style || '-'}</div>
                <div><strong>Style #:</strong> ${data.style_number || '-'}</div>
                <div><strong>Qty:</strong> ${data.quantity || 0}</div>
                <div><strong>Due:</strong> ${dueDate}</div>
            </div>
        </div>
        <div class="pdf-preview-footer">Click to download PDF</div>
    `;

    const rect = e.target.getBoundingClientRect();
    popover.style.left = (rect.left + rect.width / 2 - 110) + 'px';
    popover.style.top = (rect.top - popover.offsetHeight - 10) + 'px';
    popover.style.display = 'block';

    // Adjust if off screen
    if (parseInt(popover.style.top) < 0) {
        popover.style.top = (rect.bottom + 10) + 'px';
    }
}

function hidePdfPreview() {
    const popover = document.getElementById('pdf-preview-popover');
    if (popover) {
        popover.style.display = 'none';
    }
}

// PDF Cut Ticket Generation
async function generateCutTicketPDF(cutData) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    // Fetch size breakdown for this cut
    const { data: sizeData } = await supabase
        .from('size_breakdown')
        .select('*')
        .eq('cut_id', cutData.id);

    // Header
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text('CUT TICKET', 105, 20, { align: 'center' });

    // Cut number box
    doc.setFontSize(24);
    doc.setDrawColor(0);
    doc.setLineWidth(1);
    doc.rect(140, 10, 60, 20);
    doc.text(`#${cutData.cut_number || ''}`, 170, 24, { align: 'center' });

    // Basic info section
    let yPos = 45;
    const leftCol = 15;
    const rightCol = 110;

    // Add photo if available
    if (cutData.photo_url) {
        try {
            const img = new Image();
            img.crossOrigin = 'Anonymous';
            await new Promise((resolve, reject) => {
                img.onload = resolve;
                img.onerror = reject;
                img.src = cutData.photo_url;
            });
            // Calculate dimensions to maintain aspect ratio
            const maxWidth = 40;
            const maxHeight = 50;
            let imgWidth = img.width;
            let imgHeight = img.height;
            const ratio = Math.min(maxWidth / imgWidth, maxHeight / imgHeight);
            imgWidth = imgWidth * ratio;
            imgHeight = imgHeight * ratio;
            doc.addImage(img, 'JPEG', leftCol, yPos, imgWidth, imgHeight);
            yPos += 5;
        } catch (_e) {
            console.log('Could not load image for PDF');
        }
    }

    // Info section (to the right of photo if photo exists)
    const infoCol = cutData.photo_url ? 60 : leftCol;

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Style:', infoCol, yPos);
    doc.setFont('helvetica', 'normal');
    doc.text(cutData.style || '-', infoCol + 25, yPos);

    doc.setFont('helvetica', 'bold');
    doc.text('Style #:', rightCol, yPos);
    doc.setFont('helvetica', 'normal');
    doc.text(cutData.style_number || '-', rightCol + 25, yPos);

    yPos += 10;
    doc.setFont('helvetica', 'bold');
    doc.text('Colors:', infoCol, yPos);
    doc.setFont('helvetica', 'normal');
    doc.text(cutData.colors || '-', infoCol + 25, yPos);

    doc.setFont('helvetica', 'bold');
    doc.text('Total Qty:', rightCol, yPos);
    doc.setFont('helvetica', 'normal');
    doc.text(String(cutData.quantity || 0), rightCol + 30, yPos);

    yPos += 10;
    doc.setFont('helvetica', 'bold');
    doc.text('Due Date:', infoCol, yPos);
    doc.setFont('helvetica', 'normal');
    const dueDate = cutData.due_date ? new Date(cutData.due_date).toLocaleDateString() : '-';
    doc.text(dueDate, infoCol + 30, yPos);

    // Move yPos down if we had a photo
    if (cutData.photo_url) {
        yPos = Math.max(yPos, 45 + 55);
    }

    // Size breakdown table
    yPos += 15;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('SIZE BREAKDOWN', 105, yPos, { align: 'center' });
    yPos += 5;

    if (sizeData && sizeData.length > 0) {
        const tableData = sizeData.map(row => [
            row.color,
            row.size_xs || 0,
            row.size_s || 0,
            row.size_m || 0,
            row.size_l || 0,
            row.size_xl || 0,
            row.size_xxl || 0,
            (row.size_xs || 0) + (row.size_s || 0) + (row.size_m || 0) +
            (row.size_l || 0) + (row.size_xl || 0) + (row.size_xxl || 0)
        ]);

        // Calculate column totals
        const totals = ['TOTAL', 0, 0, 0, 0, 0, 0, 0];
        sizeData.forEach(row => {
            totals[1] += row.size_xs || 0;
            totals[2] += row.size_s || 0;
            totals[3] += row.size_m || 0;
            totals[4] += row.size_l || 0;
            totals[5] += row.size_xl || 0;
            totals[6] += row.size_xxl || 0;
            totals[7] += (row.size_xs || 0) + (row.size_s || 0) + (row.size_m || 0) +
                         (row.size_l || 0) + (row.size_xl || 0) + (row.size_xxl || 0);
        });
        tableData.push(totals);

        doc.autoTable({
            startY: yPos,
            head: [['COLOR', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'TOTAL']],
            body: tableData,
            theme: 'grid',
            headStyles: { fillColor: [60, 60, 60], fontSize: 9 },
            bodyStyles: { fontSize: 9, halign: 'center' },
            columnStyles: { 0: { halign: 'left' } },
            margin: { left: 30, right: 30 },
            tableWidth: 'auto',
            didParseCell: function(data) {
                // Grey background for TOTAL row (last row)
                if (data.row.index === tableData.length - 1) {
                    data.cell.styles.fillColor = [200, 200, 200];
                    data.cell.styles.fontStyle = 'bold';
                }
            }
        });

        yPos = doc.lastAutoTable.finalY + 15;
    } else {
        yPos += 10;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.text('No size breakdown data', 105, yPos, { align: 'center' });
        yPos += 15;
    }

    // Process stages
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('PROCESS STAGES', leftCol, yPos);
    yPos += 5;

    const stages = [
        { name: 'Cut', field: 'stage_cut', days: 'cut_days' },
        { name: 'Sew', field: 'stage_sew', days: 'sew_days' },
        { name: 'Wash', field: 'stage_wash', days: 'wash_days' },
        { name: 'Print', field: 'stage_print', days: 'print_days' },
        { name: 'Finish', field: 'stage_iron', days: 'finish_days' }
    ];

    const stageData = stages.map(s => [
        s.name,
        cutData[s.days] ? `${cutData[s.days]} days` : '-',
        cutData[s.field] ? 'COMPLETE' : 'PENDING'
    ]);

    doc.autoTable({
        startY: yPos,
        head: [['STAGE', 'DAYS', 'STATUS']],
        body: stageData,
        theme: 'grid',
        headStyles: { fillColor: [60, 60, 60], fontSize: 9 },
        bodyStyles: { fontSize: 9 },
        margin: { left: leftCol },
        tableWidth: 100
    });

    yPos = doc.lastAutoTable.finalY + 15;

    // Notes section
    if (cutData.notes) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.text('NOTES', leftCol, yPos);
        yPos += 7;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        const splitNotes = doc.splitTextToSize(cutData.notes, 180);
        doc.text(splitNotes, leftCol, yPos);
    }

    // Footer
    doc.setFontSize(8);
    doc.setFont('helvetica', 'italic');
    doc.text(`Generated: ${new Date().toLocaleString()}`, 105, 285, { align: 'center' });

    // Save PDF
    doc.save(`Cut_Ticket_${cutData.cut_number || cutData.id}.pdf`);
}
