import React, { useRef, useEffect, useCallback, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { computeRefractionField } from '../LiquidGlass/physics';
import {
  generateDisplacementMap,
  generateZoomDisplacementMap,
  generateSpecularMap,
} from '../LiquidGlass/displacement';
import { detectSvgBackdropSupport } from '../LiquidGlass/svgFilters';
import type { SidebarItem } from './LiquidGlassLeftSidebar';

export interface LiquidGlassSidebarItemsProps {
  items: SidebarItem[];
  activeIndex: number;
  onSelect: (index: number) => void;
  expanded: boolean;
  collapsedWidth: number;
  expandedWidth: number;
}

function rubberBandClamp(val: number, min: number, max: number, overscroll = 12): number {
  if (val < min) {
    const excess = min - val;
    return min - overscroll * (1 - Math.exp(-excess / 36));
  }
  if (val > max) {
    const excess = val - max;
    return max + overscroll * (1 - Math.exp(-excess / 36));
  }
  return val;
}

export const LiquidGlassSidebarItems: React.FC<LiquidGlassSidebarItemsProps> = ({
  items,
  activeIndex,
  onSelect,
  expanded,
  collapsedWidth,
  expandedWidth,
}) => {
  const listRef = useRef<HTMLDivElement>(null);
  const baseListRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const lensRef = useRef<HTMLDivElement>(null);
  const restFillRef = useRef<HTMLDivElement>(null);
  const glassShellRef = useRef<HTMLDivElement>(null);
  const glassRimOverlayRef = useRef<HTMLDivElement>(null);
  const glintRef = useRef<HTMLDivElement>(null);
  const activeLayerRef = useRef<HTMLDivElement>(null);
  const gumLayerRef = useRef<HTMLDivElement>(null);
  const gumMainRef = useRef<HTMLDivElement>(null);
  const gumAnchorRef = useRef<HTMLDivElement>(null);

  const bubbleFilterRef = useRef<SVGFilterElement>(null);
  const bZoomImgRef = useRef<SVGFEImageElement>(null);
  const bZoomDispRef = useRef<SVGFEDisplacementMapElement>(null);
  const bRimImgRef = useRef<SVGFEImageElement>(null);
  const bRimDispRef = useRef<SVGFEDisplacementMapElement>(null);
  const bSpecImgRef = useRef<SVGFEImageElement>(null);

  const rawId = useId();
  const cleanId = rawId.replace(/[^a-zA-Z0-9]/g, '');
  const filterId = `lg-lsb-bubble-${cleanId}`;
  const gooFilterId = `lg-lsb-goo-${cleanId}`;

  const [supportsSvg, setSupportsSvg] = useState(false);
  useEffect(() => {
    setSupportsSvg(detectSvgBackdropSupport());
  }, []);

  const targetCollapsedW = collapsedWidth - 14; // 46px circular pill around icon
  const targetExpandedW = expandedWidth - 16;   // 184px pill around icon + label
  const mapBaseW = expanded ? targetExpandedW + 8 : targetCollapsedW + 8;
  const mapBaseH = 48;

  const bubbleMaps = useMemo(() => {
    if (typeof document === 'undefined') {
      return { zoomMapUrl: '', rimMapUrl: '', specMapUrl: '', zoomScale: 1, rimScale: 1, padPx: 32 };
    }
    const bScale = 2;
    const bW = Math.max(80, Math.round(mapBaseW * bScale));
    const bH = Math.max(64, Math.round(mapBaseH * bScale));
    const bBR = Math.min(bW, bH) / 2;

    const bZoom = generateZoomDisplacementMap({
      width: bW,
      height: bH,
      zoom: 1.28,
      borderRadius: bBR,
      sphericalCropFactor: 0.85,
      sphericalRefraction: 0.2,
    });

    const bField = computeRefractionField({
      surfaceType: 'convex-squircle',
      refractiveIndex: 1.48,
      bezelWidth: 0.34,
      thickness: 16,
      numSamples: 127,
    });

    const bRim = generateDisplacementMap({
      width: bW,
      height: bH,
      borderRadius: bBR,
      refractionField: bField,
      bezelPixelWidth: (12 / mapBaseH) * bH,
      distortion: 0.85,
      surfaceType: 'convex-squircle',
      ior: 1.48,
      thickness: 16,
    });

    const bSpec = generateSpecularMap({
      width: bW,
      height: bH,
      borderRadius: bBR,
      opacity: 0.24,
      lightAngle: 315,
      saturation: 0,
      enableFresnel: true,
    });

    const zScale = Math.max(1, (2 * bZoom.maximumDisplacement) / bScale);
    const rScale = Math.max(1, (2 * bRim.maximumDisplacement) / bScale);
    const padPx = Math.min(72, Math.max(28, Math.ceil((zScale + rScale) * 0.55) + 10));

    return {
      zoomMapUrl: bZoom.dataUrl,
      rimMapUrl: bRim.dataUrl,
      specMapUrl: bSpec,
      zoomScale: zScale,
      rimScale: rScale,
      padPx,
    };
  }, [mapBaseW, mapBaseH]);

  const mapsRef = useRef(bubbleMaps);
  mapsRef.current = bubbleMaps;

  const gestureRef = useRef({
    downY: 0,
    downTime: 0,
    didDrag: false,
    startCenterY: 0,
  });

  const physicsRef = useRef({
    y: 0,
    vy: 0,
    targetY: 0,
    anchorY: 0,
    pillW: targetCollapsedW,
    vPillW: 0,
    targetPillW: targetCollapsedW,
    lift: 0,
    vLift: 0,
    targetLift: 0,
    stretch: 0,
    vStretch: 0,
    dragging: false,
    initialized: false,
    listW: expandedWidth,
    listH: 260,
    itemsGeo: [] as { cy: number; h: number }[],
    reducedMotion: false,
  });

  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      physicsRef.current.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
  }, []);

  const measureItems = useCallback(() => {
    const list = listRef.current;
    if (!list) return null;
    const listW = list.offsetWidth;
    const listH = list.offsetHeight || 260;
    const itemsGeo = items.map((_, idx) => {
      const el = itemRefs.current[idx];
      if (!el) return { cy: (idx + 0.5) * (listH / Math.max(1, items.length)), h: 40 };
      return { cy: el.offsetTop + el.offsetHeight / 2, h: el.offsetHeight };
    });
    return { listW, listH, itemsGeo };
  }, [items]);

  const findNearestItem = useCallback((y: number) => {
    const geo = physicsRef.current.itemsGeo;
    if (!geo.length) return 0;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < geo.length; i++) {
      const d = Math.abs(geo[i].cy - y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }, []);

  const applyDOM = useCallback((centerY: number, basePillW: number, stretch: number, lift: number) => {
    const p = physicsRef.current;
    const lens = lensRef.current;
    const baseList = baseListRef.current;
    const restFill = restFillRef.current;
    const glassShell = glassShellRef.current;
    const glassRimOverlay = glassRimOverlayRef.current;
    const glint = glintRef.current;
    const activeLayer = activeLayerRef.current;
    const gumLayer = gumLayerRef.current;
    const gumMain = gumMainRef.current;
    const gumAnchor = gumAnchorRef.current;

    if (!p.itemsGeo.length || !lens) return;

    const W = p.listW;
    const H = p.listH;
    const rowH = p.itemsGeo[0]?.h || 40;
    const clampedLift = Math.max(0, Math.min(1.22, lift));
    const visualLift = Math.max(0, Math.min(1, lift));

    const restW = basePillW;
    const restH = rowH;
    const liftedW = basePillW + 8;
    const liftedH = rowH + 10;

    // Vertical sticky "chicle" stretch along Y when sliding between sidebar items
    const pullDist = Math.abs(centerY - p.anchorY);
    const pullFactor = p.dragging
      ? Math.min(1, pullDist / 48) * (1 - Math.min(1, Math.max(0, pullDist - 36) / 32))
      : 0;
    const stretchAmount = Math.max(0, stretch + pullFactor * 0.45);
    const stretchFactor = Math.max(visualLift, Math.min(1, stretchAmount * 1.1));
    const stretchAmpY = p.reducedMotion ? 0.22 : 0.68;
    const squashAmpX = p.reducedMotion ? 0.06 : 0.16;

    const velStretchY = 1 + stretchAmount * stretchAmpY * stretchFactor;
    const velSquashX = 1 - stretchAmount * squashAmpX * stretchFactor;

    const w = Math.max(36, (restW + (liftedW - restW) * clampedLift) * velSquashX);
    const h = (restH + (liftedH - restH) * clampedLift) * velStretchY;

    // Keep left edge aligned at ~7.5px in both collapsed (60px) and expanded (200px) states
    const colCenterX = 7.5 + basePillW / 2;
    const bx = colCenterX - w / 2;
    const trailBiasY = p.reducedMotion ? 0 : -Math.sign(p.vy) * Math.min(10, Math.abs(p.vy) * 0.015) * stretchFactor;
    const by = centerY - h / 2 + trailBiasY;

    lens.style.opacity = '1';
    lens.style.width = `${w.toFixed(2)}px`;
    lens.style.height = `${h.toFixed(2)}px`;
    lens.style.transform = `translate3d(${bx.toFixed(2)}px, ${by.toFixed(2)}px, 0)`;

    if (gumLayer && gumMain && gumAnchor) {
      const nearestIdx = findNearestItem(centerY);
      const nearest = p.itemsGeo[nearestIdx];
      if (p.dragging && nearest && Math.abs(centerY - nearest.cy) < 14) {
        p.anchorY = nearest.cy;
      }

      const distFromAnchor = Math.abs(centerY - p.anchorY);
      const neckStrength = p.dragging
        ? Math.max(0, 1 - distFromAnchor / 56)
        : Math.max(0, visualLift * (1 - distFromAnchor / 44));

      gumLayer.style.opacity = `${Math.min(0.85, visualLift * 0.85).toFixed(3)}`;
      gumMain.style.width = `${(w * 0.92).toFixed(2)}px`;
      gumMain.style.height = `${(h * 0.94).toFixed(2)}px`;
      gumMain.style.transform = `translate3d(${(bx + w * 0.04).toFixed(2)}px, ${(by + h * 0.03).toFixed(2)}px, 0)`;

      const anchorSize = Math.max(0, Math.min(rowH * 0.82, rowH * 0.86 * neckStrength));
      if (anchorSize > 2) {
        const anchorW = Math.min(w * 0.88, anchorSize * 1.15);
        gumAnchor.style.opacity = `${neckStrength.toFixed(3)}`;
        gumAnchor.style.width = `${anchorW.toFixed(2)}px`;
        gumAnchor.style.height = `${anchorSize.toFixed(2)}px`;
        gumAnchor.style.transform = `translate3d(${(colCenterX - anchorW / 2).toFixed(2)}px, ${(p.anchorY - anchorSize / 2).toFixed(2)}px, 0)`;
      } else {
        gumAnchor.style.opacity = '0';
      }
    }

    if (restFill) {
      restFill.style.opacity = `${Math.max(0, 1 - visualLift * 1.75).toFixed(3)}`;
    }
    if (glassShell) {
      glassShell.style.opacity = '1';
      const shadowY = (2 + 12 * visualLift).toFixed(1);
      const shadowBlur = (8 + 22 * visualLift).toFixed(1);
      const shadowAlpha = (0.10 + 0.28 * visualLift).toFixed(3);
      glassShell.style.boxShadow = [
        `0 ${shadowY}px ${shadowBlur}px -4px rgba(0, 0, 0, ${shadowAlpha})`,
        `0 0 0 0.75px rgba(255, 255, 255, ${(0.25 + 0.40 * visualLift).toFixed(3)})`,
        `inset 0 1.5px 2px rgba(255, 255, 255, ${(0.45 + 0.50 * visualLift).toFixed(3)})`,
        `inset 0 -1.5px 2px rgba(255, 255, 255, ${(0.22 + 0.48 * visualLift).toFixed(3)})`,
        `inset 0 0 10px rgba(255, 255, 255, ${(0.04 + 0.14 * visualLift).toFixed(3)})`,
      ].join(', ');
    }
    if (glassRimOverlay) {
      glassRimOverlay.style.opacity = `${Math.min(1, 0.22 + Math.max(visualLift, stretchAmount * 0.9) * 0.85).toFixed(3)}`;
    }
    if (glint) {
      const shiftY = Math.max(-10, Math.min(10, -p.vy * 0.015));
      glint.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0)`;
      glint.style.opacity = `${Math.min(0.95, 0.25 + Math.max(visualLift, stretchAmount) * 0.7).toFixed(3)}`;
    }

    const bm = mapsRef.current;
    if (bubbleFilterRef.current && bm.rimMapUrl) {
      const pad = bm.padPx;
      const wStr = w.toFixed(2);
      const hStr = h.toFixed(2);
      const activeFactor = Math.min(1.15, 0.25 + 0.75 * Math.max(visualLift, stretchAmount * 0.95));

      bubbleFilterRef.current.setAttribute('x', String(-pad));
      bubbleFilterRef.current.setAttribute('y', String(-pad));
      bubbleFilterRef.current.setAttribute('width', (w + pad * 2).toFixed(2));
      bubbleFilterRef.current.setAttribute('height', (h + pad * 2).toFixed(2));

      bZoomImgRef.current?.setAttribute('width', wStr);
      bZoomImgRef.current?.setAttribute('height', hStr);
      bRimImgRef.current?.setAttribute('width', wStr);
      bRimImgRef.current?.setAttribute('height', hStr);
      bSpecImgRef.current?.setAttribute('width', wStr);
      bSpecImgRef.current?.setAttribute('height', hStr);

      bZoomDispRef.current?.setAttribute('scale', (bm.zoomScale * activeFactor).toFixed(2));
      bRimDispRef.current?.setAttribute('scale', (bm.rimScale * activeFactor).toFixed(2));
    }

    if (activeLayer) {
      const mag = p.reducedMotion ? 1 : 1 + 0.07 * visualLift;
      const iconCenterX = 30;
      const tx = colCenterX - bx - iconCenterX * mag + (iconCenterX - colCenterX) * (mag - 1);
      const ty = (centerY - by) - centerY * mag;
      activeLayer.style.width = `${W.toFixed(2)}px`;
      activeLayer.style.height = `${H.toFixed(2)}px`;
      activeLayer.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${mag.toFixed(4)})`;
    }

    if (baseList) {
      const r = Math.max(0, Math.min(w, h) / 2 - 0.05);
      const x1 = bx + r;
      const x2 = Math.max(x1, bx + w - r);
      const y1 = by;
      const y2 = by + h;
      const topArc = y1;
      const botArc = y2;
      baseList.style.clipPath = `path(evenodd, "M -80 -80 H ${(W + 80).toFixed(1)} V ${(H + 80).toFixed(1)} H -80 Z M ${x1.toFixed(2)} ${topArc.toFixed(2)} H ${x2.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${x2.toFixed(2)} ${botArc.toFixed(2)} H ${x1.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${x1.toFixed(2)} ${topArc.toFixed(2)} Z")`;
    }
  }, [findNearestItem]);

  const startLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastTimeRef.current = performance.now();

    const step = (now: number) => {
      const prev = lastTimeRef.current ?? now;
      const dt = Math.min(0.032, Math.max(0.001, (now - prev) / 1000));
      lastTimeRef.current = now;

      const p = physicsRef.current;

      const posStiffness = p.dragging ? 250 : 210;
      const posDamping = p.dragging ? 17 : 15.5;
      const ay = (p.targetY - p.y) * posStiffness - p.vy * posDamping;
      p.vy += ay * dt;
      p.y += p.vy * dt;

      const wAx = (p.targetPillW - p.pillW) * 260 - p.vPillW * 22;
      p.vPillW += wAx * dt;
      p.pillW += p.vPillW * dt;

      const liftStiffness = p.targetLift > p.lift ? 420 : 280;
      const liftDamping = p.targetLift > p.lift ? 23 : 22;
      const aLift = (p.targetLift - p.lift) * liftStiffness - p.vLift * liftDamping;
      p.vLift += aLift * dt;
      p.lift += p.vLift * dt;
      if (p.lift < 0) p.lift = 0;

      const targetStretch = Math.tanh(Math.abs(p.vy) / 280);
      const stretchStiffness = targetStretch > p.stretch ? 320 : 185;
      const stretchDamping = targetStretch > p.stretch ? 15 : 11.5;
      const aStretch = (targetStretch - p.stretch) * stretchStiffness - p.vStretch * stretchDamping;
      p.vStretch += aStretch * dt;
      p.stretch += p.vStretch * dt;
      if (p.stretch < 0) p.stretch = 0;

      applyDOM(p.y, p.pillW, p.stretch, p.lift);

      const settled =
        !p.dragging &&
        Math.abs(p.targetY - p.y) < 0.06 &&
        Math.abs(p.vy) < 0.35 &&
        Math.abs(p.targetPillW - p.pillW) < 0.1 &&
        Math.abs(p.vPillW) < 0.35 &&
        Math.abs(p.targetLift - p.lift) < 0.002 &&
        Math.abs(p.vLift) < 0.015 &&
        p.stretch < 0.004 &&
        Math.abs(p.vStretch) < 0.015;

      if (settled) {
        p.y = p.targetY;
        p.vy = 0;
        p.pillW = p.targetPillW;
        p.vPillW = 0;
        p.lift = p.targetLift;
        p.vLift = 0;
        p.stretch = 0;
        p.vStretch = 0;
        applyDOM(p.y, p.pillW, 0, p.lift);
        rafRef.current = null;
        return;
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  }, [applyDOM]);

  // Sync item positions & hover-expand width
  useEffect(() => {
    const sync = () => {
      const geo = measureItems();
      if (!geo || !geo.itemsGeo.length) return;
      const p = physicsRef.current;
      p.listW = geo.listW;
      p.listH = geo.listH;
      p.itemsGeo = geo.itemsGeo;

      const active = geo.itemsGeo[activeIndex] ?? geo.itemsGeo[0];
      p.targetPillW = expanded ? targetExpandedW : targetCollapsedW;

      if (!p.initialized) {
        p.y = active.cy;
        p.targetY = active.cy;
        p.anchorY = active.cy;
        p.pillW = p.targetPillW;
        p.initialized = true;
        applyDOM(active.cy, p.pillW, 0, p.lift);
      } else {
        if (!p.dragging) p.targetY = active.cy;
        startLoop();
      }
    };

    sync();
    const ro = new ResizeObserver(sync);
    if (listRef.current) ro.observe(listRef.current);
    return () => ro.disconnect();
  }, [activeIndex, expanded, targetCollapsedW, targetExpandedW, applyDOM, measureItems, startLoop]);

  useEffect(() => {
    const p = physicsRef.current;
    if (p.initialized && bubbleMaps.rimMapUrl) {
      applyDOM(p.y, p.pillW, p.stretch, p.lift);
    }
  }, [applyDOM, bubbleMaps]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    };
  }, []);

  const commitIndex = (index: number, withFlight = false) => {
    const clamped = Math.max(0, Math.min(items.length - 1, index));
    const itemGeo = physicsRef.current.itemsGeo[clamped];
    if (itemGeo) {
      physicsRef.current.targetY = itemGeo.cy;
    }

    if (withFlight) {
      physicsRef.current.targetLift = 1;
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = window.setTimeout(() => {
        if (!physicsRef.current.dragging) {
          physicsRef.current.targetLift = 0;
          startLoop();
        }
      }, 210);
    }

    onSelect(clamped);
    startLoop();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const list = listRef.current;
    if (!list) return;
    list.setPointerCapture(e.pointerId);

    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }

    const geo = measureItems();
    const p = physicsRef.current;
    if (geo) {
      p.listW = geo.listW;
      p.listH = geo.listH;
      p.itemsGeo = geo.itemsGeo;
    }

    const rect = list.getBoundingClientRect();
    const localY = e.clientY - rect.top;
    const touchedIdx = findNearestItem(localY);
    const touched = p.itemsGeo[touchedIdx];
    const startCenter = touched ? touched.cy : localY;

    p.dragging = true;
    p.targetLift = 1;
    p.targetY = startCenter;
    p.anchorY = startCenter;

    gestureRef.current = {
      downY: e.clientY,
      downTime: performance.now(),
      didDrag: false,
      startCenterY: startCenter,
    };

    startLoop();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physicsRef.current;
    if (!p.dragging || !p.itemsGeo.length) return;
    e.stopPropagation();

    const deltaY = e.clientY - gestureRef.current.downY;
    if (!gestureRef.current.didDrag) {
      if (Math.abs(deltaY) <= 3) return;
      gestureRef.current.didDrag = true;
    }

    const minY = p.itemsGeo[0].cy;
    const maxY = p.itemsGeo[p.itemsGeo.length - 1].cy;
    p.targetY = rubberBandClamp(gestureRef.current.startCenterY + deltaY, minY, maxY, 12);
    startLoop();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physicsRef.current;
    if (!p.dragging) return;
    e.stopPropagation();
    p.dragging = false;

    const elapsed = performance.now() - gestureRef.current.downTime;
    const isQuickTap = !gestureRef.current.didDrag && elapsed < 240;
    const projectedY = gestureRef.current.didDrag ? p.targetY + p.vy * 0.03 : p.targetY;
    const targetIdx = findNearestItem(projectedY);

    if (isQuickTap) {
      commitIndex(targetIdx, true);
    } else {
      p.targetLift = 0;
      commitIndex(targetIdx, false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      commitIndex((activeIndex + 1) % items.length, true);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      commitIndex((activeIndex - 1 + items.length) % items.length, true);
    } else if (e.key === 'Home') {
      e.preventDefault();
      commitIndex(0, true);
    } else if (e.key === 'End') {
      e.preventDefault();
      commitIndex(items.length - 1, true);
    }
  };

  return (
    <>
      {supportsSvg && bubbleMaps.rimMapUrl && typeof document !== 'undefined' && createPortal(
        <svg
          aria-hidden="true"
          style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden', pointerEvents: 'none' }}
        >
          <defs>
            <filter
              ref={bubbleFilterRef}
              id={filterId}
              x={String(-bubbleMaps.padPx)}
              y={String(-bubbleMaps.padPx)}
              width={String(mapBaseW + bubbleMaps.padPx * 2)}
              height={String(mapBaseH + bubbleMaps.padPx * 2)}
              filterUnits="userSpaceOnUse"
              primitiveUnits="userSpaceOnUse"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                ref={bZoomImgRef}
                href={bubbleMaps.zoomMapUrl}
                x="0"
                y="0"
                width={mapBaseW}
                height={mapBaseH}
                result="zoomMap"
                preserveAspectRatio="none"
              />
              <feDisplacementMap
                ref={bZoomDispRef}
                in="SourceGraphic"
                in2="zoomMap"
                scale={bubbleMaps.zoomScale * 0.25}
                xChannelSelector="R"
                yChannelSelector="G"
                result="zoomedGraphic"
              />
              <feImage
                ref={bRimImgRef}
                href={bubbleMaps.rimMapUrl}
                x="0"
                y="0"
                width={mapBaseW}
                height={mapBaseH}
                result="rimMap"
                preserveAspectRatio="none"
              />
              <feDisplacementMap
                ref={bRimDispRef}
                in="zoomedGraphic"
                in2="rimMap"
                scale={bubbleMaps.rimScale * 0.25}
                xChannelSelector="R"
                yChannelSelector="G"
                result="distortedGraphic"
              />
              <feColorMatrix
                in="distortedGraphic"
                type="saturate"
                values="1.15"
                result="saturated"
              />
              <feImage
                ref={bSpecImgRef}
                href={bubbleMaps.specMapUrl}
                x="0"
                y="0"
                width={mapBaseW}
                height={mapBaseH}
                result="specMap"
                preserveAspectRatio="none"
              />
              <feBlend
                in="saturated"
                in2="specMap"
                mode="screen"
                result="withSpecular"
              />
              <feColorMatrix
                in="withSpecular"
                type="matrix"
                values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0"
              />
            </filter>

            <filter id={gooFilterId} x="-40%" y="-30%" width="180%" height="160%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="5.5" result="blur" />
              <feColorMatrix
                in="blur"
                mode="matrix"
                values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"
                result="goo"
              />
            </filter>
          </defs>
        </svg>,
        document.body
      )}

      <div
        ref={listRef}
        role="tablist"
        aria-label="Sidebar navigation"
        aria-orientation="vertical"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onContextMenu={(e) => e.preventDefault()}
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          width: expandedWidth,
          cursor: 'grab',
          touchAction: 'none',
          userSelect: 'none',
          outline: 'none',
        }}
      >
        {/* Gooey vertical "chicle" metaball bridge */}
        <div
          ref={gumLayerRef}
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 0,
            pointerEvents: 'none',
            filter: `url(#${gooFilterId})`,
            opacity: 0,
          }}
        >
          <div
            ref={gumAnchorRef}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              borderRadius: 9999,
              background: 'rgba(255, 255, 255, 0.34)',
              opacity: 0,
            }}
          />
          <div
            ref={gumMainRef}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              borderRadius: 9999,
              background: 'rgba(255, 255, 255, 0.34)',
            }}
          />
        </div>

        {/* Base muted items */}
        <div
          ref={baseListRef}
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            width: expandedWidth,
            pointerEvents: 'none',
          }}
        >
          {items.map((item, idx) => (
            <div
              key={idx}
              ref={(el) => { itemRefs.current[idx] = el; }}
              role="tab"
              aria-selected={idx === activeIndex}
              title={item.label}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                borderRadius: 14,
                color: 'rgba(255,255,255,0.6)',
                fontSize: '0.82rem',
                fontWeight: 700,
                letterSpacing: '0.06em',
                padding: '10px 21px',
                textAlign: 'left',
                width: '100%',
                flexShrink: 0,
                whiteSpace: 'nowrap',
              }}
            >
              <span style={{ opacity: 0.85, flexShrink: 0, display: 'flex' }}>
                {item.icon}
              </span>
              <span
                style={{
                  opacity: expanded ? 1 : 0,
                  transform: expanded ? 'translateX(0)' : 'translateX(-8px)',
                  transition: 'opacity 0.25s ease, transform 0.25s ease',
                  pointerEvents: 'none',
                }}
              >
                {item.label}
              </span>
            </div>
          ))}
        </div>

        {/* Floating Apple Liquid Glass droplet */}
        <div
          ref={lensRef}
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            zIndex: 2,
            overflow: 'hidden',
            borderRadius: 9999,
            pointerEvents: 'none',
            opacity: 0,
            willChange: 'transform',
          }}
        >
          <div
            ref={restFillRef}
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: 9999,
              background: 'rgba(255,255,255,0.14)',
              boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.32)',
            }}
          />

          <div
            ref={activeLayerRef}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
              transformOrigin: '0 0',
              willChange: 'transform',
            }}
          >
            {items.map((item, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  color: '#ffffff',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  padding: '10px 21px',
                  textAlign: 'left',
                  width: '100%',
                  flexShrink: 0,
                  whiteSpace: 'nowrap',
                }}
              >
                <span style={{ flexShrink: 0, display: 'flex' }}>
                  {item.icon}
                </span>
                <span
                  style={{
                    opacity: expanded ? 1 : 0,
                    transform: expanded ? 'translateX(0)' : 'translateX(-8px)',
                    transition: 'opacity 0.25s ease, transform 0.25s ease',
                  }}
                >
                  {item.label}
                </span>
              </div>
            ))}
          </div>

          <div
            ref={glassShellRef}
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: 9999,
              backdropFilter:
                supportsSvg && bubbleMaps.rimMapUrl
                  ? `url(#${filterId})`
                  : 'saturate(1.75) contrast(1.05) brightness(1.06)',
              WebkitBackdropFilter:
                supportsSvg && bubbleMaps.rimMapUrl
                  ? `url(#${filterId})`
                  : 'saturate(1.75) contrast(1.05) brightness(1.06)',
              background: [
                'radial-gradient(ellipse 85% 65% at 50% 12%, rgba(255,255,255,0.22), transparent 55%)',
                'radial-gradient(ellipse at 50% 50%, rgba(255,255,255,0) 50%, rgba(255,255,255,0.08) 86%, rgba(255,255,255,0.22) 100%)',
              ].join(', '),
            }}
          >
            <div
              ref={glintRef}
              style={{
                position: 'absolute',
                left: '12%',
                right: '12%',
                top: 2,
                height: '40%',
                borderRadius: 9999,
                background: 'linear-gradient(180deg, rgba(255,255,255,0.52) 0%, rgba(255,255,255,0.10) 60%, transparent 100%)',
                opacity: 0.25,
                pointerEvents: 'none',
                willChange: 'transform',
              }}
            />

            <div ref={glassRimOverlayRef} style={{ position: 'absolute', inset: 0, borderRadius: 9999, opacity: 0.22 }}>
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: 9999,
                  padding: '1.5px',
                  background: 'linear-gradient(180deg, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0.25) 50%, rgba(255,255,255,0.85) 100%)',
                  WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
                  WebkitMaskComposite: 'xor',
                  maskComposite: 'exclude',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: 9999,
                  padding: '1.5px',
                  opacity: 0.45,
                  background: 'linear-gradient(90deg, rgba(56,189,248,0.55) 0%, transparent 16%, transparent 84%, rgba(251,146,60,0.45) 100%)',
                  WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
                  WebkitMaskComposite: 'xor',
                  maskComposite: 'exclude',
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default LiquidGlassSidebarItems;
