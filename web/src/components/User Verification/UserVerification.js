import React from 'react';
import './UserVerification.css';

function UserVerification({ user, loadingVerificationUsers, verificationError, verificationUsers, onUpdateUserRole }) {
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
        onClick={() => onUpdateUserRole(entry.id, entry.role === 'teacher' ? 'student' : 'teacher')}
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
      <h2>User Verification</h2>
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
