import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { AuthProvider } from './auth';
import AuthGate from './components/AuthGate';
import { DBProvider } from './data/store';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AuthProvider>
      <AuthGate>
        <DBProvider>
          <App />
        </DBProvider>
      </AuthGate>
    </AuthProvider>
  </React.StrictMode>
);
