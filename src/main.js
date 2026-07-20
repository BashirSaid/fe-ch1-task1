import { initBg } from './particles.js';
import { init } from './renderer.js';
import { CLASSES } from './data.js';

document.body.style.overflow = 'hidden';

initBg();
init({ CLASSES });
