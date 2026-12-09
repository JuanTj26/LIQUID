import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import LiquidGlassNavbar from './navigation/LiquidGlassNavbar';
import { LiquidGlassSidebar } from './navigation/LiquidGlassSidebar';
import { LiquidGlassLeftSidebar } from './navigation/LiquidGlassLeftSidebar';
import { LiquidGlassSection } from './sections/LiquidGlassSection';
import { LiquidGlassTestLab } from './LiquidGlass/LiquidGlassTestLab';
import { LiquidGlassTabBar } from './ui/liquid-glass-tab-bar';

export const GSAPMasterpieceSite: React.FC = () => {
  const [showLab, setShowLab] = useState(false);
  // Estado individual para cada elemento liquid glass
  const [showNavbar, setShowNavbar] = useState(false);
  const [showRightSidebar, setShowRightSidebar] = useState(true);
  const [showLeftSidebar, setShowLeftSidebar] = useState(false);
  const [showMagnifyingGlass, setShowMagnifyingGlass] = useState(false);
  const [showTabBar, setShowTabBar] = useState(true);

  useEffect(() => {
    setShowLab(new URLSearchParams(window.location.search).has('lab'));
  }, []);

  return (
    <div
      style={{
        background: '#0a0a0f',
        color: '#ffffff',
        fontFamily: "'Outfit', sans-serif",
        minHeight: '100vh',
        paddingTop: 100,
        overflow: 'hidden',
      }}
    >
      {/* Mostrar cada elemento según su estado individual */}
      {showNavbar && <LiquidGlassNavbar />}
      {showRightSidebar && <LiquidGlassSidebar />}
      {showLeftSidebar && <LiquidGlassLeftSidebar />}
      {showTabBar && typeof document !== 'undefined' && createPortal(
        <div
          style={{
            position: 'fixed',
            bottom: 24,
            left: '50%',
            transform: 'translateX(-50%)',
            width: 'min(450px, calc(100vw - 32px))',
            zIndex: 99998,
          }}
        >
          <LiquidGlassTabBar />
        </div>,
        document.body
      )}

      <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '0 20px' }}>
        <LiquidGlassSection 
          showNavbar={showNavbar}
          showRightSidebar={showRightSidebar}
          showLeftSidebar={showLeftSidebar}
          showMagnifyingGlass={showMagnifyingGlass}
          showTabBar={showTabBar}
          onToggleNavbar={() => setShowNavbar(!showNavbar)}
          onToggleRightSidebar={() => setShowRightSidebar(!showRightSidebar)}
          onToggleLeftSidebar={() => setShowLeftSidebar(!showLeftSidebar)}
          onToggleMagnifyingGlass={() => setShowMagnifyingGlass(!showMagnifyingGlass)}
          onToggleTabBar={() => setShowTabBar(!showTabBar)}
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
