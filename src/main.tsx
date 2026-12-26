import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {firstLaunchIcons} from './lib/iconSet';
import {startTheme} from './lib/settings';
import './index.css';

function render() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

startTheme();

const icons = firstLaunchIcons();
if (icons) icons.then(render);
else render();
