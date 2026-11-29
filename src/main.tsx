import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { resetDemoIfNewDay } from './lib/store';
import './index.css';

resetDemoIfNewDay(); // fresh sample data each day, before the first screen shows

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
