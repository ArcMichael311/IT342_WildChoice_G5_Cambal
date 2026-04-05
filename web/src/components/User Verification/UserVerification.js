import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../config/supabaseClient';
import './UserVerification.css';

function UserVerification({ user }) {
  const ADMIN_EMAIL = 'cit.admin@cit.edu';
  const [verificationUsers, setVerificationUsers] = useState([]);
  const [verificationSource, setVerificationSource] = useState('profiles');
  const [loadingVerificationUsers, setLoadingVerificationUsers] = useState(false);
  const [verificationError, setVerificationError] = useState('');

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
    } catch (error) {
      console.error('Failed to load verification users', error);
      setVerificationError('Unable to load users for verification.');
    } finally {
      setLoadingVerificationUsers(false);
    }
  }, []);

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
    } catch (error) {
      console.error('Failed to update user role', error);
      setVerificationError('Failed to update user role.');
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      loadVerificationUsers();
    }
  }, [loadVerificationUsers, user]);

  const studentUsers = verificationUsers.filter((entry) => (entry.role || 'student') === 'student');
  const teacherUsers = verificationUsers.filter((entry) => (entry.role || 'student') === 'teacher');

  const renderVerificationCard = (entry) => (
    <div className="verification-card" key={entry.id}>
      <div className="verification-meta">
        <p><strong>Username:</strong> {entry.username || 'N/A'}</p>
        <p><strong>Email:</strong> {entry.email}</p>
        <p>
          <strong>Role:</strong>{' '}
          <span className={`role-pill role-${entry.role || 'student'}`}>
            {(entry.role || 'student').charAt(0).toUpperCase() + (entry.role || 'student').slice(1)}
          </span>
        </p>
      </div>
      <button
        className="btn-action"
        disabled={entry.role === 'admin'}
        onClick={() => updateUserRole(entry.id, entry.role === 'teacher' ? 'student' : 'teacher')}
      >
        {entry.role === 'admin'
          ? 'Admin Account'
          : entry.role === 'teacher'
            ? 'Demote to Student'
            : 'Promote to Teacher'}
      </button>
    </div>
  );

  return (
    <div className="content-section user-verification-section">
      <div className="section-header-row">
        <h2>User Verification</h2>
        <span className="section-status">Live</span>
      </div>
      {user.role !== 'admin' ? (
        <p>Only admins can access this section.</p>
      ) : loadingVerificationUsers ? (
        <p>Loading users...</p>
      ) : verificationError ? (
        <div className="verification-error">
          <p><strong>Unable to load users:</strong> {verificationError}</p>
          <p>Check your `profiles` table RLS SELECT policy for admin access.</p>
        </div>
      ) : verificationUsers.length === 0 ? (
        <p>No users found. Register users first to manage roles.</p>
      ) : (
        <div className="verification-groups">
          <section className="verification-group">
            <h3>Students ({studentUsers.length})</h3>
            {studentUsers.length === 0 ? (
              <p>No students found.</p>
            ) : (
              <div className="verification-list">
                {studentUsers.map((entry) => renderVerificationCard(entry))}
              </div>
            )}
          </section>

          <section className="verification-group">
            <h3>Teachers ({teacherUsers.length})</h3>
            {teacherUsers.length === 0 ? (
              <p>No teachers found.</p>
            ) : (
              <div className="verification-list">
                {teacherUsers.map((entry) => renderVerificationCard(entry))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default UserVerification;
