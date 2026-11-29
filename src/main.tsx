import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { applyTheme, getSavedTheme } from './lib/theme';
import './index.css';

// Apply persisted color palette before first paint to avoid theme flash
applyTheme(getSavedTheme());

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
