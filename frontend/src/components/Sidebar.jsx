import SpecularButton from './SpecularButton';
import { IconHome, IconScan, IconDashboard, IconEye } from './Icons';
import './Sidebar.css';

const NAV_ITEMS = [
  { id: 'home', label: 'Home', Icon: IconHome },
  { id: 'scan', label: 'Scan', Icon: IconScan },
  { id: 'dashboard', label: 'Dashboard', Icon: IconDashboard }
];

export default function Sidebar({ active, onNavigate }) {
  return (
    <aside className="sidebar">
      <button className="sidebar__brand" onClick={() => onNavigate('home')}>
        <span className="sidebar__brand-mark">
          <IconEye width={19} height={19} />
        </span>
        <span className="sidebar__brand-name">Retinize</span>
      </button>

      <nav className="sidebar__nav" aria-label="Main">
        {NAV_ITEMS.map(({ id, label, Icon }) => (
          <SpecularButton
            key={id}
            size="sm"
            className={`sidebar__nav-item${active === id ? ' sidebar__nav-item--active' : ''}`}
            tint="#ffffff"
            tintOpacity={active === id ? 0.09 : 0}
            textColor={active === id ? '#ffffff' : '#a3a39f'}
            baseColor="#6b6b68"
            onClick={() => onNavigate(id)}
          >
            <Icon />
            <span className="sidebar__nav-label">{label}</span>
          </SpecularButton>
        ))}
      </nav>

      <div className="sidebar__footer">
        Research and educational tool. Not a medical device.
      </div>
    </aside>
  );
}
