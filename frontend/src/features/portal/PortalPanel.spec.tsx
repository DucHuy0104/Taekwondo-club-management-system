import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthUser } from '@/features/auth/api';
import { PortalPanel } from './PortalPanel';

vi.mock('@/features/students/api', () => ({
  fetchStudents: vi.fn(),
}));

vi.mock('@/features/classes/api', () => ({
  fetchClasses: vi.fn(),
  fetchClassSessions: vi.fn(),
}));

vi.mock('@/features/billing/api', () => ({
  fetchInvoices: vi.fn(),
}));

vi.mock('@/features/attendance/api', () => ({
  fetchStudentAttendanceHistory: vi.fn(),
}));

import { fetchStudents } from '@/features/students/api';
import { fetchClasses, fetchClassSessions } from '@/features/classes/api';
import { fetchInvoices } from '@/features/billing/api';
import { fetchStudentAttendanceHistory } from '@/features/attendance/api';

const PARENT_USER: AuthUser = {
  userId: 'parent-user-1',
  fullName: 'Phụ huynh Minh Hoàng',
  email: 'phuhuynh@taekwondo.local',
  phone: '0901112222',
  roles: ['PARENT'],
  branchIds: ['branch-1'],
};

const CHILD_1_ID = 'student-child-1';
const CHILD_2_ID = 'student-child-2';

