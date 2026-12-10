import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LiquidGlassSection } from './sections/LiquidGlassSection';
import { LiquidGlassTestLab } from './LiquidGlass/LiquidGlassTestLab';
import { LiquidGlassTabBar } from './ui/liquid-glass-tab-bar';
import { GlassOpticsControls } from './navigation/GlassOpticsControls';
import type { EdgeRefractionMode } from './ui/EdgeRefractionControl';

export const GSAPMasterpieceSite: React.FC = () => {
  const [showLab, setShowLab] = useState(false);
  // Estado individual para cada elemento liquid glass
  const [showMagnifyingGlass, setShowMagnifyingGlass] = useState(false);
  const [showTabBar, setShowTabBar] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);
  const [sidebarSaturation, setSidebarSaturation] = useState(1.65);
  const [sidebarPushIntensity, setSidebarPushIntensity] = useState(1);
  const [sidebarAbsorbIntensity, setSidebarAbsorbIntensity] = useState(0.3);
  const [sidebarEdgeMode, setSidebarEdgeMode] = useState<EdgeRefractionMode>('absorb');
  const [sidebarPosition, setSidebarPosition] = useState({ x: 0, y: 0 });
  const [isSidebarDragging, setIsSidebarDragging] = useState(false);
  const [sidebarDragStretch, setSidebarDragStretch] = useState(0);
  const [tabBarSaturation, setTabBarSaturation] = useState(1.65);
  const [tabBarOpacity, setTabBarOpacity] = useState(1);
  const [tabBarPushIntensity, setTabBarPushIntensity] = useState(1);
  const [tabBarAbsorbIntensity, setTabBarAbsorbIntensity] = useState(0.3);
  const [tabBarEdgeMode, setTabBarEdgeMode] = useState<EdgeRefractionMode>('absorb');
  const sidebarDragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    lastX: number;
    lastY: number;
  } | null>(null);
  const tabBarRef = useRef<HTMLDivElement>(null);
  const tabBarRafRef = useRef<number | null>(null);
  const tabBarLastTimeRef = useRef<number | null>(null);
  const tabBarPhysicsRef = useRef({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    targetX: 0,
    targetY: 0,
    scale: 1,
    vScale: 0,
    targetScale: 1,
    stretch: 0,
    vStretch: 0,
    angleRad: 0,
    dragging: false,
    hovered: false,
    reducedMotion: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });

  const applyTabBarTransform = useCallback(() => {
    const element = tabBarRef.current;
    if (!element) return;

    const physics = tabBarPhysicsRef.current;
    const stretchAmount = Math.max(0, physics.stretch);
    const stretchAmp = physics.reducedMotion ? 0.16 : 0.44;
    const squashAmp = physics.reducedMotion ? 0.07 : 0.2;
    const scaleX = 1 + stretchAmount * stretchAmp;
    const scaleY = Math.max(0.76, 1 - stretchAmount * squashAmp);
    const angle = (physics.angleRad * 180) / Math.PI;
    const trail = physics.reducedMotion
      ? 0
      : Math.min(8, Math.hypot(physics.vx, physics.vy) * 0.008) *
        Math.min(1, stretchAmount * 1.4);
    const lagX = -Math.cos(physics.angleRad) * trail;
    const lagY = -Math.sin(physics.angleRad) * trail;
    const stretchTransform = stretchAmount > 0.002
      ? ` rotate(${angle.toFixed(2)}deg) scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)}) rotate(${(-angle).toFixed(2)}deg)`
      : '';

    element.style.transform =
      `translate3d(calc(-50% + ${(physics.x + lagX).toFixed(2)}px), ${(physics.y + lagY).toFixed(2)}px, 0) ` +
      `scale(${physics.scale.toFixed(4)})${stretchTransform}`;
  }, []);

  const startTabBarPhysics = useCallback(() => {
    if (tabBarRafRef.current !== null) return;
    tabBarLastTimeRef.current = performance.now();

    const step = (now: number) => {
      const previous = tabBarLastTimeRef.current ?? now;
      const dt = Math.min(0.032, Math.max(0.001, (now - previous) / 1000));
      tabBarLastTimeRef.current = now;
      const physics = tabBarPhysicsRef.current;

      const posStiffness = physics.dragging ? 320 : 220;
      const posDamping = physics.dragging ? 20 : 16;
      const ax = (physics.targetX - physics.x) * posStiffness - physics.vx * posDamping;
      const ay = (physics.targetY - physics.y) * posStiffness - physics.vy * posDamping;
      physics.vx += ax * dt;
      physics.vy += ay * dt;
      physics.x += physics.vx * dt;
      physics.y += physics.vy * dt;

      const aScale =
        (physics.targetScale - physics.scale) * 340 - physics.vScale * 17;
      physics.vScale += aScale * dt;
      physics.scale += physics.vScale * dt;

      const speed = Math.hypot(physics.vx, physics.vy);
      if (speed > 14) {
        const targetAngle = Math.atan2(physics.vy, physics.vx);
        let diff = targetAngle - physics.angleRad;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        physics.angleRad += diff * Math.min(1, dt * 18);
      }

      const targetStretch = Math.tanh(speed / 420);
      const stretchStiffness = targetStretch > physics.stretch ? 320 : 185;
      const stretchDamping = targetStretch > physics.stretch ? 15 : 11.5;
      const aStretch =
        (targetStretch - physics.stretch) * stretchStiffness -
        physics.vStretch * stretchDamping;
      physics.vStretch += aStretch * dt;
      physics.stretch += physics.vStretch * dt;
      if (physics.stretch < 0) physics.stretch = 0;

      applyTabBarTransform();

      const settled =
        !physics.dragging &&
        Math.abs(physics.targetX - physics.x) < 0.08 &&
        Math.abs(physics.targetY - physics.y) < 0.08 &&
        speed < 0.4 &&
        Math.abs(physics.targetScale - physics.scale) < 0.002 &&
        Math.abs(physics.vScale) < 0.01 &&
        physics.stretch < 0.003 &&
        Math.abs(physics.vStretch) < 0.015;

      if (settled) {
        physics.x = physics.targetX;
        physics.y = physics.targetY;
        physics.vx = 0;
        physics.vy = 0;
        physics.scale = physics.targetScale;
        physics.vScale = 0;
        physics.stretch = 0;
        physics.vStretch = 0;
        applyTabBarTransform();
        tabBarRafRef.current = null;
        return;
      }

      tabBarRafRef.current = requestAnimationFrame(step);
    };

    tabBarRafRef.current = requestAnimationFrame(step);
  }, [applyTabBarTransform]);

  const handleTabBarPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.style.cursor = 'grabbing';
    const physics = tabBarPhysicsRef.current;
    physics.dragging = true;
    physics.targetScale = 1.12;
    physics.startX = event.clientX;
    physics.startY = event.clientY;
    physics.originX = physics.targetX;
    physics.originY = physics.targetY;
    startTabBarPhysics();
  };

  const handleTabBarPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const physics = tabBarPhysicsRef.current;
    if (!physics.dragging) return;
    physics.targetX = physics.originX + event.clientX - physics.startX;
    physics.targetY = physics.originY + event.clientY - physics.startY;
    startTabBarPhysics();
  };

  const handleTabBarPointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    const physics = tabBarPhysicsRef.current;
    if (!physics.dragging) return;
    physics.dragging = false;
    physics.targetScale = physics.hovered ? 1.08 : 1;
    physics.vScale += 0.9;
    event.currentTarget.style.cursor = 'grab';
    startTabBarPhysics();
  };

  const handleTabBarPointerEnter = () => {
    const physics = tabBarPhysicsRef.current;
    physics.hovered = true;
    if (!physics.dragging) {
      physics.targetScale = 1.08;
      startTabBarPhysics();
    }
  };

  const handleTabBarPointerLeave = () => {
    const physics = tabBarPhysicsRef.current;
    physics.hovered = false;
    if (!physics.dragging) {
      physics.targetScale = 1;
      startTabBarPhysics();
    }
  };

  const handleTabBarKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const physics = tabBarPhysicsRef.current;
    const step = event.shiftKey ? 40 : 16;
    if (event.key === 'ArrowLeft') physics.targetX -= step;
    else if (event.key === 'ArrowRight') physics.targetX += step;
    else if (event.key === 'ArrowUp') physics.targetY -= step;
    else if (event.key === 'ArrowDown') physics.targetY += step;
    else return;
    event.preventDefault();
    startTabBarPhysics();
  };

  const handleSidebarDragStart = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    sidebarDragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: sidebarPosition.x,
      originY: sidebarPosition.y,
      lastX: event.clientX,
      lastY: event.clientY,
    };
    setSidebarDragStretch(0);
    setIsSidebarDragging(true);
  };

  const handleSidebarDragMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = sidebarDragRef.current;
    if (!drag) return;
    const movementX = event.clientX - drag.lastX;
    const movementY = event.clientY - drag.lastY;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    const movement = Math.hypot(movementX, movementY);
    if (movement > 0) {
      setSidebarDragStretch(Math.min(1, movement / 12));
    }
    const maxX = Math.max(-24, window.innerWidth - 372);
    const maxY = Math.max(0, window.innerHeight / 2 - 171);
    setSidebarPosition({
      x: Math.max(-24, Math.min(maxX, drag.originX + event.clientX - drag.startX)),
      y: Math.max(-maxY, Math.min(maxY, drag.originY + event.clientY - drag.startY)),
    });
  };

  const handleSidebarDragEnd = () => {
    sidebarDragRef.current = null;
    setSidebarDragStretch(0);
    setIsSidebarDragging(false);
  };

  useEffect(() => {
    setShowLab(new URLSearchParams(window.location.search).has('lab'));
  }, []);

  useEffect(() => {
    tabBarPhysicsRef.current.reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    return () => {
      if (tabBarRafRef.current !== null) cancelAnimationFrame(tabBarRafRef.current);
    };
  }, []);

  return (
    <div
      style={{
        background: '#0a0a0f',
        color: '#ffffff',
        fontFamily: "'Outfit', sans-serif",
        minHeight: '100vh',
        paddingTop: 32,
        overflow: 'hidden',
      }}
    >
      {/* Mostrar cada elemento según su estado individual */}
      {showTabBar && typeof document !== 'undefined' && createPortal(
        <div
          ref={tabBarRef}
          style={{
            position: 'fixed',
            bottom: 24,
            left: '50%',
            width: 'min(450px, calc(100vw - 32px))',
            zIndex: 99998,
            userSelect: 'none',
            willChange: 'transform',
            transform: 'translate3d(-50%, 0, 0)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'center', height: 14 }}>
            <button
              type="button"
              aria-label="Arrastrar barra de pestañas"
              title="Arrastra para mover la barra"
              onPointerDown={handleTabBarPointerDown}
              onPointerMove={handleTabBarPointerMove}
              onPointerUp={handleTabBarPointerUp}
              onPointerCancel={handleTabBarPointerUp}
              onPointerEnter={handleTabBarPointerEnter}
              onPointerLeave={handleTabBarPointerLeave}
              onKeyDown={handleTabBarKeyDown}
              style={{
                width: 40,
                height: 10,
                padding: 0,
                border: 0,
                borderRadius: 8,
                background: 'transparent',
                cursor: tabBarPhysicsRef.current.dragging ? 'grabbing' : 'grab',
                touchAction: 'none',
              }}
            >
              <span style={{
                display: 'block',
                width: 24,
                height: 3,
                margin: '0 auto',
                borderRadius: 2,
                background: 'rgba(255,255,255,0.46)',
              }} />
            </button>
          </div>
          <LiquidGlassTabBar
            saturation={tabBarSaturation}
            surfaceOpacity={tabBarOpacity}
            pushIntensity={tabBarPushIntensity}
            absorbIntensity={tabBarAbsorbIntensity}
            edgeRefractionMode={tabBarEdgeMode}
            showEdgeRefractionControl={false}
          />
        </div>,
        document.body
      )}
      {showTabBar && (
        <GlassOpticsControls
          saturation={tabBarSaturation}
          opacity={tabBarOpacity}
          pushIntensity={tabBarPushIntensity}
          absorbIntensity={tabBarAbsorbIntensity}
          edgeRefractionMode={tabBarEdgeMode}
          onSaturationChange={setTabBarSaturation}
          onOpacityChange={setTabBarOpacity}
          onPushIntensityChange={setTabBarPushIntensity}
          onAbsorbIntensityChange={setTabBarAbsorbIntensity}
          onEdgeRefractionModeChange={setTabBarEdgeMode}
          style={{ right: 24, bottom: 112 }}
        />
      )}
      {showSidebar && typeof document !== 'undefined' && createPortal(
        <div
          style={{
            position: 'fixed',
            top: '50%',
            left: 24 + sidebarPosition.x,
            width: 'min(72px, calc(100vw - 32px))',
            zIndex: 99997,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 4,
            transform: `translate3d(0, calc(-50% + ${sidebarPosition.y}px), 0) scale(${(1 - sidebarDragStretch * 0.08).toFixed(4)}, ${(1 + sidebarDragStretch * 0.16).toFixed(4)})`,
            transition: isSidebarDragging ? 'none' : 'transform 380ms cubic-bezier(0.34, 1.56, 0.64, 1)',
            willChange: 'transform',
            cursor: isSidebarDragging ? 'grabbing' : 'grab',
          }}
        >
          <button
            type="button"
            aria-label="Arrastrar sidebar"
            title="Arrastra para mover la sidebar"
            onPointerDown={handleSidebarDragStart}
            onPointerMove={handleSidebarDragMove}
            onPointerUp={handleSidebarDragEnd}
            onPointerCancel={handleSidebarDragEnd}
            style={{
              width: 32,
              height: 8,
              padding: 0,
              border: 0,
              borderRadius: 999,
              background: 'transparent',
              cursor: isSidebarDragging ? 'grabbing' : 'grab',
              touchAction: 'none',
            }}
          >
            <span style={{
              display: 'block',
              width: 24,
              height: 3,
              margin: '0 auto',
              borderRadius: 2,
              background: 'rgba(255,255,255,0.46)',
            }} />
          </button>
          <LiquidGlassTabBar
            orientation="vertical"
            saturation={sidebarSaturation}
            pushIntensity={sidebarPushIntensity}
            absorbIntensity={sidebarAbsorbIntensity}
            edgeRefractionMode={sidebarEdgeMode}
            showEdgeRefractionControl={false}
          />
        </div>,
        document.body
      )}
      {showSidebar && (
        <GlassOpticsControls
          saturation={sidebarSaturation}
          pushIntensity={sidebarPushIntensity}
          absorbIntensity={sidebarAbsorbIntensity}
          edgeRefractionMode={sidebarEdgeMode}
          onSaturationChange={setSidebarSaturation}
          onPushIntensityChange={setSidebarPushIntensity}
          onAbsorbIntensityChange={setSidebarAbsorbIntensity}
          onEdgeRefractionModeChange={setSidebarEdgeMode}
          style={{
            top: '50%',
            left: 140 + sidebarPosition.x,
            right: 'auto',
            bottom: 'auto',
            transform: `translateY(calc(-50% + ${sidebarPosition.y}px))`,
          }}
        />
      )}

      <main
        className={showSidebar ? 'lg:ml-[132px] lg:mr-0' : undefined}
        style={{
          maxWidth: '1200px',
          margin: showSidebar ? undefined : '0 auto',
          padding: '0 20px',
        }}
      >
        <LiquidGlassSection 
          showMagnifyingGlass={showMagnifyingGlass}
          showTabBar={showTabBar}
          showSidebar={showSidebar}
          onToggleMagnifyingGlass={() => setShowMagnifyingGlass(!showMagnifyingGlass)}
          onToggleTabBar={() => setShowTabBar(!showTabBar)}
          onToggleSidebar={() => setShowSidebar(!showSidebar)}
        />
        {showLab && (
          <div style={{ marginTop: 48 }}>
            <LiquidGlassTestLab />
          </div>
        )}
      </main>
    </div>
  );
};

export default GSAPMasterpieceSite;
