import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  Pencil,
  Cast,
  Tv,
  Film,
  Image as ImageIcon,
  CheckCircle2,
  Play,
  RotateCw,
  X,
  ShieldCheck,
  Layers,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

function TvStandLegs() {
  return (
    <>
      <svg className="tv-stand-left" viewBox="0 0 28 20" fill="none" aria-hidden="true">
        <path d="M16 1L4 18M16 1L24 16" stroke="#363A40" strokeWidth="3.2" strokeLinecap="round" />
      </svg>
      <svg className="tv-stand-right" viewBox="0 0 28 20" fill="none" aria-hidden="true">
        <path d="M12 1L24 18M12 1L4 16" stroke="#363A40" strokeWidth="3.2" strokeLinecap="round" />
      </svg>
    </>
  );
}

const DEMO_BOARDS = [
  {
    id: 'burger',
    name: 'Burger & Grill',
    bg: '#16181D',
    text: '#FFFFFF',
    accent: '#F7C325',
    image: '/hero/burger.jpg',
    subtitle: 'Flame-Grilled Craft Burgers • Served Hot',
    cols: [
      {
        title: 'SIGNATURE MEALS',
        items: [
          ['Double Smokehouse Burger', '$11.50'],
          ['Crispy Bacon Cheddar Melt', '$10.95'],
          ['Jalapeño Pepperjack Stack', '$11.25'],
          ['Classic Sesame Cheeseburger', '$8.95'],
        ],
      },
      {
        title: 'COMBOS & SIDES',
        items: [
          ['Seasoned Waffle Fries', '$4.25'],
          ['Hand-Spun Vanilla Shake', '$5.50'],
          ['Onion Rings Basket', '$4.75'],
          ['32oz Fresh Fountain Drink', '$2.95'],
        ],
      },
    ],
  },
  {
    id: 'cafe',
    name: 'Café & Bakery',
    bg: '#F4EBE0',
    text: '#2B211B',
    accent: '#9C5A25',
    image: '/hero/cafe.jpg',
    subtitle: 'Small-Batch Espresso & Morning Pastries',
    cols: [
      {
        title: 'ESPRESSO BAR',
        items: [
          ['Velvet Oat Milk Latte', '$5.75'],
          ['Honey Cinnamon Cortado', '$4.95'],
          ['18-Hr Kyoto Cold Brew', '$5.25'],
          ['Caramel Macchiato', '$5.95'],
        ],
      },
      {
        title: 'WARM PASTRIES',
        items: [
          ['Flaky Butter Croissant', '$4.25'],
          ['Twice-Baked Almond Pastry', '$5.25'],
          ['Cinnamon Brioche Roll', '$4.95'],
          ['Blueberry Lemon Muffin', '$3.95'],
        ],
      },
    ],
  },
  {
    id: 'pizza',
    name: 'Pizzeria & Combo',
    bg: '#181A1F',
    text: '#FFFFFF',
    accent: '#F7C325',
    image: '/hero/pizza.jpg',
    subtitle: 'Stone-Baked Artisan Pies • Family Deals',
    cols: [
      {
        title: 'WOOD-FIRED PIES',
        items: [
          ['Cup & Char Pepperoni 16"', '$19.95'],
          ['Margherita Fresh Basil 16"', '$18.50'],
          ['Four-Cheese Truffle White', '$21.00'],
          ['Supreme Meat Lovers 16"', '$22.50'],
        ],
      },
      {
        title: 'COMBO DEALS',
        items: [
          ['2 Large 1-Topping + Knots', '$34.99'],
          ['Lunch Slice + Craft Soda', '$7.99'],
          ['Family Feast + Wings (12pc)', '$44.99'],
          ['Garlic Parmesan Breadsticks', '$6.50'],
        ],
      },
    ],
  },
];

