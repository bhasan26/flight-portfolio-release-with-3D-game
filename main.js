import { createDialog, readHighScore, saveHighScore } from './ui.js';
import { createPortfolioRouter } from './navigation.js';
import { readingMinutes, readingProgress, bindFlightInput } from './interactions.js';
import { renderContent } from './content.js';
import { validateContact } from './contact.js';
import { CONTACT_ENDPOINT } from './security-policy.js';
// Snapshot of real GitHub activity, refreshed by scripts/fetch-github.js at
// build time and inlined into the bundle by Vite — no runtime network call.
import githubStats from './github-stats.json';
import { skyStateFor, localTime } from './solar.js';

// Global instances
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let threeSceneInstance = null;
let activeSection = 'departure';
let lastScrollTop = 0;
let currentAirspeed = 320;
let targetAirspeed = 320;
let syncScrollState = () => {};
let preloaderFinished = false;
let animationsPaused = prefersReducedMotion;
let portfolioRouter = null;
const projectRoutes = new Map();
const storyRoutes = new Map();
const portfolioDialogs = [];
const pageTitle = document.title;

// Web Audio API Synthesizer state
let audioCtx = null;
let audioMuted = true; // Muted by default to comply with browser user-interaction policies

// Game score telemetry state
let highscore = readHighScore(() => window.localStorage);

// Project Telemetry Database (Spec sheets)
const projectSpecs = {
  "coverage-guard": {
    badge: "SPEC-07",
    title: "Coverage Guard — Cal Hacks 13.0",
    details: "Built at Cal Hacks 13.0 in 2026, Coverage Guard checks insurance cards and prescriptions against retrieved insurer policy sources. Local OCR and PDF processing extract document information, while saved reports surface policy criteria, source links, and review status. Results distinguish a policy match from missing information or a policy mismatch; they are not live insurer approval.",
    stack: ["React", "Tailwind CSS", "FastAPI", "RapidOCR", "SQLite"],
    github: "https://github.com/bhasan26/clahacks-13.0"
  },
  braillience: {
    badge: "SPEC-01",
    title: "Braillience — Cal Hacks 12.0",
    details: "Built at Cal Hacks 12.0 in 2025, Braillience is an accessible learning platform for blind and visually impaired students. Teachers upload PDFs to generate AI flashcards, and students study with voice commands and an in-browser AI tutor. The project combines document processing, stateful learning assistance, and speech recognition and synthesis.",
    stack: ["React", "Node.js", "Express", "Letta", "Gemini", "Web Speech API"],
    github: "https://github.com/bhasan26/Braillience"
  },
  cricketcoach: {
    badge: "SPEC-02",
    title: "cricketcoach.online",
    details: "A specialized sports analytics portal focused on cricket technique analysis. Uses computer vision and machine learning models to analyze bowling actions and batting styles, providing automated feedback to players.",
    stack: ["Python", "Machine Learning", "Computer Vision", "Web Deployment"],
    github: "https://github.com/bhasan26/cricket-shadow-coach"
  },
  ersimulator: {
    badge: "SPEC-03",
    title: "Emergency Room Simulator",
    details: "A backend simulation system modeling real-time patient care priority and hospital workflow. Prioritizes incoming patient care using custom queue structures and tracks real-time performance and bottleneck metrics.",
    stack: ["C++", "Python", "SQL"],
    github: "https://github.com/bhasan26",
    buttonText: "VIEW GITHUB PROFILE"
  },
  autext: {
    badge: "SPEC-04",
    title: "Autext Audiobook Platform",
    details: "Engineered a responsive full-stack audiobook organizer and reader. Features custom narration configurations powered by the Web Speech API and Node.js/Express, enabling users to curate custom audiobook catalog shelves.",
    stack: ["JavaScript", "Node.js", "Express", "Web Speech API", "CSS Grid"],
    github: "https://github.com/bhasan26/Text-to-audio"
  },
  whitworthian: {
    badge: "SPEC-05",
    title: "NWC Basketball Feature",
    details: `<div class="article-preview-container"><img class="article-preview-image" src="/whitworthian-basketball.jpg" alt="Whitworth Basketball" /><blockquote class="article-quote">"The Northwest Conference (NWC) tournament is just around the corner, and the Whitworth men’s basketball team is focused and has one goal: to bring the trophy home. The Whitworth Pirates are currently ranked first heading into the tournament after winning the regular season NWC title..."</blockquote><p class="article-meta-info">Published in <strong>The Whitworthian</strong> &bull; March 2026</p></div>`,
    stack: ["Journalism", "Sports Writing", "Editorial"],
    github: "https://thewhitworthian.news/20482/sports/eyes-on-the-prize-pirates-eye-the-nwc-title-after-regular-season-success/",
    buttonText: "READ FULL ARTICLE"
  },
  "facial-recognition-security": {
    badge: "SPEC-08 · RESEARCH PAPER",
    title: "Generative AI and Facial Recognition Security",
    details: `<div class="article-preview-container"><p>Matching a face to a stored image does not prove the person is in front of the camera. In this literature review, I examine how liveness checks and deepfake detectors can spot impersonation attempts, and why a second authentication factor matters when those checks fail.</p>
      <p class="article-meta-info">Bilal Hasan · Whitworth University · 2026</p></div>`,
    detailsLabel: "RESEARCH SUMMARY",
    stackLabel: "TOPICS",
    stack: ["Liveness detection", "Deepfake detection", "Multifactor authentication"],
    buttonText: "READ PAPER (PDF)"
  },
  gdg: {
    badge: "SPEC-06",
    title: "GDG on Campus",
    details: `<div class="article-preview-container"><blockquote class="article-quote">"Selected to lead the student developer community on campus, organizing technical workshops, speaker events, and collaborative hackathons. Facilitate hands-on learning experiences to help peers build impactful software, focusing on emerging tools like the Gemini API, Cloud architectures, and AI voice agents."</blockquote><p class="article-meta-info">Founder & Organizer &bull; Whitworth University</p></div>`,
    stack: ["Community", "Google Cloud", "Gemini API", "AI Voice Agents"],
    github: "https://gdg.community.dev/gdg-on-campus-whitworth-university/",
    buttonText: "VISIT COMMUNITY HUB"
  }
};

