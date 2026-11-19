import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DayLine, linePos } from './DayLine';

describe('오늘 장 노선 (2026-11-16)', () => {
  it('09:00 과 15:30 이 정규장 구간의 양 끝', () => {
    expect(linePos(9 * 60)).toBeCloseTo(0.18);
    expect(linePos(15 * 60 + 30)).toBeCloseTo(0.82);
  });

  it('구간을 누르면 그 시간대로 거르고, 다시 누르면 풂', () => {
    const onSession = vi.fn();
    const articles = [{ id: '1', daysAgo: 0, publishedAtIso: '2026-11-16T10:05:00+09:00', sentiment: 'POSITIVE' }];
    const { rerender } = render(<DayLine articles={articles} session={null} onSession={onSession} />);
    fireEvent.click(screen.getByRole('button', { name: /정규장/ }));
    expect(onSession).toHaveBeenLastCalledWith('OPEN');
    rerender(<DayLine articles={articles} session="OPEN" onSession={onSession} />);
    fireEvent.click(screen.getByRole('button', { name: /정규장/ }));
    expect(onSession).toHaveBeenLastCalledWith(null);
  });

  it('역(원)을 누르면 그 역이 속한 구간으로 거름', () => {
    const onSession = vi.fn();
    const articles = [{ id: '1', daysAgo: 0, publishedAtIso: '2026-11-16T17:10:00+09:00', sentiment: 'NEGATIVE' }];
    const { container } = render(<DayLine articles={articles} session={null} onSession={onSession} />);
    fireEvent.click(container.querySelector('.day-station'));
    expect(onSession).toHaveBeenLastCalledWith('AFTER');
  });
});
