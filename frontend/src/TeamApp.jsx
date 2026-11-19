// 팀 main 의 화면(src/ours) 묶음. App.jsx 가 /team 주소일 때만 불러옴 (react-router 는 이 화면만 씀)
import { BrowserRouter } from 'react-router-dom';
import OursApp from './ours/OursApp';

export default function TeamApp({ basename }) {
  return (
    <BrowserRouter basename={basename}>
      <OursApp />
    </BrowserRouter>
  );
}