// Stories Database (Flight Journal / Blog)
// To publish a new story: add an entry here keyed by a unique slug, then add a
// matching .story-card block in index.html (inside #stories .stories-grid) with
// data-story="<slug>" pointing at this key. Drop a cover image in public/stories/
// and reference it via the `cover` field, or omit it to use the placeholder icon.
const storySpecs = {
  "cal-hacks-13": {
    date: "OCT 2026",
    title: "Cal Hacks 13.0: Building Coverage Guard",
    cover: "/stories/cal-hacks-13-sign-cover.jpg",
    body: `<p>At Cal Hacks 13.0, I built <strong>Coverage Guard</strong>: a way to check an insurance card and prescription against insurer policy sources, with the evidence alongside the result.</p>
      <h4 class="text-cyan">From documents to a policy check</h4>
      <p>The app extracts information from uploaded insurance cards and prescriptions using local PDF processing and OCR. It then compares the prescribed medication or procedure with retrieved insurer policy criteria. Reports include source links and effective dates when available, and a request history keeps previous checks in one place.</p>
      <p>A policy match is a test result, not live insurer approval. When information or policy evidence is missing, the report calls for review instead of inventing an answer.</p>
      <div class="hackathon-gallery">
        <img loading="lazy" decoding="async" src="/stories/cal-hacks-13-team.jpg" alt="Our group at a table during Cal Hacks 13.0" />
        <div class="hackathon-gallery-pair">
          <img loading="lazy" decoding="async" src="/stories/cal-hacks-13-coffee.jpg" alt="A coffee break on the hackathon floor" />
          <img loading="lazy" decoding="async" src="/stories/cal-hacks-13-break.jpg" alt="Another moment from a coffee break at the hackathon" />
        </div>
      </div>
      <p>Built with React, Tailwind CSS, FastAPI, RapidOCR, and SQLite.</p>
      <p><a class="text-cyan" href="https://github.com/bhasan26/clahacks-13.0">Explore Coverage Guard on GitHub ➔</a></p>`,
    tags: ["Cal Hacks 13.0", "Coverage Guard", "Full Stack"]
  },
  "cal-hacks-12": {
    date: "2025",
    title: "Cal Hacks 12.0: Voice-First Learning with Braillience",
    icon: "◈",
    body: `<p>At Cal Hacks 12.0 in 2025, I built <strong>Braillience</strong> with my team: an accessible learning platform for blind and visually impaired students.</p>
      <h4 class="text-cyan">Study through speech</h4>
      <p>Teachers upload PDFs, and AI turns the material into flashcards. Students can navigate study sets with voice commands and talk with an AI tutor directly in the browser, using speech recognition and text-to-speech to make studying hands-free.</p>
      <p>The project brings together a React frontend, a Node.js and Express backend, Letta for stateful learning assistance, Gemini, and the Web Speech API. Accessibility shaped the core interaction: learning through speech, with screen reader support.</p>
      <p><a class="text-cyan" href="https://github.com/bhasan26/Braillience">Explore Braillience on GitHub ➔</a></p>
      <p><a class="text-cyan" href="https://youtu.be/1WcWxWYDlo8">Watch the project demo ➔</a></p>`,
    tags: ["Cal Hacks 12.0", "Accessibility", "Voice AI"]
  },
  "gdg-year-one": {
    date: "APR 2026",
    title: "One Year Running GDG on Campus",
    icon: "●",
    cover: "/stories/gdg-certificate.png",
    body: `<p>A year ago I had a Slack channel and an idea. Now GDG on Campus runs regular workshops, a hackathon, and a speaker series built around the Gemini API and cloud architecture.</p><p>The biggest lesson: community momentum comes from consistency, not big launches. Showing up every two weeks beat any single flashy event.</p>`,
    tags: ["Community", "Leadership"]
  },
  "google-io-2026": {
    date: "MAY 2026",
    title: "On the Ground at Google I/O 2026",
    icon: "✈",
    cover: "/stories/io-group.jpg",
    body: `<p>Flew out to Shoreline Amphitheatre with the rest of the GDG on Campus crew for Google I/O 2026 — a full day of keynotes, sessions, and wandering the developer lounge between talks.</p>
      <div class="story-photo-float">
        <div class="float-photo float-1"><img loading="lazy" decoding="async" src="/stories/io-group.jpg" alt="GDG on Campus group at Google I/O 2026" /></div>
        <div class="float-photo float-2"><img loading="lazy" decoding="async" src="/stories/io-solo.jpg" alt="Standing under the Google I/O sign" /></div>
        <div class="float-photo float-3"><img loading="lazy" decoding="async" src="/stories/io-lounge.jpg" alt="The developer lounge at Google I/O" /></div>
        <div class="float-photo float-4"><img loading="lazy" decoding="async" src="/stories/io-bike.jpg" alt="Riding a Google campus bike" /></div>
      </div>
      <p>Highlight of the trip was rolling around the Google campus on one of their classic four-color bikes between sessions — propeller hat included. Good reminder that the best conferences leave room for the in-between moments, not just the stage time.</p>

      <h4 class="text-cyan">🚀 The Core Theme: The "Agentic" Shift</h4>
      <p>Sundar Pichai noted that Google is entering a period of "hyper-progress." The major takeaway is the transition from static chat tools to autonomous background agents.</p>

      <h4 class="text-cyan">🧠 Next-Gen Models</h4>
      <ul>
        <li><strong>Gemini 3.5 Flash:</strong> Generally available at launch, this model is built specifically for long-horizon agentic workflows (rapid planning, codebase maintenance, and data auditing). It rivaled flagship models on coding benchmarks like Terminal-Bench 2.1 but at a fraction of the speed and cost.</li>
        <li><strong>Gemini Omni:</strong> A new multimodal frontier model capable of handling any input to create any output, deeply integrated with natural conversational editing.</li>
        <li><strong>Gemini 3.5 Pro:</strong> Teased as coming later this summer.</li>
      </ul>

      <h4 class="text-cyan">🔍 The Biggest Search Redesign in 25 Years</h4>
      <p>Google Search received a massive overhaul aimed at keeping you within the Google ecosystem rather than navigating to external URLs:</p>
      <ul>
        <li><strong>Intelligent AI Search Box:</strong> You can now drop images, videos, full files, and even live Chrome tabs directly alongside a natural language prompt.</li>
        <li><strong>Conversational AI Overviews:</strong> Turns standard summaries into back-and-forth chatbot exchanges natively inside the search results.</li>
        <li><strong>Search Agents (Gemini Spark):</strong> A massive feature for AI Pro and Ultra subscribers. These background agents track complex web workflows — like monitoring flat listings or sneaker drops — and can even make background phone calls to businesses on your behalf.</li>
      </ul>

      <h4 class="text-cyan">💻 Major Developer Announcements</h4>
      <p>The developer announcements focused on tools for building, deploying, and maintaining applications:</p>
      <ul>
        <li><strong>Google Antigravity 2.0:</strong> Google's agent-first development platform and new CLI allow devs to orchestrate and spin up sandboxed "subagents" to write, migrate, and optimize full codebases safely.</li>
        <li><strong>Vibe Coding in AI Studio:</strong> You can now natively vibe code Android apps inside Google AI Studio with native Kotlin support, one-click deployments to Cloud Run, and full export capabilities to Antigravity.</li>
        <li><strong>Android Migration Agent:</strong> A tool previewed for Android Studio that can take code written in iOS, React Native, or web frameworks and automatically migrate it to native Kotlin in hours instead of weeks.</li>
        <li><strong>WebMCP:</strong> A newly proposed open web standard that exposes structured tools (like JavaScript functions and HTML forms) so browser-based AI agents can execute complex tasks precisely.</li>
      </ul>

      <h4 class="text-cyan">🎛️ Hardware & Product Ecosystem Highlights</h4>
      <ul>
        <li><strong>Android XR & Smart Glasses:</strong> Google teased the consumer arrival of Android XR headsets coming this fall, alongside a preview of Google Audio Glasses (intelligent eyewear for real-time text, navigation, and capturing media without pulling out a phone).</li>
        <li><strong>Universal Cart:</strong> The foundation for agentic commerce — a unified smart shopping cart that scours availability, live prices, and handles multi-site checkout automatically.</li>
        <li><strong>Google Flow & Flow Music:</strong> Significant upgrades to their creative collaborator toolkits, giving creators full AI orchestration capabilities.</li>
      </ul>`,
    tags: ["Google I/O", "Travel", "Gemini", "Agentic AI"]
  },
  "whitworth-hof": {
    date: "JUL 2026",
    title: "Summer Research: Building the Whitworth Heritage Gallery",
    icon: "◈",
    cover: "/stories/whitworth-hof.png",
    body: `<p>Spent this summer on a research appointment at Whitworth University building out the digital home for the Whitworth Heritage Gallery — the university's athletics Hall of Fame, honoring the 100+ athletes, coaches, and staff inducted since 1990.</p>
      <p>The project meant digitizing decades of physical inductee records — yearbook photos, newspaper clippings, plaque scans — into a searchable, browsable gallery, and building a clean front end for it: a home page with recent inductees, a full Hall of Fame directory, and coach/about pages.</p>
      <p>Biggest challenge wasn't the code, it was the archive work: normalizing inconsistent decades-old source material (scanned clippings, yearbook portraits, printed certificates) into a coherent, presentable format without losing the historical character of the originals.</p>
      <p>Live at <a href="https://whitworthathleticshof.whitworth.edu/" target="_blank" rel="noopener noreferrer" class="text-cyan">whitworthathleticshof.whitworth.edu</a>.</p>`,
    tags: ["Research", "Web Dev", "Whitworth"]
  }
};

