import React, { useState } from 'react';
import { MagnifyingGlass } from '../LiquidGlass/index';

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  accent = '#60a5fa',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  accent?: string;
  onChange: (v: number) => void;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 'clamp(6px, 2vw, 12px)', fontSize: '0.78rem', color: 'rgba(255,255,255,0.72)' }}>
      <span style={{ width: 'min(160px, 30vw)', flexShrink: 0 }}>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        style={{ accentColor: accent, flex: 1, minWidth: 0, cursor: 'pointer' }}
      />
      <span style={{ width: 48, textAlign: 'right', color: accent, fontVariantNumeric: 'tabular-nums' }}>
        {!Number.isInteger(value) ? value.toFixed(2) : value}
      </span>
    </div>
  );
}

const ACUITY_CHART_ROWS = [
  'E',
  'F P',
  'T O Z',
  'L P E D',
  'P E C F D',
  'E D F C Z P',
  'F E L O P Z D',
  'D E F P O T E C',
];

export const LiquidGlassSection: React.FC<{
  showMagnifyingGlass?: boolean;
  showTabBar?: boolean;
  showSidebar?: boolean;
  onToggleMagnifyingGlass?: () => void;
  onToggleTabBar?: () => void;
  onToggleSidebar?: () => void;
}> = ({
  showMagnifyingGlass = false,
  showTabBar = false,
  showSidebar = false,
  onToggleMagnifyingGlass,
  onToggleTabBar,
  onToggleSidebar,
}) => {
  const [specularOpacity, setSpecularOpacity] = useState(0);
  const [saturation, setSaturation] = useState(1.08);
  const [lensWidth, setLensWidth] = useState(160);
  const [distortion, setDistortion] = useState(0.1);
  const [zoom, setZoom] = useState(1.06);
  const [inwardDistortion, setInwardDistortion] = useState(0.4);

  const ToggleButton = ({
    label,
    sublabel,
    checked,
    onChange,
  }: {
    label: string;
    sublabel: string;
    checked: boolean;
    onChange: () => void;
  }) => (
    <label style={{
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      cursor: 'pointer',
      userSelect: 'none',
      padding: '12px 14px',
      background: checked ? 'rgba(96,165,250,0.08)' : 'transparent',
      borderRadius: 10,
      border: `1px solid ${checked ? 'rgba(96,165,250,0.28)' : 'rgba(255,255,255,0.08)'}`,
      transition: 'background 0.2s ease, border-color 0.2s ease',
    }}>
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        style={{
          width: 36,
          height: 20,
          appearance: 'none',
          background: checked ? '#60a5fa' : 'rgba(255,255,255,0.10)',
          borderRadius: 9999,
          position: 'relative',
          cursor: 'pointer',
          transition: 'background 0.2s ease',
          border: '1px solid rgba(255,255,255,0.10)',
          flexShrink: 0,
          margin: 0,
        }}
      />
      <style>{`
        input[type="checkbox"]::before {
          content: '';
          position: absolute;
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: #fff;
          top: 2px;
          left: 2px;
          transition: transform 0.2s ease;
          box-shadow: 0 1px 4px rgba(0,0,0,0.25);
        }
        input[type="checkbox"]:checked::before { transform: translateX(16px); }
      `}</style>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
        <span style={{ fontSize: '0.78rem', fontWeight: 600, color: checked ? '#dbeafe' : 'rgba(255,255,255,0.72)' }}>
          {label}
        </span>
        <span style={{ fontSize: '0.68rem', color: 'rgba(255,255,255,0.38)' }}>
          {sublabel}
        </span>
      </div>
    </label>
  );

  return (
    <section id="liquid-glass" style={{ display: 'flex', flexDirection: 'column', gap: 32, padding: '20px 0 64px' }}>
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))',
        gap: 32,
        alignItems: 'center',
      }}>
        <div style={{
          position: 'relative',
          height: 'clamp(280px, 45vw, 420px)',
          borderRadius: 16,
          overflow: 'hidden',
          border: '1px solid rgba(255,255,255,0.10)',
          background: '#121216',
        }}>
          <img
            src="/red_vintage_mailbox.png"
            alt="Buzón rojo vintage"
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', pointerEvents: 'none' }}
          />
          {showMagnifyingGlass && lensWidth > 0 && (
            <MagnifyingGlass
              fixed={true}
              width={lensWidth}
              height={Math.round(lensWidth * (180 / 280))}
              borderRadius={9999}
              zoom={zoom}
              bezelThickness={22}
              ior={1.45}
              inwardDistortion={inwardDistortion}
              specularOpacity={specularOpacity}
              saturation={saturation}
              distortion={distortion}
              specularAngle={315}
            />
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div
            role="img"
            aria-label="Tabla de letras estilo prueba de agudeza visual"
            style={{
              minHeight: 260,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
              overflow: 'hidden',
              color: '#fff',
              fontFamily: 'Arial, sans-serif',
              fontWeight: 700,
              lineHeight: 0.95,
              userSelect: 'none',
            }}
          >
            {ACUITY_CHART_ROWS.map((row, index) => (
              <div
                key={row}
                style={{
                  fontSize: `${Math.max(1.15, 4.2 - index * 0.4)}rem`,
                  letterSpacing: '0.2em',
                  whiteSpace: 'nowrap',
                }}
              >
                {row}
              </div>
            ))}
          </div>
          <div style={{
            borderTop: '1px solid rgba(255,255,255,0.08)',
            paddingTop: 20,
          }}>
            <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.44)', marginBottom: 12 }}>
              Elementos de vidrio
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
              {onToggleMagnifyingGlass && (
                <ToggleButton label="Lupa" sublabel="Lente de ampliacion" checked={showMagnifyingGlass} onChange={onToggleMagnifyingGlass} />
              )}
              {onToggleTabBar && (
                <ToggleButton label="Barra inferior" sublabel="Accesos rápidos" checked={showTabBar} onChange={onToggleTabBar} />
              )}
              {onToggleSidebar && (
                <ToggleButton label="Sidebar" sublabel="Navegación líquida" checked={showSidebar} onChange={onToggleSidebar} />
              )}
            </div>
          </div>
        </div>
      </div>

      <div style={{
        height: 'clamp(220px, 35vw, 340px)',
        overflow: 'hidden',
        borderRadius: 16,
        border: '1px solid rgba(255,255,255,0.10)',
      }}>
        <img
          src="/flower-closeup.jpg"
          alt="Primer plano de follaje verde"
          style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 55%', display: 'block' }}
        />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.44)' }}>Parametros</div>
        <Slider label="Tamano de lente" value={lensWidth} min={0} max={420} step={10} onChange={setLensWidth} />
        <Slider label="Opacidad especular" value={specularOpacity} min={0} max={1} step={0.01} onChange={setSpecularOpacity} />
        <Slider label="Saturacion" value={saturation} min={0} max={2.5} step={0.05} onChange={setSaturation} />
        <Slider label="Ampliacion" value={zoom} min={0} max={2} step={0.01} onChange={setZoom} />
        <Slider label="Distorsion interior" value={inwardDistortion} min={0} max={1} step={0.01} onChange={setInwardDistortion} />
        <Slider label="Nivel de refraccion" value={distortion} min={0.1} max={3} step={0.1} onChange={setDistortion} />
      </div>
    </section>
  );
};

export default LiquidGlassSection;
