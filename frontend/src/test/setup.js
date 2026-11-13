// 시험마다 화면을 지우고 저장소·주소를 비움 (앞 시험의 로그인·다크 모드·화면 주소가 남지 않게)
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
  localStorage.clear();
  window.history.replaceState(null, '', '/'); // 화면 이동이 주소에 남음 (2026-11-13)
});
