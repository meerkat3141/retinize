import { useState } from 'react';
import CursorGrid from './components/CursorGrid';
import Sidebar from './components/Sidebar';
import { ConfigProvider } from './ConfigContext';
import Home from './pages/Home';
import Scan from './pages/Scan';
import Dashboard from './pages/Dashboard';
import './App.css';

const PAGE_META = {
  scan: {
    title: 'Scan',
    subtitle: 'Enter patient details, upload a fundus photo, and review the result.'
  },
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Search and review every scan that has been run.'
  }
};

function App() {
  const [tab, setTab] = useState('home');

  return (
    <ConfigProvider>
      <CursorGrid />
      {tab === 'home' ? (
        <Home onNavigate={setTab} />
      ) : (
        <div className="shell">
          <Sidebar active={tab} onNavigate={setTab} />
          <div className="shell__content">
            <header className="shell__topbar">
              <h1>{PAGE_META[tab].title}</h1>
              <p>{PAGE_META[tab].subtitle}</p>
            </header>
            <main className="shell__main">
              {tab === 'scan' && <Scan />}
              {tab === 'dashboard' && <Dashboard />}
            </main>
          </div>
        </div>
      )}
    </ConfigProvider>
  );
}

export default App;
