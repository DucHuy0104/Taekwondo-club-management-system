import { describe, expect, it } from 'vitest';
import {
  ATTENDANCE_STATUS_LABELS,
  buildAttendanceRecordsPayload,
  cleanPersonDisplayName,
  extractAtRiskClassNames,
  extractVnDateKey,
  filterRoster,
  filterRosterByTab,
  formatAbsenceCountModeVn,
  formatAttendanceStatusVn,
  formatSessionDateWithWeekdayVn,
  formatSessionStatusVn,
  formatTimeVn,
  getDefaultAttendanceDateRange,
  getUpcomingSessionsDateRange,
  getVnDateString,
  isSessionTodayVn,
  normalizeVietnameseSearchText,
  pickDefaultSessionId,
  SESSION_STATUS_LABELS,
  summarizeAttendanceDraft,
} from './attendance-utils';

describe('attendance-utils', () => {
  it('maps attendance statuses, session statuses, and count modes to Vietnamese labels', () => {
    expect(ATTENDANCE_STATUS_LABELS).toEqual({
      present: 'Có mặt',
      late: 'Đi muộn',
      absent_excused: 'Vắng có phép',
      absent_unexcused: 'Vắng không phép',
    });
    expect(formatAttendanceStatusVn('present')).toBe('Có mặt');
    expect(formatAttendanceStatusVn('late')).toBe('Đi muộn');
    expect(formatAttendanceStatusVn('absent_excused')).toBe('Vắng có phép');
    expect(formatAttendanceStatusVn('absent_unexcused')).toBe('Vắng không phép');

    expect(SESSION_STATUS_LABELS).toEqual({
      scheduled: 'Chưa điểm danh',
      completed: 'Đã điểm danh',
      cancelled_by_club: 'CLB hủy buổi',
    });
    expect(formatSessionStatusVn('scheduled')).toBe('Chưa điểm danh');
    expect(formatSessionStatusVn('completed')).toBe('Đã điểm danh');
    expect(formatSessionStatusVn('cancelled_by_club')).toBe('CLB hủy buổi');

    expect(formatAbsenceCountModeVn('unexcused_only')).toBe(
      'Chỉ tính buổi vắng không phép',
    );
    expect(formatAbsenceCountModeVn('all_absences')).toBe(
      'Tính cả buổi vắng có phép và không phép',
    );
  });

  it('computes default -7 to +14 day range in Vietnam timezone (UTC+7) across midnight and year boundaries', () => {
    // 2026-12-24T17:30:00Z is 2026-12-25 00:30 in UTC+7
    const utcEvening = new Date('2026-12-24T17:30:00.000Z');
    expect(getVnDateString(utcEvening)).toBe('2026-12-25');
    expect(getDefaultAttendanceDateRange(utcEvening)).toEqual({
      fromDate: '2026-12-18',
      toDate: '2027-01-08',
    });
    expect(getUpcomingSessionsDateRange(utcEvening)).toEqual({
      fromDate: '2026-12-25',
      toDate: '2027-01-08',
    });
  });

  it('extracts VN date keys, detects today session, formats weekday label, and cleans display name', () => {
    const now = new Date('2026-12-24T08:00:00.000Z'); // 2026-12-24 15:00 VN (Thursday)
    expect(extractVnDateKey('2026-12-24')).toBe('2026-12-24');
    expect(extractVnDateKey('2026-12-24T00:00:00.000Z')).toBe('2026-12-24');
    expect(extractVnDateKey('2026-12-23T17:00:00.000Z')).toBe('2026-12-24');

    expect(isSessionTodayVn('2026-12-24T00:00:00.000Z', now)).toBe(true);
    expect(isSessionTodayVn('2026-12-25', now)).toBe(false);

    expect(formatSessionDateWithWeekdayVn('2026-12-24T00:00:00.000Z')).toBe(
      'Thứ 5, 24/12/2026',
    );
    expect(formatSessionDateWithWeekdayVn('2026-12-27')).toBe('CN, 27/12/2026');

    expect(cleanPersonDisplayName('HLV Nguyễn Văn A (Dev)')).toBe(
      'HLV Nguyễn Văn A',
    );
  });

  it('summarizes live attendance draft statuses accurately', () => {
    const summary = summarizeAttendanceDraft(['s1', 's2', 's3', 's4', 's5'], {
      s1: { status: 'present' },
      s2: { status: 'late' },
      s3: { status: 'absent_excused' },
      s4: { status: 'absent_unexcused' },
      s5: { status: null },
      extraOutsideRoster: { status: 'present' },
    });

    expect(summary).toEqual({
      totalStudents: 5,
      markedCount: 4,
      unmarkedCount: 1,
      presentCount: 1,
      lateCount: 1,
      absentExcusedCount: 1,
      absentUnexcusedCount: 1,
    });

    expect(summarizeAttendanceDraft([], {})).toEqual({
      totalStudents: 0,
      markedCount: 0,
      unmarkedCount: 0,
      presentCount: 0,
      lateCount: 0,
      absentExcusedCount: 0,
      absentUnexcusedCount: 0,
    });
  });

  it('picks the most appropriate default session id for coaches', () => {
    const now = new Date('2026-12-24T03:00:00.000Z'); // 2026-12-24 10:00 VN

    expect(pickDefaultSessionId([], null, now)).toBeNull();

    const sessions = [
      { id: 'past-1', sessionDate: '2026-12-22', status: 'completed' as const },
      { id: 'today-done', sessionDate: '2026-12-24', status: 'completed' as const },
      { id: 'today-open', sessionDate: '2026-12-24', status: 'scheduled' as const },
      { id: 'future-1', sessionDate: '2026-12-26', status: 'scheduled' as const },
    ];

    // Preserves valid selection
    expect(pickDefaultSessionId(sessions, 'future-1', now)).toBe('future-1');
    // Prefers today's scheduled session over completed session
    expect(pickDefaultSessionId(sessions, 'missing-id', now)).toBe('today-open');

    // Picks earliest upcoming non-cancelled when none today
    expect(
      pickDefaultSessionId(
        [
          { id: 'past-1', sessionDate: '2026-12-20', status: 'completed' },
          { id: 'future-cancel', sessionDate: '2026-12-25', status: 'cancelled_by_club' },
          { id: 'future-late', sessionDate: '2026-12-28', status: 'scheduled' },
          { id: 'future-soon', sessionDate: '2026-12-26', status: 'scheduled' },
        ],
        null,
        now,
      ),
    ).toBe('future-soon');

    // Picks most recent past non-cancelled when all sessions are in the past
    expect(
      pickDefaultSessionId(
        [
          { id: 'old-1', sessionDate: '2026-12-18', status: 'completed' },
          { id: 'old-2', sessionDate: '2026-12-22', status: 'completed' },
          { id: 'old-cancel', sessionDate: '2026-12-23', status: 'cancelled_by_club' },
        ],
        null,
        now,
      ),
    ).toBe('old-2');
  });

  it('builds PUT payload skipping unmarked students and handling cleared notes', () => {
    const payload = buildAttendanceRecordsPayload(
      ['s1', 's2', 's3', 's4'],
      {
        s1: { status: 'present', trainingNote: '  Đá tốt  ' },
        s2: { status: 'late', trainingNote: '   ' },
        s3: { status: 'absent_unexcused', trainingNote: '' },
        s4: { status: null, trainingNote: 'Chưa chấm' },
      },
      {
        s1: null,
        s2: null,
        s3: 'Ghi chú cũ cần xóa',
        s4: null,
      },
    );

    expect(payload).toEqual([
      { studentId: 's1', status: 'present', trainingNote: 'Đá tốt' },
      { studentId: 's2', status: 'late' },
      { studentId: 's3', status: 'absent_unexcused', trainingNote: '' },
    ]);
  });

  it('extracts class names cleanly from either classNames or classes array', () => {
    expect(
      extractAtRiskClassNames({ classNames: ['Lớp Thiếu Nhi', 'Lớp Đối Kháng'] }),
    ).toEqual(['Lớp Thiếu Nhi', 'Lớp Đối Kháng']);

    expect(
      extractAtRiskClassNames({
        classes: [
          { name: 'Lớp Căn Bản T2-T4' },
          { name: 'Lớp Quyền T6' },
        ],
      }),
    ).toEqual(['Lớp Căn Bản T2-T4', 'Lớp Quyền T6']);

    expect(extractAtRiskClassNames({})).toEqual([]);
  });

  it('CR-03: formats checkedInAt in VN timezone and filters roster by tab accurately', () => {
    // 2026-12-24T10:48:00Z = 17:48 VN (UTC+7)
    expect(formatTimeVn('2026-12-24T10:48:00.000Z')).toBe('17:48');
    expect(formatTimeVn(null)).toBeNull();

    const roster = [
      { studentId: 's1' },
      { studentId: 's2' },
      { studentId: 's3' },
      { studentId: 's4' },
      { studentId: 's5' },
    ];
    const drafts = {
      s1: { status: 'present' as const },
      s2: { status: 'absent_unexcused' as const },
      s3: { status: 'absent_excused' as const },
      s4: { status: 'late' as const },
      s5: { status: null },
    };

    expect(filterRosterByTab(roster, drafts, 'absent').map((x) => x.studentId)).toEqual([
      's2',
      's3',
    ]);
    expect(filterRosterByTab(roster, drafts, 'late').map((x) => x.studentId)).toEqual([
      's4',
    ]);
    expect(filterRosterByTab(roster, drafts, 'unmarked').map((x) => x.studentId)).toEqual([
      's5',
    ]);
  });

  it('normalizes Vietnamese text including đ/Đ and filters roster by accent-insensitive search and tab', () => {
    expect(normalizeVietnameseSearchText('  Đặng Minh Đức  ')).toBe(
      'dang minh duc',
    );
    expect(normalizeVietnameseSearchText('NGUYỄN THỊ ÁNH ĐÀO')).toBe(
      'nguyen thi anh dao',
    );
    expect(normalizeVietnameseSearchText('VS-012')).toBe('vs-012');
    expect(normalizeVietnameseSearchText('   ')).toBe('');

    const roster = [
      { studentId: 's1', studentCode: 'VS-001', fullName: 'Đặng Minh Đức' },
      { studentId: 's2', studentCode: 'VS-002', fullName: 'Nguyễn Thị Ánh Đào' },
      { studentId: 's3', studentCode: 'VS-015', fullName: 'Trần Quốc Đạt' },
      { studentId: 's4', studentCode: 'VS-020', fullName: 'Lê Hoàng Minh' },
    ];
    const drafts = {
      s1: { status: 'present' as const },
      s2: { status: 'absent_unexcused' as const },
      s3: { status: 'late' as const },
      s4: { status: null },
    };

    // Accented search
    expect(filterRoster(roster, drafts, 'all', 'Đức').map((x) => x.studentId)).toEqual([
      's1',
    ]);

    // Accent-insensitive search + đ/Đ -> d
    expect(
      filterRoster(roster, drafts, 'all', 'dang minh duc').map((x) => x.studentId),
    ).toEqual(['s1']);
    expect(
      filterRoster(roster, drafts, 'all', 'anh dao').map((x) => x.studentId),
    ).toEqual(['s2']);
    expect(
      filterRoster(roster, drafts, 'all', 'quoc dat').map((x) => x.studentId),
    ).toEqual(['s3']);

    // Search by student code (case-insensitive)
    expect(
      filterRoster(roster, drafts, 'all', 'vs-015').map((x) => x.studentId),
    ).toEqual(['s3']);

    // Combine tab + search
    expect(
      filterRoster(roster, drafts, 'absent', 'dao').map((x) => x.studentId),
    ).toEqual(['s2']);
    expect(filterRoster(roster, drafts, 'present', 'dao')).toEqual([]);

    // Empty / whitespace search returns full tab subset
    expect(
      filterRoster(roster, drafts, 'unmarked', '   ').map((x) => x.studentId),
    ).toEqual(['s4']);
  });
});
