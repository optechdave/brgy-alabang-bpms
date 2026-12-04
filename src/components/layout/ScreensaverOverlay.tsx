import React, { useEffect, useRef } from 'react';
import { Building2 } from 'lucide-react';

interface ScreensaverOverlayProps {
  logoUrl?: string;
  barangayName?: string;
  onWake: () => void;
}

export const ScreensaverOverlay: React.FC<ScreensaverOverlayProps> = ({
  logoUrl,
  barangayName,
  onWake,
}) => {
  const armedRef = useRef(false);
  const wokeRef = useRef(false);
  const initialPointerRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    armedRef.current = false;
    wokeRef.current = false;
    initialPointerRef.current = null;

    // Brief grace delay so residual click/pointer events from triggering do not immediately dismiss
    const armTimer = window.setTimeout(() => {
      armedRef.current = true;
    }, 450);

    const triggerWake = () => {
      if (!armedRef.current || wokeRef.current) return;
      wokeRef.current = true;
      onWake();
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!armedRef.current || wokeRef.current) return;
      if (!initialPointerRef.current) {
        initialPointerRef.current = { x: e.clientX, y: e.clientY };
        return;
      }
      const dx = e.clientX - initialPointerRef.current.x;
      const dy = e.clientY - initialPointerRef.current.y;
      if (Math.hypot(dx, dy) >= 6) {
        triggerWake();
      }
    };

    const handleImmediateWake = () => {
      triggerWake();
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mousedown', handleImmediateWake, { passive: true });
    window.addEventListener('pointerdown', handleImmediateWake, { passive: true });
    window.addEventListener('touchstart', handleImmediateWake, { passive: true });
    window.addEventListener('touchmove', handleImmediateWake, { passive: true });
    window.addEventListener('keydown', handleImmediateWake);
    window.addEventListener('wheel', handleImmediateWake, { passive: true });

    return () => {
      window.clearTimeout(armTimer);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mousedown', handleImmediateWake);
      window.removeEventListener('pointerdown', handleImmediateWake);
      window.removeEventListener('touchstart', handleImmediateWake);
      window.removeEventListener('touchmove', handleImmediateWake);
      window.removeEventListener('keydown', handleImmediateWake);
      window.removeEventListener('wheel', handleImmediateWake);
    };
  }, [onWake]);

  return (
    <div
      role="presentation"
      aria-label="Screensaver active"
      className="fixed inset-0 z-[120] bg-[#F4F7FB] bg-[radial-gradient(ellipse_at_center,_rgba(35,59,99,0.06),_transparent_68%)] flex items-center justify-center p-8 select-none cursor-none no-print animate-in fade-in duration-500"
    >
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={barangayName || 'Barangay Official Seal'}
          referrerPolicy="no-referrer"
          draggable={false}
          className="w-[260px] h-[260px] sm:w-[380px] sm:h-[380px] lg:w-[460px] lg:h-[460px] object-contain pointer-events-none select-none drop-shadow-sm"
        />
      ) : (
        <div className="w-[220px] h-[220px] sm:w-[300px] sm:h-[300px] rounded-full bg-white/80 border-2 border-[#C7DCF8] flex items-center justify-center shadow-sm pointer-events-none">
          <Building2 className="w-28 h-28 sm:w-36 sm:h-36 text-[#233B63]/40" />
        </div>
      )}
    </div>
  );
};
