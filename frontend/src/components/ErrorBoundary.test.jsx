import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

function Broken() {
  throw new Error('그리기 실패');
}

it('그리다 오류가 나면 흰 화면 대신 안내와 새로고침 버튼 (2026-11-13)', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  render(<ErrorBoundary><Broken /></ErrorBoundary>);
  expect(screen.getByRole('alert').textContent).toMatch(/문제가 생겼습니다/);
  expect(screen.getByText('새로고침')).toBeTruthy();
});
