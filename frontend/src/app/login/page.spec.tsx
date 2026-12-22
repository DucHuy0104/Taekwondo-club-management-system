import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from './page';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: pushMock,
    replace: vi.fn(),
  }),
}));

vi.mock('@/features/auth/api', () => ({
  login: vi.fn(),
}));

import { login } from '@/features/auth/api';

describe('LoginPage (UC-01)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('submits credentials and redirects to /dashboard on success', async () => {
    vi.mocked(login).mockResolvedValueOnce({
      user: {
        id: 'u-1',
        fullName: 'Admin CLB',
        email: 'admin@taekwondo.local',
        phone: null,
        roles: ['ADMIN'],
        branchIds: [],
      },
    });

    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText(/Email hoặc Số điện thoại/i), {
      target: { value: 'admin@taekwondo.local' },
    });
    fireEvent.change(screen.getByLabelText(/Mật khẩu/i), {
      target: { value: 'Admin@123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    await waitFor(() => {
      expect(login).toHaveBeenCalledWith('admin@taekwondo.local', 'Admin@123456');
      expect(pushMock).toHaveBeenCalledWith('/dashboard');
    });
  });

  it('displays API error alert when login fails with 401', async () => {
    vi.mocked(login).mockRejectedValueOnce({
      code: 'INVALID_CREDENTIALS',
      message: 'Thông tin đăng nhập không chính xác.',
      details: [],
    });

    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText(/Email hoặc Số điện thoại/i), {
      target: { value: 'wrong@taekwondo.local' },
    });
    fireEvent.change(screen.getByLabelText(/Mật khẩu/i), {
      target: { value: 'WrongPass' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Thông tin đăng nhập không chính xác.');
    expect(pushMock).not.toHaveBeenCalled();
  });
});
