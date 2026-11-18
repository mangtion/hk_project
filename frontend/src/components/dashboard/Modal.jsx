// 창 공통 틀: 바깥(배경)을 누르거나 Esc 로 닫힘 (2026-11-16 V8, 관심 종목·로그인·판단 방법 창이 같이 씀)
import { useEffect, useRef } from 'react';
import { Icon } from './Icon';

export function Modal({ titleId, title, closeLabel, onClose, className = '', children }) {
  const cardRef = useRef(null);
  // 열리면 창 안 첫 버튼으로 포커스, Tab 은 창 안에서만 돌고, 닫히면 연 곳으로 돌려줌 (11/18: Tab 이 뒤 화면으로 빠져나갔음)
  useEffect(() => {
    const opener = document.activeElement;
    const focusables = () =>
      [...(cardRef.current?.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])') || [])]
        .filter((el) => !el.disabled);
    focusables()[0]?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Tab') return;
      const els = focusables();
      if (els.length === 0) return;
      const first = els[0];
      const last = els[els.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={cardRef}
        className={`modal-card ${className}`.trim()}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="card-header">
          <h3 id={titleId} className="card-title">
            {title}
          </h3>
          <button type="button" className="remove-btn" aria-label={closeLabel} onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
