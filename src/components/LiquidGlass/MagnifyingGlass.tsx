/**
 * MagnifyingGlass.tsx
 *
 * Lupa de vidrio líquido arrastreable.
 * Construida sobre el core reutilizable:
 *   • useLiquidGlassMaps  → física óptica + displacement maps
 *   • useDraggable        → drag fluido con bounce elástico
 *   • LiquidGlassSurface  → superficie glass visual pura
 *
 * Para hacer otra lupa en otro proyecto:
 *   1. Copiar la carpeta core/ + physics.ts + displacement.ts + svgFilters.tsx
 *   2. Copiar este archivo
 *   3. Listo — sin dependencias externas fuera de React.
 */

import React, { useState, useRef, useCallback, useEffect, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useLiquidGlassMaps } from './core/useLiquidGlassMaps';
import { LiquidGlassSurface } from './core/LiquidGlassSurface';

export interface MagnifyingGlassProps {
  /** Diámetro si no se especifica width/height (default: 220) */
  size?: number;
  /** Ancho en px */
  width?: number;
  /** Alto en px */
  height?: number;
  /** Radio de esquinas en px (default: 9999 = cápsula) */
  borderRadius?: number;
  /** Si true, flota sobre toda la página (fixed + portal) */
  fixed?: boolean;
  /** Zoom óptico interior [1..2.5] (default: 1.35) */
  zoom?: number;
  /** Distorsión esférica inward [0..1] (default: 0.25) */
  inwardDistortion?: number;
  /** Grosor del bisel exterior en px (default: 35) */
  bezelThickness?: number;
  /** Índice de refracción [1.0..2.4] (default: 1.45) */
  ior?: number;
  /** Posición inicial { x, y } */
  initialPosition?: { x: number; y: number };
  /** Opacidad del highlight especular [0..1] (default: 0.85) */
  specularOpacity?: number;
  /** Saturación del color refractado (default: 1.08) */
  saturation?: number;
  /** Distorsión del rim [0.1..3.0] (default: 0.45) */
  distortion?: number;
  /** Ángulo de luz especular en grados (default: 315) */
  specularAngle?: number;
  /** CSS class extra */
  className?: string;
  /** Estilos extra */
  style?: CSSProperties;
  /** Contenido sobre la lupa */
  children?: React.ReactNode;
}

