import React, { useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useLiquidGlassMaps } from '../LiquidGlass/core/useLiquidGlassMaps';
import { detectSvgBackdropSupport, getGlassFallbackStyle, LiquidGlassMagnifierSvgDefs } from '../LiquidGlass/svgFilters';
import { LiquidGlassNavTabs } from './LiquidGlassNavTabs';
import { GlassOpticsControls } from './GlassOpticsControls';
import type { EdgeRefractionMode } from '../ui/EdgeRefractionControl';

interface LiquidGlassNavbarProps {
  onMenuClick?: () => void;
}

export const LiquidGlassNavbar: React.FC<LiquidGlassNavbarProps> = ({ onMenuClick }) => {
  const [activeTab, setActiveTab] = useState('Optica');
  const [specularOpacity, setSpecularOpacity] = useState(0.24);
  const [saturation, setSaturation] = useState(1.65);
  const [edgeRefractionMode, setEdgeRefractionMode] = useState<EdgeRefractionMode>('push');

  // ── Drag state ──────────────────────────────────────────────────────────────
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button, nav')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragRef.current = { startX: e.clientX, startY: e.clientY, originX: pos.x, originY: pos.y };
  }, [pos]);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (!dragRef.current) return;
    setPos({
      x: dragRef.current.originX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.originY + (e.clientY - dragRef.current.startY),
    });
  }, []);

  const handlePointerUp = useCallback(() => {
    setIsDragging(false);
    dragRef.current = null;
  }, []);

  const actualWidth  = 960;
  const actualHeight = 58;
  const borderRadiusStyle = '9999px';

  const maps = useLiquidGlassMaps({
    width: actualWidth,
    height: actualHeight,
    borderRadius: actualHeight / 2,
    zoom: 1.12,
    inwardDistortion: 0.1,
    bezelThickness: 14,
    ior: 1.46,
    distortion: 0.35,
    specularOpacity,
    rimVerticalScale: edgeRefractionMode === 'absorb' ? 0.3 : 1,
  });

  const navItems = ['Optica', 'Refraccion', 'Ley de Snell', 'Detalles', 'Galeria'];

  if (typeof document === 'undefined') return null;

  const supportsSvgBackdrop = detectSvgBackdropSupport();

  return createPortal(
    <>
      <LiquidGlassMagnifierSvgDefs
        filterId={maps.filterId}
        width={maps.width}
        height={maps.height}
        zoomMapUrl={maps.zoomMapUrl}
        rimMapUrl={maps.rimMapUrl}
        specMapUrl={maps.specMapUrl}
        zoomScale={maps.zoomScale}
        rimScale={edgeRefractionMode === 'absorb' ? -maps.rimScale : maps.rimScale}
        saturation={saturation}
        padXPercent={maps.padPercent}
        padYPercent={maps.padPercent}
      />

      <header
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          position:      'fixed',
          top:           20 + pos.y,
          left:          `calc(50% + ${pos.x}px)`,
          transform:     `translateX(-50%) scale(${isDragging ? 1.02 : 1})`,
          zIndex:        9998,
          width:         'calc(100% - 48px)',
          maxWidth:      actualWidth,
          height:        actualHeight,
          borderRadius:  borderRadiusStyle,
          cursor:        isDragging ? 'grabbing' : 'grab',
          touchAction:   'none',
          userSelect:    'none',
          pointerEvents: 'auto',
          display:       'flex',
          alignItems:    'center',
          justifyContent:'space-between',
          padding:       '0 20px',
          transition:    isDragging
            ? 'transform 0.05s ease-out'
            : 'transform 0.25s cubic-bezier(0.34,1.56,0.64,1)',
        }}
      >
        {/* Capa de vidrio */}
        <div
          style={{
            position:   'absolute', inset: 0,
            borderRadius: borderRadiusStyle, overflow: 'hidden',
            ...(supportsSvgBackdrop ? {
              backdropFilter:       `url(#${maps.filterId})`,
              WebkitBackdropFilter: `url(#${maps.filterId})`,
              background:           'transparent',
              border:               'none',
            } : getGlassFallbackStyle()),
            pointerEvents: 'none',
          }}
        />

        {/* Logo */}
        <span style={{
          position: 'relative', fontSize: '0.85rem', fontWeight: 800,
          letterSpacing: '0.18em', textTransform: 'uppercase',
          color: 'rgba(255,255,255,0.92)', userSelect: 'none',
        }}>
          LiquidGL
        </span>

        {/* Nav tabs */}
        <LiquidGlassNavTabs
          items={navItems}
          value={activeTab}
          onChange={setActiveTab}
          edgeRefractionMode={edgeRefractionMode}
          specularOpacity={specularOpacity}
          saturation={saturation}
        />

        {/* Hamburger */}
        <button onClick={onMenuClick} aria-label="Abrir menu" style={{
          position: 'relative', background: 'transparent', border: 'none',
          borderRadius: 9999, color: 'rgba(255,255,255,0.85)', cursor: 'pointer',
          width: 36, height: 36, display: 'flex', alignItems: 'center',
          justifyContent: 'center', flexDirection: 'column', gap: 4, padding: 0, flexShrink: 0,
        }}>
          {[0, 1, 2].map(i => (
            <span key={i} style={{
              display: 'block', width: 16, height: 1.5,
              borderRadius: 2, background: 'rgba(255,255,255,0.85)',
            }} />
          ))}
        </button>
      </header>

      <GlassOpticsControls
        specular={specularOpacity}
        saturation={saturation}
        onSpecularChange={setSpecularOpacity}
        onSaturationChange={setSaturation}
        edgeRefractionMode={edgeRefractionMode}
        onEdgeRefractionModeChange={setEdgeRefractionMode}
        style={{
          top: 20 + pos.y + actualHeight + 10,
          left: `calc(50% + ${pos.x}px)`,
          transform: 'translateX(-50%)',
        }}
      />
    </>,
    document.body
  );
};

export default LiquidGlassNavbar;
