import React from 'react';
import { NavLink } from 'react-router-dom';
import './Sidebar.css';
import HomeIcon from './Sidebar Icons/Home.png';
import VotePollIcon from './Sidebar Icons/Vote Poll.png';
import ResultIcon from './Sidebar Icons/Result.png';
import ProfileIcon from './Sidebar Icons/Profile.png';
import VerifiedUserIcon from './Sidebar Icons/verified-user.png';
import LogoutIcon from './Sidebar Icons/logout.png';

function Sidebar({ activeMenu, onLogout, role }) {
  const normalizedRole = (role || 'student').toLowerCase();

  const menuByRole = {
    student: [
      { key: 'dashboard', label: 'Dashboard', path: '/dashboard', icon: HomeIcon },
      { key: 'voting-poll', label: 'Voting Poll', path: '/voting-poll', icon: VotePollIcon },
      { key: 'result', label: 'Result', path: '/result', icon: ResultIcon },
      { key: 'profile', label: 'Profile', path: '/profile', icon: ProfileIcon }
    ],
    teacher: [
      { key: 'dashboard', label: 'Dashboard', path: '/dashboard', icon: HomeIcon },
      { key: 'poll-request', label: 'VoteCast', path: '/poll-request', icon: VotePollIcon },
      { key: 'result', label: 'Result', path: '/result', icon: ResultIcon },
      { key: 'profile', label: 'Profile', path: '/profile', icon: ProfileIcon }
    ],
    admin: [
      { key: 'dashboard', label: 'Dashboard', path: '/dashboard', icon: HomeIcon },
      { key: 'user-verification', label: 'User Verification', path: '/user-verification', icon: VerifiedUserIcon },
      { key: 'poll-request', label: 'VoteCast', path: '/poll-request', icon: VotePollIcon },
      { key: 'result', label: 'Result', path: '/result', icon: ResultIcon },
      { key: 'profile', label: 'Profile', path: '/profile', icon: ProfileIcon }
    ]
  };

  const menuItems = menuByRole[normalizedRole] || menuByRole.student;

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <h2>WildChoice</h2>
      </div>
      <nav className="sidebar-menu">
        {menuItems.map((item) => (
          <NavLink
            key={item.key}
            to={item.path}
            className={`menu-item ${activeMenu === item.key ? 'active' : ''}`}
          >
            <img src={item.icon} alt={item.label} className="menu-icon" />
            <span>{item.label}</span>
          </NavLink>
        ))}
        <button
          className="menu-item logout"
          onClick={onLogout}
        >
          <img src={LogoutIcon} alt="Logout" className="menu-icon" />
          <span>Logout</span>
        </button>
      </nav>
    </aside>
  );
}

export default Sidebar;
