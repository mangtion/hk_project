// 시험마다 화면을 지우고 저장소를 비움 (앞 시험의 로그인·다크 모드가 남지 않게)
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
  localStorage.clear();
});
