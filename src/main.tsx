import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './app/clay.css';
import './app/table.css';
import './app/phone.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('找不到應用程式根節點');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
