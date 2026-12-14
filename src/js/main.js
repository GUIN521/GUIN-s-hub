import { initTheme } from './theme.js';
import { initNav } from './nav.js';
initTheme();
initNav();
const year = document.querySelector('[data-year]');
if (year) year.textContent = String(new Date().getFullYear());