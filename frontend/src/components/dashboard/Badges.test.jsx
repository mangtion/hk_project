import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TopSentimentBadge } from './Badges';

describe('TopSentimentBadge', () => {
  it('긍정 0%면 긍정 배지가 아니라 가장 많은 쪽을 보여 줌', () => {
    render(<TopSentimentBadge ratio={{ positive: 0, neutral: 30, negative: 70 }} />);
    const badge = screen.getByText('부정 70%');
    expect(badge.className).toContain('trend-down');
  });
});
