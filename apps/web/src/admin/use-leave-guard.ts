import { useEffect, useRef, useState } from 'react';

/** Asks before a link takes the person away from typed changes. Closing the tab is asked by the browser. */
export function useLeaveGuard(dirty: boolean) {
  const [target, setTarget] = useState<HTMLAnchorElement | null>(null);
  const passing = useRef(false);

  useEffect(() => {
    if (!dirty) return;
    function click(event: MouseEvent) {
      if (passing.current || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      if (!link || link.target === '_blank') return;
      event.preventDefault();
      event.stopPropagation();
      setTarget(link);
    }
    const unload = (event: BeforeUnloadEvent) => event.preventDefault();
    document.addEventListener('click', click, true);
    window.addEventListener('beforeunload', unload);
    return () => {
      document.removeEventListener('click', click, true);
      window.removeEventListener('beforeunload', unload);
    };
  }, [dirty]);

  return {
    asking: !!target,
    stay: () => setTarget(null),
    /** Follows the link that was stopped. */
    go: () => {
      setTarget(null);
      passing.current = true;
      target?.click();
      passing.current = false;
    },
  };
}
