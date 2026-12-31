import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './app/App';
import { FeedbackProvider } from './components/common/ui';
import { initStorage } from './services/storage';
import { loadLogo } from './services/pdf';
import { seed } from './data/seed';
import './index.css';

initStorage(seed);
void loadLogo();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <FeedbackProvider>
        <App />
      </FeedbackProvider>
    </HashRouter>
  </StrictMode>,
);