// 1. Initialize systems when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  // Run each system independently — one throwing (e.g. a hidden canvas on mobile)
  // must never prevent the rest of the page's interactivity from initializing.
  const systems = [
    setupMotionControls, setupPreloader, setupClock, setupRadar, setupFidsAnimations,
    setupProjectModals, setupStoryModals, setupContactForm,
    setupAudioSynth, setupHighScoreDisplay, setupStaticActions,
    setupGitHubTelemetry, setupSolarReadout, setupScrollControls, setupPortfolioRoutes
  ];
  systems.forEach(fn => {
    try {
      fn();
    } catch (err) {
      console.error(`Init failed for ${fn.name}:`, err);
    }
  });
});

// 2. Preloader Animation Sequence
function setupPreloader() {
  const statusText = document.getElementById('preloader-status');

  // The portfolio is ready independently of the optional 3D download.
  setTimeout(finishPreloader, 2500);
  
  let progress = 0;
  const interval = setInterval(() => {
    progress += Math.floor(Math.random() * 15) + 5;
    if (progress >= 100) {
      progress = 100;
      clearInterval(interval);
      initializeThreeScene();
    }
    statusText.textContent = `Pre-flight checks: ${progress}%...`;
  }, 80);
}

function finishPreloader() {
  if (preloaderFinished) return;
  preloaderFinished = true;
  const preloader = document.getElementById('preloader');
  preloader.style.opacity = '0';
  preloader.style.pointerEvents = 'none';
  preloader.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('loading-state');
  setTimeout(() => { preloader.hidden = true; }, prefersReducedMotion ? 0 : 500);
  flipText(document.getElementById('fids-main-title'), 'BILAL HASAN');
}

async function initializeThreeScene(loadScene = () => import('./three-scene.js')) {
  const statusText = document.getElementById('preloader-status');
  statusText.textContent = "Loading 3D Flight Engines...";
  try {
    const { ThreeScene } = await loadScene();
    threeSceneInstance = new ThreeScene('canvas-container', (message, pct) => {
      statusText.textContent = `${message} (${pct}%)`;
    });
    threeSceneInstance.setAnimationsPaused?.(animationsPaused);
    syncScrollState();
    setupManualFlightTriggers();
  } catch (error) {
    console.error('Three.js initialization failure:', error);
    statusText.textContent = 'Starting in 2D mode.';
    document.getElementById('game-override-btn').style.display = 'none';
  } finally {
    finishPreloader();
  }
}

// 2b. Listeners that used to live in inline `onclick` attributes. The deployed
// CSP is `script-src 'self'` (no 'unsafe-inline'), which blocks inline handlers
// outright, so they have to be bound from this module instead.
function setupStaticActions() {
  const takeoffCta = document.getElementById('takeoff-cta');
  if (takeoffCta) {
    takeoffCta.addEventListener('click', () => {
      playSynthAudio('click');
      navigateToSection('experience');
    });
  }

  document.querySelectorAll('[data-nav-section]').forEach(link => {
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      navigateToSection(link.dataset.navSection);
    });
  });

  document.querySelectorAll('.copy-link-btn').forEach(button => {
    button.addEventListener('click', async () => {
      const status = document.getElementById(button.getAttribute('aria-describedby'));
      const route = { type: button.dataset.shareType, id: button.dataset.shareId };
      const url = portfolioRouter?.urlFor(route);
      if (!url) return;
      try {
        await navigator.clipboard.writeText(url);
        status.textContent = 'Link copied. You can paste it into a message.';
      } catch {
        status.textContent = `Copy this link: ${url}`;
      }
    });
  });

  // Link previews sit inside clickable cards — opening the external link must
  // not also pop the card's modal.
  document.querySelectorAll('.link-preview-box, .project-case-link').forEach(link => {
    link.addEventListener('click', (e) => e.stopPropagation());
  });
}

function navigateToSection(id, { updateHistory = true, immediate = false } = {}) {
  if (threeSceneInstance?.gameActive) return;
  if (portfolioRouter && updateHistory) {
    portfolioRouter.navigate({ type: 'section', id });
    return;
  }
  const section = document.getElementById(id);
  if (!section?.classList.contains('portfolio-section')) return;
  section.scrollIntoView({ behavior: immediate || animationsPaused || prefersReducedMotion ? 'instant' : 'smooth' });
  section.tabIndex = -1;
  section.focus({ preventScroll: true });
}

function setupMotionControls() {
  try {
    const saved = window.localStorage.getItem('bilal_portfolio_motion_paused');
    if (saved === 'true' || saved === 'false') animationsPaused = saved === 'true';
  } catch { /* Motion preferences work without persistent storage. */ }
  const apply = () => {
    document.body.classList.toggle('animations-paused', animationsPaused);
    document.querySelectorAll('.motion-toggle').forEach(button => {
      button.textContent = animationsPaused ? 'RESUME ANIMATIONS' : 'PAUSE ANIMATIONS';
      button.setAttribute('aria-pressed', String(animationsPaused));
    });
    if (animationsPaused) {
      activeFlips.forEach((interval, element) => {
        clearInterval(interval);
        element.textContent = element.dataset.flipText || element.textContent;
      });
      activeFlips.clear();
    }
    threeSceneInstance?.setAnimationsPaused?.(animationsPaused);
  };
  document.querySelectorAll('.motion-toggle').forEach(button => {
    button.addEventListener('click', () => {
      animationsPaused = !animationsPaused;
      apply();
      try {
        window.localStorage.setItem('bilal_portfolio_motion_paused', String(animationsPaused));
      } catch { /* Keep the preference for this visit. */ }
    });
  });
  apply();
}

function setupPortfolioRoutes() {
  portfolioRouter = createPortfolioRouter(window, {
    sections: [...document.querySelectorAll('.portfolio-section')].map(section => section.id),
    projects: projectRoutes.keys(),
    stories: storyRoutes.keys(),
    onRoute(route) {
      if (threeSceneInstance?.gameActive) document.getElementById('game-override-btn').click();
      portfolioDialogs.forEach(dialog => dialog.close({ notify: false, restoreFocus: false }));
      if (route.type === 'section') {
        document.title = pageTitle;
        navigateToSection(route.id, { updateHistory: false });
      } else {
        const isProject = route.type === 'project';
        const card = document.querySelector(`[data-${route.type}="${route.id}"]`);
        card?.scrollIntoView({ behavior: 'instant', block: 'center' });
        (isProject ? projectRoutes : storyRoutes).get(route.id)?.();
      }
    }
  });
  portfolioRouter.start();
}

