import { describe, expect, it } from 'vitest';
import { buildSearch, readUrlState } from './urlState';

describe('주소 ↔ 화면 상태', () => {
  it('읽고 다시 만들면 같은 주소', () => {
    for (const s of ['', '?article=123', '?stock=005930', '?stock=005930&tab=news&article=9', '?view=stocks', '?view=watchlist', '?view=me']) {
      expect(buildSearch(readUrlState(s))).toBe(s);
    }
  });

  it('모양이 틀린 값은 버리고 기본 화면', () => {
    expect(readUrlState('?stock=<script>&tab=hack&article=1;drop')).toMatchObject({
      activeNav: 'home', stockTab: 'summary', selectedArticleId: null,
    });
    expect(readUrlState('?stock=0059301')).toMatchObject({ activeNav: 'home' });
    expect(readUrlState('?stock=0126z0').selectedStockCode).toBe('0126Z0'); // 영문 섞인 신규 종목코드
  });

  it('종목 목록 화면은 글 번호를 주소에 안 넣음', () => {
    expect(buildSearch({ activeNav: 'stock', stockViewMode: 'list', selectedArticleId: '5' })).toBe('?view=stocks');
  });
});
