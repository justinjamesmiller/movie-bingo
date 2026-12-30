import { useId, useLayoutEffect, useRef } from 'react';
import { blurActiveTextField } from '../utils/focus.js';

function isTopModal(modal) {
  return [...document.querySelectorAll('.modal')].at(-1) === modal;
}

function focusableElements(modal) {
  return [...modal.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')].filter(
    (element) => {
      if (element.tabIndex < 0 || element.matches(':disabled, input[type="hidden"]')) return false;
      for (let parent = element; parent && parent !== modal; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        if (parent.hidden || parent.hasAttribute('inert') || style.display === 'none' || style.visibility === 'hidden')
          return false;
        if (parent.tagName === 'DETAILS' && !parent.open && !parent.querySelector('summary')?.contains(element))
          return false;
      }
      return true;
    },
  );
}

export default function ModalShell({ children, onClose }) {
  const modalRef = useRef(null);
  const previousFocus = useRef(document.activeElement);
  const closeRef = useRef(onClose);
  const titleId = useId();

  useLayoutEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useLayoutEffect(() => {
    const modal = modalRef.current;
    const dialog = modal.querySelector('[role="dialog"], [role="alertdialog"]') || modal;
    if (dialog === modal) {
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      const heading = modal.querySelector('h1, h2, h3, h4');
      if (heading) {
        if (!heading.id) heading.id = titleId;
        modal.setAttribute('aria-labelledby', heading.id);
      } else {
        modal.setAttribute('aria-label', 'Dialog');
      }
    } else if (!dialog.hasAttribute('tabindex')) {
      dialog.tabIndex = -1;
    }
    if (isTopModal(modal) && !modal.contains(document.activeElement)) dialog.focus({ preventScroll: true });

    function handleFocus(event) {
      if (isTopModal(modal) && !modal.contains(event.target)) dialog.focus({ preventScroll: true });
    }

    function handleKeyDown(event) {
      if (!isTopModal(modal) || event.defaultPrevented) return;
      if (event.key === 'Escape' && closeRef.current) {
        event.preventDefault();
        event.stopPropagation();
        blurActiveTextField();
        closeRef.current();
      } else if (event.key === 'Tab') {
        const elements = focusableElements(modal);
        const first = elements[0];
        const last = elements.at(-1);
        const active = document.activeElement;
        if (!first) {
          event.preventDefault();
          dialog.focus({ preventScroll: true });
        } else if (
          !elements.includes(active) ||
          (event.shiftKey && active === first) ||
          (!event.shiftKey && active === last)
        ) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus({ preventScroll: true });
        }
      }
    }

    document.addEventListener('focusin', handleFocus);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('focusin', handleFocus);
      document.removeEventListener('keydown', handleKeyDown);
      if (isTopModal(modal) && (modal.contains(document.activeElement) || document.activeElement === document.body)) {
        // Menu actions can unmount their own opener.
        const target = previousFocus.current?.isConnected
          ? previousFocus.current
          : document.querySelector('[data-tutorial="menu"]');
        target?.focus({ preventScroll: true });
      }
    };
  }, [titleId]);

  function handleBackdropClick(event) {
    if (event.target === event.currentTarget && onClose) {
      blurActiveTextField();
      onClose();
    }
  }

  function handleActionClick(event) {
    const button = event.target.closest('button');
    if (button && !button.disabled) blurActiveTextField();
  }

  return (
    <div
      className="modal"
      ref={modalRef}
      tabIndex={-1}
      onMouseDown={handleBackdropClick}
      onClickCapture={handleActionClick}
    >
      {children}
    </div>
  );
}
