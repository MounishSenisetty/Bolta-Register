import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { getLang, resetDemoFromUrl, resetDemoIfNewDay } from './lib/store';
import { setLanguage } from './lib/phrases';
import './index.css';

// Demo reset link (any page + ?reset=1). The parameter is then dropped from the address, so a reload or a
// bookmark of the page does not wipe a demo halfway through.
const url = new URL(window.location.href);
const justReset = resetDemoFromUrl(url);
if (justReset) {
  url.searchParams.delete('reset');
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
}
resetDemoIfNewDay(); // fresh sample data each day, before the first screen shows
setLanguage(getLang()); // Hindi or English as the big line; switching reloads the page
document.documentElement.lang = getLang();

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App justReset={justReset} />
    </BrowserRouter>
  </React.StrictMode>,
);
