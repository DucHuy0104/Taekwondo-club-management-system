const DAY_LABELS: Record<number, string> = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  7: 'Chủ Nhật',
};

export function formatDayOfWeekVn(dayOfWeek: number): string {
  return DAY_LABELS[dayOfWeek] || `Thứ ${dayOfWeek}`;
}

export function getCapacitySummary(activeCount: number, maxCapacity: number) {
  const safeMax = Math.max(1, maxCapacity);
  const percent = Math.min(100, Math.round((activeCount / safeMax) * 100));
  return {
    percent,
    isFull: activeCount >= safeMax,
    label: `${activeCount}/${maxCapacity}`,
  };
}
