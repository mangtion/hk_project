// 왼쪽 메뉴: 홈·종목·관심 종목, 접기, 다크 모드, 마지막 수집 시각 (2026-11-16 V8 에서 화면 파일 밖으로 뗌)
import { NAV_ITEMS } from './constants';
import { Icon } from './Icon';

export function SideNav({ activeNav, onSwitch, collapsed, onToggleCollapse, isDarkMode, onToggleTheme, lastUpdated, onShowGuide }) {
  const themeLabel = isDarkMode ? '라이트 모드로 전환' : '다크 모드로 전환';
  return (
    <nav className={`left-nav-menu ${collapsed ? 'collapsed' : 'expanded'}`} aria-label="메인 장소 네비게이션">
      <div className="nav-top-row">
        <button
          type="button"
          className="nav-brand-btn"
          title="뉴스×종목 매칭 대시보드 홈으로 이동"
          aria-label="뉴스×종목 매칭 대시보드 홈으로 이동"
          onClick={() => onSwitch('home')}
        >
          <span className="nav-logo" aria-hidden="true">S</span>
          {!collapsed && <span className="nav-brand-text">StockNews</span>}
        </button>
        <button
          type="button"
          className="nav-toggle-btn"
          onClick={onToggleCollapse}
          aria-label={collapsed ? '사이드바 펼치기' : '사이드바 접기'}
          title={collapsed ? '사이드바 펼치기' : '사이드바 접기'}
        >
          <Icon name="menu" />
        </button>
      </div>

      {NAV_ITEMS.map((item) => (
        <button
          key={item.key}
          type="button"
          className={`nav-item-btn ${activeNav === item.key ? 'active' : ''}`}
          aria-label={item.title}
          aria-current={activeNav === item.key ? 'page' : undefined}
          onClick={() => onSwitch(item.key)}
        >
          <span className="nav-icon" aria-hidden="true">
            <Icon name={item.icon} />
          </span>
          {!collapsed && <span>{item.label}</span>}
        </button>
      ))}

      <div className="nav-bottom-actions">
        <button
          type="button"
          className={`theme-toggle-btn ${isDarkMode ? 'dark' : 'light'}`}
          onClick={onToggleTheme}
          title={themeLabel}
          aria-label={themeLabel}
        >
          <Icon name={isDarkMode ? 'sun' : 'moon'} className="theme-toggle-icon" />
          {!collapsed && <span className="theme-toggle-text">{isDarkMode ? '라이트 모드' : '다크 모드'}</span>}
        </button>
        {!collapsed && (
          <button type="button" className="guide-link nav-guide-link" onClick={onShowGuide}>
            이용 안내 · 판단 방법
          </button>
        )}
        {!collapsed && (
          <div className="nav-update-time num" title="최근 시세·뉴스 동기화 시각">
            갱신 {lastUpdated}
          </div>
        )}
      </div>
    </nav>
  );
}
