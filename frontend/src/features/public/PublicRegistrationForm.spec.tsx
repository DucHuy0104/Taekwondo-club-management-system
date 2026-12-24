import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicRegistrationForm } from './PublicRegistrationForm';

vi.mock('./api', () => ({
  fetchPublicCatalog: vi.fn(),
  submitPublicRegistration: vi.fn(),
}));

import { fetchPublicCatalog, submitPublicRegistration } from './api';

const BRANCH_1 = '10000000-0000-4000-8000-000000000001';
const BRANCH_2 = '10000000-0000-4000-8000-000000000002';
const CLASS_1 = '20000000-0000-4000-8000-000000000001';
const CLASS_2 = '20000000-0000-4000-8000-000000000002';

describe('PublicRegistrationForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchPublicCatalog).mockResolvedValue({
      minIndependentStudentAge: 16,
      branches: [
        { id: BRANCH_1, code: 'CN-01', name: 'Cơ sở 1 - Trung tâm', address: 'Quận 1' },
        { id: BRANCH_2, code: 'CN-02', name: 'Cơ sở 2 - Thủ Đức', address: 'Thủ Đức' },
      ],
      classes: [
        {
          id: CLASS_1,
          code: 'CLS-TN1',
          name: 'Lớp Thiếu Nhi Cơ Bản',
          targetGroup: '6–11 tuổi',
          colorHex: '#2563EB',
          branchId: BRANCH_1,
          schedules: [
            { dayOfWeek: 2, startTime: '17:30', endTime: '19:00', roomName: 'Sân 1' },
          ],
        },
        {
          id: CLASS_2,
          code: 'CLS-NL2',
          name: 'Lớp Người Lớn Thủ Đức',
          targetGroup: '16+ tuổi',
          colorHex: '#16A34A',
          branchId: BRANCH_2,
          schedules: [
            { dayOfWeek: 3, startTime: '19:00', endTime: '20:30', roomName: 'Sân 2' },
          ],
        },
      ],
      tuitionPlans: [
        {
          id: 'plan-1',
          code: 'MONTHLY_3S',
          name: 'Gói Tháng (3 buổi/tuần)',
          billingCycle: 'monthly',
          priceVnd: '500000',
          branchId: BRANCH_1,
        },
      ],
    });
  });

  it('requires guardian details and consent for students under 16 and submits successfully with studentCode', async () => {
    vi.mocked(submitPublicRegistration).mockResolvedValue({
      studentCode: 'VS-2026-088',
      fullName: 'Nguyễn Bảo An',
      status: 'trial',
      message: 'Đã tiếp nhận đăng ký tập thử thành công.',
    });

    const { container } = render(<PublicRegistrationForm />);

    // Wait for catalog to load and render classes + plans of default branch
    await screen.findByText('Gói Tháng (3 buổi/tuần)');
    expect(screen.getAllByText(/Lớp Thiếu Nhi Cơ Bản/).length).toBeGreaterThan(0);
    expect(screen.queryByText('Lớp Người Lớn Thủ Đức')).toBeNull();

    // Fill student info for a 10-year-old child (< 16)
    fireEvent.change(screen.getByLabelText(/Họ và tên học viên/i), {
      target: { value: 'Nguyễn Bảo An' },
    });
    fireEvent.change(screen.getByLabelText(/Ngày sinh/i), {
      target: { value: '2016-05-10' },
    });
    fireEvent.change(screen.getByLabelText(/Số điện thoại liên hệ/i), {
      target: { value: '0901234567' },
    });

    // Guardian section appears automatically
    expect(
      screen.getByText(/Thông tin phụ huynh \/ người giám hộ \(Bắt buộc cho học viên dưới 16 tuổi\)/i),
    ).toBeTruthy();

    // Submit without guardian info -> blocked by client-side validation
    fireEvent.click(screen.getByRole('button', { name: 'Gửi đăng ký tập thử' }));
    expect(
      await screen.findByText(/Vui lòng nhập họ tên phụ huynh/i),
    ).toBeTruthy();
    expect(
      screen.getByText(/Vui lòng nhập số điện thoại phụ huynh/i),
    ).toBeTruthy();
    expect(
      screen.getByText(/Học viên dưới 16 tuổi cần xác nhận đồng ý của phụ huynh/i),
    ).toBeTruthy();
    expect(submitPublicRegistration).not.toHaveBeenCalled();

    // Complete guardian info & consent
    fireEvent.change(screen.getByLabelText(/Họ tên phụ huynh/i), {
      target: { value: 'Nguyễn Văn Hùng' },
    });
    fireEvent.change(screen.getByLabelText(/Số điện thoại phụ huynh/i), {
      target: { value: '0912345678' },
    });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.change(screen.getByLabelText(/Lớp mong muốn/i), {
      target: { value: CLASS_1 },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Gửi đăng ký tập thử' }));

    await waitFor(() => {
      expect(submitPublicRegistration).toHaveBeenCalledWith({
        branchId: BRANCH_1,
        registrationType: 'trial',
        fullName: 'Nguyễn Bảo An',
        dateOfBirth: '2016-05-10',
        gender: 'male',
        phone: '0901234567',
        guardianName: 'Nguyễn Văn Hùng',
        guardianPhone: '0912345678',
        guardianConsentConfirmed: true,
        desiredClassId: CLASS_1,
      });
    });

    // Confirmation card shows studentCode cleanly
    await screen.findByText('Đăng ký thành công!');
    expect(screen.getByText('VS-2026-088')).toBeTruthy();

    // Ensure no internal spec codes leak to public UI
    expect(container.textContent).not.toMatch(/\(Dev\)/);
    expect(container.textContent).not.toMatch(/\b(BR|FR|CR|UC|GAP|OQ|NFR)-\d+/);
  });
});
