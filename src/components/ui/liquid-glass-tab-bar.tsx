import React, { useState, useRef, useEffect, useCallback, useId, useMemo } from "react";
import { createPortal } from "react-dom";
import { generateZoomDisplacementMap } from "@/components/LiquidGlass/displacement";
import { detectSvgBackdropSupport } from "@/components/LiquidGlass/svgFilters";
import { EdgeRefractionControl, type EdgeRefractionMode } from "./EdgeRefractionControl";

export interface LiquidGlassTabItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

export interface LiquidGlassTabBarProps {
  items?: LiquidGlassTabItem[];
  value?: string;
  onChange?: (id: string) => void;
  orientation?: "horizontal" | "vertical";
  saturation?: number;
  surfaceOpacity?: number;
  pushIntensity?: number;
  absorbIntensity?: number;
  edgeRefractionMode?: EdgeRefractionMode;
  onEdgeRefractionModeChange?: (mode: EdgeRefractionMode) => void;
  showEdgeRefractionControl?: boolean;
  className?: string;
}

/* Ícones preenchidos autorais em SVG puro (zero dependências externas) */
const HomeIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor" aria-hidden="true">
    <path d="M11.18 3.22a1.3 1.3 0 0 1 1.64 0l7.4 6.18c.49.41.78 1.02.78 1.66v7.44A2.5 2.5 0 0 1 18.5 21h-3.75a1 1 0 0 1-1-1v-4.25a1.75 1.75 0 0 0-3.5 0V20a1 1 0 0 1-1 1H5.5A2.5 2.5 0 0 1 3 18.5v-7.44c0-.64.29-1.25.78-1.66l7.4-6.18Z" />
  </svg>
);

const ExploreIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor" aria-hidden="true">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 2.75a9.25 9.25 0 1 0 0 18.5 9.25 9.25 0 0 0 0-18.5Zm3.85 5.4L13.85 13.85 8.15 15.85 10.15 10.15 15.85 8.15ZM12 10.9a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Z"
    />
  </svg>
);

const InboxIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor" aria-hidden="true">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M6 4H18A3 3 0 0 1 21 7V17A3 3 0 0 1 18 20H6A3 3 0 0 1 3 17V7A3 3 0 0 1 6 4ZM5.2 6.7V12.6H9.4A2.6 2.6 0 0 0 14.6 12.6H18.8V6.7A0.5 0.5 0 0 0 18.3 6.2H5.7A0.5 0.5 0 0 0 5.2 6.7Z"
    />
  </svg>
);

const SavedIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor" aria-hidden="true">
    <path d="M6.75 3.5h10.5A2.25 2.25 0 0 1 19.5 5.75v14.32a.85.85 0 0 1-1.36.68L12 16.15l-6.14 4.6a.85.85 0 0 1-1.36-.68V5.75A2.25 2.25 0 0 1 6.75 3.5Z" />
  </svg>
);

const ProfileIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor" aria-hidden="true">
    <circle cx="12" cy="7.75" r="4" />
    <path d="M4.25 19.25c0-3.38 3.47-5.75 7.75-5.75s7.75 2.37 7.75 5.75c0 .83-.67 1.5-1.5 1.5H5.75c-.83 0-1.5-.67-1.5-1.5Z" />
  </svg>
);

const DEFAULT_ITEMS: LiquidGlassTabItem[] = [
  { id: "home", label: "Inicio", icon: <HomeIcon /> },
  { id: "explore", label: "Explorar", icon: <ExploreIcon /> },
  { id: "inbox", label: "Entrada", icon: <InboxIcon /> },
  { id: "saved", label: "Guardado", icon: <SavedIcon /> },
  { id: "profile", label: "Perfil", icon: <ProfileIcon /> },
];

function rubberBandClamp(
  val: number,
  min: number,
  max: number,
  overscroll = 14
): number {
  if (val < min) {
    const excess = min - val;
    return min - overscroll * (1 - Math.exp(-excess / 42));
  }
  if (val > max) {
    const excess = val - max;
    return max + overscroll * (1 - Math.exp(-excess / 42));
  }
  return val;
}

