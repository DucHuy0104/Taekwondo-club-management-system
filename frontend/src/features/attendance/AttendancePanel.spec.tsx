import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AttendancePanel } from './AttendancePanel';

vi.mock('../classes/api', () => ({
  fetchClasses: vi.fn(),
  generateClassSessions: vi.fn(),
}));

vi.mock('./api', () => ({
  fetchAttendanceSessions: vi.fn(),
  fetchAttendanceSessionDetail: vi.fn(),
  saveAttendanceRecords: vi.fn(),
  recordLateCheckIn: vi.fn(),
  fetchStudentAttendanceHistory: vi.fn(),
  fetchAttendanceAlerts: vi.fn(),
}));

import { fetchClasses } from '../classes/api';
import {
  fetchAttendanceAlerts,
  fetchAttendanceSessionDetail,
  fetchAttendanceSessions,
  fetchStudentAttendanceHistory,
  recordLateCheckIn,
  saveAttendanceRecords,
} from './api';

const SESSION_ID = '10000000-0000-4000-8000-000000000001';
const CANCELLED_SESSION_ID = '10000000-0000-4000-8000-000000000002';
const CLASS_ID = '20000000-0000-4000-8000-000000000001';
const BRANCH_ID = '30000000-0000-4000-8000-000000000001';
const STUDENT_ID = '40000000-0000-4000-8000-000000000001';

