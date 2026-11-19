import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { Modal } from './Modal';

const view = (onClose) => (
  <Modal titleId="t" title="창" closeLabel="닫기" onClose={onClose}>
    <input aria-label="아이디" />
  </Modal>
);

it('부모가 다시 그려져 onClose 가 새 함수가 돼도 입력 중인 칸의 포커스를 뺏지 않음 (2026-11-19 QA)', () => {
  const { rerender } = render(view(() => {}));
  const input = screen.getByLabelText('아이디');
  input.focus();
  rerender(view(() => {}));
  expect(document.activeElement).toBe(input);
});

it('Esc 는 가장 최근 onClose 를 부름', () => {
  const first = vi.fn();
  const latest = vi.fn();
  const { rerender } = render(view(first));
  rerender(view(latest));
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  expect(first).not.toHaveBeenCalled();
  expect(latest).toHaveBeenCalledTimes(1);
});