// 2c. Live GitHub telemetry — drives the ENGINE N1 instrument and the
// Powerplant panel in the Systems Console from githubStats.
function setupGitHubTelemetry() {
  const stats = githubStats;
  const panel = document.getElementById('gh-telemetry');

  // generatedAt is null only when the build-time fetch never succeeded; showing
  // zeroes would misrepresent activity, so hide the panel entirely instead.
  if (!stats || !stats.generatedAt) {
    if (panel) panel.style.display = 'none';
    return;
  }

  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };

  // --- ENGINE N1 instrument (left HUD) ---
  const engineBar = document.getElementById('hud-engine-bar');
  setText('hud-engine', stats.enginePct);
  if (engineBar) engineBar.style.width = `${stats.enginePct}%`;
  setText(
    'hud-engine-sub',
    `${stats.commits7d} COMMIT${stats.commits7d === 1 ? '' : 'S'} / 7D`
  );

  // --- Powerplant panel (Systems Console) ---
  setText('gh-commits-7d', stats.commits7d);
  setText('gh-commits-30d', stats.commits30d);
  setText('gh-active-repos', stats.activeRepos);
  setText('gh-streak', stats.streak);
  setText('gh-public-repos', stats.publicRepos);
  setText('gh-stars', stats.stars);
  setText('gh-last-push', formatRelativeTime(stats.lastPush));

  // Weekly commit sparkline, scaled to the busiest week in the window.
  const sparkline = document.getElementById('gh-sparkline');
  if (sparkline && stats.weeklyCommits?.length) {
    const peak = Math.max(...stats.weeklyCommits, 1);
    const weeks = stats.weeklyCommits.length;

    sparkline.replaceChildren();
    stats.weeklyCommits.forEach((count, i) => {
      const weeksAgo = weeks - 1 - i;

      const bar = document.createElement('div');
      bar.className = 'spark-bar';
      bar.title = `${count} commit${count === 1 ? '' : 's'}`;

      const fill = document.createElement('div');
      fill.className = 'spark-fill';
      // Leave room for the label beneath each bar.
      fill.style.height = `${(count / peak) * 78}%`;

      const label = document.createElement('span');
      label.className = 'spark-label';
      label.textContent = weeksAgo === 0 ? 'LATEST' : `-${weeksAgo}W`;

      bar.append(fill, label);
      sparkline.appendChild(bar);
    });

    sparkline.setAttribute(
      'aria-label',
      `Commits per week over the last ${weeks} weeks: ${stats.weeklyCommits.join(', ')}`
    );
  }

  // Language mix, most-used first.
  const langs = document.getElementById('gh-languages');
  if (langs && stats.topLanguages?.length) {
    langs.replaceChildren();
    stats.topLanguages.forEach(({ name, count }) => {
      const badge = document.createElement('span');
      badge.className = 'badge badge-outline';
      badge.textContent = `${name} · ${count}`;
      langs.appendChild(badge);
    });
  }

  setText(
    'gh-note',
    `Read from the public GitHub API for @${stats.user} at build time. ` +
      `Commit figures cover the last ${stats.commitWindowDays} days across ` +
      `${stats.activeRepos} public repositories; "active days" counts consecutive ` +
      `days with a public commit, not GitHub's private contribution streak. ` +
      `Snapshot taken ${formatRelativeTime(stats.generatedAt)}.`
  );
}

// 2d. Solar readout — names the real sky condition over Spokane that the 3D
// scene is rendering, so the effect is legible instead of just ambient.
function setupSolarReadout() {
  const phaseEl = document.getElementById('solar-phase');
  const nextEl = document.getElementById('solar-next');
  if (!phaseEl || !nextEl) return;

  const render = () => {
    const sky = skyStateFor();
    phaseEl.textContent = sky.phase;

    if (sky.nextEvent) {
      const label = sky.nextEvent.type === 'sunrise' ? 'SUNRISE' : 'SUNSET';
      nextEl.textContent = `${label} ${localTime(sky.nextEvent.at)}`;
    } else {
      nextEl.textContent = '';
    }
  };

  render();
  // Cheap enough to recompute; keeps a long-open tab from showing a past event.
  setInterval(render, 60000);
}

