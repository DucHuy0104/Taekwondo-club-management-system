import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchAllStudents } from './api';

describe('fetchAllStudents (GAP-03 pagination loop)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches every page until totalPages so clubs with >100 students are not truncated', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [{ id: 'st-1', fullName: 'HV 1' }],
          pagination: { page: 1, pageSize: 100, total: 205, totalPages: 3 },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [{ id: 'st-2', fullName: 'HV 2' }],
          pagination: { page: 2, pageSize: 100, total: 205, totalPages: 3 },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [{ id: 'st-3', fullName: 'HV 3' }],
          pagination: { page: 3, pageSize: 100, total: 205, totalPages: 3 },
        }),
      });

    vi.stubGlobal('fetch', fetchMock);

    const res = await fetchAllStudents();

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(res.total).toBe(205);
    expect(res.items.map((s) => s.id)).toEqual(['st-1', 'st-2', 'st-3']);
  });
});