export function HomePage() {
  const { user } = useAuth();
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoIdx, setDemoIdx] = useState(0);
  const [portraitMode, setPortraitMode] = useState(false);

  const activeDemo = DEMO_BOARDS[demoIdx];

  return (
    <div>
      {/* =====================================================================
          HERO SECTION — Smaller Staggered 3-TV Collage (Desktop & Mobile Fluid)
      ====================================================================== */}
      <section className="container hero-section">
        <div>
          <h1 className="hero-headline">
            Transform Your
            <br />
            Displays with Easy
            <span className="hero-headline-gold">Digital Menus</span>
          </h1>

          <p className="hero-subtitle">
            Upload, name, and instantly update beautiful image and HD video menus on any Samsung Smart TV or web screen.
            No design or hardware skills needed.
          </p>

          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 14 }}>
            <Link to={user ? '/app/library' : '/signup'} className="btn btn-gold btn-lg">
              {user ? 'Open Menu Library' : 'Start Free'}
            </Link>
            <button type="button" onClick={() => setDemoOpen(true)} className="btn btn-outline-dark btn-lg">
              Watch Demo
            </button>
          </div>

          <div style={{ fontSize: '0.88rem', color: 'var(--ink-muted)', fontWeight: 500 }}>
            No credit card required • Free at launch
          </div>
        </div>

        {/* Fluid Staggered 3-TV Display Collage (Scales identically on Desktop & Phone!) */}
        <div className="tv-collage" aria-label="Three staggered digital menu TV displays synced over the cloud">
          {/* Top-Right Cloud + Wi-Fi Waves */}
          <svg
            viewBox="0 0 92 78"
            fill="none"
            aria-hidden="true"
            style={{ position: 'absolute', top: '6%', right: '11%', width: '16%', zIndex: 1 }}
          >
            <path
              d="M52 29h23a9.5 9.5 0 0 0 .8-18.96A13 13 0 0 0 51 7a10.5 10.5 0 0 0-9.8 6.8A8 8 0 0 0 43 29h9Z"
              stroke="#686E77"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M12 48c12-10 29-10 41 0" stroke="#5A6069" strokeWidth="3.8" strokeLinecap="round" />
            <path d="M18 57c8.5-7 20.5-7 29 0" stroke="#5A6069" strokeWidth="3.8" strokeLinecap="round" />
            <path d="M24 66c5-4 12-4 17 0" stroke="#5A6069" strokeWidth="3.8" strokeLinecap="round" />
          </svg>

          {/* Center-Left Wi-Fi + Bidirectional Sync Arrows (in gap between TV 1 & TV 3) */}
          <svg
            viewBox="0 0 92 56"
            fill="none"
            aria-hidden="true"
            style={{ position: 'absolute', top: '41.5%', left: '15%', width: '15.5%', zIndex: 5 }}
          >
            <path d="M6 24c7.5-6.5 18.5-6.5 26 0" stroke="#686E77" strokeWidth="2.7" strokeLinecap="round" />
            <path d="M11 31c4.8-4.2 11.2-4.2 16 0" stroke="#686E77" strokeWidth="2.7" strokeLinecap="round" />
            <circle cx="19" cy="37" r="2.4" fill="#686E77" />
            <path
              d="M49 36V19a8.5 8.5 0 0 1 15-5.2M44.5 23.5L49 19l4.5 4.5M67 19v17a8.5 8.5 0 0 1-15 5.2M71.5 31.5L67 36l-4.5-4.5"
              stroke="#686E77"
              strokeWidth="2.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          {/* Bottom-Right Cloud + Curved Sync Arrow (below TV 2, right of TV 3) */}
          <svg
            viewBox="0 0 82 68"
            fill="none"
            aria-hidden="true"
            style={{ position: 'absolute', bottom: '8%', right: '11%', width: '14%', zIndex: 5 }}
          >
            <path
              d="M32 30h27a8.5 8.5 0 0 0 .7-16.96A11.5 11.5 0 0 0 36 10a9.5 9.5 0 0 0-9 6.5A7.5 7.5 0 0 0 32 30Z"
              stroke="#686E77"
              strokeWidth="2.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M46 39c-3 9.5-12.5 14.5-24 13.5m0 0 5.5-4.6M22 52.5l5.8 4.4"
              stroke="#686E77"
              strokeWidth="2.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          {/* ===============================================================
              TV 1 (Top-Left): BURGER & GRILL
          ================================================================ */}
          <div
            className="tv-unit tv-unit-burger"
            onClick={() => {
              setDemoIdx(0);
              setDemoOpen(true);
            }}
            style={{ cursor: 'pointer' }}
            title="Click to preview Burger & Grill Menu"
          >
            <div
              style={{
                background: '#17191D',
                borderRadius: '0.35cqw',
                overflow: 'hidden',
                display: 'grid',
                gridTemplateColumns: '37% 63%',
                aspectRatio: '16 / 9.8',
                color: '#FFFFFF',
                position: 'relative',
              }}
            >
              <img
                src="/hero/burger.jpg"
                alt="Gourmet double cheeseburger"
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
              <div
                style={{
                  padding: '1.6cqw 1.8cqw',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  position: 'relative',
                }}
              >
                {/* Top-right vertical orange tag matching reference */}
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    right: '1.6cqw',
                    background: '#D96B27',
                    color: '#FFF',
                    fontSize: '1.15cqw',
                    fontWeight: 800,
                    padding: '0.8cqw 0.9cqw 0.6cqw',
                    borderRadius: '0 0 0.5cqw 0.5cqw',
                    lineHeight: 1.05,
                    textAlign: 'center',
                  }}
                >
                  NEW
                  <br />
                  50%
                </div>

                <div className="tv-display-font" style={{ fontSize: '2.7cqw', fontWeight: 700, lineHeight: 1 }}>
                  BURGER <span style={{ color: '#F5A623' }}>&</span> GRILL
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1.08fr 0.92fr', gap: '1.5cqw', fontSize: '1.15cqw' }}>
                  <div>
                    <div className="tv-display-font" style={{ color: '#F7C325', fontWeight: 700, fontSize: '1.35cqw', marginBottom: '0.5cqw' }}>
                      MEAL
                    </div>
                    {[
                      ['Burger & Fries', '$11.50'],
                      ['Bacon Melt', '$10.95'],
                      ['Smokehouse', '$12.25'],
                      ['Classic Grill', '$9.50'],
                    ].map(([n, p]) => (
                      <div
                        key={n}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          padding: '0.32cqw 0',
                          borderBottom: '1px solid rgba(255,255,255,0.1)',
                        }}
                      >
                        <span style={{ opacity: 0.92 }}>{n}</span>
                        <span style={{ fontWeight: 700 }}>{p}</span>
                      </div>
                    ))}
                  </div>

                  <div>
                    <div className="tv-display-font" style={{ color: '#E8833A', fontWeight: 700, fontSize: '1.35cqw', marginBottom: '0.5cqw' }}>
                      COMBOS
                    </div>
                    {[
                      ['Waffle Fries', '$4.25'],
                      ['Onion Rings', '$4.75'],
                      ['Vanilla Shake', '$5.50'],
                      ['Craft Soda', '$2.95'],
                    ].map(([n, p]) => (
                      <div
                        key={n}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          padding: '0.32cqw 0',
                          borderBottom: '1px solid rgba(255,255,255,0.1)',
                        }}
                      >
                        <span style={{ opacity: 0.92 }}>{n}</span>
                        <span style={{ fontWeight: 700 }}>{p}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <TvStandLegs />
          </div>

          {/* ===============================================================
              TV 2 (Middle-Right): CAFÉ & BAKERY
          ================================================================ */}
          <div
            className="tv-unit tv-unit-cafe"
            onClick={() => {
              setDemoIdx(1);
              setDemoOpen(true);
            }}
            style={{ cursor: 'pointer' }}
            title="Click to preview Café & Bakery Menu"
          >
            <div
              style={{
                background: 'linear-gradient(135deg, #F4EAE0 0%, #E7D6C2 100%)',
                borderRadius: '0.35cqw',
                overflow: 'hidden',
                aspectRatio: '16 / 9.8',
                color: '#342318',
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                padding: '1.4cqw 1.8cqw',
              }}
            >
              {/* Subtle botanical corner leaves matching reference */}
              <svg
                viewBox="0 0 60 40"
                fill="none"
                aria-hidden="true"
                style={{ position: 'absolute', top: 0, right: 0, width: '24%', opacity: 0.35 }}
              >
                <path d="M60 0C42 6 28 18 20 36M48 4c-4 9-11 16-21 20M55 14c-6 6-14 10-23 11" stroke="#6E4E37" strokeWidth="1.8" />
              </svg>

              <div style={{ textAlign: 'center', zIndex: 1 }}>
                <div className="tv-display-font" style={{ fontSize: '2.65cqw', fontWeight: 700, color: '#382214', lineHeight: 1 }}>
                  CAFÉ & BAKERY
                </div>
                <div style={{ fontSize: '0.95cqw', color: '#7A5B43', marginTop: '0.2cqw' }}>
                  SMALL-BATCH ESPRESSO & FRESH PASTRIES
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '32% 34% 34%', gap: '1.2cqw', alignItems: 'center', zIndex: 1 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6cqw' }}>
                  <img
                    src="/hero/cafe.jpg"
                    alt="Latte art and croissants"
                    style={{
                      width: '100%',
                      aspectRatio: '1 / 0.95',
                      objectFit: 'cover',
                      borderRadius: '0.8cqw',
                      border: '1px solid rgba(90,60,38,0.22)',
                    }}
                  />
                  <div
                    style={{
                      background: '#6B442A',
                      color: '#FDF8F2',
                      borderRadius: '0.4cqw',
                      padding: '0.45cqw 0.6cqw',
                      fontSize: '0.98cqw',
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontWeight: 700,
                    }}
                  >
                    <span>Morning Box</span>
                    <span>$8.50</span>
                  </div>
                </div>

                <div style={{ fontSize: '1.08cqw' }}>
                  <div className="tv-display-font" style={{ color: '#6B442A', fontWeight: 700, fontSize: '1.3cqw', marginBottom: '0.4cqw' }}>
                    COFFEE
                  </div>
                  {[
                    ['Oat Latte', '$5.75'],
                    ['Cappuccino', '$4.95'],
                    ['Cold Brew', '$5.25'],
                    ['Cortado', '$4.50'],
                    ['Mocha', '$5.95'],
                  ].map(([n, p]) => (
                    <div key={n} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.22cqw 0' }}>
                      <span>{n}</span>
                      <span style={{ fontWeight: 700 }}>{p}</span>
                    </div>
                  ))}
                </div>

                <div style={{ fontSize: '1.08cqw' }}>
                  <div className="tv-display-font" style={{ color: '#6B442A', fontWeight: 700, fontSize: '1.3cqw', marginBottom: '0.4cqw' }}>
                    PASTRIES
                  </div>
                  {[
                    ['Croissant', '$4.25'],
                    ['Almond Roll', '$5.25'],
                    ['Brioche Bun', '$4.95'],
                    ['Berry Scone', '$4.50'],
                    ['Cinnamon Twist', '$4.75'],
                  ].map(([n, p]) => (
                    <div key={n} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.22cqw 0' }}>
                      <span>{n}</span>
                      <span style={{ fontWeight: 700 }}>{p}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <TvStandLegs />
          </div>

          {/* ===============================================================
              TV 3 (Bottom-Left): PIZZERIA & COMBO
          ================================================================ */}
          <div
            className="tv-unit tv-unit-pizza"
            onClick={() => {
              setDemoIdx(2);
              setDemoOpen(true);
            }}
            style={{ cursor: 'pointer' }}
            title="Click to preview Pizzeria & Combo Menu"
          >
            <div
              style={{
                background: '#1B1E23',
                borderRadius: '0.35cqw',
                overflow: 'hidden',
                aspectRatio: '16 / 9.8',
                color: '#FFFFFF',
                position: 'relative',
                padding: '1.4cqw 1.6cqw',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              {/* Corner wood-fired pizzas peeking in from top-right & bottom-left like reference! */}
              <img
                src="/hero/pizza.jpg"
                alt=""
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: '-10%',
                  right: '-7%',
                  width: '26%',
                  aspectRatio: '1 / 1',
                  objectFit: 'cover',
                  borderRadius: '50%',
                  border: '2px solid #2E333B',
                }}
              />
              <img
                src="/hero/pizza.jpg"
                alt="Wood-fired pepperoni pizza"
                style={{
                  position: 'absolute',
                  bottom: '-12%',
                  left: '-6%',
                  width: '31%',
                  aspectRatio: '1 / 1',
                  objectFit: 'cover',
                  borderRadius: '50%',
                  border: '2px solid #2E333B',
                }}
              />

              {/* Centered Header */}
              <div style={{ textAlign: 'center', zIndex: 1 }}>
                <div className="tv-display-font" style={{ fontSize: '2.65cqw', fontWeight: 700, lineHeight: 1 }}>
                  PIZZERIA <span style={{ color: '#F7C325' }}>&</span> COMBO
                </div>
                <div style={{ fontSize: '0.95cqw', color: '#D1D5DB', marginTop: '0.2cqw' }}>
                  STONE-BAKED PIES & FRESH FAMILY DEALS
                </div>
              </div>

              {/* 3 Menu Columns with Red, Gold, and Green Ribbons */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1.1fr 1fr',
                  gap: '1.2cqw',
                  fontSize: '1.02cqw',
                  zIndex: 1,
                }}
              >
                <div>
                  <span
                    style={{
                      display: 'inline-block',
                      background: '#DC2626',
                      padding: '0.2cqw 0.7cqw',
                      borderRadius: '0.25cqw',
                      fontWeight: 800,
                      fontSize: '0.95cqw',
                      marginBottom: '0.4cqw',
                    }}
                  >
                    SPECIALS
                  </span>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.2cqw 0' }}>
                    <span>Pepperoni</span>
                    <span>$19.95</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.2cqw 0' }}>
                    <span>Margherita</span>
                    <span>$18.50</span>
                  </div>
                </div>

                <div>
                  <span
                    style={{
                      display: 'inline-block',
                      background: '#D97706',
                      padding: '0.2cqw 0.7cqw',
                      borderRadius: '0.25cqw',
                      fontWeight: 800,
                      fontSize: '0.95cqw',
                      marginBottom: '0.4cqw',
                    }}
                  >
                    COMBO DEALS
                  </span>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.2cqw 0' }}>
                    <span>2 Pies + Knots</span>
                    <span>$34.99</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.2cqw 0' }}>
                    <span>Slice + Drink</span>
                    <span>$7.99</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.2cqw 0' }}>
                    <span>Family Box</span>
                    <span>$44.99</span>
                  </div>
                </div>

                <div>
                  <span
                    style={{
                      display: 'inline-block',
                      background: '#2EAD6B',
                      padding: '0.2cqw 0.7cqw',
                      borderRadius: '0.25cqw',
                      fontWeight: 800,
                      fontSize: '0.95cqw',
                      marginBottom: '0.4cqw',
                    }}
                  >
                    SIDES
                  </span>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.2cqw 0' }}>
                    <span>Garlic Knots</span>
                    <span>$6.50</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.2cqw 0' }}>
                    <span>Hot Wings</span>
                    <span>$11.95</span>
                  </div>
                </div>
              </div>

              {/* Bottom 4 Circular Deal Stickers shifted right of the corner pizza, just like reference! */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '1.1cqw',
                  zIndex: 1,
                  paddingLeft: '24%',
                }}
              >
                {[
                  { bg: '#F7C325', fg: '#181B20', top: 'COMBO', bot: 'DEAL' },
                  { bg: '#E04F3E', fg: '#FFFFFF', top: '2-PIE', bot: 'DEAL' },
                  { bg: '#2EAD6B', fg: '#FFFFFF', top: 'FRESH', bot: 'COMBO' },
                  { bg: '#E97B2B', fg: '#FFFFFF', top: 'FAMILY', bot: 'DEAL' },
                ].map((b) => (
                  <div
                    key={b.top + b.bot}
                    style={{
                      width: '6.2cqw',
                      height: '6.2cqw',
                      borderRadius: '50%',
                      background: b.bg,
                      color: b.fg,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.92cqw',
                      fontWeight: 900,
                      lineHeight: 1.05,
                      boxShadow: '0 2px 6px rgba(0,0,0,0.35)',
                    }}
                  >
                    <span>{b.top}</span>
                    <span>{b.bot}</span>
                  </div>
                ))}
              </div>
            </div>
            <TvStandLegs />
          </div>
        </div>
      </section>

      {/* =====================================================================
          HOW IT WORKS SECTION (Exact 3-Card Golden Icon Layout from Mockup)
      ====================================================================== */}
      <section id="how-it-works" style={{ padding: '44px 0 68px' }}>
        <div className="container">
          <h2
            style={{
              textAlign: 'center',
              fontSize: 'clamp(1.9rem, 3vw, 2.5rem)',
              fontWeight: 800,
              color: '#22252A',
              margin: '0 0 38px',
              letterSpacing: '-0.02em',
            }}
          >
            How It Works
          </h2>

          <div className="grid-3">
            <div className="card">
              <div className="icon-tile-gold">
                <FileText size={26} strokeWidth={2.2} />
              </div>
              <h3 style={{ margin: '0 0 10px', fontSize: '1.22rem', fontWeight: 800 }}>
                1. Sign In Your Way
              </h3>
              <p style={{ margin: 0, color: 'var(--ink-body)', fontSize: '0.96rem' }}>
                Create your free TI EZMenu account with Email/Password, Google, X, or a biometric Fingerprint Passkey—and
                add backup recovery emails anytime.
              </p>
            </div>

            <div className="card">
              <div className="icon-tile-gold">
                <Pencil size={26} strokeWidth={2.2} />
              </div>
              <h3 style={{ margin: '0 0 10px', fontSize: '1.22rem', fontWeight: 800 }}>
                2. Upload & Name Your Menus
              </h3>
              <p style={{ margin: 0, color: 'var(--ink-body)', fontSize: '0.96rem' }}>
                Upload PNG/JPEG menu boards (up to 10 MB) or 1080p30 H.264 MP4 videos (up to 95 MB), name each menu,
                and play or preview them instantly.
              </p>
            </div>

            <div className="card">
              <div className="icon-tile-gold">
                <Cast size={26} strokeWidth={2.2} />
              </div>
              <h3 style={{ margin: '0 0 10px', fontSize: '1.22rem', fontWeight: 800 }}>
                3. Play on Your TVs
              </h3>
              <p style={{ margin: 0, color: 'var(--ink-body)', fontSize: '0.96rem' }}>
                Pair up to 4 Samsung Smart TVs (2018+) via phone QR code or in-TV remote login. Run auto-looping
                slideshows, 90° vertical menus, or browse grids.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          BUSINESS & PLATFORM QUICK FACTS (From TI EZMenu Build Plan Doc)
      ====================================================================== */}
      <section
        id="features"
        style={{
          background: '#F8F9FB',
          padding: '68px 0',
          borderTop: '1px solid #EEF0F4',
          borderBottom: '1px solid #EEF0F4',
        }}
      >
        <div className="container">
          <div style={{ textAlign: 'center', marginBottom: 40 }}>
            <span className="badge badge-gold" style={{ marginBottom: 10 }}>
              TI EZMenu Quick Facts
            </span>
            <h2 style={{ fontSize: 'clamp(1.8rem, 2.8vw, 2.35rem)', margin: '0 0 10px', fontWeight: 800 }}>
              Built for Real Restaurant & Retail TVs
            </h2>
            <p style={{ color: 'var(--ink-body)', maxWidth: 640, margin: '0 auto' }}>
              Engineered on Cloudflare global edge storage and native Samsung Tizen 4.0+ so your digital menus run crisp
              and uninterrupted all day.
            </p>
          </div>

          <div className="grid-4" style={{ marginBottom: 24 }}>
            <div className="card" style={{ padding: 24 }}>
              <div style={{ fontSize: '2.1rem', fontWeight: 900, color: '#D99B00', lineHeight: 1.1, marginBottom: 6 }}>
                4 Screens
              </div>
              <div style={{ fontWeight: 800, marginBottom: 6 }}>Included Per Account</div>
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--ink-body)' }}>
                Independently control Breakfast, Lunch, Bar, or Drive-Thru menus across up to 4 TV displays.
              </p>
            </div>

            <div className="card" style={{ padding: 24 }}>
              <div style={{ fontSize: '2.1rem', fontWeight: 900, color: '#D99B00', lineHeight: 1.1, marginBottom: 6 }}>
                95 MB
              </div>
              <div style={{ fontWeight: 800, marginBottom: 6 }}>Max 1080p30 Video</div>
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--ink-body)' }}>
                Play smooth H.264 MP4 promo & motion menus up to 1920×1080 (or vertical 1080×1920) at 30 fps.
              </p>
            </div>

            <div className="card" style={{ padding: 24 }}>
              <div style={{ fontSize: '2.1rem', fontWeight: 900, color: '#D99B00', lineHeight: 1.1, marginBottom: 6 }}>
                10 MB
              </div>
              <div style={{ fontWeight: 800, marginBottom: 6 }}>Max Menu Image</div>
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--ink-body)' }}>
                Upload sharp PNG or JPEG menu boards with per-image timers (3–300s) and 1-click 1920px auto-resize.
              </p>
            </div>

            <div className="card" style={{ padding: 24 }}>
              <div style={{ fontSize: '2.1rem', fontWeight: 900, color: '#D99B00', lineHeight: 1.1, marginBottom: 6 }}>
                1 GB / 100
              </div>
              <div style={{ fontWeight: 800, marginBottom: 6 }}>Cloud Storage & Files</div>
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--ink-body)' }}>
                Store up to 100 named menu files per account with immutable global CDN caching and offline resilience.
              </p>
            </div>
          </div>

          <div className="grid-3">
            <div className="card" style={{ padding: 24 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <Tv size={20} color="#D99B00" />
                <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Samsung Smart TV App (2018+)</h3>
              </div>
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--ink-body)' }}>
                Native packaged Tizen app (<code>Tiezmenu00.TIEZMenu</code>) for 2018+ Samsung TVs plus an instant{' '}
                <code>/tv</code> browser player for any screen.
              </p>
            </div>

            <div className="card" style={{ padding: 24 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <Layers size={20} color="#D99B00" />
                <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Loop, Browse & 90° Portrait</h3>
              </div>
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--ink-body)' }}>
                Auto-cycle slides with cross-fade transitions, pick slides with the TV remote in Browse Mode, or rotate
                90° for vertically mounted TVs.
              </p>
            </div>

            <div className="card" style={{ padding: 24 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <ShieldCheck size={20} color="#D99B00" />
                <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Flexible Account Security</h3>
              </div>
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--ink-body)' }}>
                Switch freely between Google, X, Fingerprint Passkey, and Email/Password sign-in, with verified backup
                emails and instant TV unpairing.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          TEMPLATES & MEDIA SPECIFICATIONS + PRICING
      ====================================================================== */}
      <section id="templates" style={{ padding: '68px 0 36px' }}>
        <div className="container">
          <div className="grid-2" style={{ marginBottom: 56 }}>
            <div className="card">
              <div className="icon-tile-gold" style={{ width: 48, height: 48, marginBottom: 14 }}>
                <ImageIcon size={22} />
              </div>
              <h3 style={{ margin: '0 0 10px', fontSize: '1.25rem' }}>Menu Image Specifications</h3>
              <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--ink-body)', lineHeight: 1.8, fontSize: '0.94rem' }}>
                <li>
                  <strong>Supported Formats:</strong> PNG or JPEG (verified by file magic bytes)
                </li>
                <li>
                  <strong>Max File Size:</strong> 10 MB
                </li>
                <li>
                  <strong>Ideal Dimensions:</strong> 1920×1080 landscape or 1080×1920 portrait
                </li>
                <li>
                  <strong>Smart Resize:</strong> Prompts 1-click browser resize above 1920 px; max 4096 px
                </li>
                <li>
                  <strong>Display Duration:</strong> Default 10s per slide (configurable 3–300s per screen)
                </li>
              </ul>
            </div>

            <div className="card">
              <div className="icon-tile-gold" style={{ width: 48, height: 48, marginBottom: 14 }}>
                <Film size={22} />
              </div>
              <h3 style={{ margin: '0 0 10px', fontSize: '1.25rem' }}>Menu Video Specifications</h3>
              <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--ink-body)', lineHeight: 1.8, fontSize: '0.94rem' }}>
                <li>
                  <strong>Format & Codec:</strong> H.264 (<code>avc1</code>) inside MP4 container
                </li>
                <li>
                  <strong>Max File Size:</strong> 95 MB
                </li>
                <li>
                  <strong>Max Resolution:</strong> 1920×1080 landscape or 1080×1920 portrait
                </li>
                <li>
                  <strong>Frame Rate:</strong> Up to 30 fps (29.97 & 30 pass; 60 fps & HEVC rejected)
                </li>
                <li>
                  <strong>Run Time in 95 MB:</strong> ~3 min @ 4 Mbps, ~2m 5s @ 6 Mbps, ~95s @ 8 Mbps
                </li>
              </ul>
            </div>
          </div>

          {/* Launch Pricing Banner */}
          <div
            id="pricing"
            className="card card-gold"
            style={{
              background: 'linear-gradient(135deg, #FFFDF7 0%, #FFF7DC 100%)',
              padding: '40px 36px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 28,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ maxWidth: 620 }}>
              <span className="badge badge-gold" style={{ marginBottom: 10 }}>
                Launch Pricing
              </span>
              <h2 style={{ margin: '0 0 8px', fontSize: '2rem', fontWeight: 800 }}>
                $0 Free Launch Plan — Everything Included
              </h2>
              <p style={{ margin: '0 0 14px', color: 'var(--ink-body)', fontSize: '1rem' }}>
                Launch up to 4 digital menu TVs with 1 GB of HD image & video storage completely free.
              </p>
              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: '0.9rem', fontWeight: 600 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <CheckCircle2 size={16} color="#16A34A" /> 4 Paired TV Screens
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <CheckCircle2 size={16} color="#16A34A" /> 100 Named Menus (1 GB)
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <CheckCircle2 size={16} color="#16A34A" /> Samsung TV App + Web Player
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <Link to={user ? '/app' : '/signup'} className="btn btn-gold btn-lg">
                {user ? 'Go to Dashboard' : 'Get Started Free'}
              </Link>
              <a href="/tv" target="_blank" rel="noreferrer" className="btn btn-outline-dark btn-lg">
                Launch /tv Player <ExternalLink size={16} />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          INTERACTIVE WATCH DEMO MODAL
      ====================================================================== */}
      {demoOpen && (
        <div className="modal-backdrop" onClick={() => setDemoOpen(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                marginBottom: 18,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {DEMO_BOARDS.map((b, i) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setDemoIdx(i)}
                    className={`btn btn-sm ${demoIdx === i ? 'btn-gold' : 'btn-outline'}`}
                  >
                    <Play size={13} /> {b.name}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setPortraitMode((p) => !p)}
                  className="btn btn-outline btn-sm"
                >
                  <RotateCw size={14} /> {portraitMode ? 'Portrait 9:16 TV' : 'Landscape 16:9 TV'}
                </button>
                <a href="/tv" target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
                  Open Real /tv Player <ExternalLink size={13} />
                </a>
                <button type="button" onClick={() => setDemoOpen(false)} className="btn btn-ghost btn-sm">
                  <X size={16} />
                </button>
              </div>
            </div>

            <div
              style={{
                border: '10px solid #1C1F24',
                borderRadius: 14,
                overflow: 'hidden',
                background: activeDemo.bg,
                color: activeDemo.text,
                maxWidth: portraitMode ? 420 : '100%',
                margin: '0 auto',
                boxShadow: '0 20px 50px rgba(0,0,0,0.35)',
                display: 'grid',
                gridTemplateColumns: portraitMode ? '1fr' : '38% 62%',
              }}
            >
              <img
                src={activeDemo.image}
                alt={activeDemo.name}
                style={{
                  width: '100%',
                  height: portraitMode ? 220 : '100%',
                  minHeight: portraitMode ? 220 : 340,
                  objectFit: 'cover',
                }}
              />
              <div style={{ padding: 26 }}>
                <div style={{ fontSize: '1.65rem', fontWeight: 900, marginBottom: 4 }}>{activeDemo.name}</div>
                <div style={{ fontSize: '0.86rem', opacity: 0.78, marginBottom: 20 }}>{activeDemo.subtitle}</div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: portraitMode ? '1fr' : '1fr 1fr',
                    gap: 20,
                  }}
                >
                  {activeDemo.cols.map((col) => (
                    <div key={col.title}>
                      <div
                        style={{
                          fontSize: '0.78rem',
                          fontWeight: 800,
                          letterSpacing: '0.08em',
                          color: activeDemo.accent,
                          marginBottom: 10,
                        }}
                      >
                        {col.title}
                      </div>
                      {col.items.map(([label, price]) => (
                        <div
                          key={label}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: 10,
                            padding: '7px 0',
                            borderBottom: '1px solid rgba(128,128,128,0.2)',
                            fontSize: '0.9rem',
                            fontWeight: 600,
                          }}
                        >
                          <span>{label}</span>
                          <span style={{ color: activeDemo.accent, fontWeight: 800 }}>{price}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