function formatRelativeTime(iso) {
  if (!iso) return 'N/A';

  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs)) return 'N/A';

  const minutes = Math.round(diffMs / 60000);
  if (minutes < 1) return 'JUST NOW';
  if (minutes < 60) return `${minutes}M AGO`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}H AGO`;

  const days = Math.round(hours / 24);
  if (days < 30) return `${days}D AGO`;

  return `${Math.round(days / 30)}MO AGO`;
}

// 3. Autopilot Navigation & Scroll Sync
function setupScrollControls() {
  const scrollContainer = document.getElementById('scroll-main');
  const navButtons = document.querySelectorAll('.nav-btn');
  const altitudeVal = document.getElementById('hud-altitude');
  const altitudeBar = document.getElementById('hud-altitude-bar');
  const speedVal = document.getElementById('hud-speed');
  const speedBar = document.getElementById('hud-speed-bar');

  const maxAltitude = 27000;

  // Mobile hamburger nav toggle
  const mobileNavToggle = document.getElementById('mobile-nav-toggle');
  const hudNav = document.querySelector('.hud-nav');
  if (mobileNavToggle && hudNav) {
    const compact = window.matchMedia('(max-width: 1199px)');
    const syncMenu = () => {
      hudNav.inert = compact.matches && !hudNav.classList.contains('mobile-open');
    };
    const closeMenu = () => {
      const restoreFocus = compact.matches && hudNav.contains(document.activeElement);
      hudNav.classList.remove('mobile-open');
      mobileNavToggle.setAttribute('aria-expanded', 'false');
      syncMenu();
      if (restoreFocus) mobileNavToggle.focus({ preventScroll: true });
    };
    compact.addEventListener('change', closeMenu);
    syncMenu();
    document.addEventListener('click', event => {
      if (!event.target.closest('.hud-header')) closeMenu();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && hudNav.classList.contains('mobile-open')) {
        closeMenu();
        mobileNavToggle.focus();
      }
    });
    mobileNavToggle.addEventListener('click', () => {
      const isOpen = hudNav.classList.toggle('mobile-open');
      mobileNavToggle.setAttribute('aria-expanded', String(isOpen));
      syncMenu();
    });
  }

  // Bind Nav click triggers
  navButtons.forEach(btn => {
    // Exclude manual flight button from standard nav scrolling
    if (btn.id === 'game-override-btn') return;

    btn.addEventListener('click', (e) => {
      // Ignore if manual flight mode is active
      if (threeSceneInstance && threeSceneInstance.gameActive) return;

      playSynthAudio('click');

      const targetSectionId = btn.getAttribute('data-section');
      navigateToSection(targetSectionId);

      if (hudNav && mobileNavToggle) {
        hudNav.classList.remove('mobile-open');
        mobileNavToggle.setAttribute('aria-expanded', 'false');
        hudNav.inert = window.matchMedia('(max-width: 1199px)').matches;
      }
    });

    btn.addEventListener('mouseenter', () => {
      if (threeSceneInstance && threeSceneInstance.gameActive) return;
      playSynthAudio('hover');
    });
  });
  
  // Track scroll metrics
  syncScrollState = () => {
    if (threeSceneInstance && threeSceneInstance.gameActive) return; // Freeze scroll inputs in game mode
    
    const scrollTop = scrollContainer.scrollTop;
    const scrollHeight = scrollContainer.scrollHeight - scrollContainer.clientHeight;
    
    let percentage = 0;
    if (scrollHeight > 0) {
      percentage = scrollTop / scrollHeight;
    }
    
    // 1. Pass scroll coordinates to ThreeJS
    if (threeSceneInstance) {
      threeSceneInstance.updateScroll(percentage);
    }
    
    // 2. HUD Instruments updates
    const currentAltitude = Math.round(percentage * maxAltitude);
    altitudeVal.textContent = currentAltitude.toLocaleString();
    altitudeBar.style.width = `${percentage * 100}%`;
    
    const scrollDelta = Math.abs(scrollTop - lastScrollTop);
    lastScrollTop = scrollTop;
    
    targetAirspeed = 320 + Math.min(scrollDelta * 6, 260);
    
    // 3. Highlight current active section HUD button
    const sections = ['departure', 'experience', 'projects', 'stories', 'cricket', 'controls', 'arrival'];
    let currentActive = 'departure';
    
    const viewportHeight = window.innerHeight;
    
    sections.forEach(secId => {
      const el = document.getElementById(secId);
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.top <= viewportHeight / 2 && rect.bottom >= viewportHeight / 2) {
          currentActive = secId;
        }
      }
    });
    
    if (currentActive !== activeSection) {
      activeSection = currentActive;
      
      // Update NAV deck highlighting
      navButtons.forEach(btn => {
        if (btn.id === 'game-override-btn') return;
        if (btn.getAttribute('data-section') === activeSection) {
          btn.classList.add('active');
          btn.setAttribute('aria-current', 'location');
        } else {
          btn.classList.remove('active');
          btn.removeAttribute('aria-current');
        }
      });
      
      const sectionTitle = document.querySelector(`#${activeSection} .section-title`);
      if (sectionTitle) {
        // Read from the cached original, never from textContent: a re-entry
        // while a previous flip is mid-scramble would otherwise latch the
        // scrambled characters in as the title permanently.
        flipText(sectionTitle, sectionTitle.dataset.flipText || sectionTitle.textContent);
      }
      
      const statusIndicator = document.getElementById('flight-status-indicator');
      if (activeSection === 'departure') {
        statusIndicator.textContent = "BH-2027 ON RUNWAY";
        statusIndicator.className = "brand-title fids-font text-cyan glow-text";
      } else if (activeSection === 'experience') {
        statusIndicator.textContent = "CRUISING ALTITUDE";
        statusIndicator.className = "brand-title fids-font text-cyan glow-text";
      } else if (activeSection === 'projects') {
        statusIndicator.textContent = "HANGAR GATES OPEN";
        statusIndicator.className = "brand-title fids-font text-amber glow-amber";
      } else if (activeSection === 'stories') {
        statusIndicator.textContent = "FLIGHT JOURNAL OPEN";
        statusIndicator.className = "brand-title fids-font text-cyan glow-text";
      } else if (activeSection === 'cricket') {
        statusIndicator.textContent = "MATCHDAY IN SPOKANE";
        statusIndicator.className = "brand-title fids-font text-green glow-green";
      } else if (activeSection === 'controls') {
        statusIndicator.textContent = "AUTOPILOT COCKPIT";
        statusIndicator.className = "brand-title fids-font text-cyan glow-text";
      } else if (activeSection === 'arrival') {
        statusIndicator.textContent = "LANDING GATES ENGAGED";
        statusIndicator.className = "brand-title fids-font text-green glow-green";
      }
    }
  };
  scrollContainer.addEventListener('scroll', syncScrollState, { passive: true });
  window.addEventListener('resize', syncScrollState);
  window.addEventListener('pageshow', syncScrollState);
  syncScrollState();
  
  // Speedometer frame sweeps
  setInterval(() => {
    if (threeSceneInstance?.gamePaused || (animationsPaused && !threeSceneInstance?.gameActive)) return;
    if (threeSceneInstance && threeSceneInstance.gameActive) {
      // Set to game throttle speed (480 KTS cruise)
      targetAirspeed = 485 + Math.sin(Date.now() * 0.005) * 5;
    }
    
    currentAirspeed += (targetAirspeed - currentAirspeed) * 0.1;
    if (targetAirspeed > 320 && (!threeSceneInstance || !threeSceneInstance.gameActive)) {
      targetAirspeed -= 2;
    }
    speedVal.textContent = Math.round(currentAirspeed);
    
    const speedPct = Math.min((currentAirspeed / 600) * 100, 100);
    speedBar.style.width = `${speedPct}%`;
  }, 30);
}

// 4. Cockpit Clock System (UTC)
function setupClock() {
  const clockEl = document.getElementById('hud-clock-time');
  
  function updateTime() {
    const now = new Date();
    const pacificTimeStr = now.toLocaleTimeString("en-US", { timeZone: "America/Los_Angeles", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
    clockEl.textContent = `${pacificTimeStr} PT`;
  }
  
  updateTime();
  setInterval(updateTime, 1000);
}

// 5. High-fidelity Flight Radar canvas mini-map
function setupRadar() {
  const canvas = document.getElementById('radar-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const coordinatesEl = document.getElementById('radar-coordinates');
  
  function resizeRadar() {
    canvas.width = canvas.parentElement.clientWidth;
    canvas.height = canvas.parentElement.clientHeight;
  }
  
  resizeRadar();
  window.addEventListener('resize', resizeRadar);
  
  const waypoints = [
    { label: "GEG", x: 0.2, y: 0.8 },
    { label: "WHT", x: 0.35, y: 0.55 },
    { label: "KSR", x: 0.5, y: 0.4 },
    { label: "HNG", x: 0.65, y: 0.3 },
    { label: "SWE", x: 0.85, y: 0.15 }
  ];
  
  let sweepAngle = 0;
  
  function drawRadar() {
    // Radar's parent is hidden (display:none) on tablets/phones, which collapses
    // the canvas to 0x0 and makes maxRadius negative — skip drawing until it's visible again.
    if (canvas.width <= 0 || canvas.height <= 0) {
      requestAnimationFrame(drawRadar);
      return;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    const maxRadius = Math.min(centerX, centerY) - 10;

    // Concentric sweep rings
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let r = 1; r <= 3; r++) {
      ctx.beginPath();
      ctx.arc(centerX, centerY, (maxRadius / 3) * r, 0, Math.PI * 2);
      ctx.stroke();
    }
    
    // Axes cross
    ctx.beginPath();
    ctx.moveTo(centerX - maxRadius, centerY);
    ctx.lineTo(centerX + maxRadius, centerY);
    ctx.moveTo(centerX, centerY - maxRadius);
    ctx.lineTo(centerX, centerY + maxRadius);
    ctx.stroke();
    
    // Draw flight routes
    ctx.strokeStyle = 'rgba(255, 165, 0, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    waypoints.forEach((wp, idx) => {
      const px = wp.x * canvas.width;
      const py = wp.y * canvas.height;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    
    // Beacons
    waypoints.forEach(wp => {
      const px = wp.x * canvas.width;
      const py = wp.y * canvas.height;
      ctx.fillStyle = 'rgba(0, 255, 255, 0.15)';
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#00ffff';
      ctx.beginPath();
      ctx.arc(px, py, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.font = '8px JetBrains Mono';
      ctx.fillText(wp.label, px + 6, py - 4);
    });
    
    // Calculate aircraft radar coordinate position
    let planeX = waypoints[0].x * canvas.width;
    let planeY = waypoints[0].y * canvas.height;
    let pct = 0;
    
    if (threeSceneInstance && threeSceneInstance.gameActive) {
      // In game mode: blip pulses randomly in the center representing free flight
      planeX = centerX + Math.sin(Date.now() * 0.003) * 15;
      planeY = centerY + Math.cos(Date.now() * 0.002) * 10;
      
      if (coordinatesEl && !animationsPaused && Math.random() > 0.96) {
        coordinatesEl.textContent = `FREE STEER ACTIVE`;
      }
    } else {
      const scrollContainer = document.getElementById('scroll-main');
      if (scrollContainer) {
        const totalScroll = scrollContainer.scrollHeight - scrollContainer.clientHeight;
        if (totalScroll > 0) pct = scrollContainer.scrollTop / totalScroll;
      }
      
      const segmentCount = waypoints.length - 1;
      const currentSegIdx = Math.min(Math.floor(pct * segmentCount), segmentCount - 1);
      const segPct = (pct * segmentCount) - currentSegIdx;
      
      const wpStart = waypoints[currentSegIdx];
      const wpEnd = waypoints[currentSegIdx + 1];
      
      planeX = wpStart.x * canvas.width + (wpEnd.x - wpStart.x) * segPct;
      planeY = wpStart.y * canvas.height + (wpEnd.y - wpStart.y) * segPct;
      
      if (coordinatesEl && !animationsPaused && Math.random() > 0.95) {
        const lat = (47.6588 + (pct * 0.1) + (Math.random() - 0.5) * 0.005).toFixed(4);
        const lng = (117.4260 - (pct * 0.2) + (Math.random() - 0.5) * 0.005).toFixed(4);
        coordinatesEl.textContent = `${lat}° N, ${lng}° W`;
      }
    }
    
    // Draw plane radar blip
    ctx.strokeStyle = '#22c55e';
    ctx.fillStyle = 'rgba(34, 197, 94, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(planeX, planeY, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(planeX, planeY, 3, 0, Math.PI * 2);
    ctx.fill();
    
    // Draw radar sweep line
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(sweepAngle);
    
    const sweepGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, maxRadius);
    sweepGrad.addColorStop(0, 'rgba(0, 255, 255, 0.15)');
    sweepGrad.addColorStop(1, 'rgba(0, 255, 255, 0)');
    
    ctx.fillStyle = sweepGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, maxRadius, -Math.PI / 12, Math.PI / 12);
    ctx.lineTo(0, 0);
    ctx.fill();
    ctx.restore();
    
    if (!prefersReducedMotion && !animationsPaused) sweepAngle += 0.015;

    requestAnimationFrame(drawRadar);
  }
  
  drawRadar();
}

// 6. FIDS Scrambled Flip board
function setupFidsAnimations() {
  if (prefersReducedMotion) return; // Titles render as plain text, no scramble effect

  const targets = document.querySelectorAll('.animate-on-scroll .role-title, .animate-on-scroll .company-name');

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const el = entry.target;
        if (!el.dataset.animated) {
          el.dataset.animated = "true";
          flipText(el, el.textContent);
        }
      }
    });
  }, { threshold: 0.1 });
  
  targets.forEach(t => observer.observe(t));
}