export const MagnifyingGlass: React.FC<MagnifyingGlassProps> = ({
  size = 220,
  width,
  height,
  borderRadius,
  fixed = false,
  zoom = 1.35,
  inwardDistortion = 0.25,
  bezelThickness = 35,
  ior = 1.45,
  initialPosition,
  specularOpacity = 0.85,
  saturation = 1.08,
  distortion = 0.45,
  specularAngle = 315,
  className = '',
  style = {},
  children,
}) => {
  const actualWidth  = width  ?? size;
  const actualHeight = height ?? size;

  const defaultPos = initialPosition ?? (fixed
    ? { x: typeof window !== 'undefined' ? window.innerWidth  / 2 : 600,
        y: typeof window !== 'undefined' ? window.innerHeight / 2 : 300 }
    : { x: 0, y: 0 });

  // ── Estado discreto de interacción (sin re-renders por frame) ──────────────
  const [isPressed, setIsPressed] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [motionEnergy, setMotionEnergy] = useState(0);
  const [lightPosition, setLightPosition] = useState({ x: 24, y: 14 });
  const containerRef = useRef<HTMLDivElement>(null);

  // ── Core optical maps ─────────────────────────────────────────────────────
  const maps = useLiquidGlassMaps({
    width: actualWidth,
    height: actualHeight,
    borderRadius,
    zoom,
    inwardDistortion,
    bezelThickness,
    ior,
    distortion,
    specularOpacity,
    specularAngle,
  });

  // ── 2D Liquid Jelly Stretch Physics (rAF loop) ────────────────────────────
  const physicsRef = useRef({
    x: defaultPos.x,
    y: defaultPos.y,
    vx: 0,
    vy: 0,
    targetX: defaultPos.x,
    targetY: defaultPos.y,
    scale: 1,
    vScale: 0,
    targetScale: 1,
    stretch: 0,
    vStretch: 0,
    angleRad: 0,
    dragging: false,
    hovered: false,
    reducedMotion: false,
  });

  const gestureRef = useRef({
    startX: 0,
    startY: 0,
    originX: defaultPos.x,
    originY: defaultPos.y,
  });

  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      physicsRef.current.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const applyDOM = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const p = physicsRef.current;

    const stretchAmount = Math.max(0, p.stretch);
    const stretchAmp = p.reducedMotion ? 0.16 : 0.44;
    const squashAmp = p.reducedMotion ? 0.07 : 0.20;
    const sx = 1 + stretchAmount * stretchAmp;
    const sy = Math.max(0.76, 1 - stretchAmount * squashAmp);
    const deg = (p.angleRad * 180) / Math.PI;

    // Trail lag opposite motion for sticky liquid feel
    const trailMag = p.reducedMotion ? 0 : Math.min(8, Math.hypot(p.vx, p.vy) * 0.008) * Math.min(1, stretchAmount * 1.4);
    const lagX = -Math.cos(p.angleRad) * trailMag;
    const lagY = -Math.sin(p.angleRad) * trailMag;

    const stretchTransform = stretchAmount > 0.002
      ? ` rotate(${deg.toFixed(2)}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)}) rotate(${(-deg).toFixed(2)}deg)`
      : '';

    if (fixed) {
      el.style.left = `${(p.x + lagX).toFixed(2)}px`;
      el.style.top = `${(p.y + lagY).toFixed(2)}px`;
      el.style.transform = `translate(-50%, -50%) scale(${p.scale.toFixed(4)})${stretchTransform}`;
    } else {
      el.style.left = '50%';
      el.style.top = '50%';
      el.style.transform = `translate(calc(-50% + ${(p.x + lagX).toFixed(2)}px), calc(-50% + ${(p.y + lagY).toFixed(2)}px)) scale(${p.scale.toFixed(4)})${stretchTransform}`;
    }
  }, [fixed]);

  const startLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastTimeRef.current = performance.now();

    const step = (now: number) => {
      const prev = lastTimeRef.current ?? now;
      const dt = Math.min(0.032, Math.max(0.001, (now - prev) / 1000));
      lastTimeRef.current = now;

      const p = physicsRef.current;

      // 2D position spring (soft liquid mass during drag & smooth settle on release)
      const posStiffness = p.dragging ? 320 : 220;
      const posDamping = p.dragging ? 20 : 16;
      const ax = (p.targetX - p.x) * posStiffness - p.vx * posDamping;
      const ay = (p.targetY - p.y) * posStiffness - p.vy * posDamping;
      p.vx += ax * dt;
      p.vy += ay * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Elastic scale spring (hover -> drag -> release bounce)
      const scaleStiffness = 340;
      const scaleDamping = 17;
      const aScale = (p.targetScale - p.scale) * scaleStiffness - p.vScale * scaleDamping;
      p.vScale += aScale * dt;
      p.scale += p.vScale * dt;

      // Directional liquid stretch envelope driven by 2D velocity
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > 14) {
        const targetAngle = Math.atan2(p.vy, p.vx);
        let diff = targetAngle - p.angleRad;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.angleRad += diff * Math.min(1, dt * 18);
      }

      const targetStretch = Math.tanh(speed / 420);
      const stretchStiffness = targetStretch > p.stretch ? 320 : 185;
      const stretchDamping = targetStretch > p.stretch ? 15 : 11.5;
      const aStretch = (targetStretch - p.stretch) * stretchStiffness - p.vStretch * stretchDamping;
      p.vStretch += aStretch * dt;
      p.stretch += p.vStretch * dt;
      if (p.stretch < 0) p.stretch = 0;

      applyDOM();

      const settled =
        !p.dragging &&
        Math.abs(p.targetX - p.x) < 0.08 &&
        Math.abs(p.targetY - p.y) < 0.08 &&
        speed < 0.4 &&
        Math.abs(p.targetScale - p.scale) < 0.002 &&
        Math.abs(p.vScale) < 0.01 &&
        p.stretch < 0.003 &&
        Math.abs(p.vStretch) < 0.015;

      if (settled) {
        p.x = p.targetX;
        p.y = p.targetY;
        p.vx = 0;
        p.vy = 0;
        p.scale = p.targetScale;
        p.vScale = 0;
        p.stretch = 0;
        p.vStretch = 0;
        applyDOM();
        setMotionEnergy(0);
        rafRef.current = null;
        return;
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  }, [applyDOM]);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = physicsRef.current;
    p.dragging = true;
    p.targetScale = 1.12;
    gestureRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: p.targetX,
      originY: p.targetY,
    };
    setIsPressed(true);
    setIsDragging(true);
    startLoop();
  }, [startLoop]);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setLightPosition({
        x: Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)),
        y: Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)),
      });
    }

    const p = physicsRef.current;
    if (!p.dragging) return;

    const dx = e.clientX - gestureRef.current.startX;
    const dy = e.clientY - gestureRef.current.startY;
    p.targetX = gestureRef.current.originX + dx;
    p.targetY = gestureRef.current.originY + dy;

    const energy = Math.min(1, Math.hypot(p.vx, p.vy) / 550);
    setMotionEnergy(energy);
    startLoop();
  }, [startLoop]);

  const handlePointerUp = useCallback(() => {
    const p = physicsRef.current;
    if (!p.dragging) return;
    p.dragging = false;
    p.targetScale = p.hovered ? 1.08 : 1;
    // Slight release impulse for juicy elastic pop
    p.vScale += 0.9;
    setIsPressed(false);
    setIsDragging(false);
    startLoop();
  }, [startLoop]);

  const handlePointerEnter = useCallback(() => {
    const p = physicsRef.current;
    p.hovered = true;
    if (!p.dragging) {
      p.targetScale = 1.08;
      startLoop();
    }
    setIsHovered(true);
  }, [startLoop]);

  const handlePointerLeave = useCallback(() => {
    const p = physicsRef.current;
    p.hovered = false;
    if (!p.dragging) {
      p.targetScale = 1;
      startLoop();
    }
    setIsHovered(false);
  }, [startLoop]);

  // ── Elemento de la lupa ───────────────────────────────────────────────────
  const lensElement = (
    <LiquidGlassSurface
      maps={maps}
      saturation={saturation}
      isDragging={isDragging}
      isHovered={isHovered}
      motionEnergy={motionEnergy}
      lightPosition={lightPosition}
      isPressed={isPressed}
      containerRef={containerRef}
      className={`magnifying-glass-lens ${className}`}
      aria-label="Liquid Glass precision lens"
      style={{
        position: fixed ? 'fixed' : 'absolute',
        left:     fixed ? `${physicsRef.current.x}px` : '50%',
        top:      fixed ? `${physicsRef.current.y}px` : '50%',
        transform: fixed
          ? 'translate(-50%, -50%)'
          : `translate(calc(-50% + ${physicsRef.current.x}px), calc(-50% + ${physicsRef.current.y}px))`,
        overflow:    'hidden',
        isolation:   'isolate',
        cursor:      isDragging ? 'grabbing' : 'grab',
        touchAction: 'none',
        userSelect:  'none',
        zIndex:      fixed ? 99999 : 50,
        willChange:  'transform',
        ...style,
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
    >
      {children}
    </LiquidGlassSurface>
  );

  if (typeof document === 'undefined') return null;

  return fixed
    ? createPortal(lensElement, document.body)
    : lensElement;
};

export default MagnifyingGlass;
