import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { logRtpReport } from './game/rtp';
import './styles/neon.css';

// Prove the math before a single pixel is drawn. Throws in dev if the
// theoretical RTP drifts outside the 90-95% band or the paytable invariants
// break, so a bad weight edit fails loudly instead of shipping quietly.
logRtpReport();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
