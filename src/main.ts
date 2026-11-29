import './styles.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { TOUR_ROOMS, type TourRoom } from './palette';
import { EstateScene } from './scene/EstateScene';

gsap.registerPlugin(ScrollTrigger);

declare global {
  interface Window {
    __VILLA_SOLENNE__?: {
      getState: () => {
        room: string;
        scrollProgress: number;
        calls: number;
        triangles: number;
        dpr: number;
      };
      scrollToFraction: (fraction: number) => void;
    };
  }
}

function bootstrap(): void {
  const canvas = document.getElementById('webgl-canvas') as HTMLCanvasElement | null;
  if (!canvas) throw new Error('Missing #webgl-canvas element');

  // 1. Initialize Walkable 3D Residence
  const estateScene = new EstateScene(canvas);

  // 2. Crisp Zero-Lag Lenis Smooth Scroll
  const lenis = new Lenis({
    lerp: 0.14,
    wheelMultiplier: 1.05,
    smoothWheel: true,
  });

  // 3. Cache DOM References Once (Zero repeated queries in frame loop)
  const progressBar = document.getElementById('scroll-progress-bar') as HTMLElement;
  const hudRoom = document.getElementById('hud-room') as HTMLElement;
  const hudElevation = document.getElementById('hud-elevation') as HTMLElement;
  const compassContainer = document.getElementById('room-compass-buttons') as HTMLElement;
  const contactForm = document.getElementById('contact-form') as HTMLFormElement;
  const contactStatus = document.getElementById('contact-status') as HTMLElement;

  const compassButtons = new Map<string, HTMLButtonElement>();
  const navLinks = Array.from(
    document.querySelectorAll<HTMLAnchorElement>('.nav-links a[data-room-target]')
  );

  // Cached scroll height (updated ONLY on resize / fonts ready — ZERO layout reads per frame!)
  let cachedMaxScroll = 1;
  function recomputeMaxScroll(): void {
    cachedMaxScroll = Math.max(
      document.documentElement.scrollHeight - window.innerHeight,
      1
    );
  }
  recomputeMaxScroll();
  window.addEventListener('resize', recomputeMaxScroll, { passive: true });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(recomputeMaxScroll);
  }

  function glideToFraction(fraction: number): void {
    recomputeMaxScroll();
    const clamped = Math.min(Math.max(fraction, 0), 1);
    lenis.scrollTo(cachedMaxScroll * clamped, { duration: 1.35 });
  }

  // 4. Populate Bottom Architectural Room-Tour Compass Bar
  for (const room of TOUR_ROOMS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'compass-btn';
    btn.dataset.roomId = room.id;
    btn.innerHTML = `<span class="compass-dot" aria-hidden="true"></span><span>${room.navLabel}</span>`;
    btn.addEventListener('click', () => {
      glideToFraction(room.targetProgress);
    });
    compassContainer.appendChild(btn);
    compassButtons.set(room.id, btn);
  }

  // 5. Wire Navbar & Hero Room-Jump Buttons
  document.querySelectorAll<HTMLElement>('[data-room-target]').forEach((el) => {
    el.addEventListener('click', (e) => {
      const targetStr = el.dataset.roomTarget;
      if (targetStr === undefined) return;
      e.preventDefault();
      glideToFraction(parseFloat(targetStr));
    });
  });

  // 6. Real Estate Contact / Private Viewing Inquiry Form
  contactForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const nameInput = document.getElementById('lead-name') as HTMLInputElement;
    const emailInput = document.getElementById('lead-email') as HTMLInputElement;
    const typeSelect = document.getElementById('lead-type') as HTMLSelectElement;

    const name = nameInput.value.trim();
    const email = emailInput.value.trim();

    if (!name || !email || !emailInput.checkValidity()) {
      contactStatus.classList.add('is-error');
      contactStatus.textContent =
        'PLEASE PROVIDE YOUR FULL NAME AND A VALID EMAIL ADDRESS.';
      if (!name) nameInput.focus();
      else emailInput.focus();
      return;
    }

    contactStatus.classList.remove('is-error');
    contactStatus.textContent = `THANK YOU, ${name.toUpperCase()} · ${typeSelect.value.toUpperCase()} INQUIRY REGISTERED FOR ${email.toUpperCase()}. ELENA MARCHETTI WILL RESPOND SHORTLY.`;
    contactForm.reset();
  });

  // 7. Subtle GPU-only GSAP ScrollTrigger Reveals for Interior Tour Cards
  const roomCards = gsap.utils.toArray<HTMLElement>('.room-card');
  for (const card of roomCards) {
    gsap.fromTo(
      card,
      { autoAlpha: 0.15, y: 26 },
      {
        autoAlpha: 1,
        y: 0,
        duration: 0.6,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: card,
          start: 'top 86%',
          end: 'top 52%',
          scrub: 0.3,
        },
      }
    );
  }

  // 8. Dirty-Checked HUD State
  let lastProgressRounded = -1;
  let activeRoomId = '';
  let currentScrollFraction = 0;

  function resolveActiveRoom(progress: number): TourRoom {
    for (let i = 0; i < TOUR_ROOMS.length; i++) {
      const r = TOUR_ROOMS[i];
      if (progress >= r.rangeStart && progress < r.rangeEnd) {
        return r;
      }
    }
    return TOUR_ROOMS[TOUR_ROOMS.length - 1];
  }

  function applyActiveRoomUI(room: TourRoom): void {
    hudRoom.textContent = room.indexLabel;
    hudElevation.textContent = room.elevationReadout;

    for (const [id, btn] of compassButtons) {
      btn.classList.toggle('is-active', id === room.id);
    }

    navLinks.forEach((link) => {
      const match = link.getAttribute('href') === room.sectionSelector;
      link.classList.toggle('is-active', match);
    });
  }

  applyActiveRoomUI(TOUR_ROOMS[0]);
  activeRoomId = TOUR_ROOMS[0].id;

  // 9. SINGLE UNIFIED MASTER LOOP (gsap.ticker — ZERO separate requestAnimationFrame!)
  gsap.ticker.lagSmoothing(0);
  let lastTickSec = performance.now() * 0.001;

  gsap.ticker.add((timeSec: number) => {
    const nowSec = performance.now() * 0.001;
    const dt = Math.max(nowSec - lastTickSec, 0.0001);
    lastTickSec = nowSec;

    // Drive Lenis & ScrollTrigger inside the master ticker
    lenis.raf(timeSec * 1000);
    ScrollTrigger.update();

    const progress = Math.min(Math.max(lenis.scroll / cachedMaxScroll, 0), 1);
    currentScrollFraction = progress;

    // Drive 3D House Tour Scene
    estateScene.setScrollProgress(progress);
    estateScene.update(dt, timeSec);

    // Zero-thrash dirty-checked progress bar (GPU scaleX only)
    const rounded = Math.round(progress * 2000) / 2000;
    if (rounded !== lastProgressRounded) {
      lastProgressRounded = rounded;
      progressBar.style.transform = `scaleX(${rounded})`;
    }

    // Dirty-checked room HUD updates
    const room = resolveActiveRoom(progress);
    if (room.id !== activeRoomId) {
      activeRoomId = room.id;
      applyActiveRoomUI(room);
    }
  });

  // Expose debug handle for inspection
  window.__VILLA_SOLENNE__ = {
    getState: () => {
      const info = estateScene.getDebugInfo();
      return {
        room: activeRoomId,
        scrollProgress: currentScrollFraction,
        calls: info.calls,
        triangles: info.triangles,
        dpr: info.dpr,
      };
    },
    scrollToFraction: (fraction: number) => {
      recomputeMaxScroll();
      lenis.scrollTo(cachedMaxScroll * Math.min(Math.max(fraction, 0), 1), {
        immediate: true,
      });
    },
  };
}

bootstrap();
