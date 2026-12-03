(function() {
  // Respect users who've asked for reduced motion — several features below
  // check this before animating anything.
  const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Desktop-with-a-mouse only — touch devices don't get cursor-reactive effects.
  const hasFinePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const homeSection = document.getElementById('home');

  /* ---- Theme toggle (dark is default; light is opt-in and remembered) ---- */
  (function initThemeToggle() {
    const toggles = Array.from(document.querySelectorAll('.js-theme-toggle'));
    if (!toggles.length) return;
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');

    function applyState(isLight) {
      toggles.forEach((toggle) => {
        toggle.setAttribute('aria-pressed', isLight ? 'true' : 'false');
        toggle.setAttribute('aria-label', isLight ? 'Switch to dark mode' : 'Switch to light mode');
      });
      if (metaThemeColor) metaThemeColor.setAttribute('content', isLight ? '#e8edf2' : '#050a14');
    }

    // The inline head script already set data-theme before paint if needed —
    // this just syncs the buttons/meta to whatever ended up applied.
    applyState(document.documentElement.getAttribute('data-theme') === 'light');

    toggles.forEach((toggle) => {
      toggle.addEventListener('click', () => {
        const isLight = document.documentElement.getAttribute('data-theme') === 'light';
        if (isLight) {
          document.documentElement.removeAttribute('data-theme');
        } else {
          document.documentElement.setAttribute('data-theme', 'light');
        }
        applyState(!isLight);
        try { localStorage.setItem('theme', isLight ? 'dark' : 'light'); } catch (e) {}
      });
    });
  })();

  /* ---- Preloader ---- */
  function hidePreloader() {
    const preloader = document.getElementById('preloader');
    if (!preloader) return;
    preloader.classList.add('loaded');
    preloader.addEventListener('transitionend', () => preloader.remove(), { once: true });
  }
  // Hide as soon as the DOM is parsed rather than waiting for every image
  // and web font to finish downloading — the page is already interactive
  // and visually complete at that point, so waiting on 'load' just adds
  // dead time in front of a page that's ready to show.
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', hidePreloader);
  } else {
    hidePreloader();
  }
  // Safety net in case something above never fires.
  setTimeout(hidePreloader, 1200);

  /* ---- Scroll progress bar ---- */
  const scrollProgressBar = document.getElementById('scroll-progress-bar');
  if (scrollProgressBar) {
    let progressRaf = null;
    const updateScrollProgress = () => {
      progressRaf = null;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? (window.scrollY / docHeight) * 100 : 0;
      scrollProgressBar.style.width = pct + '%';
    };
    const requestProgressUpdate = () => {
      if (progressRaf === null) progressRaf = requestAnimationFrame(updateScrollProgress);
    };
    window.addEventListener('scroll', requestProgressUpdate, { passive: true });
    window.addEventListener('resize', requestProgressUpdate);
    updateScrollProgress();
  }

  /* ---- Particles ---- */
  const canvas = document.getElementById('particles-canvas');
  const ctx = canvas ? canvas.getContext('2d') : null;
  let particles = [];
  const CONNECT_RADIUS = 150; // how close the cursor needs to be to "grab" a particle
  const mouse = { x: 0, y: 0, active: false };

  if (canvas && ctx && !prefersReducedMotion) {
    // Small/touch screens get fewer particles and skip the O(n^2)
    // connecting-line pass below — that pass is by far the most
    // expensive part of every frame, and touch devices never see the
    // cursor-linking effect it exists for anyway.
    const isSmallScreen = window.matchMedia('(max-width: 700px)').matches;
    const lowPower = isSmallScreen || !hasFinePointer;
    const PARTICLE_COUNT = lowPower ? 20 : 50;
    const DRAW_CONNECTIONS = !lowPower;

    function resize() {
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
    }
    let resizeRaf = null;
    window.addEventListener('resize', () => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(resize);
    });
    resize();

    // Track the cursor relative to the canvas so nearby particles can
    // draw a connecting line to it, like the star field is reaching for
    // the mouse. Desktop pointer only — skipped on touch.
    if (homeSection && hasFinePointer) {
      homeSection.addEventListener('mousemove', (e) => {
        const rect = canvas.getBoundingClientRect();
        mouse.x = e.clientX - rect.left;
        mouse.y = e.clientY - rect.top;
        mouse.active = true;
      }, { passive: true });
      homeSection.addEventListener('mouseleave', () => { mouse.active = false; });
    }

    function Particle() {
      this.x = Math.random() * canvas.width;
      this.y = Math.random() * canvas.height;
      this.vx = (Math.random() - 0.5) * 0.4;
      this.vy = (Math.random() - 0.5) * 0.4;
      this.r = Math.random() * 2 + 0.5;
      this.a = Math.random() * 0.5 + 0.1;
    }
    for (let i = 0; i < PARTICLE_COUNT; i++) particles.push(new Particle());

    // The loop only ever runs while the hero is actually on screen and the
    // tab is in the foreground — no point animating a canvas nobody can see.
    let rafId = null;
    let heroVisible = true;

    function drawParticles() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach(p => {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > canvas.width) p.vx *= -1;
        if (p.y < 0 || p.y > canvas.height) p.vy *= -1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(0,212,255,${p.a})`;
        ctx.fill();
      });
      // lines between nearby particles — skipped on low-power/touch devices
      if (DRAW_CONNECTIONS) {
        for (let i = 0; i < particles.length; i++) {
          for (let j = i+1; j < particles.length; j++) {
            const dx = particles[i].x - particles[j].x;
            const dy = particles[i].y - particles[j].y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            if (dist < 110) {
              ctx.beginPath();
              ctx.moveTo(particles[i].x, particles[i].y);
              ctx.lineTo(particles[j].x, particles[j].y);
              ctx.strokeStyle = `rgba(0,212,255,${0.12 * (1 - dist/110)})`;
              ctx.lineWidth = 0.8;
              ctx.stroke();
            }
          }
        }
      }
      // connect nearby particles to the cursor, and give it its own glowing node
      if (mouse.active) {
        particles.forEach(p => {
          const dx = p.x - mouse.x;
          const dy = p.y - mouse.y;
          const dist = Math.sqrt(dx*dx + dy*dy);
          if (dist < CONNECT_RADIUS) {
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(mouse.x, mouse.y);
            ctx.strokeStyle = `rgba(0,212,255,${0.4 * (1 - dist/CONNECT_RADIUS)})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        });
        ctx.beginPath();
        ctx.arc(mouse.x, mouse.y, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,212,255,.9)';
        ctx.shadowColor = 'rgba(0,212,255,.8)';
        ctx.shadowBlur = 8;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      rafId = requestAnimationFrame(drawParticles);
    }

    function startParticles() {
      if (rafId === null && heroVisible && !document.hidden) rafId = requestAnimationFrame(drawParticles);
    }
    function stopParticles() {
      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
    }

    if (homeSection && 'IntersectionObserver' in window) {
      const particlesObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          heroVisible = entry.isIntersecting;
          heroVisible ? startParticles() : stopParticles();
        });
      }, { threshold: 0 });
      particlesObserver.observe(homeSection);
    }
    document.addEventListener('visibilitychange', () => {
      document.hidden ? stopParticles() : startParticles();
    });

    startParticles();
  }

  /* ---- Typewriter ---- */
  const roles = [
    'Web Developer',
    'Front-End Developer',
    'WordPress Developer',
    'AI-Assisted Developer'
  ];
  const typedEl = document.querySelector('.typed-text');
  let roleIdx = 0, charIdx = 0, deleting = false;
  function typeLoop() {
    const current = roles[roleIdx];
    if (!deleting) {
      typedEl.textContent = current.slice(0, ++charIdx);
      if (charIdx === current.length) { deleting = true; setTimeout(typeLoop, 1800); return; }
    } else {
      typedEl.textContent = current.slice(0, --charIdx);
      if (charIdx === 0) { deleting = false; roleIdx = (roleIdx + 1) % roles.length; }
    }
    setTimeout(typeLoop, deleting ? 50 : 90);
  }
  typeLoop();

  /* ---- Scroll hint (hero) ---- */
  const scrollHintBtn = document.getElementById('scroll-hint-btn');
  if (scrollHintBtn) {
    scrollHintBtn.addEventListener('click', () => {
      const target = document.getElementById('about');
      if (target) target.scrollIntoView({ behavior: 'smooth' });
    });
    // Fade out once the hero is mostly scrolled past, fade back in if scrolled to top.
    const heroObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        scrollHintBtn.classList.toggle('is-hidden', entry.intersectionRatio < 0.6);
      });
    }, { threshold: [0, 0.6, 1] });
    if (homeSection) heroObserver.observe(homeSection);
  }

  /* ---- Hero cursor glow (desktop mouse only) ---- */
  const heroGlow = document.getElementById('hero-cursor-glow');
  if (homeSection && heroGlow && hasFinePointer && !prefersReducedMotion) {
    homeSection.addEventListener('mousemove', (e) => {
      const rect = homeSection.getBoundingClientRect();
      heroGlow.style.left = (e.clientX - rect.left) + 'px';
      heroGlow.style.top = (e.clientY - rect.top) + 'px';
    });
  }

  /* ---- Custom cursor: small dot + trailing ring (desktop mouse only) ---- */
  const cursorDot = document.getElementById('cursor-dot');
  const cursorRing = document.getElementById('cursor-ring');
  if (cursorDot && cursorRing && hasFinePointer && !prefersReducedMotion) {
    document.addEventListener('mousemove', (e) => {
      cursorDot.style.left = e.clientX + 'px';
      cursorDot.style.top = e.clientY + 'px';
      cursorRing.style.left = e.clientX + 'px';
      cursorRing.style.top = e.clientY + 'px';
    });
    // Delegated so it also covers portfolio/certificate cards, which are
    // rendered after this script runs and keep growing via "Load More".
    const CURSOR_HOVER_TARGETS = 'a, button, label, .filter-pill, .portfolio-card, .cert-card';
    document.addEventListener('mouseover', (e) => {
      if (e.target.closest(CURSOR_HOVER_TARGETS)) cursorRing.classList.add('hover');
    });
    document.addEventListener('mouseout', (e) => {
      if (e.target.closest(CURSOR_HOVER_TARGETS)) cursorRing.classList.remove('hover');
    });
  } else if (cursorDot && cursorRing) {
    cursorDot.remove();
    cursorRing.remove();
  }

  /* ---- Hamburger ---- */
  const hamburger = document.getElementById('hamburger-btn');
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  const hasSidebarUI = !!(hamburger && sidebar && overlay);

  function openSidebar() {
    if (!hasSidebarUI) return;
    sidebar.classList.add('open');
    overlay.classList.add('visible');
    hamburger.classList.add('open');
    hamburger.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  }
  function closeSidebar() {
    if (!hasSidebarUI) return;
    sidebar.classList.remove('open');
    overlay.classList.remove('visible');
    hamburger.classList.remove('open');
    hamburger.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  }

  if (hasSidebarUI) {
    hamburger.addEventListener('click', () => {
      sidebar.classList.contains('open') ? closeSidebar() : openSidebar();
    });
    overlay.addEventListener('click', closeSidebar);

    /* Close the sidebar on Escape as well, for keyboard users. */
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && sidebar.classList.contains('open')) closeSidebar();
    });

    /* Reset sidebar/overlay state if the viewport crosses back over the
       mobile breakpoint (e.g. rotating a device or leaving responsive mode
       mid-session), so the overlay/blur doesn't get stuck open. */
    window.addEventListener('resize', () => {
      if (window.innerWidth > 1024 && sidebar.classList.contains('open')) {
        closeSidebar();
      }
    });
  }

  /* ---- Active nav on scroll (IntersectionObserver) ---- */
  const navItems = document.querySelectorAll('.side-nav ul li[data-section]');
  const sections = document.querySelectorAll('section[id], #home');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const id = entry.target.id;
        navItems.forEach(li => {
          li.classList.toggle('active', li.dataset.section === id);
        });
      }
    });
  }, { threshold: 0.4 });
  sections.forEach(s => observer.observe(s));

  /* Close sidebar on nav link click (mobile) */
  document.querySelectorAll('.side-nav a').forEach(a => {
    a.addEventListener('click', () => {
      if (window.innerWidth <= 1024) closeSidebar();
    });
  });

  /* ---- Scroll fade-up ---- */
  const fadeEls = document.querySelectorAll('.fade-up');
  const fadeObs = new IntersectionObserver((entries) => {
    entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
  }, { threshold: 0.12 });
  fadeEls.forEach(el => fadeObs.observe(el));

  /* ---- Image loading shimmer: pause the animated background once the
     real photo has decoded, so it isn't running invisibly forever. ---- */
  document.querySelectorAll('.portfolio-img, .about-photo-wrap img').forEach(img => {
    if (img.complete) img.classList.add('img-loaded');
    else img.addEventListener('load', () => img.classList.add('img-loaded'), { once: true });
  });

  /* ---- Back to top ---- */
  const backTop = document.getElementById('back-top');
  if (backTop) {
    window.addEventListener('scroll', () => {
      backTop.classList.toggle('visible', window.scrollY > 400);
    }, { passive: true });
    backTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }

  /* ---- Resume modal ---- */
  const resumeModal = document.getElementById('resume-modal');
  const modalCloseBtn = document.getElementById('modal-close-btn');

  if (resumeModal) {
    function openResumeModal(e) {
      if (e) e.preventDefault();
      resumeModal.classList.add('open');
      document.body.style.overflow = 'hidden';
    }
    function closeResumeModal() {
      resumeModal.classList.remove('open');
      document.body.style.overflow = '';
    }

    document.querySelectorAll('.sidebar-resume-btn').forEach(el => {
      el.addEventListener('click', openResumeModal);
    });
    if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeResumeModal);
    resumeModal.addEventListener('click', function(e) {
      if (e.target === this) closeResumeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && resumeModal.classList.contains('open')) closeResumeModal();
    });
  }

