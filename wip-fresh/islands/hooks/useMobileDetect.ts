import { useEffect, useState } from "preact/hooks";

const MOBILE_BREAKPOINT = 768;

export function useMobileDetect() {
  // Start as null (unknown) until we check on client side
  const [isMobile, setIsMobile] = useState<boolean | null>(null);

  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < MOBILE_BREAKPOINT;
      setIsMobile(mobile);
    };
    
    // Check immediately on mount
    checkMobile();
    
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  return isMobile;
}