const activeFlips = new Map();

function flipText(element, finalString) {
  if (!element) return;
  if (prefersReducedMotion || animationsPaused) {
    element.textContent = finalString;
    return;
  }

  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890/_➔[] ";
  const originalText = finalString.trim().toUpperCase();

  // Remember the real text and cancel any flip still running on this element,
  // so restarts can't compound into garbage.
  element.dataset.flipText = originalText;
  clearInterval(activeFlips.get(element));

  element.setAttribute('aria-label', originalText);
  element.textContent = originalText;

  let currentString = Array(originalText.length).fill(' ');
  let iteration = 0;
  
  const interval = setInterval(() => {
    element.textContent = currentString.join('');
    
    for (let i = 0; i < originalText.length; i++) {
      if (originalText[i] === ' ') {
        currentString[i] = ' ';
        continue;
      }
      
      if (iteration > i * 1.5 + 5) {
        currentString[i] = originalText[i];
      } else {
        currentString[i] = chars[Math.floor(Math.random() * chars.length)];
      }
    }
    
    const fullyComplete = currentString.join('') === originalText;
    if (fullyComplete || iteration > originalText.length * 3 + 10) {
      element.textContent = originalText;
      clearInterval(interval);
      activeFlips.delete(element);
    }
    
    iteration++;
  }, 25);

  activeFlips.set(element, interval);
}

// 7. Hangar Modals
function setupProjectModals() {
  const blueprintCards = document.querySelectorAll('.project-blueprint-card');
  const modal = document.getElementById('project-modal');
  const closeModalBtn = document.getElementById('close-modal-btn');
  const dialog = createDialog(modal, closeModalBtn, [
    document.getElementById('scroll-main'), document.getElementById('hud'), document.getElementById('preferences-controls')
  ], { onClose() {
    document.title = pageTitle;
    portfolioRouter?.navigate({ type: 'section', id: 'projects' }, { replace: true, applyRoute: false });
  } });
  portfolioDialogs.push(dialog);
  
  const modalBadge = document.getElementById('modal-project-badge');
  const modalTitle = document.getElementById('modal-project-title');
  const modalDetails = document.getElementById('modal-project-details');
  const modalStack = document.getElementById('modal-project-stack');
  const modalGithub = document.getElementById('modal-project-github');
  
  blueprintCards.forEach(card => {
    const trigger = card.querySelector('button');
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', modal.id);
    if (!trigger.hasAttribute('aria-label')) {
      trigger.setAttribute('aria-label', `Inspect ${card.querySelector('h3').textContent}`);
    }
    const projId = card.getAttribute('data-project');
    const open = () => {
      playSynthAudio('click');
      const specs = projectSpecs[projId];
      
      if (specs) {
        modalBadge.textContent = specs.badge;
        modalTitle.textContent = specs.title.toUpperCase();
        modal.querySelector('.spec-left h4').textContent = `// ${specs.detailsLabel || 'DESIGN DETAILS'}`;
        modal.querySelector('.spec-right h4').textContent = `// ${specs.stackLabel || 'INTEGRATION STACK'}`;
        renderContent(modalDetails, specs.details);
        
        modalStack.replaceChildren();
        specs.stack.forEach(tech => {
          const b = document.createElement('span');
          b.className = "badge badge-outline";
          b.textContent = tech;
          modalStack.appendChild(b);
        });
        
        modalGithub.href = specs.github || card.querySelector('.project-case-link').href;
        const buttonSpan = modalGithub.querySelector('span');
        if (buttonSpan) {
          buttonSpan.textContent = specs.buttonText || "GITHUB REPOSITORY";
        }
        
        document.title = `${specs.title} | Bilal Hasan`;
        document.getElementById('copy-project-link').dataset.shareId = projId;
        document.getElementById('project-share-status').textContent = '';
        dialog.open(trigger);
        flipText(modalTitle, specs.title);
      }
    };
    projectRoutes.set(projId, open);
    card.addEventListener('click', () => {
      if (portfolioRouter) portfolioRouter.navigate({ type: 'project', id: projId });
      else open();
    });
    
    card.addEventListener('mouseenter', () => {
      playSynthAudio('hover');
    });
  });
  
}

