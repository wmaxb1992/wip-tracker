interface FooterProps {
  totalPOs: number;
  totalUnits: number;
  totalValue: number;
  totalProfit: number;
  isLocked: boolean;
  onToggleLock: () => void;
}

export default function Footer({ totalPOs, totalUnits, totalValue, totalProfit, isLocked, onToggleLock }: FooterProps) {
  return (
    <div
      class="fixed bottom-0 left-0 right-0 flex flex-col md:flex-row items-center justify-between text-xs px-2 md:px-4 py-0 h-[22px]"
      style="background: #333333; color: #cccccc;"
    >
      <div class="flex items-center gap-4 md:gap-6">
        <div class="flex items-center gap-1">
          <i class="fa-solid fa-layer-group text-[10px]"></i>
          <span>{totalPOs} POs</span>
        </div>
        <div class="flex items-center gap-1">
          <i class="fa-solid fa-cubes text-[10px]"></i>
          <span>{totalUnits.toLocaleString()} units</span>
        </div>
        <div class="flex items-center gap-1">
          <i class="fa-solid fa-dollar-sign text-[10px]"></i>
          <span>${totalValue.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
        </div>
        <div class="flex items-center gap-1">
          <i class="fa-solid fa-chart-line text-[10px]"></i>
          <span style={totalProfit >= 0 ? "color: #90EE90;" : "color: #ff6b6b;"}>
            ${totalProfit.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
          </span>
        </div>
      </div>

      <div class="flex items-center gap-4">
        {/* Status Legend */}
        <div class="hidden md:flex items-center gap-3 text-[11px]">
          <span class="flex items-center gap-1">
            <span style="color:#ff6b6b">●</span>
            <span>Overdue</span>
          </span>
          <span class="flex items-center gap-1">
            <span style="color:#ffa500">●</span>
            <span>1-3d</span>
          </span>
          <span class="flex items-center gap-1">
            <span style="color:#ffd700">●</span>
            <span>4-7d</span>
          </span>
          <span class="flex items-center gap-1">
            <span style="color:#90EE90">●</span>
            <span>7+d</span>
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleLock}
          class="flex items-center gap-1 hover:opacity-80"
          style="color: #ffffff;"
        >
          <i class={`fa-solid ${isLocked ? 'fa-lock' : 'fa-lock-open'} text-[10px]`}></i>
          <span class="text-[11px] hidden md:inline">{isLocked ? 'Locked' : 'Edit'}</span>
        </button>
      </div>
    </div>
  );
}

