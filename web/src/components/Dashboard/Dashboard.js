import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Sidebar from '../Sidebar/Sidebar';
import Profile from '../Profile/Profile';
import DashboardHome from './DashboardHome';
import VotingPoll from '../Voting Poll/VotingPoll';
import VoteCast from '../VoteCast/VoteCast';
import Result from '../Result/Result';
import UserVerification from '../User Verification/UserVerification';
import './Dashboard.css';
import { supabase } from '../../config/supabaseClient';

const roleMenuAccess = {
  student: ['dashboard', 'voting-poll', 'result', 'profile'],
  teacher: ['dashboard', 'poll-request', 'result', 'profile'],
  admin: ['dashboard', 'user-verification', 'poll-request', 'result', 'profile']
};

function Dashboard() {
  const ADMIN_EMAIL = 'cit.admin@cit.edu';
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('user') || 'null');
    } catch (_error) {
      return null;
    }
  });
  const location = useLocation();
  const navigate = useNavigate();

  const menuFromPath = location.pathname.replace(/^\//, '');
  const activeMenu = menuFromPath === '' || menuFromPath === 'dashboard' ? 'dashboard' : menuFromPath;
  const menuLabels = {
    dashboard: 'Dashboard',
    'voting-poll': 'Voting Poll',
    'poll-request': 'VoteCast',
    result: 'Result',
    profile: 'Profile',
    'user-verification': 'User Verification'
  };

  useEffect(() => {
    const loadUserProfile = async () => {
      try {
        const {
          data: { user: authUser },
          error
        } = await supabase.auth.getUser();

        if (error || !authUser) {
          window.location.href = '/login';
          return;
        }

        const localUser = JSON.parse(localStorage.getItem('user') || '{}');
        let resolvedRole = authUser.user_metadata?.role || localUser.role || 'student';
        let resolvedUsername = authUser.user_metadata?.username || localUser.username || authUser.email;

        const { data: profileData } = await supabase
          .from('profiles')
          .select('username, role')
          .eq('id', authUser.id)
          .maybeSingle();

        if (profileData?.username) {
          resolvedUsername = profileData.username;
        }
        if (profileData?.role) {
          resolvedRole = profileData.role;
        }

        if ((!profileData?.role || !profileData?.username) && authUser.email) {
          const { data: emailProfileData } = await supabase
            .from('profiles')
            .select('username, role')
            .eq('email', authUser.email)
            .maybeSingle();

          if (emailProfileData?.username && !profileData?.username) {
            resolvedUsername = emailProfileData.username;
          }
          if (emailProfileData?.role && !profileData?.role) {
            resolvedRole = emailProfileData.role;
          }
        }

        if (authUser.email && !profileData?.role) {
          const { data: legacyUserData } = await supabase
            .from('users')
            .select('username, role')
            .eq('email', authUser.email)
            .maybeSingle();

          if (legacyUserData?.username && !profileData?.username) {
            resolvedUsername = legacyUserData.username;
          }
          if (legacyUserData?.role) {
            resolvedRole = legacyUserData.role;
          }
        }

        if (authUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
          resolvedRole = 'admin';
        }

        const currentMetadataRole = authUser.user_metadata?.role || '';
        const currentMetadataUsername = authUser.user_metadata?.username || '';
        if (currentMetadataRole !== resolvedRole || currentMetadataUsername !== resolvedUsername) {
          await supabase.auth.updateUser({
            data: {
              ...authUser.user_metadata,
              role: resolvedRole,
              username: resolvedUsername
            }
          });
        }

        await supabase.from('profiles').upsert({
          id: authUser.id,
          email: authUser.email,
          username: resolvedUsername,
          role: resolvedRole,
          created_at: authUser.created_at || new Date().toISOString()
        });

        const avatarPath = authUser.user_metadata?.avatar_path || '';

        const normalizedUser = {
          userId: authUser.id,
          email: authUser.email,
          username: resolvedUsername,
          role: resolvedRole,
          accountCreated: authUser.created_at || localUser.accountCreated || '',
          avatarPath,
          avatarUrl: authUser.user_metadata?.avatar_url || ''
        };

        setUser(normalizedUser);
        localStorage.setItem('user', JSON.stringify(normalizedUser));
      } catch (err) {
        console.error('Failed to load user profile', err);
        window.location.href = '/login';
      }
    };

    loadUserProfile();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/login';
  };

  useEffect(() => {
    const validMenus = ['dashboard', 'voting-poll', 'poll-request', 'result', 'profile', 'user-verification'];
    if (!validMenus.includes(activeMenu)) {
      navigate('/dashboard', { replace: true });
      return;
    }

    const normalizedRole = (user?.role || 'student').toLowerCase();
    const allowedMenus = roleMenuAccess[normalizedRole] || roleMenuAccess.student;
    if (!allowedMenus.includes(activeMenu)) {
      navigate('/dashboard', { replace: true });
      return;
    }
  }, [activeMenu, navigate, user]);

  if (!user) {
    return null;
  }

  return (
    <div className="dashboard-container">
      <Sidebar 
        activeMenu={activeMenu}
        onLogout={handleLogout}
        role={user?.role}
      />

      {/* Main content */}
      <div className="main-content">
        <header className="dashboard-header">
          <h1>{menuLabels[activeMenu] || 'Dashboard'}</h1>
          <div className="user-info">
            <span>Welcome, {user.username || user.email}</span>
          </div>
        </header>

        <div className="dashboard-content">
          {activeMenu === 'dashboard' && (
            <DashboardHome user={user} />
          )}

          {activeMenu === 'voting-poll' && (
            <VotingPoll user={user} />
          )}

          {activeMenu === 'poll-request' && (
            <VoteCast user={user} />
          )}

          {activeMenu === 'result' && (
            <Result user={user} />
          )}

          {activeMenu === 'profile' && (
            <Profile user={user} setUser={setUser} />
          )}

          {activeMenu === 'user-verification' && (
            <UserVerification user={user} />
          )}
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
