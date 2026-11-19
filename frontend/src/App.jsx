// 지금 화면: V8 (V7 과 같은 화면, 상태·서버 부르기를 hooks/ 로 나눔. 실제 API만 씀).
// 옛 화면 V2~V7 은 지움 (git 기록 727160e: V2~V6 는 frontend/old/, V7 은 pages/DashboardPageV7.jsx). 새 시안은 DashboardPageV9.jsx 처럼 새 파일로 만들고 아래 한 줄만 바꿔 비교
// 팀 main 의 화면(src/ours)은 /team 아래에서 비교 (11/19 합치기 시험). 그 주소에 들어갈 때만 파일을 받음(lazy) → CSS 가 섞이지 않음
import { Suspense, lazy } from 'react';
import DashboardPage from './pages/DashboardPageV8';

const TeamApp = lazy(() => import('./TeamApp'));
const TEAM_BASE = '/team';

export default function App() {
  if (typeof window !== 'undefined' && window.location.pathname.startsWith(TEAM_BASE)) {
    return (
      <Suspense fallback={null}>
        <TeamApp basename={TEAM_BASE} />
      </Suspense>
    );
  }
  return <DashboardPage />;
}
