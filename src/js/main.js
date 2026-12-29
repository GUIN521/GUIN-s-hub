import { renderChrome } from './chrome.js';
import { initTheme } from './theme.js';
import { initNav } from './nav.js';
import { initFilters } from './filter.js';
import { initFront } from './front.js';
import { initTaxonomy } from './taxonomy.js';
import { initPostPage } from './post-page.js';
import { initPlayer } from './player.js';
import { initReveal } from './reveal.js';
import { initCursorFx } from './cursor-fx.js';
import { initSea } from './sea.js';
import { initPjax } from './pjax.js';
import './easterEgg.js';

// Everything that depends on the current <main> goes through here. PJAX calls it
// again right after swapping in the next page's content.
function enhanceMain() {
  initFilters();
  initFront();
  initTaxonomy();
  initPostPage();
}

renderChrome();
initTheme();
initNav();
initPlayer();
enhanceMain();
initReveal();
initCursorFx();
initSea();
initPjax(enhanceMain);

const year = document.querySelector('[data-year]');
if (year) year.textContent = String(new Date().getFullYear());
