import { useEffect } from 'react';
import './Modal.css';

export default function Modal({ onClose, children, labelledBy }) {
  useEffect(() => {
    const onKeyDown = e => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="modal__overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="modal__panel card" role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        {children}
      </div>
    </div>
  );
}