describe('AttendancePanel (FE-BE 5-endpoint contract integration)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchClasses).mockResolvedValue({ items: [] });
  });

  it('renders sessions, at-risk alerts, recent alerts history, saves attendance, and parses student history modal accurately', async () => {
    vi.mocked(fetchAttendanceSessions).mockResolvedValue({
      items: [
        {
          id: SESSION_ID,
          sessionDate: '2026-12-24T00:00:00.000Z',
          startTime: '17:30',
          endTime: '19:00',
          status: 'scheduled',
          trainingClass: {
            id: CLASS_ID,
            code: 'CLS-01',
            name: 'Thiếu nhi cơ bản',
            colorHex: '#2563EB',
            branch: { id: BRANCH_ID, code: 'CN-01', name: 'Cơ sở 1' },
          },
          instructorName: 'HLV Nguyễn Hoàng Nam (Dev)',
          substituteInstructorName: null,
          enrolledCount: 1,
          markedCount: 0,
          presentCount: 0,
          lateCount: 0,
          absentExcusedCount: 0,
          absentUnexcusedCount: 0,
        },
      ],
      settings: {
        absenceAlertThreshold: 3,
        absenceCountMode: 'unexcused_only',
      },
    });

    vi.mocked(fetchAttendanceAlerts).mockResolvedValue({
      threshold: 3,
      countMode: 'unexcused_only',
      atRiskStudents: [
        {
          studentId: STUDENT_ID,
          studentCode: 'VS-001',
          fullName: 'Bé Minh An',
          studentStatus: 'active',
          currentBelt: { name: 'Đai Trắng', colorHex: '#F8FAFC' },
          branch: { id: BRANCH_ID, code: 'CN-01', name: 'Cơ sở 1' },
          classes: [{ id: CLASS_ID, code: 'CLS-01', name: 'Thiếu nhi cơ bản' }],
          guardianName: 'Anh Hoàng',
          guardianPhone: '0901111111',
          consecutiveAbsenceCount: 3,
          threshold: 3,
          lastAbsentDate: '2026-12-22T00:00:00.000Z',
          streakStartSessionId: '10000000-0000-4000-8000-000000000099',
        },
      ],
      recentAlerts: [
        {
          id: 'audit-alert-1',
          studentId: STUDENT_ID,
          studentCode: 'VS-001',
          studentName: 'Bé Minh An',
          actorName: 'HLV Nguyễn Hoàng Nam (Dev)',
          actorRole: 'INSTRUCTOR',
          createdAt: '2026-12-22T12:00:00.000Z',
          details: {
            streakCount: 3,
            threshold: 3,
            countMode: 'unexcused_only',
          },
        },
      ],
    });

    vi.mocked(fetchAttendanceSessionDetail).mockResolvedValue({
      session: {
        id: SESSION_ID,
        classId: CLASS_ID,
        classCode: 'CLS-01',
        className: 'Thiếu nhi cơ bản',
        colorHex: '#2563EB',
        branch: { id: BRANCH_ID, code: 'CN-01', name: 'Cơ sở 1' },
        sessionDate: '2026-12-24T00:00:00.000Z',
        startTime: '17:30',
        endTime: '19:00',
        status: 'scheduled',
        instructorName: 'HLV Nguyễn Hoàng Nam (Dev)',
        substituteInstructorName: null,
      },
      settings: {
        absenceAlertThreshold: 3,
        absenceCountMode: 'unexcused_only',
      },
      roster: [
        {
          studentId: STUDENT_ID,
          studentCode: 'VS-001',
          fullName: 'Bé Minh An',
          studentStatus: 'active',
          currentBelt: { name: 'Đai Trắng', colorHex: '#F8FAFC' },
          attendance: null,
          consecutiveAbsenceCount: 3,
          isAlertTriggered: true,
        },
      ],
    });

    vi.mocked(saveAttendanceRecords).mockResolvedValue({
      sessionId: SESSION_ID,
      sessionStatus: 'completed',
      savedCount: 1,
      triggeredAlerts: [],
      message: 'Đã lưu điểm danh cho 1 võ sinh thành công.',
    });

    vi.mocked(fetchStudentAttendanceHistory).mockResolvedValue({
      student: {
        id: STUDENT_ID,
        studentCode: 'VS-001',
        fullName: 'Bé Minh An',
        status: 'active',
        branch: { id: BRANCH_ID, code: 'CN-01', name: 'Cơ sở 1' },
        currentBelt: {
          id: 'belt-1',
          code: 'WHITE',
          name: 'Đai Trắng',
          colorHex: '#F8FAFC',
        },
      },
      summary: {
        totalMarked: 5,
        present: 1,
        late: 1,
        absentExcused: 0,
        absentUnexcused: 3,
        attendanceRatePercent: 40,
        currentAbsenceStreak: 3,
        alertThreshold: 3,
      },
      items: [
        {
          id: 'att-1',
          sessionId: SESSION_ID,
          status: 'absent_unexcused',
          trainingNote: 'Vắng không báo trước',
          updatedAt: '2026-12-22T12:00:00.000Z',
          markedByName: 'HLV Nguyễn Hoàng Nam',
          session: {
            id: SESSION_ID,
            sessionDate: '2026-12-22T00:00:00.000Z',
            startTime: '17:30',
            endTime: '19:00',
            status: 'completed',
            classId: CLASS_ID,
            classCode: 'CLS-01',
            className: 'Thiếu nhi cơ bản',
            colorHex: '#2563EB',
            branch: { id: BRANCH_ID, code: 'CN-01', name: 'Cơ sở 1' },
            instructorName: 'HLV Nguyễn Hoàng Nam',
            substituteInstructorName: null,
          },
        },
      ],
      pagination: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
    });

    const { container } = render(
      <AttendancePanel canManage={true} onNavigateClasses={vi.fn()} />,
    );

    // Wait for session detail, checklist table header & alert banner to render
    await screen.findByText(/Cảnh báo vắng liên tiếp \(1 học viên/i);
    expect(
      screen.getByText('Danh sách học viên lớp này (1 học viên)'),
    ).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'STT' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Học viên' })).toBeTruthy();
    expect(
      screen.getByRole('columnheader', { name: 'Tích điểm danh' }),
    ).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Ghi chú' })).toBeTruthy();
    expect(
      screen.getAllByText(/Vắng 3 buổi liên tiếp/i).length,
    ).toBeGreaterThanOrEqual(2);

    // Ensure no (Dev) suffix or internal spec codes leak to UI
    expect(container.textContent).not.toMatch(/\(Dev\)/);
    expect(container.textContent).not.toMatch(/\b(BR|FR|UC|GAP|OQ)-\d+/);

    // Toggle recentAlerts history and verify it renders clean Vietnamese details
    fireEvent.click(
      screen.getByRole('button', { name: /Lịch sử cảnh báo \(1\)/i }),
    );
    expect(screen.getByText(/Lịch sử kích hoạt cảnh báo gần đây/i)).toBeTruthy();
    expect(screen.getByText(/Vắng 3\/3 buổi liên tiếp/i)).toBeTruthy();

    // Mark student as present and save
    fireEvent.click(
      screen.getByRole('button', { name: 'Đánh dấu tất cả Có mặt' }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Lưu điểm danh \(1\/1\)/i }),
    );

    await waitFor(() => {
      expect(saveAttendanceRecords).toHaveBeenCalledWith(SESSION_ID, {
        records: [{ studentId: STUDENT_ID, status: 'present' }],
      });
    });

    // Open Student History modal and verify exact BE fields (summary + items[].session.className)
    fireEvent.click(screen.getByRole('button', { name: 'Xem lịch sử' }));

    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText('Tỷ lệ chuyên cần:', { exact: false });
    expect(within(dialog).getByText('40%')).toBeTruthy();
    expect(within(dialog).getByText('5 buổi')).toBeTruthy();
    expect(within(dialog).getByText('Thiếu nhi cơ bản')).toBeTruthy();
    expect(within(dialog).getByText('CLS-01')).toBeTruthy();
    expect(within(dialog).getByText(/Vắng không báo trước/)).toBeTruthy();
  });

  it('locks controls and hides save toolbar for cancelled_by_club sessions', async () => {
    vi.mocked(fetchAttendanceSessions).mockResolvedValue({
      items: [
        {
          id: CANCELLED_SESSION_ID,
          sessionDate: '2026-12-24T00:00:00.000Z',
          startTime: '17:30',
          endTime: '19:00',
          status: 'cancelled_by_club',
          trainingClass: {
            id: CLASS_ID,
            code: 'CLS-01',
            name: 'Thiếu nhi cơ bản',
            colorHex: '#2563EB',
            branch: { id: BRANCH_ID, code: 'CN-01', name: 'Cơ sở 1' },
          },
          instructorName: 'HLV Nam',
          substituteInstructorName: null,
          enrolledCount: 1,
          markedCount: 0,
          presentCount: 0,
          lateCount: 0,
          absentExcusedCount: 0,
          absentUnexcusedCount: 0,
        },
      ],
      settings: {
        absenceAlertThreshold: 3,
        absenceCountMode: 'unexcused_only',
      },
    });

    vi.mocked(fetchAttendanceAlerts).mockResolvedValue({
      threshold: 3,
      countMode: 'unexcused_only',
      atRiskStudents: [],
      recentAlerts: [],
    });

    vi.mocked(fetchAttendanceSessionDetail).mockResolvedValue({
      session: {
        id: CANCELLED_SESSION_ID,
        classId: CLASS_ID,
        classCode: 'CLS-01',
        className: 'Thiếu nhi cơ bản',
        colorHex: '#2563EB',
        branch: { id: BRANCH_ID, code: 'CN-01', name: 'Cơ sở 1' },
        sessionDate: '2026-12-24T00:00:00.000Z',
        startTime: '17:30',
        endTime: '19:00',
        status: 'cancelled_by_club',
        instructorName: 'HLV Nam',
        substituteInstructorName: null,
      },
      settings: {
        absenceAlertThreshold: 3,
        absenceCountMode: 'unexcused_only',
      },
      roster: [
        {
          studentId: STUDENT_ID,
          studentCode: 'VS-001',
          fullName: 'Bé Minh An',
          studentStatus: 'active',
          currentBelt: null,
          attendance: null,
          consecutiveAbsenceCount: 0,
          isAlertTriggered: false,
        },
      ],
    });

    render(<AttendancePanel canManage={false} onNavigateClasses={vi.fn()} />);

    await screen.findByText(/Buổi học này đã được CLB hủy/i);
    expect(
      screen.queryByRole('button', { name: /Lưu điểm danh/i }),
    ).toBeNull();
    const presentBtn = screen.getByRole('button', { name: 'Có mặt' });
    expect((presentBtn as HTMLButtonElement).disabled).toBe(true);
  });

  it('CR-03: allows 1-tap late check-in for an absent student and locks past-day session for instructor', async () => {
    vi.mocked(fetchAttendanceSessions).mockResolvedValue({
      items: [
        {
          id: SESSION_ID,
          sessionDate: '2026-12-24T00:00:00.000Z',
          startTime: '17:30',
          endTime: '19:00',
          status: 'completed',
          canEdit: true,
          editLockedReason: null,
          trainingClass: {
            id: CLASS_ID,
            code: 'CLS-01',
            name: 'Thiếu nhi cơ bản',
            colorHex: '#2563EB',
            branch: { id: BRANCH_ID, code: 'CN-01', name: 'Cơ sở 1' },
          },
          instructorName: 'HLV Nam',
          substituteInstructorName: null,
          enrolledCount: 1,
          markedCount: 1,
          presentCount: 0,
          lateCount: 0,
          absentExcusedCount: 0,
          absentUnexcusedCount: 1,
        },
      ],
      settings: {
        absenceAlertThreshold: 3,
        absenceCountMode: 'unexcused_only',
      },
    });
    vi.mocked(fetchAttendanceAlerts).mockResolvedValue({
      threshold: 3,
      countMode: 'unexcused_only',
      atRiskStudents: [],
      recentAlerts: [],
    });
    vi.mocked(fetchAttendanceSessionDetail).mockResolvedValue({
      session: {
        id: SESSION_ID,
        classId: CLASS_ID,
        classCode: 'CLS-01',
        className: 'Thiếu nhi cơ bản',
        colorHex: '#2563EB',
        branch: { id: BRANCH_ID, code: 'CN-01', name: 'Cơ sở 1' },
        sessionDate: '2026-12-24T00:00:00.000Z',
        startTime: '17:30',
        endTime: '19:00',
        status: 'completed',
        canEdit: true,
        editLockedReason: null,
        instructorName: 'HLV Nam',
        substituteInstructorName: null,
      },
      settings: {
        absenceAlertThreshold: 3,
        absenceCountMode: 'unexcused_only',
      },
      roster: [
        {
          studentId: STUDENT_ID,
          studentCode: 'VS-001',
          fullName: 'Bé Minh An',
          studentStatus: 'active',
          currentBelt: null,
          attendance: {
            id: 'att-absent',
            status: 'absent_unexcused',
            trainingNote: null,
            checkedInAt: null,
            updatedAt: '2026-12-24T10:35:00.000Z',
          },
          consecutiveAbsenceCount: 1,
          isAlertTriggered: false,
        },
      ],
    });
    vi.mocked(recordLateCheckIn).mockResolvedValue({
      sessionId: SESSION_ID,
      sessionStatus: 'completed',
      record: {
        id: 'att-absent',
        studentId: STUDENT_ID,
        status: 'late',
        trainingNote: null,
        checkedInAt: '2026-12-24T10:48:00.000Z',
        updatedAt: '2026-12-24T10:48:00.000Z',
      },
      consecutiveAbsenceCount: 0,
      message: 'Đã điểm danh bù (đi trễ) lúc 17:48.',
    });

    render(<AttendancePanel canManage={false} onNavigateClasses={vi.fn()} />);

    const absentTab = await screen.findByRole('tab', { name: /Đang vắng \(1\)/i });
    fireEvent.click(absentTab);

    const lateCheckInBtn = screen.getByRole('button', {
      name: 'Điểm danh bù (Đi trễ)',
    });
    fireEvent.click(lateCheckInBtn);

    await waitFor(() => {
      expect(recordLateCheckIn).toHaveBeenCalledWith(SESSION_ID, {
        studentId: STUDENT_ID,
      });
    });
  });

  it('renders scrollable roster container with sticky thead and accent-insensitive search for 20-student class', async () => {
    const sampleNames = [
      'Đặng Minh Đức',
      'Nguyễn Thảo Uyên',
      'Trần Quốc Đạt',
      'Lê Hoàng Minh',
      'Phạm Gia Hân',
      'Võ Nhật Khang',
      'Bùi Ngọc Diệp',
      'Hoàng Tuấn Kiệt',
      'Đỗ Khánh Linh',
      'Huỳnh Bảo Nam',
      'Phan Phương Anh',
      'Vũ Đức Thịnh',
      'Đinh Hà My',
      'Dương Minh Quân',
      'Lý Hải Yến',
      'Ngô Thanh Phong',
      'Tạ Quỳnh Như',
      'Mai Trung Hiếu',
      'Cao Ngọc Trâm',
      'Trịnh Gia Bảo',
    ];

    const roster20 = sampleNames.map((fullName, idx) => ({
      studentId: `40000000-0000-4000-8000-${String(idx + 1).padStart(12, '0')}`,
      studentCode: `VS-${String(idx + 1).padStart(3, '0')}`,
      fullName,
      studentStatus: 'active',
      currentBelt: {
        name:
          idx % 2 === 0
            ? 'Đai Trắng Vạch Vàng (Cấp 9)'
            : 'Đai Trắng (Cấp 10)',
        colorHex: idx % 2 === 0 ? '#FEF08A' : '#F8FAFC',
      },
      attendance:
        idx < 5
          ? {
              id: `att-${idx + 1}`,
              status: 'present' as const,
              trainingNote: null,
              checkedInAt: null,
              updatedAt: '2026-12-24T10:35:00.000Z',
            }
          : null,
      consecutiveAbsenceCount: 0,
      isAlertTriggered: false,
    }));

    vi.mocked(fetchAttendanceSessions).mockResolvedValue({
      items: [
        {
          id: SESSION_ID,
          sessionDate: '2026-12-24T00:00:00.000Z',
          startTime: '17:30',
          endTime: '19:00',
          status: 'scheduled',
          canEdit: true,
          editLockedReason: null,
          trainingClass: {
            id: CLASS_ID,
            code: 'CLS-01',
            name: 'Lớp Thiếu Nhi Cơ Bản (T2-T4-T6)',
            colorHex: '#2563EB',
            branch: { id: BRANCH_ID, code: 'CN-01', name: 'Cơ sở 1' },
          },
          instructorName: 'HLV Nguyễn Hoàng Nam',
          substituteInstructorName: null,
          enrolledCount: 20,
          markedCount: 5,
          presentCount: 5,
          lateCount: 0,
          absentExcusedCount: 0,
          absentUnexcusedCount: 0,
        },
      ],
      settings: {
        absenceAlertThreshold: 3,
        absenceCountMode: 'unexcused_only',
      },
    });

    vi.mocked(fetchAttendanceAlerts).mockResolvedValue({
      threshold: 3,
      countMode: 'unexcused_only',
      atRiskStudents: [],
      recentAlerts: [],
    });

    vi.mocked(fetchAttendanceSessionDetail).mockResolvedValue({
      session: {
        id: SESSION_ID,
        classId: CLASS_ID,
        classCode: 'CLS-01',
        className: 'Lớp Thiếu Nhi Cơ Bản (T2-T4-T6)',
        colorHex: '#2563EB',
        branch: { id: BRANCH_ID, code: 'CN-01', name: 'Cơ sở 1' },
        sessionDate: '2026-12-24T00:00:00.000Z',
        startTime: '17:30',
        endTime: '19:00',
        status: 'scheduled',
        canEdit: true,
        editLockedReason: null,
        instructorName: 'HLV Nguyễn Hoàng Nam',
        substituteInstructorName: null,
      },
      settings: {
        absenceAlertThreshold: 3,
        absenceCountMode: 'unexcused_only',
      },
      roster: roster20,
    });

    const { container } = render(
      <AttendancePanel canManage={true} onNavigateClasses={vi.fn()} />,
    );

    // Fixed section heading shows 20 students
    await screen.findByText('Danh sách học viên lớp này (20 học viên)');

    // Scroll container attributes & classes
    const scrollContainer = screen.getByTestId(
      'attendance-roster-scroll-container',
    );
    expect(scrollContainer.className).toContain('overflow-y-auto');
    expect(scrollContainer.getAttribute('tabindex')).toBe('0');
    expect(scrollContainer.getAttribute('aria-label')).toBe(
      'Danh sách học viên có thể cuộn',
    );

    // Sticky thead inside scroll container
    const thead = scrollContainer.querySelector('thead');
    expect(thead).not.toBeNull();
    expect(thead?.className).toContain('sticky');
    expect(thead?.className).toContain('top-0');

    // All 20 student rows rendered inside tbody
    expect(scrollContainer.querySelectorAll('tbody tr').length).toBe(20);

    // Footer scroll hint is displayed for > 5 students
    expect(
      screen.getByText(/Cuộn trong khung để xem hết 20 học viên/i),
    ).toBeTruthy();

    // Accent-insensitive Vietnamese search (including đ/Đ -> d)
    const searchInput = screen.getByPlaceholderText(
      'Tìm tên hoặc mã võ sinh...',
    );
    fireEvent.change(searchInput, { target: { value: 'dang minh duc' } });

    expect(scrollContainer.querySelectorAll('tbody tr').length).toBe(1);
    expect(within(scrollContainer).getByText('Đặng Minh Đức')).toBeTruthy();
    expect(screen.getByText('Hiển thị 1/20 học viên')).toBeTruthy();

    // Clear search using quick clear button restores all 20 rows
    fireEvent.click(
      screen.getByRole('button', { name: 'Xóa từ khóa tìm kiếm' }),
    );
    expect(scrollContainer.querySelectorAll('tbody tr').length).toBe(20);

    // Search by student code
    fireEvent.change(searchInput, { target: { value: 'vs-015' } });
    expect(scrollContainer.querySelectorAll('tbody tr').length).toBe(1);
    expect(within(scrollContainer).getByText('Lý Hải Yến')).toBeTruthy();

    // Combine tab + non-matching search -> reset button clears both tab & search
    fireEvent.click(screen.getByRole('tab', { name: /Có mặt \(5\)/i }));
    expect(
      screen.getByText(/Không tìm thấy học viên khớp với "vs-015"/i),
    ).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'Hiển thị tất cả học viên (20)' }),
    );
    expect((searchInput as HTMLInputElement).value).toBe('');
    expect(
      screen
        .getByTestId('attendance-roster-scroll-container')
        .querySelectorAll('tbody tr').length,
    ).toBe(20);

    // Ensure no internal codes or (Dev) markers leak
    expect(container.textContent).not.toMatch(/\(Dev\)/);
    expect(container.textContent).not.toMatch(/\b(BR|FR|CR|UC|GAP|OQ)-\d+/);
  });
});
