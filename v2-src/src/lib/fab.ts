import { useEffect, useState } from 'react';
// Floating buttons step out of the way: hidden while the page scrolls down (so they never sit on what you are reading),
// back as soon as you scroll up, reach the top or the end of the page.
export function useFabHidden() {
  const [hid, setHid] = useState(false);
  useEffect(() => {
    let last = window.scrollY, raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const y = window.scrollY, d = y - last, end = window.innerHeight + y >= document.documentElement.scrollHeight - 40;
        if (y < 120 || end) setHid(false); else if (d > 6) setHid(true); else if (d < -6) setHid(false);
        last = y;
      });
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => { window.removeEventListener('scroll', on); cancelAnimationFrame(raf); };
  }, []);
  return hid;
}
// pages where the help-a-friend button and pop-up stay away (admin tools)
export const ADMIN_PAGES = /^\/(admin|admin-guide|manage|studio|match-room|milestones|periods|celebrations)(\/|$)/;
