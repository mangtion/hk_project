// 지금 화면: V8 (V7 과 같은 화면, 상태·서버 부르기를 hooks/ 로 나눔. 실제 API만 씀).
// 옛 화면 V2~V7 은 지움 (git 기록 727160e: V2~V6 는 frontend/old/, V7 은 pages/DashboardPageV7.jsx). 새 시안은 DashboardPageV9.jsx 처럼 새 파일로 만들고 아래 한 줄만 바꿔 비교
import DashboardPage from './pages/DashboardPageV8';

export default function App() {
  return <DashboardPage />;
}
