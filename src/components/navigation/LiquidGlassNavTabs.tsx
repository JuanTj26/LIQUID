import React, { useRef, useEffect, useCallback, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { computeRefractionField } from '../LiquidGlass/physics';
import {
  generateDisplacementMap,
  generateZoomDisplacementMap,
  generateSpecularMap,
} from '../LiquidGlass/displacement';
import { detectSvgBackdropSupport } from '../LiquidGlass/svgFilters';
import type { EdgeRefractionMode } from '../ui/EdgeRefractionControl';

export interface LiquidGlassNavTabsProps {
  items: string[];
  value: string;
  onChange: (item: string) => void;
  edgeRefractionMode: EdgeRefractionMode;
  specularOpacity: number;
  saturation: number;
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

export const LiquidGlassNavTabs: React.FC<LiquidGlassNavTabsProps> = ({
  items,
  value,
  onChange,
  edgeRefractionMode,
  specularOpacity,
  saturation,
}) => {
  const activeIndex = Math.max(0, items.indexOf(value));

  const navRef = useRef<HTMLElement>(null);
  const baseNavRef = useRef<HTMLDivElement>(null);
  const tabItemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const lensRef = useRef<HTMLDivElement>(null);
  const restFillRef = useRef<HTMLDivElement>(null);
  const glassShellRef = useRef<HTMLDivElement>(null);
  const glassRimOverlayRef = useRef<HTMLDivElement>(null);
  const glintRef = useRef<HTMLDivElement>(null);
  const activeLayerRef = useRef<HTMLDivElement>(null);

  const bubbleFilterRef = useRef<SVGFilterElement>(null);
  const bZoomImgRef = useRef<SVGFEImageElement>(null);
  const bZoomDispRef = useRef<SVGFEDisplacementMapElement>(null);
  const bRimImgRef = useRef<SVGFEImageElement>(null);
  const bRimDispRef = useRef<SVGFEDisplacementMapElement>(null);
  const bSpecImgRef = useRef<SVGFEImageElement>(null);

  const rawId = useId();
  const filterId = `lg-nav-bubble-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;
  const edgeRefractionModeRef = useRef(edgeRefractionMode);
  edgeRefractionModeRef.current = edgeRefractionMode;
  const [bubbleBaseSize, setBubbleBaseSize] = useState({ width: 96, height: 44 });
  const [supportsSvg, setSupportsSvg] = useState(false);

  useEffect(() => {
    setSupportsSvg(detectSvgBackdropSupport());
  }, []);

  const bubbleMaps = useMemo(() => {
    if (typeof document === 'undefined') {
      return { zoomMapUrl: '', rimMapUrl: '', specMapUrl: '', zoomScale: 1, rimScale: 1, padPx: 32 };
    }
    const bScale = 2;
    const bW = Math.max(80, Math.round(bubbleBaseSize.width * bScale));
    const bH = Math.max(48, Math.round(bubbleBaseSize.height * bScale));
    const bBR = Math.min(bW, bH) / 2;

    const bZoom = generateZoomDisplacementMap({
      width: bW,
      height: bH,
      zoom: 1.24,
      borderRadius: bBR,
      sphericalCropFactor: 0.88,
      sphericalRefraction: 0.16,
    });

    const bField = computeRefractionField({
      surfaceType: 'convex-squircle',
      refractiveIndex: 1.46,
      bezelWidth: 0.28,
      thickness: 14,
      numSamples: 127,
    });

    const bRim = generateDisplacementMap({
      width: bW,
      height: bH,
      borderRadius: bBR,
      refractionField: bField,
      bezelPixelWidth: (11 / Math.max(1, bubbleBaseSize.height)) * bH,
      distortion: 0.65,
      surfaceType: 'convex-squircle',
      ior: 1.46,
      thickness: 14,
      verticalScale: edgeRefractionMode === 'absorb' ? 0.3 : 1,
    });

    const bSpec = generateSpecularMap({
      width: bW,
      height: bH,
      borderRadius: bBR,
      opacity: specularOpacity,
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
  }, [bubbleBaseSize.width, bubbleBaseSize.height, edgeRefractionMode, specularOpacity]);

  const mapsRef = useRef(bubbleMaps);
  mapsRef.current = bubbleMaps;

  const gestureRef = useRef({
    downX: 0,
    downTime: 0,
    didDrag: false,
    startCenterX: 0,
  });

  const physicsRef = useRef({
    x: 0,
    vx: 0,
    targetX: 0,
    pillW: 76,
    vPillW: 0,
    targetPillW: 76,
    lift: 0,
    vLift: 0,
    targetLift: 0,
    stretch: 0,
    vStretch: 0,
    dragging: false,
    initialized: false,
    navW: 0,
    navH: 30,
    tabs: [] as { cx: number; w: number }[],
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

  const measureTabs = useCallback(() => {
    const nav = navRef.current;
    if (!nav) return null;
    const navW = nav.offsetWidth;
    const navH = nav.offsetHeight || 30;
    const tabs = items.map((_, idx) => {
      const el = tabItemRefs.current[idx];
      if (!el) return { cx: (idx + 0.5) * (navW / Math.max(1, items.length)), w: navW / Math.max(1, items.length) };
      return { cx: el.offsetLeft + el.offsetWidth / 2, w: el.offsetWidth };
    });
    return { navW, navH, tabs };
  }, [items]);

  const findNearestTab = useCallback((x: number) => {
    const tabs = physicsRef.current.tabs;
    if (!tabs.length) return 0;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < tabs.length; i++) {
      const d = Math.abs(tabs[i].cx - x);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }, []);

  const interpolateTabWidth = useCallback((x: number) => {
    const tabs = physicsRef.current.tabs;
    if (!tabs.length) return 76;
    if (x <= tabs[0].cx) return tabs[0].w;
    if (x >= tabs[tabs.length - 1].cx) return tabs[tabs.length - 1].w;
    for (let i = 0; i < tabs.length - 1; i++) {
      if (x >= tabs[i].cx && x <= tabs[i + 1].cx) {
        const span = Math.max(1, tabs[i + 1].cx - tabs[i].cx);
        const t = (x - tabs[i].cx) / span;
        return tabs[i].w * (1 - t) + tabs[i + 1].w * t;
      }
    }
    return tabs[0].w;
  }, []);

  const applyDOM = useCallback((centerX: number, basePillW: number, stretch: number, lift: number) => {
    const p = physicsRef.current;
    const lens = lensRef.current;
    const baseNav = baseNavRef.current;
    const restFill = restFillRef.current;
    const glassShell = glassShellRef.current;
    const glassRimOverlay = glassRimOverlayRef.current;
    const glint = glintRef.current;
    const activeLayer = activeLayerRef.current;

    if (!p.navW || !lens) return;

    const W = p.navW;
    const H = p.navH;
    const clampedLift = Math.max(0, Math.min(1.18, lift));
    const visualLift = Math.max(0, Math.min(1, lift));

    const restW = basePillW;
    const restH = H;
    const liftedW = basePillW + 18;
    const liftedH = H + 12;

    const stretchAmount = Math.max(0, stretch);
    const stretchFactor = Math.max(visualLift, Math.min(1, stretchAmount * 1.1));
    const stretchAmp = p.reducedMotion ? 0.22 : 0.48;
    const squashAmp = p.reducedMotion ? 0.08 : 0.22;
    const velStretchX = 1 + stretchAmount * stretchAmp * stretchFactor;
    const velSquashY = 1 - stretchAmount * squashAmp * stretchFactor;

    const w = (restW + (liftedW - restW) * clampedLift) * velStretchX;
    const h = Math.max(restH * 0.85, (restH + (liftedH - restH) * clampedLift) * velSquashY);

    const bx = centerX - w / 2;
    const by = H / 2 - h / 2;

    lens.style.opacity = '1';
    lens.style.width = `${w.toFixed(2)}px`;
    lens.style.height = `${h.toFixed(2)}px`;
    lens.style.transform = `translate3d(${bx.toFixed(2)}px, ${by.toFixed(2)}px, 0)`;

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
      const shiftX = Math.max(-18, Math.min(18, -p.vx * 0.02));
      glint.style.transform = `translate3d(${shiftX.toFixed(1)}px, 0, 0)`;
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
      const rimDirection = edgeRefractionModeRef.current === 'absorb' ? -1 : 1;
      bRimDispRef.current?.setAttribute(
        'scale',
        (bm.rimScale * activeFactor * rimDirection).toFixed(2)
      );
    }

    if (activeLayer) {
      const mag = p.reducedMotion ? 1 : 1 + 0.08 * visualLift;
      const tx = w / 2 - centerX * mag;
      const ty = h / 2 - (H / 2) * mag;
      activeLayer.style.width = `${W.toFixed(2)}px`;
      activeLayer.style.height = `${H.toFixed(2)}px`;
      activeLayer.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${mag.toFixed(4)})`;
    }

    if (baseNav) {
      const r = Math.max(0, Math.min(w, h) / 2 - 0.05);
      const x1 = bx + r;
      const x2 = Math.max(x1, bx + w - r);
      const y1 = by;
      const y2 = by + h;
      baseNav.style.clipPath = `path(evenodd, "M -120 -120 H ${(W + 120).toFixed(1)} V ${(H + 120).toFixed(1)} H -120 Z M ${x1.toFixed(2)} ${y1.toFixed(2)} H ${x2.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} H ${x1.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z")`;
    }
  }, []);

  const startLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastTimeRef.current = performance.now();

    const step = (now: number) => {
      const prev = lastTimeRef.current ?? now;
      const dt = Math.min(0.032, Math.max(0.001, (now - prev) / 1000));
      lastTimeRef.current = now;

      const p = physicsRef.current;

      const posStiffness = p.dragging ? 320 : 250;
      const posDamping = p.dragging ? 21 : 19.5;
      const ax = (p.targetX - p.x) * posStiffness - p.vx * posDamping;
      p.vx += ax * dt;
      p.x += p.vx * dt;

      const wAx = (p.targetPillW - p.pillW) * 320 - p.vPillW * 24;
      p.vPillW += wAx * dt;
      p.pillW += p.vPillW * dt;

      const liftStiffness = p.targetLift > p.lift ? 420 : 280;
      const liftDamping = p.targetLift > p.lift ? 23 : 22;
      const aLift = (p.targetLift - p.lift) * liftStiffness - p.vLift * liftDamping;
      p.vLift += aLift * dt;
      p.lift += p.vLift * dt;
      if (p.lift < 0) p.lift = 0;

      const targetStretch = Math.tanh(Math.abs(p.vx) / 360);
      const stretchStiffness = targetStretch > p.stretch ? 320 : 210;
      const stretchDamping = targetStretch > p.stretch ? 17 : 13;
      const aStretch = (targetStretch - p.stretch) * stretchStiffness - p.vStretch * stretchDamping;
      p.vStretch += aStretch * dt;
      p.stretch += p.vStretch * dt;
      if (p.stretch < 0) p.stretch = 0;

      applyDOM(p.x, p.pillW, p.stretch, p.lift);

      const settled =
        !p.dragging &&
        Math.abs(p.targetX - p.x) < 0.06 &&
        Math.abs(p.vx) < 0.35 &&
        Math.abs(p.targetPillW - p.pillW) < 0.1 &&
        Math.abs(p.targetLift - p.lift) < 0.002 &&
        Math.abs(p.vLift) < 0.015 &&
        p.stretch < 0.004 &&
        Math.abs(p.vStretch) < 0.015;

      if (settled) {
        p.x = p.targetX;
        p.vx = 0;
        p.pillW = p.targetPillW;
        p.vPillW = 0;
        p.lift = p.targetLift;
        p.vLift = 0;
        p.stretch = 0;
        p.vStretch = 0;
        applyDOM(p.x, p.pillW, 0, p.lift);
        rafRef.current = null;
        return;
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  }, [applyDOM]);

  useEffect(() => {
    const sync = () => {
      const geo = measureTabs();
      if (!geo || !geo.tabs.length) return;
      const p = physicsRef.current;
      p.navW = geo.navW;
      p.navH = geo.navH;
      p.tabs = geo.tabs;

      const active = geo.tabs[activeIndex] ?? geo.tabs[0];
      setBubbleBaseSize((prev) => {
        const nextW = Math.round(active.w + 18);
        const nextH = Math.round(geo.navH + 12);
        return Math.abs(prev.width - nextW) <= 2 && Math.abs(prev.height - nextH) <= 2
          ? prev
          : { width: nextW, height: nextH };
      });

      if (!p.initialized) {
        p.x = active.cx;
        p.targetX = active.cx;
        p.pillW = active.w;
        p.targetPillW = active.w;
        p.initialized = true;
        applyDOM(active.cx, active.w, 0, p.lift);
      } else if (!p.dragging) {
        p.targetX = active.cx;
        p.targetPillW = active.w;
        startLoop();
      }
    };

    sync();
    const ro = new ResizeObserver(sync);
    if (navRef.current) ro.observe(navRef.current);
    return () => ro.disconnect();
  }, [activeIndex, applyDOM, measureTabs, startLoop]);

  useEffect(() => {
    const p = physicsRef.current;
    if (p.initialized && bubbleMaps.rimMapUrl) {
      applyDOM(p.x, p.pillW, p.stretch, p.lift);
    }
  }, [applyDOM, bubbleMaps]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    };
  }, []);

  const commitTab = (index: number, withFlight = false) => {
    const clamped = Math.max(0, Math.min(items.length - 1, index));
    const tab = physicsRef.current.tabs[clamped];
    if (tab) {
      physicsRef.current.targetX = tab.cx;
      physicsRef.current.targetPillW = tab.w;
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

    onChange(items[clamped]);
    startLoop();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    e.stopPropagation();
    const nav = navRef.current;
    if (!nav) return;
    nav.setPointerCapture(e.pointerId);

    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }

    const geo = measureTabs();
    const p = physicsRef.current;
    if (geo) {
      p.navW = geo.navW;
      p.navH = geo.navH;
      p.tabs = geo.tabs;
    }

    const rect = nav.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const touchedIdx = findNearestTab(localX);
    const touchedTab = p.tabs[touchedIdx];
    const startCenter = touchedTab ? touchedTab.cx : localX;

    p.dragging = true;
    p.targetLift = 1;
    p.targetX = startCenter;
    if (touchedTab) p.targetPillW = touchedTab.w;

    gestureRef.current = {
      downX: e.clientX,
      downTime: performance.now(),
      didDrag: false,
      startCenterX: startCenter,
    };

    startLoop();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const p = physicsRef.current;
    if (!p.dragging || !p.tabs.length) return;
    e.stopPropagation();

    const deltaX = e.clientX - gestureRef.current.downX;
    if (!gestureRef.current.didDrag) {
      if (Math.abs(deltaX) <= 3) return;
      gestureRef.current.didDrag = true;
    }

    const minX = p.tabs[0].cx;
    const maxX = p.tabs[p.tabs.length - 1].cx;
    const nextX = rubberBandClamp(gestureRef.current.startCenterX + deltaX, minX, maxX, 12);
    p.targetX = nextX;
    p.targetPillW = interpolateTabWidth(nextX);
    startLoop();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLElement>) => {
    const p = physicsRef.current;
    if (!p.dragging) return;
    e.stopPropagation();
    p.dragging = false;

    const elapsed = performance.now() - gestureRef.current.downTime;
    const isQuickTap = !gestureRef.current.didDrag && elapsed < 240;
    const projectedX = gestureRef.current.didDrag ? p.targetX + p.vx * 0.03 : p.targetX;
    const targetIdx = findNearestTab(projectedX);

    if (isQuickTap) {
      commitTab(targetIdx, true);
    } else {
      p.targetLift = 0;
      commitTab(targetIdx, false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      commitTab((activeIndex + 1) % items.length, true);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      commitTab((activeIndex - 1 + items.length) % items.length, true);
    } else if (e.key === 'Home') {
      e.preventDefault();
      commitTab(0, true);
    } else if (e.key === 'End') {
      e.preventDefault();
      commitTab(items.length - 1, true);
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
              width={String(bubbleBaseSize.width + bubbleMaps.padPx * 2)}
              height={String(bubbleBaseSize.height + bubbleMaps.padPx * 2)}
              filterUnits="userSpaceOnUse"
              primitiveUnits="userSpaceOnUse"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                ref={bZoomImgRef}
                href={bubbleMaps.zoomMapUrl}
                x="0"
                y="0"
                width={bubbleBaseSize.width}
                height={bubbleBaseSize.height}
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
                width={bubbleBaseSize.width}
                height={bubbleBaseSize.height}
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
                values={saturation.toFixed(2)}
                result="saturated"
              />
              <feImage
                ref={bSpecImgRef}
                href={bubbleMaps.specMapUrl}
                x="0"
                y="0"
                width={bubbleBaseSize.width}
                height={bubbleBaseSize.height}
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
          </defs>
        </svg>,
        document.body
      )}

      <nav
        ref={navRef}
        role="tablist"
        aria-label="Navbar tabs"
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
          alignItems: 'center',
          cursor: 'grab',
          touchAction: 'none',
          userSelect: 'none',
          outline: 'none',
        }}
      >
        <div
          ref={baseNavRef}
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            pointerEvents: 'none',
          }}
        >
          {items.map((item, idx) => (
            <div
              key={item}
              ref={(el) => { tabItemRefs.current[idx] = el; }}
              role="tab"
              aria-selected={idx === activeIndex}
              style={{
                borderRadius: 9999,
                color: 'rgba(255,255,255,0.55)',
                fontSize: '0.75rem',
                fontWeight: 700,
                letterSpacing: '0.08em',
                padding: '6px 14px',
                whiteSpace: 'nowrap',
              }}
            >
              {item}
            </div>
          ))}
        </div>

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
              background: 'rgba(255,255,255,0.15)',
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
              alignItems: 'center',
              gap: 4,
              transformOrigin: '0 0',
              willChange: 'transform',
            }}
          >
            {items.map((item) => (
              <div
                key={item}
                style={{
                  borderRadius: 9999,
                  color: '#fff',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  padding: '6px 14px',
                  whiteSpace: 'nowrap',
                }}
              >
                {item}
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
                left: '10%',
                right: '10%',
                top: 2,
                height: '42%',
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
      </nav>
    </>
  );
};

export default LiquidGlassNavTabs;
