// 지금 화면: V7 (실제 API만 씀, 가짜 데이터 없음).
// 옛 화면 V2~V6 는 frontend/old/ 에 보관 (빌드 제외). 새 시안은 DashboardPageV8.jsx 처럼 새 파일로 만들고 아래 한 줄만 바꿔 비교
import DashboardPage from './pages/DashboardPageV7';

export default function App() {
  return <DashboardPage />;
}
