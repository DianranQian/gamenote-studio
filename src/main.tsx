import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/zcool-kuaile/chinese-simplified-400.css';
import App from './App';
import { I18nProvider } from './lib/i18n';
import 'katex/dist/katex.min.css';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
);
