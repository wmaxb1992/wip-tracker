// Status color utilities for due date indicators

export interface StatusInfo {
  color: string;
  bg: string;
  label: string;
  border: string;
}

export const getStatusInfo = (dueDate: string | null | undefined): StatusInfo => {
  if (!dueDate) {
    return { color: '#9ca3af', bg: '#f9fafb', label: 'No date', border: '#e5e7eb' };
  }
  
  const due = new Date(dueDate);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) {
    return { 
      color: '#ef4444', 
      bg: '#fef2f2', 
      label: diffDays === 0 ? 'Due today' : `${Math.abs(diffDays)}d late`, 
      border: '#fca5a5' 
    };
  }
  if (diffDays <= 3) {
    return { color: '#f97316', bg: '#fff7ed', label: `${diffDays}d left`, border: '#fdba74' };
  }
  if (diffDays <= 7) {
    return { color: '#eab308', bg: '#fefce8', label: `${diffDays}d left`, border: '#fde047' };
  }
  return { color: '#22c55e', bg: '#f0fdf4', label: `${diffDays}d left`, border: '#86efac' };
};

// Get row styling based on due date
export const getRowStyle = (dueDate: string | null | undefined): { boxShadow: string; backgroundColor: string; borderBottom: string } => {
  if (!dueDate) {
    return { boxShadow: '', backgroundColor: '', borderBottom: '1px solid #e5e7eb' };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate);
  due.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return {
      boxShadow: "inset 4px 0 0 0 #ef4444",
      backgroundColor: "rgba(239, 68, 68, 0.05)",
      borderBottom: "1px solid rgba(239, 68, 68, 0.3)"
    };
  } else if (diffDays === 0) {
    return {
      boxShadow: "inset 4px 0 0 0 #ef4444",
      backgroundColor: "rgba(239, 68, 68, 0.05)",
      borderBottom: "1px solid rgba(239, 68, 68, 0.3)"
    };
  } else if (diffDays <= 3) {
    return {
      boxShadow: "inset 4px 0 0 0 #f97316",
      backgroundColor: "rgba(249, 115, 22, 0.03)",
      borderBottom: "1px solid rgba(249, 115, 22, 0.25)"
    };
  } else if (diffDays <= 7) {
    return {
      boxShadow: "inset 4px 0 0 0 #eab308",
      backgroundColor: "rgba(234, 179, 8, 0.03)",
      borderBottom: "1px solid rgba(234, 179, 8, 0.25)"
    };
  }
  
  return {
    boxShadow: "inset 4px 0 0 0 #22c55e",
    backgroundColor: "",
    borderBottom: "1px solid rgba(34, 197, 94, 0.2)"
  };
};

// Format due date for display
export const formatDueDate = (dueDate: string | null | undefined): { text: string; color: string } => {
  if (!dueDate) return { text: '', color: '#9ca3af' };
  
  const date = new Date(dueDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(date);
  due.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  let statusColor = '#22c55e'; // green - on time (7+ days)
  let statusText = '';

  if (diffDays < 0) {
    statusColor = '#ef4444';
    statusText = `${Math.abs(diffDays)}d late`;
  } else if (diffDays === 0) {
    statusColor = '#ef4444';
    statusText = 'Today';
  } else if (diffDays <= 3) {
    statusColor = '#f97316';
  } else if (diffDays <= 7) {
    statusColor = '#eab308';
  }

  const dateStr = `${date.getMonth() + 1}/${date.getDate()}`;
  return { text: statusText || dateStr, color: statusColor };
};