export function LiquidGlassTabBar({
  items = DEFAULT_ITEMS,
  value: controlledValue,
  onChange,
  orientation = "horizontal",
  saturation = 1.65,
  surfaceOpacity = 1,
  pushIntensity = 1,
  absorbIntensity = 0.3,
  edgeRefractionMode: controlledEdgeRefractionMode,
  onEdgeRefractionModeChange,
  showEdgeRefractionControl = true,
  className = "",
}: LiquidGlassTabBarProps) {
  const isVertical = orientation === "vertical";
  const clampedSurfaceOpacity = Math.max(0, Math.min(1, surfaceOpacity));
  const [internalId, setInternalId] = useState(items[0]?.id ?? "home");
  const activeId = controlledValue !== undefined ? controlledValue : internalId;
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === activeId)
  );
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [internalEdgeRefractionMode, setInternalEdgeRefractionMode] =
    useState<EdgeRefractionMode>("absorb");
  const edgeRefractionMode =
    controlledEdgeRefractionMode ?? internalEdgeRefractionMode;
  const handleEdgeRefractionModeChange = (mode: EdgeRefractionMode) => {
    if (controlledEdgeRefractionMode === undefined) {
      setInternalEdgeRefractionMode(mode);
    }
    onEdgeRefractionModeChange?.(mode);
  };

  const barRef = useRef<HTMLDivElement>(null);
  const barGlassRef = useRef<HTMLDivElement>(null);
  const baseLayerRef = useRef<HTMLDivElement>(null);
  const lensRef = useRef<HTMLDivElement>(null);
  const restFillRef = useRef<HTMLDivElement>(null);
  const glassShellRef = useRef<HTMLDivElement>(null);
  const glassRimOverlayRef = useRef<HTMLDivElement>(null);
  const blueLayerRef = useRef<HTMLDivElement>(null);

  const svgFilterRef = useRef<SVGFilterElement>(null);
  const rimImgRef = useRef<SVGFEImageElement>(null);
  const rimDispRRef = useRef<SVGFEDisplacementMapElement>(null);
  const rimDispGRef = useRef<SVGFEDisplacementMapElement>(null);
  const rimDispBRef = useRef<SVGFEDisplacementMapElement>(null);

  const rawId = useId();
  const filterId = `lg-tab-bubble-${rawId.replace(/[^a-zA-Z0-9]/g, "")}`;
  const [bubbleBaseSize, setBubbleBaseSize] = useState({ width: 112, height: 82 });
  const [supportsSvg, setSupportsSvg] = useState(false);

  useEffect(() => {
    setSupportsSvg(detectSvgBackdropSupport());
  }, []);

  // Precompute pure Inward Distortion edge map (0 zoom at center 0..40%, smooth curve 40%..100%)
  const glassMaps = useMemo(() => {
    if (typeof document === "undefined") {
      return {
        rimMapUrl: "",
        rimScale: 1,
        padPx: 56,
      };
    }

    const mapScale = 2;
    const mapW = Math.max(96, Math.round(bubbleBaseSize.width * mapScale));
    const mapH = Math.max(64, Math.round(bubbleBaseSize.height * mapScale));
    const mapBR = Math.min(mapW, mapH) / 2;

    const inwardResult = generateZoomDisplacementMap({
      width: mapW,
      height: mapH,
      zoom: 1.0,
      borderRadius: mapBR,
      sphericalCropFactor: 1.0,
      sphericalRefraction: 0.55,
      verticalScale: edgeRefractionMode === "absorb" ? absorbIntensity : pushIntensity,
    });

    // Convert map pixels to CSS pixels (2x compensates channel 0.5 neutral center)
    const rimScale = Math.max(1, (2 * inwardResult.maximumDisplacement) / mapScale);
    const padPx = Math.min(130, Math.max(52, Math.ceil(rimScale * 1.16 * 0.55) + 18));

    return {
      rimMapUrl: inwardResult.dataUrl,
      rimScale,
      padPx,
    };
  }, [
    bubbleBaseSize.width,
    bubbleBaseSize.height,
    edgeRefractionMode,
    pushIntensity,
    absorbIntensity,
  ]);

  const mapsRef = useRef(glassMaps);
  mapsRef.current = glassMaps;
  const edgeRefractionModeRef = useRef(edgeRefractionMode);
  edgeRefractionModeRef.current = edgeRefractionMode;

  const gestureRef = useRef({
    downAxis: 0,
    downTime: 0,
    didDrag: false,
    startCenter: 0,
  });

  const physicsRef = useRef({
    x: 0,
    vx: 0,
    targetX: 0,
    lift: 0,
    vLift: 0,
    targetLift: 0,
    stretch: 0,
    vStretch: 0,
    dragging: false,
    initialized: false,
    barWidth: 0,
    barHeight: 64,
    padding: 5,
    slotWidth: 0,
    reducedMotion: false,
  });

  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      physicsRef.current.reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
    }
  }, []);

  const getTabCenter = useCallback((index: number, slotW: number, pad: number) => {
    return pad + (index + 0.5) * slotW;
  }, []);

  const measureGeometry = useCallback(() => {
    const bar = barRef.current;
    if (!bar) return null;

    const rect = bar.getBoundingClientRect();
    const padding = 5;
    const barWidth = rect.width;
    const barHeight = rect.height || 64;
    const axisLength = isVertical ? barHeight : barWidth;
    const innerLength = Math.max(0, axisLength - padding * 2);
    const slotWidth = innerLength / Math.max(1, items.length);

    return { barWidth, barHeight, padding, slotWidth };
  }, [isVertical, items.length]);

  const applyDOM = useCallback((center: number, stretch: number, lift: number) => {
    const p = physicsRef.current;
    const lens = lensRef.current;
    const barGlass = barGlassRef.current;
    const baseLayer = baseLayerRef.current;
    const restFill = restFillRef.current;
    const glassShell = glassShellRef.current;
    const glassRimOverlay = glassRimOverlayRef.current;
    const blueLayer = blueLayerRef.current;

    if (!p.slotWidth || !p.barWidth || !lens) return;

    const W = p.barWidth;
    const H = p.barHeight;
    const crossSize = isVertical ? W : H;
    const clampedLift = Math.max(0, Math.min(1.18, lift));
    const visualLift = Math.max(0, Math.min(1, lift));

    const restW = isVertical ? crossSize - 8 : p.slotWidth;
    const restH = isVertical ? p.slotWidth : crossSize - 8;
    const liftedW = isVertical ? crossSize + 48 : p.slotWidth + 32;
    const liftedH = isVertical ? p.slotWidth + 8 : crossSize + 24;

    const stretchAmount = Math.max(0, stretch);
    const stretchFactor = Math.max(visualLift, Math.min(1, stretchAmount * 1.1));
    const stretchAmp = p.reducedMotion ? 0.22 : 0.48;
    const squashAmp = p.reducedMotion ? 0.08 : 0.22;
    const velStretchX = 1 + stretchAmount * stretchAmp * stretchFactor;
    const velSquashY = 1 - stretchAmount * squashAmp * stretchFactor;

    const w = (restW + (liftedW - restW) * clampedLift) *
      (isVertical ? velSquashY : velStretchX);
    const h = Math.max(
      restH * 0.85,
      (restH + (liftedH - restH) * clampedLift) *
        (isVertical ? velStretchX : velSquashY)
    );

    const bx = isVertical ? (W - w) / 2 : center - w / 2;
    const by = isVertical ? center - h / 2 : (H - h) / 2;

    lens.style.opacity = "1";
    lens.style.width = `${w.toFixed(2)}px`;
    lens.style.height = `${h.toFixed(2)}px`;
    lens.style.transform = `translate3d(${bx.toFixed(2)}px, ${by.toFixed(2)}px, 0)`;

    if (restFill) {
      restFill.style.opacity = `${Math.max(0, 1 - visualLift * 2.2).toFixed(3)}`;
    }
    if (glassShell) {
      glassShell.style.opacity = "1";
      const shadowY = (2 + 14 * visualLift).toFixed(1);
      const shadowBlur = (8 + 26 * visualLift).toFixed(1);
      const shadowAlpha = (0.06 + 0.24 * visualLift).toFixed(3);
      glassShell.style.boxShadow = visualLift > 0.02
        ? [
            `0 ${shadowY}px ${shadowBlur}px -4px rgba(0, 0, 0, ${shadowAlpha})`,
            `inset 0 1.5px 2px rgba(255, 255, 255, ${(0.85 * visualLift).toFixed(3)})`,
            `inset 0 -1.5px 2px rgba(255, 255, 255, ${(0.65 * visualLift).toFixed(3)})`,
          ].join(", ")
        : "none";
    }
    if (glassRimOverlay) {
      glassRimOverlay.style.opacity = `${Math.min(1, visualLift * 1.1).toFixed(3)}`;
    }

    // Apply rim-only Liquid Glass refraction ONLY while grabbed/lifted (0 at rest, 0 zoom)
    const m = mapsRef.current;
    if (svgFilterRef.current && m.rimMapUrl) {
      const pad = m.padPx;
      const wStr = w.toFixed(2);
      const hStr = h.toFixed(2);
      const rimActive = visualLift > 0.02 ? visualLift : 0;

      svgFilterRef.current.setAttribute("x", String(-pad));
      svgFilterRef.current.setAttribute("y", String(-pad));
      svgFilterRef.current.setAttribute("width", (w + pad * 2).toFixed(2));
      svgFilterRef.current.setAttribute("height", (h + pad * 2).toFixed(2));

      rimImgRef.current?.setAttribute("width", wStr);
      rimImgRef.current?.setAttribute("height", hStr);
      // Chromatic RGB dispersion across the rim when grabbed (0 at rest, 0 center zoom)
      const direction = edgeRefractionModeRef.current === "absorb" ? 1 : -1;
      const baseScale = direction * m.rimScale * rimActive;
      rimDispRRef.current?.setAttribute("scale", (baseScale * 0.84).toFixed(2));
      rimDispGRef.current?.setAttribute("scale", baseScale.toFixed(2));
      rimDispBRef.current?.setAttribute("scale", (baseScale * 1.16).toFixed(2));
    }

    if (blueLayer) {
      const tx = isVertical ? (w - W) / 2 : w / 2 - center;
      const ty = isVertical ? h / 2 - center : (h - H) / 2;
      blueLayer.style.width = `${W.toFixed(2)}px`;
      blueLayer.style.height = `${H.toFixed(2)}px`;
      blueLayer.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0)`;
    }

    if (baseLayer) {
      const r = Math.max(0, Math.min(w, h) / 2 - 0.05);
      if (isVertical) {
        const x1 = bx;
        const x2 = bx + w;
        baseLayer.style.clipPath = `path(evenodd, "M -120 -120 H ${(
          W + 120
        ).toFixed(1)} V ${(H + 120).toFixed(1)} H -120 Z M ${x1.toFixed(
          2
        )} ${(by + r).toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(
          2
        )} 0 0 1 ${(x1 + r).toFixed(2)} ${by.toFixed(2)} H ${(x2 - r).toFixed(
          2
        )} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${x2.toFixed(2)} ${(
          by + r
        ).toFixed(2)} V ${(by + h - r).toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(
          2
        )} 0 0 1 ${(x2 - r).toFixed(2)} ${(by + h).toFixed(2)} H ${(
          x1 + r
        ).toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${x1.toFixed(
          2
        )} ${(by + h - r).toFixed(2)} Z")`;
      } else {
      const x1 = bx + r;
      const x2 = Math.max(x1, bx + w - r);
      const y1 = by;
      const y2 = by + h;

      baseLayer.style.clipPath = `path(evenodd, "M -120 -120 H ${(
        W + 120
      ).toFixed(1)} V ${(H + 120).toFixed(1)} H -120 Z M ${x1.toFixed(
        2
      )} ${y1.toFixed(2)} H ${x2.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(
        2
      )} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} H ${x1.toFixed(
        2
      )} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${x1.toFixed(
        2
      )} ${y1.toFixed(2)} Z")`;
      }
    }
    if (barGlass) {
      barGlass.style.clipPath = "";
    }
  }, []);

  useEffect(() => {
    const physics = physicsRef.current;
    if (physics.initialized) {
      applyDOM(physics.x, physics.stretch, physics.lift);
    }
  }, [applyDOM, edgeRefractionMode]);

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

      const liftStiffness = p.targetLift > p.lift ? 420 : 280;
      const liftDamping = p.targetLift > p.lift ? 23 : 22;

      const aLift =
        (p.targetLift - p.lift) * liftStiffness - p.vLift * liftDamping;
      p.vLift += aLift * dt;
      p.lift += p.vLift * dt;
      if (p.lift < 0) p.lift = 0;

      // Elastic jelly stretch envelope driven by horizontal droplet velocity
      const targetStretch = Math.tanh(Math.abs(p.vx) / 380);
      const stretchStiffness = targetStretch > p.stretch ? 320 : 210;
      const stretchDamping = targetStretch > p.stretch ? 17 : 13;
      const aStretch =
        (targetStretch - p.stretch) * stretchStiffness - p.vStretch * stretchDamping;
      p.vStretch += aStretch * dt;
      p.stretch += p.vStretch * dt;
      if (p.stretch < 0) p.stretch = 0;

      applyDOM(p.x, p.stretch, p.lift);

      const settled =
        !p.dragging &&
        Math.abs(p.targetX - p.x) < 0.06 &&
        Math.abs(p.vx) < 0.35 &&
        Math.abs(p.targetLift - p.lift) < 0.002 &&
        Math.abs(p.vLift) < 0.015 &&
        p.stretch < 0.004 &&
        Math.abs(p.vStretch) < 0.015;

      if (settled) {
        p.x = p.targetX;
        p.vx = 0;
        p.lift = p.targetLift;
        p.vLift = 0;
        p.stretch = 0;
        p.vStretch = 0;
        applyDOM(p.x, 0, p.lift);
        rafRef.current = null;
        return;
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  }, [applyDOM]);

  useEffect(() => {
    const syncLayout = () => {
      const geo = measureGeometry();
      if (!geo || !geo.slotWidth) return;

      const p = physicsRef.current;
      p.barWidth = geo.barWidth;
      p.barHeight = geo.barHeight;
      p.padding = geo.padding;
      p.slotWidth = geo.slotWidth;

      const targetBaseW = Math.round(
        isVertical ? geo.barWidth + 48 : geo.slotWidth + 32
      );
      const targetBaseH = Math.round(
        isVertical ? geo.slotWidth + 8 : geo.barHeight + 24
      );
      setBubbleBaseSize((prev) =>
        Math.abs(prev.width - targetBaseW) <= 2 && Math.abs(prev.height - targetBaseH) <= 2
          ? prev
          : { width: targetBaseW, height: targetBaseH }
      );

      const center = getTabCenter(activeIndex, geo.slotWidth, geo.padding);

      if (!p.initialized) {
        p.x = center;
        p.targetX = center;
        p.initialized = true;
        applyDOM(center, 0, p.lift);
      } else if (!p.dragging) {
        p.targetX = center;
        startLoop();
      }
    };

    syncLayout();
    const ro = new ResizeObserver(syncLayout);
    if (barRef.current) ro.observe(barRef.current);
    return () => ro.disconnect();
  }, [activeIndex, applyDOM, getTabCenter, isVertical, measureGeometry, startLoop]);

  useEffect(() => {
    const p = physicsRef.current;
    if (p.initialized && glassMaps.rimMapUrl) {
      applyDOM(p.x, p.stretch, p.lift);
    }
  }, [applyDOM, glassMaps]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
    };
  }, []);

  const findNearestIndex = (x: number, slotW: number, pad: number) => {
    const rawIdx = Math.round((x - pad) / Math.max(1, slotW) - 0.5);
    return Math.max(0, Math.min(items.length - 1, rawIdx));
  };

  const commitTab = (index: number, withFlight = false) => {
    const clamped = Math.max(0, Math.min(items.length - 1, index));
    const targetItem = items[clamped];
    if (!targetItem) return;

    const p = physicsRef.current;
    p.targetX = getTabCenter(clamped, p.slotWidth, p.padding);

    if (withFlight) {
      p.targetLift = 1;
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
      settleTimerRef.current = window.setTimeout(() => {
        if (!physicsRef.current.dragging) {
          physicsRef.current.targetLift = 0;
          startLoop();
        }
      }, 210);
    }

    if (controlledValue === undefined) setInternalId(targetItem.id);
    onChange?.(targetItem.id);
    startLoop();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const bar = barRef.current;
    if (!bar) return;
    bar.setPointerCapture(e.pointerId);

    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }

    const geo = measureGeometry();
    const p = physicsRef.current;
    if (geo) {
      p.barWidth = geo.barWidth;
      p.barHeight = geo.barHeight;
      p.padding = geo.padding;
      p.slotWidth = geo.slotWidth;
    }

    const rect = bar.getBoundingClientRect();
    const pointerAxis = isVertical ? e.clientY : e.clientX;
    const localAxis = isVertical ? pointerAxis - rect.top : pointerAxis - rect.left;
    const touchedIdx = findNearestIndex(localAxis, p.slotWidth, p.padding);
    const exactCenter = getTabCenter(touchedIdx, p.slotWidth, p.padding);
    if (isVertical) setHoveredIndex(touchedIdx);

    p.dragging = true;
    p.targetLift = 1;
    p.targetX = exactCenter;

    gestureRef.current = {
      downAxis: pointerAxis,
      downTime: performance.now(),
      didDrag: false,
      startCenter: exactCenter,
    };

    startLoop();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physicsRef.current;
    if (!p.dragging) {
      if (isVertical && items.length > 0) {
        const rect = barRef.current?.getBoundingClientRect();
        if (rect) {
          const slotLength = (rect.height - 10) / items.length;
          const index = Math.max(
            0,
            Math.min(
              items.length - 1,
              Math.floor((e.clientY - rect.top - 5) / slotLength)
            )
          );
          setHoveredIndex((current) => current === index ? current : index);
        }
      }
      return;
    }

    const pointerAxis = isVertical ? e.clientY : e.clientX;
    const delta = pointerAxis - gestureRef.current.downAxis;
    if (!gestureRef.current.didDrag) {
      if (Math.abs(delta) <= 3) return;
      gestureRef.current.didDrag = true;
    }

    const min = getTabCenter(0, p.slotWidth, p.padding);
    const max = getTabCenter(items.length - 1, p.slotWidth, p.padding);

    const next = gestureRef.current.startCenter + delta;
    p.targetX = rubberBandClamp(next, min, max, 14);
    startLoop();
  };

  const handlePointerUp = () => {
    const p = physicsRef.current;
    if (!p.dragging) return;
    p.dragging = false;

    const elapsed = performance.now() - gestureRef.current.downTime;
    const isQuickTap = !gestureRef.current.didDrag && elapsed < 240;

    const projectedX = gestureRef.current.didDrag
      ? p.targetX + p.vx * 0.03
      : p.targetX;
    const targetIdx = findNearestIndex(projectedX, p.slotWidth, p.padding);

    if (isQuickTap) {
      commitTab(targetIdx, true);
    } else {
      p.targetLift = 0;
      commitTab(targetIdx, false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const nextKey = isVertical ? "ArrowDown" : "ArrowRight";
    const previousKey = isVertical ? "ArrowUp" : "ArrowLeft";
    if (e.key === nextKey) {
      e.preventDefault();
      commitTab((activeIndex + 1) % items.length, true);
    } else if (e.key === previousKey) {
      e.preventDefault();
      commitTab((activeIndex - 1 + items.length) % items.length, true);
    } else if (e.key === "Home") {
      e.preventDefault();
      commitTab(0, true);
    } else if (e.key === "End") {
      e.preventDefault();
      commitTab(items.length - 1, true);
    }
  };

  return (
    <>
      {supportsSvg && glassMaps.rimMapUrl && typeof document !== "undefined" && createPortal(
        <svg
          aria-hidden="true"
          style={{
            position: "absolute",
            width: 0,
            height: 0,
            overflow: "hidden",
            pointerEvents: "none",
          }}
        >
          <defs>
            <filter
              ref={svgFilterRef}
              id={filterId}
              x={String(-glassMaps.padPx)}
              y={String(-glassMaps.padPx)}
              width={String(bubbleBaseSize.width + glassMaps.padPx * 2)}
              height={String(bubbleBaseSize.height + glassMaps.padPx * 2)}
              filterUnits="userSpaceOnUse"
              primitiveUnits="userSpaceOnUse"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                ref={rimImgRef}
                href={glassMaps.rimMapUrl}
                x="0"
                y="0"
                width={bubbleBaseSize.width}
                height={bubbleBaseSize.height}
                result="rimMap"
                preserveAspectRatio="none"
              />
              <feDisplacementMap
                ref={rimDispRRef}
                in="SourceGraphic"
                in2="rimMap"
                scale="0"
                xChannelSelector="R"
                yChannelSelector="G"
                result="dispR"
              />
              <feColorMatrix
                in="dispR"
                type="matrix"
                values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="redOnly"
              />
              <feDisplacementMap
                ref={rimDispGRef}
                in="SourceGraphic"
                in2="rimMap"
                scale="0"
                xChannelSelector="R"
                yChannelSelector="G"
                result="dispG"
              />
              <feColorMatrix
                in="dispG"
                type="matrix"
                values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="greenOnly"
              />
              <feDisplacementMap
                ref={rimDispBRef}
                in="SourceGraphic"
                in2="rimMap"
                scale="0"
                xChannelSelector="R"
                yChannelSelector="G"
                result="dispB"
              />
              <feColorMatrix
                in="dispB"
                type="matrix"
                values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
                result="blueOnly"
              />
              <feBlend
                in="redOnly"
                in2="greenOnly"
                mode="screen"
                result="rg"
              />
              <feBlend
                in="rg"
                in2="blueOnly"
                mode="screen"
                result="rgbDispersed"
              />
              <feColorMatrix
                in="rgbDispersed"
                type="saturate"
                values={saturation.toFixed(2)}
              />
            </filter>
          </defs>
        </svg>,
        document.body
      )}
      <div
        className={`relative flex ${
          isVertical ? "w-[72px]" : "w-full max-w-[450px]"
        } flex-col gap-2 select-none ${className}`}
        style={
          isVertical
            ? {
                width: "72px",
                maxWidth: "calc(100vw - 32px)",
                minWidth: 0,
                boxSizing: "border-box",
              }
            : undefined
        }
      >
      {showEdgeRefractionControl && (
        <EdgeRefractionControl
          value={edgeRefractionMode}
          onChange={handleEdgeRefractionModeChange}
          compact={isVertical}
          style={
            isVertical
              ? {
                  position: "absolute",
                  left: 0,
                  bottom: "calc(100% + 8px)",
                  width: "max-content",
                  zIndex: 40,
                }
              : undefined
          }
        />
      )}
      <div
        ref={barRef}
        role="tablist"
        aria-label="Navegación de la aplicación"
        aria-orientation={isVertical ? "vertical" : "horizontal"}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => setHoveredIndex(null)}
        onContextMenu={(e) => e.preventDefault()}
        className={`relative flex w-full cursor-grab touch-none items-center ${
          isVertical ? "rounded-[32px]" : "h-[64px] rounded-full"
        } px-[5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] active:cursor-grabbing`}
        style={{
          height: isVertical ? `${Math.max(1, items.length) * 64 + 10}px` : 64,
        }}
      >
        {/* Base de Vidro Translúcido da Tab Bar */}
        <div
          ref={barGlassRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-full"
          style={{
            background:
              `linear-gradient(180deg, rgba(255,255,255,${(0.58 * clampedSurfaceOpacity).toFixed(3)}) 0%, rgba(255,255,255,${(0.40 * clampedSurfaceOpacity).toFixed(3)}) 52%, rgba(255,255,255,${(0.48 * clampedSurfaceOpacity).toFixed(3)}) 100%)`,
            backdropFilter: "blur(28px) saturate(2.1) contrast(1.05)",
            WebkitBackdropFilter: "blur(28px) saturate(2.1) contrast(1.05)",
            boxShadow: [
              `0 18px 44px -10px rgba(0, 0, 0, ${(0.34 * clampedSurfaceOpacity).toFixed(3)})`,
              `0 3px 10px rgba(0, 0, 0, ${(0.12 * clampedSurfaceOpacity).toFixed(3)})`,
              `inset 0 1.5px 1.5px rgba(255, 255, 255, ${(0.95 * clampedSurfaceOpacity).toFixed(3)})`,
              `inset 0 -1.5px 2px rgba(255, 255, 255, ${(0.65 * clampedSurfaceOpacity).toFixed(3)})`,
              `0 0 0 0.75px rgba(255, 255, 255, ${(0.35 * clampedSurfaceOpacity).toFixed(3)})`,
            ].join(", "),
          }}
        >
          {/* Reflexo especular simétrico na borda da barra */}
          <div
            className="absolute inset-0 rounded-full opacity-50"
            style={{
              opacity: 0.5 * clampedSurfaceOpacity,
              padding: "1.5px",
              background:
                "linear-gradient(180deg, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0.28) 50%, rgba(255,255,255,0.85) 100%)",
              WebkitMask:
                "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
              WebkitMaskComposite: "xor",
              maskComposite: "exclude",
            }}
          />
        </div>

        {/* Camada 1: Ícones base em preto (recortados pela silhueta exata da bolha) */}
        <div
          ref={baseLayerRef}
          className={`pointer-events-none absolute inset-0 z-10 flex items-center ${
            isVertical ? "py-[5px]" : "px-[5px]"
          }`}
        >
          <div
            className="grid h-full w-full items-center"
            style={{
              gridTemplateColumns: isVertical
                ? "minmax(0, 1fr)"
                : `repeat(${items.length}, minmax(0, 1fr))`,
              gridTemplateRows: isVertical
                ? `repeat(${items.length}, minmax(0, 1fr))`
                : undefined,
            }}
          >
            {items.map((item, idx) => (
              <div
                key={item.id}
                role="tab"
                aria-label={item.label}
                aria-selected={idx === activeIndex}
                className={`flex h-full text-zinc-950 ${
                  isVertical
                    ? "w-full flex-row items-center justify-center"
                    : "flex-col items-center justify-center gap-[3px]"
                }`}
              >
                <span className="flex items-center justify-center">
                  {item.icon}
                </span>
                <span className={`text-[11px] leading-[12px] font-semibold tracking-[-0.01em] ${
                  isVertical ? "hidden" : ""
                }`}>
                  {item.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Camada 2: Gota única Liquid Glass */}
        <div
          ref={lensRef}
          aria-hidden="true"
          style={{ opacity: 0 }}
          className="pointer-events-none absolute top-0 left-0 z-20 overflow-hidden rounded-full will-change-transform"
        >
          {/* Preenchimento discreto de repouso (Apple frosted capsule) */}
          <div
            ref={restFillRef}
            className="absolute inset-0 rounded-full"
            style={{
              background:
                "linear-gradient(180deg, rgba(255, 255, 255, 0.84) 0%, rgba(255, 255, 255, 0.68) 100%)",
              boxShadow: [
                "0 2px 8px rgba(0, 0, 0, 0.08)",
                "inset 0 1px 1.5px rgba(255, 255, 255, 0.98)",
                "inset 0 -1px 1px rgba(0, 0, 0, 0.04)",
              ].join(", "),
            }}
          />

          {/* Camada azul ampliada centralizada na gota */}
          <div
            ref={blueLayerRef}
            style={{ transformOrigin: "0 0" }}
            className={`absolute top-0 left-0 flex items-center will-change-transform ${
              isVertical ? "py-[5px]" : "px-[5px]"
            }`}
          >
            <div
              className="grid h-full w-full items-center"
              style={{
                gridTemplateColumns: isVertical
                  ? "minmax(0, 1fr)"
                  : `repeat(${items.length}, minmax(0, 1fr))`,
                gridTemplateRows: isVertical
                  ? `repeat(${items.length}, minmax(0, 1fr))`
                  : undefined,
              }}
            >
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className={`flex h-full text-[#007AFF] ${
                    isVertical
                      ? "w-full flex-row items-center justify-center"
                      : "flex-col items-center justify-center gap-[3px]"
                  }`}
                >
                  <span className="flex items-center justify-center">
                    {item.icon}
                  </span>
                  <span className={`text-[11px] leading-[12px] font-semibold tracking-[-0.01em] ${
                    isVertical ? "hidden" : ""
                  }`}>
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Casca óptica Liquid Glass transparente (sin zoom ni opacidad interior) */}
          <div
            ref={glassShellRef}
            className="absolute inset-0 rounded-full"
            style={{
              backdropFilter:
                supportsSvg && glassMaps.rimMapUrl
                  ? `url(#${filterId})`
                  : `saturate(${saturation.toFixed(2)}) contrast(1.05) brightness(1.04)`,
              WebkitBackdropFilter:
                supportsSvg && glassMaps.rimMapUrl
                  ? `url(#${filterId})`
                  : `saturate(${saturation.toFixed(2)}) contrast(1.05) brightness(1.04)`,
              background: "transparent",
            }}
          >
            <div ref={glassRimOverlayRef} className="absolute inset-0 rounded-full" style={{ opacity: 0 }}>
              {/* Anel especular perfeitamente nivelado no topo e na base */}
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  padding: "1.5px",
                  background:
                    "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(255,255,255,0.28) 48%, rgba(255,255,255,0.90) 100%)",
                  WebkitMask:
                    "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
                  WebkitMaskComposite: "xor",
                  maskComposite: "exclude",
                }}
              />

              {/* Dispersão cromática sutil e simétrica nas curvas laterais */}
              <div
                className="absolute inset-0 rounded-full opacity-45"
                style={{
                  padding: "1.75px",
                  background:
                    "linear-gradient(90deg, rgba(56,189,248,0.55) 0%, transparent 16%, transparent 84%, rgba(251,146,60,0.45) 100%)",
                  WebkitMask:
                    "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
                  WebkitMaskComposite: "xor",
                  maskComposite: "exclude",
                }}
              />
            </div>
          </div>
        </div>
        {isVertical && hoveredIndex !== null && items[hoveredIndex] && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-30 rounded-lg px-3 py-2 text-xs font-semibold text-zinc-900 shadow-xl"
            style={{
              top: `${((hoveredIndex + 0.5) / items.length) * 100}%`,
              left: "calc(100% + 56px)",
              transform: "translateY(-50%)",
              whiteSpace: "nowrap",
              background: "rgba(255,255,255,0.88)",
              backdropFilter: "blur(18px) saturate(1.6)",
              WebkitBackdropFilter: "blur(18px) saturate(1.6)",
              boxShadow: "0 6px 20px rgba(0,0,0,0.24), inset 0 1px rgba(255,255,255,0.9)",
            }}
          >
            {items[hoveredIndex].label}
          </div>
        )}
      </div>
    </div>
    </>
  );
}

export const Component = LiquidGlassTabBar;
export default LiquidGlassTabBar;
