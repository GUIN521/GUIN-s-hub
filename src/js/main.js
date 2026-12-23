import { renderChrome } from './chrome.js';
import { initTheme } from './theme.js';
import { initNav } from './nav.js';
import { initFilters } from './filter.js';
import { initWater } from './ripple.js';
import { initFront } from './front.js';
import { initTaxonomy } from './taxonomy.js';
import { initPostPage } from './post-page.js';
import { initPlayer } from './player.js';
import { initAmbient } from './ambient.js';
import { initPjax } from './pjax.js';

// Everything that depends on the current <main> goes through here. PJAX calls it
// again right after swapping in the next page's content.
function enhanceMain() {
  initFilters();
  initWater();
  initFront();
  initTaxonomy();
  initPostPage();
}

renderChrome();
initTheme();
initAmbient();
initNav();
initPlayer();
enhanceMain();
initPjax(enhanceMain);

const year = document.querySelector('[data-year]');
if (year) year.textContent = String(new Date().getFullYear());
