import React, { type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { EdgeRefractionControl, type EdgeRefractionMode } from '../ui/EdgeRefractionControl';

interface GlassOpticsControlsProps {
  specular?: number;
  saturation: number;
  opacity?: number;
  edgeRefractionMode: EdgeRefractionMode;
  pushIntensity?: number;
  absorbIntensity?: number;
  onSpecularChange?: (value: number) => void;
  onSaturationChange: (value: number) => void;
  onOpacityChange?: (value: number) => void;
  onEdgeRefractionModeChange: (mode: EdgeRefractionMode) => void;
  onPushIntensityChange?: (value: number) => void;
  onAbsorbIntensityChange?: (value: number) => void;
  style?: CSSProperties;
}

export const GlassOpticsControls: React.FC<GlassOpticsControlsProps> = ({
  specular,
  saturation,
  opacity,
  edgeRefractionMode,
  pushIntensity,
  absorbIntensity,
  onSpecularChange,
  onSaturationChange,
  onOpacityChange,
  onEdgeRefractionModeChange,
  onPushIntensityChange,
  onAbsorbIntensityChange,
  style,
}) => {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div style={{
      position: 'fixed',
      right: 32,
      bottom: 32,
      zIndex: 99999,
      display: 'flex',
      flexDirection: 'column',
      gap: 12,
      minWidth: 232,
      padding: '14px 16px',
      borderRadius: 14,
      background: 'rgba(15,15,20,0.82)',
      backdropFilter: 'blur(16px)',
      WebkitBackdropFilter: 'blur(16px)',
      boxShadow: '0 8px 32px rgba(0,0,0,0.35), inset 0 0 0 0.5px rgba(255,255,255,0.12)',
      color: 'rgba(255,255,255,0.76)',
      userSelect: 'none',
      ...style,
    }}>
      <EdgeRefractionControl
        value={edgeRefractionMode}
        onChange={onEdgeRefractionModeChange}
      />
      {edgeRefractionMode === 'push' && pushIntensity !== undefined && onPushIntensityChange && (
        <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
            <span>Empuje</span>
            <span>{Math.round(pushIntensity * 100)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={pushIntensity}
            onChange={(event) => onPushIntensityChange(Number(event.target.value))}
            style={{ width: '100%', accentColor: '#fff' }}
          />
        </label>
      )}
      {edgeRefractionMode === 'absorb' && absorbIntensity !== undefined && onAbsorbIntensityChange && (
        <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
            <span>Absorción</span>
            <span>{Math.round(absorbIntensity * 100)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={absorbIntensity}
            onChange={(event) => onAbsorbIntensityChange(Number(event.target.value))}
            style={{ width: '100%', accentColor: '#fff' }}
          />
        </label>
      )}
      {specular !== undefined && onSpecularChange && (
        <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
            <span>Especular</span>
            <span>{Math.round(specular * 100)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={0.6}
            step={0.01}
            value={specular}
            onChange={(event) => onSpecularChange(Number(event.target.value))}
            style={{ width: '100%', accentColor: '#fff' }}
          />
        </label>
      )}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
          <span>Saturación</span>
          <span>{saturation.toFixed(2)}</span>
        </span>
        <input
          type="range"
          min={0}
          max={2.5}
          step={0.05}
          value={saturation}
          onChange={(event) => onSaturationChange(Number(event.target.value))}
          style={{ width: '100%', accentColor: '#fff' }}
        />
      </label>
      {opacity !== undefined && onOpacityChange && (
        <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
            <span>Opacidad</span>
            <span>{Math.round(opacity * 100)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={opacity}
            onChange={(event) => onOpacityChange(Number(event.target.value))}
            style={{ width: '100%', accentColor: '#fff' }}
          />
        </label>
      )}
    </div>,
    document.body
  );
};