// 7b. Flight Journal Modals (Stories / Blog)
function setupStoryModals() {
  const storyCards = document.querySelectorAll('.story-card');
  const modal = document.getElementById('story-modal');
  const closeModalBtn = document.getElementById('close-story-modal-btn');
  const dialog = createDialog(modal, closeModalBtn, [
    document.getElementById('scroll-main'), document.getElementById('hud'), document.getElementById('preferences-controls')
  ], { onClose() {
    document.title = pageTitle;
    portfolioRouter?.navigate({ type: 'section', id: 'stories' }, { replace: true, applyRoute: false });
  } });
  portfolioDialogs.push(dialog);

  const modalDate = document.getElementById('modal-story-date');
  const modalTitle = document.getElementById('modal-story-title');
  const modalBody = document.getElementById('modal-story-body');
  const modalTags = document.getElementById('modal-story-tags');
  const modalCover = document.getElementById('modal-story-cover');
  const modalIcon = document.getElementById('modal-story-icon');
  const readingCard = modal.querySelector('.story-modal-card');
  const progress = document.getElementById('story-reading-progress');
  const updateProgress = () => {
    if (!modal.classList.contains('active')) return;
    const value = readingProgress(readingCard.scrollTop, readingCard.scrollHeight, readingCard.clientHeight);
    progress.setAttribute('aria-valuenow', String(value));
    document.getElementById('story-progress-fill').style.width = `${value}%`;
    document.getElementById('story-progress-label').textContent = `${value}% READ`;
  };
  readingCard.addEventListener('scroll', updateProgress, { passive: true });
  modal.addEventListener('load', updateProgress, true);
  window.addEventListener('resize', updateProgress);
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(updateProgress);
    observer.observe(readingCard);
    observer.observe(modalBody);
  }

  storyCards.forEach(card => {
    const trigger = card.querySelector('button');
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', modal.id);
    trigger.setAttribute('aria-label', `Read ${card.querySelector('h3').textContent}`);
    const storyId = card.getAttribute('data-story');
    const text = document.createElement('div');
    renderContent(text, storySpecs[storyId]?.body || '');
    const minutes = readingMinutes(text.textContent);
    const date = card.querySelector('.story-date');
    const metadata = document.createElement('div');
    metadata.className = 'story-meta';
    date.before(metadata);
    metadata.appendChild(date);
    const estimate = document.createElement('span');
    estimate.className = 'story-reading-time mono-font';
    estimate.textContent = `${minutes} MIN READ`;
    estimate.title = 'Estimated at 200 words per minute';
    metadata.appendChild(estimate);
    const open = () => {
      playSynthAudio('click');
      const story = storySpecs[storyId];

      if (story) {
        modalDate.textContent = story.date;
        modalTitle.textContent = story.title.toUpperCase();
        renderContent(modalBody, story.body);
        document.getElementById('story-reading-time').textContent = `${minutes} MIN READ`;

        modalTags.replaceChildren();
        story.tags.forEach(tag => {
          const b = document.createElement('span');
          b.textContent = tag;
          modalTags.appendChild(b);
        });

        if (story.cover) {
          modalCover.style.backgroundImage = `url('${story.cover}')`;
          modalIcon.style.display = 'none';
        } else {
          modalCover.style.backgroundImage = 'none';
          modalIcon.style.display = 'block';
          modalIcon.textContent = story.icon || '✈';
        }

        document.title = `${story.title} | Bilal Hasan`;
        document.getElementById('copy-story-link').dataset.shareId = storyId;
        document.getElementById('story-share-status').textContent = '';
        dialog.open(trigger);
        updateProgress();
        requestAnimationFrame(updateProgress);
        flipText(modalTitle, story.title.toUpperCase());
      }
    };
    storyRoutes.set(storyId, open);
    card.addEventListener('click', () => {
      if (portfolioRouter) portfolioRouter.navigate({ type: 'story', id: storyId });
      else open();
    });

    card.addEventListener('mouseenter', () => {
      playSynthAudio('hover');
    });
  });

}

// 8. Contact transmission: preserve drafts on failure and announce the outcome.
function setupContactForm() {
  const form = document.getElementById('customs-contact-form');
  if (!form) return;
  const status = document.getElementById('contact-status');
  const fallback = document.getElementById('contact-email-fallback');
  const submitBtn = form.querySelector('.form-submit-btn');
  const originalText = submitBtn.textContent.trim();

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitBtn.disabled || !form.reportValidity()) return;
    const result = validateContact({
      name: form.elements.name.value,
      email: form.elements.email.value,
      message: form.elements.message.value,
      gotcha: form.elements._gotcha.value
    });
    if (result.error) {
      status.textContent = result.error;
      fallback.href = 'mailto:khanjames160@gmail.com';
      fallback.hidden = false;
      return;
    }
    const { name, email, message } = result.fields;
    playSynthAudio('click');
    submitBtn.disabled = true;
    form.setAttribute('aria-busy', 'true');
    submitBtn.textContent = 'TRANSMITTING…';
    status.textContent = 'Sending your message…';
    fallback.hidden = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(CONTACT_ENDPOINT, {
        method: 'POST',
        credentials: 'omit',
        redirect: 'error',
        mode: 'cors',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ name, email, message, _gotcha: '' }),
        signal: controller.signal
      });
      if (!response.ok) throw new Error(`Contact service returned ${response.status}`);
      status.textContent = 'Message sent. Thank you for reaching out!';
      form.reset();
      playSynthAudio('chime');
    } catch (error) {
      status.textContent = 'Your message was not sent. Your draft is still in the form. Try again or send it by email.';
      fallback.href = 'mailto:khanjames160@gmail.com'
        + `?subject=${encodeURIComponent(`Portfolio contact from ${name}`)}`
        + `&body=${encodeURIComponent(`${message}\n\nReply to: ${email}`)}`;
      fallback.hidden = false;
    } finally {
      clearTimeout(timeout);
      submitBtn.disabled = false;
      submitBtn.textContent = originalText;
      form.removeAttribute('aria-busy');
    }
  });
}

// ==========================================================================
// ADVANCED INTERACTIVE FEATURE CODES: AUDIO SYNTH & FLIGHT GAME SYSTEM
// ==========================================================================

// 9. Procedural Web Audio API sound synthesizer
function setupAudioSynth() {
  const soundToggleBtn = document.getElementById('sound-toggle-btn');
  if (!soundToggleBtn) return;
  
  soundToggleBtn.addEventListener('click', () => {
    // Initialize AudioContext on first user interaction
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) {
        soundToggleBtn.disabled = true;
        soundToggleBtn.title = 'Audio is unavailable in this browser';
        return;
      }
      audioCtx = new AudioContext();
    }
    
    // Toggle audio
    audioMuted = !audioMuted;
    soundToggleBtn.setAttribute('aria-pressed', String(!audioMuted));
    soundToggleBtn.setAttribute('aria-label', audioMuted ? 'Enable cockpit audio' : 'Mute cockpit audio');
    
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [name, value] of Object.entries({
      width: '14', height: '14', viewBox: '0 0 24 24', fill: 'none',
      stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
    })) icon.setAttribute(name, value);
    const paths = ['M11 5 6 9H2v6h4l5 4V5z', ...(audioMuted
      ? ['M23 9 17 15', 'M17 9 23 15']
      : ['M15.54 8.46a5 5 0 0 1 0 7.07', 'M19.07 4.93a10 10 0 0 1 0 14.14'])];
    paths.forEach(d => {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      icon.appendChild(path);
    });
    soundToggleBtn.replaceChildren(icon);
    soundToggleBtn.className = audioMuted ? 'sound-btn text-muted' : 'sound-btn active text-amber';
    if (!audioMuted) {
      // Resume context if suspended
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      // Play indicator sound
      playSynthAudio('chime');
    }
  });
}