describe('PortalPanel (Parent & Student Portal)', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(fetchStudents).mockResolvedValue({
      items: [
        {
          id: CHILD_1_ID,
          studentCode: 'VS-001',
          fullName: 'Bé Minh An',
          dateOfBirth: '2016-01-10',
          age: 10,
          gender: 'male',
          phone: null,
          healthNote: null,
          consentGuardianAt: '2026-12-01T00:00:00.000Z',
          status: 'active',
          createdAt: '2026-12-01T00:00:00.000Z',
          branch: { id: 'branch-1', code: 'CN-01', name: 'Cơ sở 1 - Trung tâm' },
          currentBelt: {
            id: 'belt-1',
            code: 'YELLOW',
            name: 'Đai Vàng (Cấp 8)',
            colorHex: '#FACC15',
          },
        },
        {
          id: CHILD_2_ID,
          studentCode: 'VS-002',
          fullName: 'Bé Thảo Chi',
          dateOfBirth: '2018-04-20',
          age: 8,
          gender: 'female',
          phone: null,
          healthNote: null,
          consentGuardianAt: '2026-12-01T00:00:00.000Z',
          status: 'active',
          createdAt: '2026-12-01T00:00:00.000Z',
          branch: { id: 'branch-1', code: 'CN-01', name: 'Cơ sở 1 - Trung tâm' },
          currentBelt: {
            id: 'belt-2',
            code: 'WHITE',
            name: 'Đai Trắng (Cấp 10)',
            colorHex: '#F8FAFC',
          },
        },
      ],
      pagination: { page: 1, pageSize: 50, total: 2, totalPages: 1 },
    });

    vi.mocked(fetchClasses).mockImplementation(async (params) => {
      const allClasses = [
        {
          id: 'class-1',
          code: 'CLS-TN1',
          name: 'Lớp Thiếu Nhi Cơ Bản',
          targetGroup: '6–11 tuổi',
          maxCapacity: 0,
          colorHex: '#2563EB',
          status: 'active' as const,
          branch: { id: 'branch-1', code: 'CN-01', name: 'Cơ sở 1 - Trung tâm' },
          activeEnrollmentCount: 12,
          waitingListCount: 0,
          enrolledStudentIds: [CHILD_1_ID],
          schedules: [
            {
              id: 'sc-1',
              dayOfWeek: 2,
              startTime: '17:30',
              endTime: '19:00',
              roomName: 'Sân 1',
              instructorId: 'inst-1',
              instructorName: 'HLV Nguyễn Hoàng Nam (Dev)',
            },
          ],
        },
        {
          id: 'class-2',
          code: 'CLS-MN2',
          name: 'Lớp Mầm Non Taekwondo',
          targetGroup: '5–8 tuổi',
          maxCapacity: 0,
          colorHex: '#16A34A',
          status: 'active' as const,
          branch: { id: 'branch-1', code: 'CN-01', name: 'Cơ sở 1 - Trung tâm' },
          activeEnrollmentCount: 10,
          waitingListCount: 0,
          enrolledStudentIds: [CHILD_2_ID],
          schedules: [
            {
              id: 'sc-2',
              dayOfWeek: 3,
              startTime: '17:00',
              endTime: '18:15',
              roomName: 'Sân 2',
              instructorId: 'inst-1',
              instructorName: 'HLV Nguyễn Hoàng Nam (Dev)',
            },
          ],
        },
      ];
      if (typeof params === 'object' && params?.studentId) {
        return {
          items: allClasses.filter((c) =>
            c.enrolledStudentIds.includes(params.studentId!),
          ),
        };
      }
      return { items: allClasses };
    });

    vi.mocked(fetchClassSessions).mockImplementation(async (classId) => ({
      items: [
        {
          id: classId === 'class-1' ? 'ses-1' : 'ses-2',
          sessionDate: '2027-01-05T00:00:00.000Z',
          startTime: classId === 'class-1' ? '17:30' : '17:00',
          endTime: classId === 'class-1' ? '19:00' : '18:15',
          status: 'scheduled',
          instructor: { user: { fullName: 'HLV Nguyễn Hoàng Nam (Dev)' } },
          substituteInstructor: null,
        },
      ],
    }));

    vi.mocked(fetchInvoices).mockResolvedValue({
      items: [
        {
          id: 'inv-1',
          invoiceCode: 'HD-202612-001',
          branchId: 'branch-1',
          studentId: CHILD_1_ID,
          invoiceType: 'recurring',
          billingPeriod: '2026-12',
          note: 'Học phí tháng 12/2026',
          subtotalVnd: '500000',
          discountVnd: '0',
          finalAmountVnd: '500000',
          paidAmountVnd: '0',
          remainingAmountVnd: '500000',
          dueDate: '2026-12-10T00:00:00.000Z',
          status: 'unpaid',
          createdAt: '2026-12-01T00:00:00.000Z',
          student: {
            id: CHILD_1_ID,
            studentCode: 'VS-001',
            fullName: 'Bé Minh An',
            status: 'active',
          },
          payments: [],
        },
        {
          id: 'inv-2',
          invoiceCode: 'HD-202612-002',
          branchId: 'branch-1',
          studentId: CHILD_2_ID,
          invoiceType: 'recurring',
          billingPeriod: '2026-12',
          note: 'Học phí tháng 12/2026',
          subtotalVnd: '500000',
          discountVnd: '0',
          finalAmountVnd: '500000',
          paidAmountVnd: '500000',
          remainingAmountVnd: '0',
          dueDate: '2026-12-10T00:00:00.000Z',
          status: 'paid',
          createdAt: '2026-12-01T00:00:00.000Z',
          student: {
            id: CHILD_2_ID,
            studentCode: 'VS-002',
            fullName: 'Bé Thảo Chi',
            status: 'active',
          },
          payments: [],
        },
      ],
    });

    vi.mocked(fetchStudentAttendanceHistory).mockResolvedValue({
      student: {
        id: CHILD_1_ID,
        studentCode: 'VS-001',
        fullName: 'Bé Minh An',
        status: 'active',
        branch: { id: 'branch-1', code: 'CN-01', name: 'Cơ sở 1 - Trung tâm' },
        currentBelt: {
          id: 'belt-1',
          code: 'YELLOW',
          name: 'Đai Vàng (Cấp 8)',
          colorHex: '#FACC15',
        },
      },
      summary: {
        totalMarked: 10,
        present: 8,
        late: 1,
        absentExcused: 1,
        absentUnexcused: 0,
        attendanceRatePercent: 90,
        currentAbsenceStreak: 0,
        alertThreshold: 3,
      },
      items: [
        {
          id: 'att-late-1',
          sessionId: 'ses-0',
          status: 'late',
          trainingNote: 'Đá vòng cầu tiến bộ tốt',
          checkedInAt: '2026-12-22T10:48:00.000Z', // 17:48 VN
          updatedAt: '2026-12-22T10:48:00.000Z',
          markedByName: 'HLV Nguyễn Hoàng Nam',
          session: {
            id: 'ses-0',
            sessionDate: '2026-12-22T00:00:00.000Z',
            startTime: '17:30',
            endTime: '19:00',
            status: 'completed',
            classId: 'class-1',
            classCode: 'CLS-TN1',
            className: 'Lớp Thiếu Nhi Cơ Bản',
            colorHex: '#2563EB',
            branch: { id: 'branch-1', code: 'CN-01', name: 'Cơ sở 1 - Trung tâm' },
            instructorName: 'HLV Nguyễn Hoàng Nam',
            substituteInstructorName: null,
          },
        },
      ],
      pagination: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
    });
  });

  it('renders schedule, attendance with late check-in time, and invoices for PARENT without admin controls', async () => {
    const onNavigate = vi.fn();
    const { container, rerender } = render(
      <PortalPanel
        user={PARENT_USER}
        activeSection="portal-schedule"
        onNavigateSection={onNavigate}
      />,
    );

    // Wait for schedule & attendance to load for Child 1 ONLY (not Child 2's class)
    await screen.findByText(/Học viên trong gia đình \(2 em\)/i);
    await waitFor(() => {
      expect(fetchClasses).toHaveBeenCalledWith({ studentId: CHILD_1_ID });
    });
    expect(screen.getAllByText('Lớp Thiếu Nhi Cơ Bản').length).toBeGreaterThan(0);
    expect(screen.queryByText('Lớp Mầm Non Taekwondo')).toBeNull();
    await screen.findByText('90%');
    expect(screen.getByText(/Vào sân lúc 17:48/i)).toBeTruthy();
    expect(screen.getByText('Đá vòng cầu tiến bộ tốt')).toBeTruthy();

    // Switch child -> reloads both classes & attendance strictly for Child 2 without mixing Child 1's class
    fireEvent.click(screen.getByRole('button', { name: /Bé Thảo Chi/i }));
    await waitFor(() => {
      expect(fetchClasses).toHaveBeenCalledWith({ studentId: CHILD_2_ID });
      expect(fetchStudentAttendanceHistory).toHaveBeenCalledWith(
        CHILD_2_ID,
        1,
        10,
      );
    });
    await screen.findAllByText('Lớp Mầm Non Taekwondo');
    expect(screen.queryByText('CLS-TN1')).toBeNull();

    // Switch to Billing section and inspect invoices (individual & all family)
    rerender(
      <PortalPanel
        user={PARENT_USER}
        activeSection="portal-billing"
        onNavigateSection={onNavigate}
      />,
    );

    expect(screen.getByText('HD-202612-002')).toBeTruthy();
    expect(screen.queryByText('HD-202612-001')).toBeNull();

    fireEvent.click(
      screen.getByRole('button', { name: 'Tất cả hóa đơn gia đình' }),
    );
    expect(screen.getByText('HD-202612-001')).toBeTruthy();
    expect(screen.getByText('HD-202612-002')).toBeTruthy();

    // Navigating back to Overview resets billingAllChildren -> highlights Child 2 & shows Child 2's exact 0 VND debt
    rerender(
      <PortalPanel
        user={PARENT_USER}
        activeSection="overview"
        onNavigateSection={onNavigate}
      />,
    );

    await waitFor(() => {
      const child2Btn = screen.getByRole('button', { name: /Bé Thảo Chi/i });
      expect(child2Btn.getAttribute('aria-pressed')).toBe('true');
    });
    expect(screen.getByText('0 hóa đơn chưa đóng đủ')).toBeTruthy();

    // Ensure no admin/instructor actions or internal codes leak to portal UI
    expect(screen.queryByRole('button', { name: /Lưu điểm danh/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Thu tiền/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Tạo lớp/i })).toBeNull();
    expect(container.textContent).not.toMatch(/\(Dev\)/);
    expect(container.textContent).not.toMatch(/\b(BR|FR|CR|UC|GAP|OQ|NFR)-\d+/);
  });
});
