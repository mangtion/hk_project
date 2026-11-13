// 화면을 그리다 오류가 나도 흰 화면 대신 안내 (2026-11-13). React 는 그리기 오류를 이 방식(클래스)으로만 잡음
import { Component } from 'react';

export class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    console.error('화면 오류:', error, info?.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" style={{ maxWidth: 480, margin: '15vh auto', padding: 24, textAlign: 'center', lineHeight: 1.6 }}>
        <h2 style={{ fontSize: 18, margin: '0 0 8px' }}>화면을 그리다 문제가 생겼습니다</h2>
        <p style={{ margin: '0 0 16px', color: '#6b7280' }}>새로고침하면 대부분 다시 보입니다. 계속되면 주소창의 주소를 지우고 첫 화면으로 들어와 주세요.</p>
        <button type="button" onClick={() => window.location.reload()} style={{ padding: '8px 16px', cursor: 'pointer' }}>
          새로고침
        </button>
      </div>
    );
  }
}
