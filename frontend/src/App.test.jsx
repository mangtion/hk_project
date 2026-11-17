// 앱 전체를 가짜 API 로 띄워 주요 화면이 깨지지 않는지 (홈 → 글 상세 → 종목 탭 → 로그인 → 관심 종목)
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { fakeState, installFakeApi } from './test/fakeApi';

const nav = (label) => within(document.querySelector('nav')).getByText(label, { exact: true });

describe('대시보드 화면', () => {
  let calls;
  let errors;
  beforeEach(() => {
    calls = installFakeApi();
    fakeState.failArticles = false;
    errors = [];
    vi.spyOn(console, 'error').mockImplementation((...a) => errors.push(a.join(' ')));
  });
  // 시세 503(KIS 꺼짐)으로 나는 안내 로그 말고 React 오류가 없어야 함
  const reactErrors = () => errors.filter((e) => !/시세|차트|ApiError|QUOTE/.test(e));

  it('홈: 글 목록·이슈 종목, 글을 누르면 근거 문장', async () => {
    render(<App />);
    expect(await screen.findByText('SK하이닉스 테스트 기사 17')).toBeTruthy();
    expect(screen.getAllByText('삼성전자').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText('SK하이닉스 테스트 기사 17'));
    expect(await screen.findByText(/근거 문장 17이다/)).toBeTruthy();
    expect(calls).toContain('GET /api/articles/17');
    expect(reactErrors()).toEqual([]);
  });

  it('홈 검색: 최근 목록에 없는 글도 서버에서 찾음', async () => {
    render(<App />);
    await screen.findByText('SK하이닉스 테스트 기사 17');
    fireEvent.change(screen.getByLabelText('실시간 소식 목록 전용 검색'), { target: { value: '단독' } });
    expect(await screen.findByText('삼성전자 오래된 단독 기사', {}, { timeout: 2000 })).toBeTruthy();
  });

  it('종목 화면을 보고 와도 홈 목록은 그대로', async () => {
    render(<App />);
    await screen.findByText('SK하이닉스 테스트 기사 17');
    fireEvent.click(nav('종목'));
    await waitFor(() => expect(document.querySelector('.stock-tabs')).toBeTruthy());
    fireEvent.click(within(document.querySelector('.stock-tabs')).getByText(/뉴스·공시/));
    expect(await screen.findAllByText('삼성전자 종목 화면 전용 기사')).toBeTruthy();
    fireEvent.click(nav('오늘의 소식'));
    await screen.findByText('SK하이닉스 테스트 기사 17');
    expect(screen.queryByText('삼성전자 종목 화면 전용 기사')).toBeNull();
  });

  it('글 목록을 못 받으면 안내하고 다시 시도할 수 있음', async () => {
    fakeState.failArticles = true;
    render(<App />);
    expect(await screen.findByText('글 목록을 불러오지 못했습니다')).toBeTruthy();
    fakeState.failArticles = false;
    fireEvent.click(screen.getByText('다시 시도'));
    expect(await screen.findByText('SK하이닉스 테스트 기사 17')).toBeTruthy();
  });

  it('감성 칩으로 거르면 그 감성 글만', async () => {
    render(<App />);
    await screen.findByText('SK하이닉스 테스트 기사 17');
    fireEvent.click(screen.getByText(/부정 \d+/));
    await waitFor(() => expect(screen.queryByText('SK하이닉스 테스트 기사 17')).toBeNull()); // 17 은 감성 NEGATIVE 가 아님
    expect(reactErrors()).toEqual([]);
  });

  it('종목: 1위 종목 화면의 4개 탭이 다 열림', async () => {
    render(<App />);
    await screen.findByText('SK하이닉스 테스트 기사 17');
    fireEvent.click(nav('종목'));
    await waitFor(() => expect(document.querySelector('.stock-tabs')).toBeTruthy());
    for (const tab of ['뉴스·공시', '언급량 추이', '종목 토론', '요약·감성']) {
      fireEvent.click(within(document.querySelector('.stock-tabs')).getByText(tab, { exact: false }));
    }
    expect((await screen.findAllByText(/005930 오늘 요약 문장이다/)).length).toBeGreaterThan(0);
    expect(calls).toContain('GET /api/stocks/005930/posts');
    expect(reactErrors()).toEqual([]);
  });

  it('로그인 → 관심 종목 글 모아 보기', async () => {
    render(<App />);
    await screen.findByText('SK하이닉스 테스트 기사 17');
    fireEvent.click(screen.getAllByText('로그인', { exact: true })[0]);
    const pw = await waitFor(() => document.querySelector('input[type=password]'));
    const id = [...pw.form.querySelectorAll('input')].find((i) => i.type !== 'password');
    fireEvent.change(id, { target: { value: 'tester' } });
    fireEvent.change(pw, { target: { value: 'password1' } });
    fireEvent.submit(pw.form);
    await waitFor(() => expect(calls).toContain('POST /api/auth/login'));
    fireEvent.click(nav('관심 종목'));
    await waitFor(() => expect(calls).toContain('GET /api/watchlist/articles'));
    expect((await screen.findAllByText(/NAVER 테스트 기사/)).length).toBeGreaterThan(0);
    expect(reactErrors()).toEqual([]);
  });

  it('주소로 종목·글을 바로 열고, 뒤로 가기로 돌아옴 (2026-11-13)', async () => {
    window.history.replaceState(null, '', '/?stock=005930&tab=news');
    render(<App />);
    await waitFor(() => expect(document.title).toMatch(/005930/));
    fireEvent.click(nav('관심 종목'));
    await waitFor(() => expect(window.location.search).toBe('?view=watchlist'));
    window.history.back();
    await waitFor(() => expect(window.location.search).toBe('?stock=005930&tab=news'));
    await waitFor(() => expect(document.title).toMatch(/005930/));
    expect(reactErrors()).toEqual([]);
  });

  it('수집이 15분 넘게 멈추면 화면 위에 경고 (2026-11-16 가짜 API 를 실제 이름으로)', async () => {
    fakeState.lastSuccessAt = new Date(Date.now() - 40 * 60000).toISOString();
    render(<App />);
    expect(await screen.findByText(/수집이 40분째 멈춰 있습니다/)).toBeTruthy();
    fakeState.lastSuccessAt = null;
  });

  it('시세가 꺼진 서버면 한 번 503 을 들은 뒤로는 시세를 묻지 않음', async () => {
    render(<App />);
    fireEvent.click(await screen.findByText('SK하이닉스 테스트 기사 17'));
    await screen.findByText(/근거 문장 17이다/);
    const before = calls.filter((c) => c.includes('/api/quotes')).length;
    const other = [...document.querySelectorAll('.article-title')].find((el) => !el.textContent.includes('기사 17'));
    const id = other.textContent.match(/기사 (\d+)/)[1];
    fireEvent.click(other);
    await screen.findByText(new RegExp(`근거 문장 ${id}이다`));
    expect(calls.filter((c) => c.includes('/api/quotes')).length).toBe(before);
  });

  it('관심 종목 관리 창: 검색으로 처음 본 종목도 추가됨 (2026-11-16 버그)', async () => {
    render(<App />);
    await screen.findByText('SK하이닉스 테스트 기사 17');
    fireEvent.click(screen.getAllByText('로그인', { exact: true })[0]);
    const pw = await waitFor(() => document.querySelector('input[type=password]'));
    fireEvent.change([...pw.form.querySelectorAll('input')].find((i) => i.type !== 'password'), { target: { value: 'tester' } });
    fireEvent.change(pw, { target: { value: 'password1' } });
    fireEvent.submit(pw.form);
    await waitFor(() => expect(calls).toContain('GET /api/watchlist'));
    fireEvent.click(nav('종목'));
    fireEvent.click(await screen.findByLabelText('관심종목 관리 열기'));
    fireEvent.change(screen.getByLabelText('모달 내 관심종목 검색'), { target: { value: '삼성바이오' } });
    const row = (await screen.findByText('삼성바이오로직스')).closest('.watch-modal-row');
    fireEvent.click(within(row).getByText('+ 관심종목 추가'));
    await waitFor(() => expect(calls).toContain('POST /api/watchlist'));
    expect(await screen.findByText(/삼성바이오로직스\(207940\) 관심종목에 추가했습니다/)).toBeTruthy();
  });

  it('연결이 틀렸어요: 로그인 전이면 로그인 창, 로그인하면 서버로 보냄 (2026-11-13)', async () => {
    render(<App />);
    fireEvent.click(await screen.findByText('SK하이닉스 테스트 기사 17'));
    await screen.findByText(/근거 문장 17이다/);
    fireEvent.click(screen.getAllByText('연결이 틀렸나요?')[0]);
    fireEvent.click(screen.getAllByText('이 종목 이야기가 아니에요')[0]);
    const pw = await waitFor(() => document.querySelector('input[type=password]'));
    const id = [...pw.form.querySelectorAll('input')].find((i) => i.type !== 'password');
    fireEvent.change(id, { target: { value: 'tester' } });
    fireEvent.change(pw, { target: { value: 'password1' } });
    fireEvent.submit(pw.form);
    await waitFor(() => expect(calls).toContain('POST /api/auth/login'));
    fireEvent.click(screen.getAllByText('이 종목 이야기가 아니에요')[0]);
    await waitFor(() => expect(calls.some((c) => /^POST \/api\/articles\/17\/stocks\/\w+\/feedback$/.test(c))).toBe(true));
    expect(await screen.findByText(/알려 주셔서 고맙습니다/)).toBeTruthy();
    expect(reactErrors()).toEqual([]);
  });
});