/* ---- Portfolio: data-driven project grid ---- */
  // Add as many projects as you have — just extend this array.
  // img: screenshot path · alt: image alt text · title: display label for the link
  // url: live site link · desc: 1-2 sentence summary of the work · tools: array of tags
  // category: one of — Retail & Catalog · Brand & Marketing · Utilities & Infrastructure ·
  //           Civic & Community · Education · Systems & Tools · Travel & Tourism · Game Dev
  const PROJECTS = [
    {
      img: 'images/infinite-skincare.webp',
      alt: 'INFINITE Skincare — marketing site for a Korean-inspired skincare brand',
      title: 'INFINITE Skincare',
      url: 'https://infiniteskincare.infinityfreeapp.com/',
      category: 'Brand & Marketing',
      desc: 'Marketing site for a Korean-inspired skincare brand spanning four product lines — White, Vida, O\u2019Lamour and Wellness — built around a real-customer testimonials wall (photo and video) instead of stock photography.',
      tools: ['HTML', 'CSS', 'JavaScript']
    },
    {
      img: 'images/soft-sweet-cakes.webp',
      alt: 'Soft & Sweet Cakes - Kawaii Bakery in Cebu',
      title: 'Soft & Sweet Cakes',
      url: 'https://soft-and-sweet-cakes.onrender.com/',
      category: 'Brand & Marketing',
      desc: 'Pastel kawaii-themed bakery site for a Cebu-based cake shop, built around a soft, playful visual identity with treat galleries, delivery info, and branch/contact details.',
      tools: ['HTML', 'CSS', 'JavaScript']
    },
    {
      img: 'images/lob.webp',
      alt: 'Bayanihan LOB-DP',
      title: 'Localized Online Bayanihan for Disaster Preparedness',
      url: 'https://localized-online-bayanihan.infinityfree.me/',
      category: 'Civic & Community',
      desc: 'Community disaster-preparedness platform built to help local groups coordinate emergency response, with a Philippine-inspired visual system across the public-facing site.',
      tools: ['PHP', 'MySQL', 'HTML', 'CSS', 'JavaScript']
    },
    {
      img: 'images/tuburan-graduate-tracer.webp',
      alt: 'Tuburan Graduate Tracer - Alumni Tracking & Community Platform',
      title: 'Tuburan Graduate Tracer',
      url: 'https://tuburan-graduate-tracer.ifree.page/',
      category: 'Systems & Tools',
      desc: 'Alumni tracking and community platform for graduates — career/job postings, event RSVPs, a community forum, a photo gallery, and an admin dashboard with live employment outcome reporting.',
      tools: ['PHP', 'MySQL', 'HTML', 'CSS', 'JavaScript']
    },
    {
      img: 'images/bsit.webp',
      alt: 'BSIT Department - CEBU TECH. UNIVERSITY',
      title: 'BSIT Department - CEBU TECH. UNIVERSITY',
      url: 'https://bsit-ctu-tuburan.onrender.com/',
      category: 'Education',
      desc: 'Front-end development and maintenance for a university-scale website, translating design updates into responsive, cross-browser pages for thousands of daily visitors.',
      tools: ['HTML', 'CSS', 'JavaScript']
    },
    {
      img: 'images/wccis.webp',
      alt: 'WCCIS — Web-Based College Course Information System',
      title: 'WCCIS — Web-Based College Course Information System',
      url: 'https://wccis.freedev.app/',
      category: 'Systems & Tools',
      desc: 'Strand and course recommendation system for Senior High students — profiles interests, skills, and grades, then matches against the entry criteria a guidance office sets for every strand and course, with an admin console for editing those criteria.',
      tools: ['PHP', 'MySQL', 'HTML', 'CSS', 'JavaScript']
    },
    {
      img: 'images/tank-battle.webp',
      alt: 'Tank Battle: Retro Edition — Vibe-Coded with Cursor AI',
      title: 'Tank Battle: Retro Edition — Vibe-Coded with Cursor AI',
      url: 'https://tank-battle-retro.onrender.com/',
      category: 'Game Dev',
      desc: 'A rapid AI-assisted coding experiment turning a game concept into a playable retro tank battle — built with Cursor AI to explore fast ideation and playful UI over traditional dev cycles.',
      tools: ['HTML', 'CSS', 'JavaScript', 'Cursor AI']
    },
    {
      img: 'images/classic-games.webp',
      alt: 'Classic Games — an online arcade of 11 timeless browser games',
      title: 'Classic Games',
      url: 'https://islandcoder3.github.io/classic-games/',
      category: 'Game Dev',
      desc: 'An online arcade of 11 timeless browser games — Tetris, Chess, Snake, Minesweeper, and more — with favorites, high scores, and CPU opponents, all saved locally with no account needed.',
      tools: ['HTML', 'CSS', 'JavaScript']
    },
    {
      img: 'images/umbra-css.webp',
      alt: 'Umbra — ready-made CSS designs you can copy',
      title: 'Umbra — Ready-Made CSS Designs',
      url: 'https://islandcoder3.github.io/umbra-css/',
      category: 'Systems & Tools',
      desc: 'A gallery of ready-made CSS designs where you pick a style and copy the plain CSS, plus a studio of generators for building your own.',
      tools: ['HTML', 'CSS', 'JavaScript']
    },
    {
      img: 'images/ec-travel.webp',
      alt: 'EC Travel - Adventure Tours & Boarding Passes to Somewhere New',
      title: 'EC Travel',
      url: 'https://ec-travel.onrender.com/',
      category: 'Travel & Tourism',
      desc: 'A full "boarding pass" themed travel booking experience — per-person pricing, trip stats, and a rich reservation flow.',
      tools: ['HTML', 'CSS', 'JavaScript']
    },
    {
      img: 'images/tour-and-travel.webp',
      alt: 'Tour and Travel Guide',
      title: 'Tour and Travel Guide',
      url: 'https://tour-and-travel-website-ugg3.onrender.com/',
      category: 'Travel & Tourism',
      desc: 'Adventure tour booking site with a reservation form, destination packages, filterable gallery, and customer reviews for a small-group travel outfit.',
      tools: ['HTML', 'CSS', 'JavaScript']
    },
    {
      img: 'images/cebeco3-engineering.webp',
      alt: 'CEBECO III Engineering Division — Cebu III Electric Cooperative',
      title: 'CEBECO III — Engineering Division',
      url: 'https://cebeco3-engineering.onrender.com/',
      category: 'Utilities & Infrastructure',
      desc: 'A static, engineering-themed site for CEBECO III\u2019s Engineering Division, built around an interactive one-line electrical diagram of the co-op\u2019s real service area across Toledo City and four western Cebu municipalities.',
      tools: ['HTML', 'CSS', 'JavaScript']
    },
    {
      img: 'images/hq-phones.webp',
      alt: 'HQ Phones — Current Inventory',
      title: 'HQ Phones',
      url: 'https://hq-phones.onrender.com/',
      category: 'Retail & Catalog',
      desc: 'Phone inventory site for a resale shop — browsable catalog with full spec sheets per device, a compare tool, and an inquiry form since pricing is confirmed by staff rather than listed.',
      tools: ['HTML', 'CSS', 'JavaScript']
    },
    {
      img: 'images/familys-bakeshop.webp',
      alt: "Family's Bakeshop — Fresh Breads in Toledo City, Cebu",
      title: "Family's Bakeshop",
      url: 'https://familys-bakeshop.onrender.com/',
      category: 'Retail & Catalog',
      desc: 'Neighborhood panaderya site with a tappable menu that builds a running order slip, sent to the shop by text or email — plus a story section and location/contact details.',
      tools: ['HTML', 'CSS', 'JavaScript']
    },
    {
      img: 'images/ctu-tuburan.webp',
      alt: 'Cebu Technological University — Tuburan Campus',
      title: 'Cebu Technological University — Tuburan Campus',
      url: 'https://ctutc-tuburan.onrender.com/',
      category: 'Education',
      desc: 'Full campus website for CTU Tuburan — campus history, VMGO, a five-college academic program directory, a photo gallery, and the university hymn, plus contact and map details.',
      tools: ['HTML', 'CSS', 'JavaScript']
    },
    {
      img: 'images/safe-haven-resort.webp',
      alt: 'Safe Haven Resort — Baliwagan, Balamban, Cebu',
      title: 'Safe Haven Resort',
      url: 'https://safe-haven-resort.onrender.com/',
      category: 'Travel & Tourism',
      desc: 'Valley resort site for a Balamban, Cebu getaway spot with four pools, hiking/caving/camping trails, and event spaces for up to 300 guests — built around a scroll-driven "descent into the valley" narrative.',
      tools: ['HTML', 'CSS', 'JavaScript']
    },
    {
      img: 'images/cnu-balamban.webp',
      alt: 'Cebu Normal University — Balamban Campus',
      title: 'Cebu Normal University — Balamban Campus',
      url: 'https://islandcoder3.github.io/cnu-balamban/',
      category: 'Education',
      desc: 'Course-guide microsite for a university campus — mission/vision section, campus stat counters, and a toggle-based program comparison between the Main and Balamban campuses.',
      tools: ['HTML', 'CSS', 'JavaScript']
    },
    {
      img: 'images/students-day-2016.webp',
      alt: 'Students\u2019 Day 2016 \u00b7 Cebu Normal University',
      title: 'Students\u2019 Day 2016',
      url: 'https://islandcoder3.github.io/students-day-2016/',
      category: 'Education',
      desc: 'A 2016 Web Designing contest entry for Cebu Normal University \u2014 a full morning/afternoon event program, a six-game Larong Pinoy showcase, and contestant credits.',
      tools: ['HTML', 'CSS', 'JavaScript']
    },
    {
      img: 'images/tailwind-workshop.webp',
      alt: 'Utility Bench — Tailwind CSS Learning Tool',
      title: 'Utility Bench',
      url: 'https://islandcoder3.github.io/tailwind-workshop/',
      category: 'Systems & Tools',
      desc: 'Interactive Tailwind CSS learning tool — 43 hands-on stations across a tiered curriculum, with a live code editor, real-time preview, and a class-by-class decoder that explains every utility as you type.',
      tools: ['HTML', 'CSS', 'JavaScript', 'Tailwind CSS']
    },
    {
      img: 'images/fun-zone.webp',
      alt: 'Fun Zone — interactive learning playground for kids',
      title: 'Fun Zone',
      url: 'https://islandcoder3.github.io/fun-zone/',
      category: 'Education',
      desc: 'Interactive learning playground for kids — 10 games covering math, memory, color mixing, spelling, counting, patterns, shapes, telling time, and logic, with difficulty levels, stars, and 14 unlockable badges.',
      tools: ['HTML', 'CSS', 'JavaScript']
    },
    {
      img: 'images/css-lab.webp',
      alt: 'CSS Lab — learn HTML and CSS by doing with live demos, drills and a capstone',
      title: 'CSS Lab — Learn CSS by Doing',
      url: 'https://islandcoder3.github.io/css-lab/',
      category: 'Systems & Tools',
      desc: 'Interactive HTML and CSS course with 28 lessons of live, tweakable demos, 15 practice drills, a 9-level game and a quiz, ending in a capstone where you rebuild a full page yourself.',
      tools: ['HTML', 'CSS', 'JavaScript']
    },

    // { img: 'images/outputN.png', alt: '...', title: '...', url: '...', category: '...', desc: '...', tools: ['...'] },
  ];

  const PORTFOLIO_PAGE_SIZE = window.innerWidth <= 600 ? 3 : 6; // how many project cards show initially / per "Load More" click
  let portfolioVisibleCount = 0;
  let portfolioActiveCategory = 'All';

  const portfolioGrid = document.getElementById('portfolio-grid');
  const portfolioFilters = document.getElementById('portfolio-filters');
  const portfolioLoadMoreBtn = document.getElementById('portfolio-load-more');
  const portfolioCountBadge = document.getElementById('portfolio-count-badge');

  // Categories are pulled straight from PROJECTS, in first-seen order — add a
  // new category to a project above and its filter pill appears automatically.
  const PORTFOLIO_CATEGORIES = ['All', ...new Set(PROJECTS.map(p => p.category))];

  function getFilteredProjects() {
    return portfolioActiveCategory === 'All'
      ? PROJECTS
      : PROJECTS.filter(p => p.category === portfolioActiveCategory);
  }

  function renderPortfolioFilters() {
    if (!portfolioFilters) return;
    portfolioFilters.innerHTML = PORTFOLIO_CATEGORIES.map(cat => `
      <button type="button" class="filter-pill${cat === portfolioActiveCategory ? ' active' : ''}" data-category="${cat}">${cat}</button>
    `).join('');

    portfolioFilters.querySelectorAll('.filter-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        const category = btn.dataset.category;
        if (category === portfolioActiveCategory) return;
        portfolioActiveCategory = category;

        portfolioFilters.querySelectorAll('.filter-pill').forEach(b =>
          b.classList.toggle('active', b.dataset.category === portfolioActiveCategory)
        );

        portfolioGrid.innerHTML = '';
        portfolioVisibleCount = 0;
        appendPortfolioBatch();
      });
    });
  }

  function buildPortfolioCard(p, batchIndex) {
    const card = document.createElement('div');
    card.className = 'portfolio-card fade-up';
    card.style.transitionDelay = `${batchIndex * 0.06}s`;
    card.innerHTML = `
      <div class="portfolio-img-wrap">
        <img class="portfolio-img" src="${p.img}" alt="${p.alt}" loading="lazy">
        <span class="portfolio-category">${p.category}</span>
      </div>
      <div class="portfolio-body">
        <div class="portfolio-header">
          <a class="portfolio-link" href="${p.url}" target="_blank">${p.title}</a>
          <span class="portfolio-arrow">↗</span>
        </div>
        <p class="portfolio-desc">${p.desc}</p>
        <div class="portfolio-tools">
          ${p.tools.map(t => `<span class="portfolio-tool-tag">${t}</span>`).join('')}
        </div>
        <a class="portfolio-live-btn" href="${p.url}" target="_blank" rel="noopener" aria-label="Visit ${p.title} live">
          <span>Live view</span>
          <svg viewBox="0 0 13 10" width="12" height="10" aria-hidden="true"><path d="M1,5 L11,5" stroke="currentColor" stroke-width="1.4" fill="none"/><polyline points="8 1 12 5 8 9" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </a>
      </div>`;
    return card;
  }

  // Appends only the next batch of cards — never touches cards already in the
  // DOM, so "Load More" can't reflow, re-animate, or shift anything already visible.
  function appendPortfolioBatch() {
    if (!portfolioGrid) return;

    const filtered = getFilteredProjects();

    if (portfolioCountBadge) {
      portfolioCountBadge.textContent = filtered.length + (filtered.length === 1 ? ' project' : ' projects');
    }

    const start = portfolioVisibleCount;
    const end = Math.min(portfolioVisibleCount + PORTFOLIO_PAGE_SIZE, filtered.length);
    const batch = filtered.slice(start, end);

    batch.forEach((p, i) => {
      const card = buildPortfolioCard(p, i);
      portfolioGrid.appendChild(card);
      fadeObs.observe(card);
    });

    portfolioVisibleCount = end;

    if (portfolioLoadMoreBtn) {
      portfolioLoadMoreBtn.classList.toggle('hidden', portfolioVisibleCount >= filtered.length);
    }
  }

  if (portfolioLoadMoreBtn) {
    portfolioLoadMoreBtn.addEventListener('click', appendPortfolioBatch);
  }

  renderPortfolioFilters();

  appendPortfolioBatch();

  /* ---- Certificates: data-driven gallery ---- */
  // Add as many certificates as you have — just extend this array.
  // src: image path · title: certificate name · meta: issuer / category
  const CERTIFICATES = [
    { src: 'images/cert15.webp', title: 'Certificate of Appreciation', meta: 'Website Development Team - Top Performer' },
    { src: 'images/cert14.webp', title: 'Certificate of Completion', meta: 'Proweaver Inc.' },
    { src: 'images/cert13.webp', title: 'Certificate of Appreciation', meta: 'Website Development Team - 2nd Top Performer' },
    { src: 'images/cert12.webp', title: 'Certificate of Completion', meta: 'Proweaver Inc.' },
    { src: 'images/cert11.webp', title: 'Certificate of Appreciation', meta: 'Website Development Team - Top Performer' },
    { src: 'images/cert10.webp', title: 'Certificate of Appreciation', meta: 'Website Development Team - 2nd Top Performer' },
    { src: 'images/cert9.webp', title: 'Certificate of Appreciation', meta: 'Website Development Team - Top Performer' },
    { src: 'images/cert8.webp', title: 'Certificate of Appreciation', meta: 'Website Development Team - 2nd Top Performer' },
    { src: 'images/cert7.webp', title: 'Certificate of Appreciation', meta: 'Website Development Team - 2nd Top Performer' },
    { src: 'images/cert6.webp', title: 'Certificate of Appreciation', meta: 'Website Development Team - 2nd Top Performer' },
    { src: 'images/cert5.webp', title: 'Certificate of Appreciation', meta: 'Website Development Team - 2nd Top Performer' },
    { src: 'images/cert4.webp', title: 'Certificate of Appreciation', meta: 'Website Development Team - 2nd Top Performer' },
    { src: 'images/cert3.webp', title: 'Certificate of Appreciation', meta: 'Website Development Team - 2nd Top Performer' },
    { src: 'images/cert2.webp', title: 'Certificate of Appreciation', meta: 'Website Development Team - 2nd Top Performer' },
    { src: 'images/cert1.webp', title: 'Certificate of Appreciation', meta: 'Website Development Team - Top Performer' }
    // Replace each "src" above with your real certificate image path, e.g. 'images/cert1.jpg'
    // { src: 'images/cert5.jpg', title: 'Your Next Certificate', meta: 'Issuer Name' },
  ];

  const PAGE_SIZE = 5; // target number of cards per batch — rounded to whole grid rows, see getCertPageSize()
  let filteredCerts = CERTIFICATES.slice();

  const certGrid = document.getElementById('cert-grid');
  const certEmptyState = document.getElementById('cert-empty-state');
  const certCountBadge = document.getElementById('cert-count-badge');
  const certSearch = document.getElementById('cert-search');
  const certLoadMoreBtn = document.getElementById('cert-load-more');

  // The grid is auto-fill, so its column count changes with screen width. Batches are
  // sized to whole rows so the cards always end on a full row (no lone card on the last
  // line before "Load More"), the same way it looks on a wide screen.
  function getCertColumns() {
    if (!certGrid) return 0;
    return getComputedStyle(certGrid).gridTemplateColumns
      .split(' ')
      .filter((track) => /^[\d.]+px$/.test(track)).length;
  }

  function getCertPageSize() {
    const cols = getCertColumns();
    return cols ? Math.max(1, Math.round(PAGE_SIZE / cols)) * cols : PAGE_SIZE;
  }

  let visibleCount = getCertPageSize();
  let lastCertColumns = getCertColumns();

  function renderCertGrid() {
    if (!certGrid) return;
    certGrid.innerHTML = '';
    certCountBadge.textContent = CERTIFICATES.length + (CERTIFICATES.length === 1 ? ' certificate' : ' certificates');

    if (filteredCerts.length === 0) {
      certEmptyState.style.display = 'block';
      certGrid.appendChild(certEmptyState);
      certLoadMoreBtn.classList.add('hidden');
      return;
    }
    certEmptyState.style.display = 'none';

    const slice = filteredCerts.slice(0, visibleCount);
    slice.forEach((cert) => {
      const originalIndex = CERTIFICATES.indexOf(cert);
      const card = document.createElement('div');
      card.className = 'cert-card fade-up visible';
      card.dataset.certIndex = originalIndex;
      card.innerHTML = `
        <div class="cert-img-wrap">
          <img src="${cert.src}" alt="${cert.title}" loading="lazy" onload="this.classList.add('img-loaded')">
          <div class="cert-zoom-hint">
            <span class="cert-zoom-icon">
              <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                <circle cx="12" cy="12" r="3.2"/>
              </svg>
            </span>
            <span class="cert-zoom-label">View Full Image</span>
          </div>
        </div>
        <div class="cert-body">
          <div class="cert-title">${cert.title}</div>
          <div class="cert-meta">${cert.meta}</div>
        </div>`;
      card.addEventListener('click', () => openLightbox(originalIndex, filteredCerts));
      certGrid.appendChild(card);
    });

    certLoadMoreBtn.classList.toggle('hidden', visibleCount >= filteredCerts.length);
  }

  if (certSearch) {
    certSearch.addEventListener('input', () => {
      const q = certSearch.value.trim().toLowerCase();
      filteredCerts = CERTIFICATES.filter(c =>
        c.title.toLowerCase().includes(q) || c.meta.toLowerCase().includes(q)
      );
      visibleCount = getCertPageSize();
      renderCertGrid();
    });
  }

  if (certLoadMoreBtn) {
    certLoadMoreBtn.addEventListener('click', () => {
      visibleCount += getCertPageSize();
      renderCertGrid();
    });
  }

  // If the column count changes (rotating a phone, resizing the window), snap the visible
  // count up to a whole row of the new layout so the last row never ends up partial.
  let certResizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(certResizeTimer);
    certResizeTimer = setTimeout(() => {
      const cols = getCertColumns();
      if (!cols || cols === lastCertColumns) return;
      lastCertColumns = cols;
      visibleCount = Math.ceil(visibleCount / cols) * cols;
      renderCertGrid();
    }, 150);
  });

  renderCertGrid();

  /* ---- Certificate Lightbox ---- */
  const lightbox = document.getElementById('cert-lightbox');
  const lbImg = document.getElementById('lightbox-img');
  const lbTitle = document.getElementById('lightbox-title');
  const lbMeta = document.getElementById('lightbox-meta');
  const lbCounter = document.getElementById('lightbox-counter');
  let activeSet = CERTIFICATES;
  let currentCert = 0;

  function showCert(index) {
    currentCert = (index + activeSet.length) % activeSet.length;
    const c = activeSet[currentCert];
    lbImg.src = c.src;
    lbImg.alt = c.title;
    lbTitle.textContent = c.title;
    lbMeta.textContent = c.meta;
    lbCounter.textContent = `${currentCert + 1} / ${activeSet.length}`;
  }

  function openLightbox(originalIndex, set) {
    activeSet = set && set.length ? set : CERTIFICATES;
    const startIndex = activeSet.indexOf(CERTIFICATES[originalIndex]);
    showCert(startIndex === -1 ? 0 : startIndex);
    lightbox.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeLightbox() {
    lightbox.classList.remove('open');
    document.body.style.overflow = '';
  }

  if (lightbox) {
    const lbCloseBtn = document.getElementById('lightbox-close-btn');
    const lbPrevBtn = document.getElementById('lightbox-prev-btn');
    const lbNextBtn = document.getElementById('lightbox-next-btn');
    if (lbCloseBtn) lbCloseBtn.addEventListener('click', closeLightbox);
    if (lbPrevBtn) lbPrevBtn.addEventListener('click', (e) => { e.stopPropagation(); showCert(currentCert - 1); });
    if (lbNextBtn) lbNextBtn.addEventListener('click', (e) => { e.stopPropagation(); showCert(currentCert + 1); });

    if (lbImg) lbImg.addEventListener('click', closeLightbox);
    lightbox.addEventListener('click', function(e) {
      if (e.target === this) closeLightbox();
    });

    document.addEventListener('keydown', (e) => {
      if (!lightbox.classList.contains('open')) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') showCert(currentCert - 1);
      if (e.key === 'ArrowRight') showCert(currentCert + 1);
    });
  }
})();