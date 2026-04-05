import React, { useState, useEffect, useCallback } from 'react';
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
  const [verificationUsers, setVerificationUsers] = useState([]);
  const [verificationSource, setVerificationSource] = useState('profiles');
  const [loadingVerificationUsers, setLoadingVerificationUsers] = useState(false);
  const [verificationError, setVerificationError] = useState('');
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

        const { data: profileData } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', authUser.id)
          .maybeSingle();

        if (profileData?.role) {
          resolvedRole = profileData.role;
        }

        if (authUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
          resolvedRole = 'admin';
        }

        await supabase.from('profiles').upsert({
          id: authUser.id,
          email: authUser.email,
          username: authUser.user_metadata?.username || localUser.username || authUser.email,
          role: resolvedRole,
          created_at: authUser.created_at || new Date().toISOString()
        });

        const avatarPath = authUser.user_metadata?.avatar_path || '';

        const normalizedUser = {
          userId: authUser.id,
          email: authUser.email,
          username: authUser.user_metadata?.username || localUser.username || authUser.email,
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

  const loadVerificationUsers = useCallback(async () => {
    setLoadingVerificationUsers(true);
    setVerificationError('');
    try {
      let profileErrorMessage = '';
      const { data: profileRows, error: profileError } = await supabase
        .from('profiles')
        .select('id, email, username, role, created_at')
        .order('created_at', { ascending: true });

      if (profileError) {
        profileErrorMessage = profileError.message || 'Unable to load users from profiles.';
      }

      let normalizedUsers = (profileRows || []).map((entry) => ({
        id: entry.id,
        idField: 'id',
        email: entry.email,
        username: entry.username || entry.email?.split('@')[0] || 'N/A',
        role: entry.role || 'student',
        created_at: entry.created_at
      }));

      normalizedUsers = normalizedUsers.filter(
        (entry) => (entry.email || '').toLowerCase() !== ADMIN_EMAIL.toLowerCase()
      );

      let source = 'profiles';

      // Fallback: support projects that already store users in a users table.
      if (normalizedUsers.length === 0) {
        const { data: userRows, error: usersError } = await supabase
          .from('users')
          .select('*');

        if (!usersError && Array.isArray(userRows) && userRows.length > 0) {
          source = 'users';
          normalizedUsers = userRows
            .map((entry) => {
              const resolvedId = entry.id || entry.user_id;
              const idField = entry.id ? 'id' : 'user_id';

              if (!resolvedId) {
                return null;
              }

              return {
                id: resolvedId,
                idField,
                email: entry.email || 'N/A',
                username: entry.username || entry.email?.split('@')[0] || 'N/A',
                role: entry.role || 'student',
                created_at: entry.created_at || ''
              };
            })
            .filter(
              (entry) =>
                entry && (entry.email || '').toLowerCase() !== ADMIN_EMAIL.toLowerCase()
            );
        } else if (usersError && profileErrorMessage) {
          setVerificationError(`${profileErrorMessage} Fallback users query also failed: ${usersError.message || 'Unable to load users table.'}`);
        } else if (usersError && !profileErrorMessage) {
          setVerificationError(usersError.message || 'Unable to load users for verification.');
        }
      }

      if (normalizedUsers.length === 0 && profileErrorMessage) {
        setVerificationError((current) => current || profileErrorMessage);
      }

      setVerificationSource(source);
      setVerificationUsers(normalizedUsers);
    } catch (err) {
      console.error('Failed to load verification users', err);
      setVerificationError('Unable to load users for verification.');
    } finally {
      setLoadingVerificationUsers(false);
    }
  }, [ADMIN_EMAIL]);

  const updateUserRole = async (targetUserId, nextRole) => {
    if (user?.role !== 'admin') {
      setVerificationError('Only admins can update user roles.');
      return;
    }

    if (targetUserId === user.userId) {
      setVerificationError('Admin account role cannot be changed.');
      return;
    }

    try {
      const targetEntry = verificationUsers.find((entry) => entry.id === targetUserId);
      const targetIdField = targetEntry?.idField || 'id';

      const { error } = await supabase
        .from(verificationSource)
        .update({ role: nextRole })
        .eq(targetIdField, targetUserId);

      if (error) {
        setVerificationError(error.message || 'Failed to update user role.');
        return;
      }

      setVerificationUsers((prevUsers) =>
        prevUsers.map((entry) =>
          entry.id === targetUserId
            ? {
                ...entry,
                role: nextRole
              }
            : entry
        )
      );
      setVerificationError(
        nextRole === 'teacher'
          ? 'User promoted to teacher successfully.'
          : 'Teacher demoted to student successfully.'
      );
    } catch (err) {
      console.error('Failed to update user role', err);
      setVerificationError('Failed to update user role.');
    }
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

  useEffect(() => {
    if (activeMenu === 'user-verification' && user?.role === 'admin') {
      loadVerificationUsers();
    }
  }, [activeMenu, loadVerificationUsers, user]);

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
            <VotingPoll />
          )}

          {activeMenu === 'poll-request' && (
            <VoteCast user={user} />
          )}

          {activeMenu === 'result' && (
            <Result />
          )}

          {activeMenu === 'profile' && (
            <Profile user={user} setUser={setUser} />
          )}

          {activeMenu === 'user-verification' && (
            <UserVerification
              user={user}
              loadingVerificationUsers={loadingVerificationUsers}
              verificationError={verificationError}
              verificationUsers={verificationUsers}
              onUpdateUserRole={updateUserRole}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
