import React from 'react';
import './VoteCast.css';

function VoteCast({ user }) {
  return (
    <div className="content-section votecast-section">
      <h2>VoteCast</h2>
      {user.role === 'admin' ? (
        <p>Admin can review and verify VoteCast entries in this section.</p>
      ) : user.role === 'teacher' ? (
        <p>Teachers can submit and manage VoteCast entries in this section.</p>
      ) : (
        <p>You do not have access to VoteCast in this account role.</p>
      )}
    </div>
  );
}

export default VoteCast;