function playSynthAudio(type) {
  if (audioMuted || !audioCtx) return;
  
  // Resume context check
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  
  const osc = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();
  
  osc.connect(gainNode);
  gainNode.connect(audioCtx.destination);
  
  const now = audioCtx.currentTime;
  
  if (type === 'hover') {
    // High clicky diagnostic indicator tick
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1200, now);
    osc.frequency.exponentialRampToValueAtTime(2000, now + 0.05);
    
    gainNode.gain.setValueAtTime(0.015, now);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    
    osc.start(now);
    osc.stop(now + 0.05);
  } 
  else if (type === 'click') {
    // Decisive medium square sweep
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.1);
    
    gainNode.gain.setValueAtTime(0.04, now);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    
    osc.start(now);
    osc.stop(now + 0.1);
  } 
  else if (type === 'chime') {
    // Beautiful dual chime (Success signal)
    const osc2 = audioCtx.createOscillator();
    const gain2 = audioCtx.createGain();
    osc2.connect(gain2);
    gain2.connect(audioCtx.destination);
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now); // D5
    osc.frequency.setValueAtTime(880.00, now + 0.12); // A5
    gainNode.gain.setValueAtTime(0.05, now);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
    
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1174.66, now + 0.12); // D6
    gain2.gain.setValueAtTime(0.03, now + 0.12);
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
    
    osc.start(now);
    osc2.start(now + 0.12);
    
    osc.stop(now + 0.5);
    osc2.stop(now + 0.6);
  }
}

// 10. Manual steer flight game mode triggers & hooks
function setupManualFlightTriggers() {
  const gameBtn = document.getElementById('game-override-btn');
  const scene = threeSceneInstance;
  if (!gameBtn || !scene) return;
  const gameHud = document.getElementById('game-hud');
  const pauseBtn = document.getElementById('pause-game-btn');
  const restartBtn = document.getElementById('restart-game-btn');
  const status = document.getElementById('game-status');
  const steerButtons = [...document.querySelectorAll('[data-steer]')];
  const autopilotLed = document.getElementById('autopilot-led');
  const autopilotText = document.getElementById('autopilot-status-text');
  const flightCanvas = document.getElementById('canvas-container');
  let gameOverHandled = false;
  const input = bindFlightInput(window, steerButtons, {
    enabled: () => scene.gameActive && !scene.gamePaused && !gameOverHandled,
    onChange: state => { scene.keyboardInput = state; }
  });

  function fitFlightView() {
    if (scene.gameActive) {
      const sidePanel = window.matchMedia('(max-height: 500px) and (min-width: 600px)').matches;
      flightCanvas.style.width = sidePanel ? `${Math.max(1, gameHud.offsetLeft - 8)}px` : '';
      flightCanvas.style.height = sidePanel ? '' : `${Math.max(1, gameHud.offsetTop - 8)}px`;
    } else {
      flightCanvas.style.width = '';
      flightCanvas.style.height = '';
    }
    scene.onWindowResize?.();
  }
  window.addEventListener('resize', fitFlightView);
  if (window.ResizeObserver) new ResizeObserver(fitFlightView).observe(gameHud);

  function syncPauseControls() {
    pauseBtn.textContent = scene.gamePaused ? 'RESUME' : 'PAUSE';
    pauseBtn.setAttribute('aria-pressed', String(scene.gamePaused));
    pauseBtn.disabled = gameOverHandled;
    steerButtons.forEach(button => { button.disabled = scene.gamePaused; });
  }

  function pauseFlight(paused, message) {
    if (!scene.gameActive || (gameOverHandled && !paused)) return;
    input.reset();
    scene.setGamePaused(paused);
    syncPauseControls();
    status.textContent = message || (paused
      ? 'Flight paused. Fuel and position are frozen.'
      : 'Fly through rings to score and refuel.');
  }

  scene.onCollisionRing = () => playSynthAudio('chime');
  scene.onGameUpdate = stats => {
    document.getElementById('game-score').textContent = stats.score;
    const energyEl = document.getElementById('game-energy');
    energyEl.textContent = `${Math.round(stats.energy)}%`;
    energyEl.className = stats.energy > 50 ? 'stat-value text-green glow-green'
      : stats.energy > 20 ? 'stat-value text-amber glow-amber' : 'stat-value text-red animate-pulse';
    if (stats.score > highscore) {
      highscore = stats.score;
      saveHighScore(() => window.localStorage, highscore);
      document.getElementById('game-highscore').textContent = highscore;
    }
    if (stats.gameOver && !gameOverHandled) {
      gameOverHandled = true;
      pauseFlight(true, `Fuel exhausted. Score: ${stats.score}. Restart to fly again or exit.`);
      document.getElementById('flight-feedback').textContent = `Flight complete. Score: ${stats.score} points.`;
      restartBtn.focus({ preventScroll: true });
    }
  };

  gameBtn.disabled = false;
  setupHighScoreDisplay();
  gameBtn.addEventListener('click', () => {
    const active = !scene.gameActive;
    gameOverHandled = false;
    input.reset();
    playSynthAudio('click');
    scene.toggleGameMode(active);
    document.body.classList.toggle('game-mode', active);
    document.getElementById('scroll-main').inert = active;
    document.getElementById('preferences-controls').inert = active;
    gameBtn.classList.toggle('active', active);
    gameBtn.setAttribute('aria-pressed', String(active));
    gameHud.classList.toggle('active', active);
    gameHud.setAttribute('aria-hidden', String(!active));
    gameHud.inert = !active;
    document.querySelector('.hud-nav').classList.remove('mobile-open');
    document.getElementById('mobile-nav-toggle').setAttribute('aria-expanded', 'false');
    document.querySelector('.hud-nav').inert = window.matchMedia('(max-width: 1199px)').matches;
    document.querySelectorAll('.hud-nav .nav-btn').forEach(button => {
      if (button !== gameBtn) button.disabled = active;
      button.style.opacity = active && button !== gameBtn ? '0.3' : '';
    });
    autopilotLed.className = active ? 'indicator-led bg-amber' : 'indicator-led status-green blink';
    autopilotText.textContent = active ? 'MAN OVERRIDE' : 'SYS ACTIVE';
    autopilotText.className = active ? 'status-text glow-amber text-amber' : 'status-text glow-text text-green';
    if (active) {
      document.getElementById('flight-feedback').textContent = '';
      document.getElementById('game-score').textContent = '0';
      document.getElementById('game-energy').textContent = '100%';
      document.getElementById('game-energy').className = 'stat-value text-green glow-green';
      status.textContent = 'Fly through rings to score and refuel.';
      pauseBtn.focus({ preventScroll: true });
    } else {
      const returnTarget = window.matchMedia('(max-width: 1199px)').matches
        ? document.getElementById('mobile-nav-toggle') : gameBtn;
      returnTarget.focus({ preventScroll: true });
    }
    syncPauseControls();
    fitFlightView();
  });
  document.getElementById('exit-game-btn').addEventListener('click', () => {
    if (scene.gameActive) gameBtn.click();
  });
  pauseBtn.addEventListener('click', () => pauseFlight(!scene.gamePaused));
  restartBtn.addEventListener('click', () => {
    if (!scene.gameActive) return;
    gameOverHandled = false;
    input.reset();
    scene.restartGame();
    status.textContent = 'New flight started. Fly through rings to score and refuel.';
    document.getElementById('flight-feedback').textContent = '';
    syncPauseControls();
  });
  window.addEventListener('keydown', event => {
    if (!scene.gameActive || event.repeat) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      gameBtn.click();
    } else if (event.key.toLowerCase() === 'p') {
      event.preventDefault();
      pauseFlight(!scene.gamePaused);
    }
  });
  const pauseAway = () => {
    input.reset();
    if (scene.gameActive && !scene.gamePaused) pauseFlight(true, 'Flight paused while you were away. Select Resume to continue.');
  };
  window.addEventListener('blur', pauseAway);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseAway();
  });
}

function setupHighScoreDisplay() {
  const highscoreEl = document.getElementById('game-highscore');
  if (highscoreEl) {
    highscoreEl.textContent = highscore;
  }
}
