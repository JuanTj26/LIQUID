import React, { useState, useRef, useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useLiquidGlassMaps } from '../LiquidGlass/core/useLiquidGlassMaps';
import { detectSvgBackdropSupport, getGlassFallbackStyle, LiquidGlassMagnifierSvgDefs } from '../LiquidGlass/svgFilters';
import { FluidCursorTrail } from '../LiquidGlass/FluidCursorTrail';
import { GlassOpticsControls } from './GlassOpticsControls';
import { LiquidGlassTabBar } from '../ui/liquid-glass-tab-bar';
import type { EdgeRefractionMode } from '../ui/EdgeRefractionControl';

interface SidebarItem {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  onClick?: () => void;
}

interface LiquidGlassSidebarProps {
  items?: SidebarItem[];
}

const defaultItems: SidebarItem[] = [
  {
    icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>,
    label: 'Lente', active: true,
  },
  {
    icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg>,
    label: 'Inicio',
  },
  {
    icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>,
    label: 'Galeria',
  },
  {
    icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>,
    label: 'Detalles',
  },
  {
    icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.07 4.93a10 10 0 0 1 0 14.14M4.93 4.93a10 10 0 0 0 0 14.14" /></svg>,
    label: 'Optica',
  },
];

export const LiquidGlassSidebar: React.FC<LiquidGlassSidebarProps> = ({
  items = defaultItems,
}) => {
  const initialActiveIndex = Math.max(0, items.findIndex((item) => item.active));
  const [activeId, setActiveId] = useState(String(initialActiveIndex));
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [specularOpacity, setSpecularOpacity] = useState(0.24);
  const [saturation, setSaturation] = useState(1.65);
  const [pushIntensity, setPushIntensity] = useState(1);
  const [absorbIntensity, setAbsorbIntensity] = useState(0.3);
  const [edgeRefractionMode, setEdgeRefractionMode] = useState<EdgeRefractionMode>('absorb');
  const dragRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);
  const tabItems = items.map((item, index) => ({
    id: String(index),
    label: item.label,
    icon: item.icon,
  }));

  useEffect(() => {
    const activeIndex = items.findIndex((item) => item.active);
    if (activeIndex >= 0) setActiveId(String(activeIndex));
  }, [items]);

  const handleTabChange = useCallback((id: string) => {
    const index = Number(id);
    const item = items[index];
    if (!item) return;
    setActiveId(id);
    item.onClick?.();
  }, [items]);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, [role="tablist"]')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragRef.current = { startX: e.clientX, startY: e.clientY, originX: pos.x, originY: pos.y };
  }, [pos]);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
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

  const actualWidth  = 220;
  const actualHeight = 480;
  const borderRadiusStyle = '28px';
  const maps = useLiquidGlassMaps({
    width: actualWidth,
    height: actualHeight,
    borderRadius: 28,
    zoom: 1.12,
    inwardDistortion: 0.1,
    bezelThickness: 14,
    ior: 1.46,
    distortion: 0.35,
    specularOpacity,
    rimVerticalScale: edgeRefractionMode === 'absorb' ? absorbIntensity : pushIntensity,
  });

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

      {/* Panel — siempre visible, draggable */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          position:    'fixed',
          top:         '50%',
          right:       24 - pos.x,
          transform:   `translateY(calc(-50% + ${pos.y}px)) scale(${isDragging ? 1.03 : 1})`,
          zIndex:      99999,
          width:       actualWidth,
          height:      actualHeight,
          borderRadius: borderRadiusStyle,
          cursor:      isDragging ? 'grabbing' : 'grab',
          touchAction: 'none',
          userSelect:  'none',
          overflow:    'hidden',
          transition:  isDragging
            ? 'transform 0.05s ease-out'
            : 'transform 0.25s cubic-bezier(0.34,1.56,0.64,1)',
        }}
      >
        {/* Estela de luz fluida azul (debajo del vidrio para que lo refracte) */}
        <FluidCursorTrail color="#0066ff" blurPx={20} maxRadius={48} fadeDuration={1000} />

        {/* Capa de vidrio */}
        <div style={{
          position:             'absolute', inset: 0,
          borderRadius:         borderRadiusStyle, overflow: 'hidden',
          ...(supportsSvgBackdrop ? {
            backdropFilter: `url(#${maps.filterId})`,
            WebkitBackdropFilter: `url(#${maps.filterId})`,
            background: 'transparent',
            border: 'none',
          } : getGlassFallbackStyle()),
          boxShadow: isDragging
            ? '0 24px 60px rgba(0,0,0,0.5), inset 0 0 0 0.5px rgba(255,255,255,0.35)'
            : '0 8px 28px rgba(0,0,0,0.28), inset 0 0 0 0.5px rgba(255,255,255,0.25)',
          pointerEvents:        'none',
          transition:           'box-shadow 0.2s ease',
        }} />

        {/* Contenido */}
        <div style={{
          position: 'relative', height: '100%',
          display: 'flex', flexDirection: 'column', gap: 6, padding: '28px 20px',
        }}>
          {/* Header */}
          <div style={{ marginBottom: 20 }}>
            <span style={{
              fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.22em',
              textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)',
            }}>Menu</span>
          </div>

          <LiquidGlassTabBar
            items={tabItems}
            value={activeId}
            onChange={handleTabChange}
            orientation="vertical"
            saturation={saturation}
            pushIntensity={pushIntensity}
            absorbIntensity={absorbIntensity}
            edgeRefractionMode={edgeRefractionMode}
            onEdgeRefractionModeChange={setEdgeRefractionMode}
            showEdgeRefractionControl={false}
            className="mx-auto"
          />

          {/* Footer */}
          <div style={{
            marginTop: 'auto', paddingTop: 20,
            borderTop: '1px solid rgba(255,255,255,0.08)',
            fontSize: '0.62rem', letterSpacing: '0.18em',
            textTransform: 'uppercase', color: 'rgba(255,255,255,0.15)',
            textAlign: 'center',
          }}>
            Liquid Glass · v1
          </div>
        </div>
      </div>

      <GlassOpticsControls
        specular={specularOpacity}
        saturation={saturation}
        pushIntensity={pushIntensity}
        absorbIntensity={absorbIntensity}
        onSpecularChange={setSpecularOpacity}
        onSaturationChange={setSaturation}
        onPushIntensityChange={setPushIntensity}
        onAbsorbIntensityChange={setAbsorbIntensity}
        edgeRefractionMode={edgeRefractionMode}
        onEdgeRefractionModeChange={setEdgeRefractionMode}
        style={{
          top: '50%',
          right: 24 - pos.x + actualWidth + 12,
          transform: `translateY(calc(-50% + ${pos.y}px))`,
        }}
      />
    </>,
    document.body
  );
};

export default LiquidGlassSidebar;
