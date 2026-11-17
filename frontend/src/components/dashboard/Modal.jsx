// 창 공통 틀: 바깥(배경)을 누르거나 Esc 로 닫힘 (2026-11-16 V8, 관심 종목·로그인·판단 방법 창이 같이 씀)
import { useEffect } from 'react';
import { Icon } from './Icon';

export function Modal({ titleId, title, closeLabel, onClose, className = '', children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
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
