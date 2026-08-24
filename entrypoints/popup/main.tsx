import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './style.css';

const COMPACT_BELOW = 900;

if (window.screen?.availHeight && window.screen.availHeight < COMPACT_BELOW) {
  document.documentElement.classList.add('igf-compact');
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
