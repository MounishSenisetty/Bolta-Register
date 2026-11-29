import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { getLang, resetDemoIfNewDay } from './lib/store';
import { setLanguage } from './lib/phrases';
import './index.css';

resetDemoIfNewDay(); // fresh sample data each day, before the first screen shows
setLanguage(getLang()); // Hindi or English as the big line; switching reloads the page
document.documentElement.lang = getLang();

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
