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

// CR-02: maxCapacity <= 0 means unlimited; > 0 means capped capacity
export function getCapacitySummary(activeCount: number, maxCapacity = 0) {
  if (maxCapacity <= 0) {
    return {
      isUnlimited: true,
      isFull: false,
      label: `${activeCount} (Không giới hạn)`,
    };
  }
  return {
    isUnlimited: false,
    isFull: activeCount >= maxCapacity,
    label: `${activeCount}/${maxCapacity}`,
  };
}
