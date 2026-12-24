import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsPanel } from './SettingsPanel';

vi.mock('./api', () => ({
  fetchSettingsOverview: vi.fn(),
  updateSystemSettings: vi.fn(),
  createBranch: vi.fn(),
  updateBranch: vi.fn(),
}));

import {
  createBranch,
  fetchSettingsOverview,
  updateSystemSettings,
} from './api';

const INITIAL_SETTINGS = [
  {
    key: 'absence_alert_threshold',
    value: '3',
    valueType: 'integer',
    description: 'Số buổi vắng liên tiếp (BR-01)',
    updatedAt: '2026-12-20T00:00:00.000Z',
  },
  {
    key: 'absence_count_mode',
    value: 'unexcused_only',
    valueType: 'enum(unexcused_only,all_absences)',
    description: 'Chế độ đếm buổi vắng (BR-01)',
    updatedAt: '2026-12-20T00:00:00.000Z',
  },
  {
    key: 'min_independent_student_age',
    value: '16',
    valueType: 'integer',
    description: 'Độ tuổi tối thiểu (BR-04)',
    updatedAt: '2026-12-20T00:00:00.000Z',
  },
  {
    key: 'billing_max_retries',
    value: '3',
    valueType: 'integer',
    description: 'Số lần nhắc nợ (BR-02)',
    updatedAt: '2026-12-20T00:00:00.000Z',
  },
  {
    key: 'overdue_lock_days',
    value: '30',
    valueType: 'integer',
    description: 'Số ngày quá hạn tự khóa (BR-03)',
    updatedAt: '2026-12-20T00:00:00.000Z',
  },
  {
    key: 'maintenance_mode',
    value: 'false',
    valueType: 'boolean',
    description: 'Bảo trì hệ thống (NFR-04)',
    updatedAt: '2026-12-20T00:00:00.000Z',
  },
];

describe('SettingsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchSettingsOverview).mockResolvedValue({
      branches: [
        {
          id: 'branch-1',
          code: 'CN-01',
          name: 'Cơ sở 1 - Trung tâm',
          address: '123 Lê Lợi, Quận 1',
          status: 'active',
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      settings: INITIAL_SETTINGS,
    });
  });

  it('validates and saves all 6 club settings and creates a new branch', async () => {
    vi.mocked(updateSystemSettings).mockResolvedValue({
      settings: INITIAL_SETTINGS.map((s) =>
        s.key === 'absence_alert_threshold' ? { ...s, value: '4' } : s,
      ),
      message: 'Đã cập nhật cấu hình hệ thống thành công.',
    });

    vi.mocked(createBranch).mockResolvedValue({
      branch: {
        id: 'branch-2',
        code: 'CN-03',
        name: 'Cơ sở 3 - Thủ Đức',
        address: '45 Võ Văn Ngân',
        status: 'active',
        createdAt: '2026-12-24T00:00:00.000Z',
      },
      message: 'Đã thêm chi nhánh mới thành công.',
    });

    const { container } = render(<SettingsPanel />);

    // Wait for settings and branches to render
    await screen.findByText('Cơ sở 1 - Trung tâm');
    const thresholdInput = screen.getByLabelText(
      /Ngưỡng cảnh báo vắng liên tiếp/i,
    ) as HTMLInputElement;
    expect(thresholdInput.value).toBe('3');

    // Internal spec codes from DB descriptions must NEVER leak to UI
    expect(container.textContent).not.toMatch(/\b(BR|FR|CR|NFR|UC|GAP|OQ)-\d+/);

    // Client validation blocks out-of-range values
    fireEvent.change(thresholdInput, { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu cài đặt' }));

    expect(
      await screen.findByText(/phải nằm trong khoảng 1 đến 20/i),
    ).toBeTruthy();
    expect(updateSystemSettings).not.toHaveBeenCalled();

    // Enter valid values & save all 6 settings
    fireEvent.change(thresholdInput, { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText(/Chế độ đếm buổi vắng/i), {
      target: { value: 'all_absences' },
    });
    fireEvent.click(screen.getByLabelText(/Chế độ bảo trì hệ thống/i));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu cài đặt' }));

    await waitFor(() => {
      expect(updateSystemSettings).toHaveBeenCalledWith([
        { key: 'absence_alert_threshold', value: '4' },
        { key: 'absence_count_mode', value: 'all_absences' },
        { key: 'min_independent_student_age', value: '16' },
        { key: 'billing_max_retries', value: '3' },
        { key: 'overdue_lock_days', value: '30' },
        { key: 'maintenance_mode', value: 'true' },
      ]);
    });

    // Create a new branch
    fireEvent.click(screen.getByRole('button', { name: '+ Thêm cơ sở' }));
    fireEvent.change(screen.getByLabelText(/Mã cơ sở/i), {
      target: { value: 'cn-03' },
    });
    fireEvent.change(screen.getByLabelText(/Tên cơ sở/i), {
      target: { value: 'Cơ sở 3 - Thủ Đức' },
    });
    fireEvent.change(screen.getByLabelText(/Địa chỉ/i), {
      target: { value: '45 Võ Văn Ngân' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu cơ sở mới' }));

    await waitFor(() => {
      expect(createBranch).toHaveBeenCalledWith({
        code: 'CN-03',
        name: 'Cơ sở 3 - Thủ Đức',
        address: '45 Võ Văn Ngân',
      });
    });
  });
});
