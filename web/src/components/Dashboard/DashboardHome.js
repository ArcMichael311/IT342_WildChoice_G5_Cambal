import React from 'react';
import './DashboardHome.css';

function DashboardHome({ user }) {
  return (
    <div className="content-section dashboard-home-section">
      <div className="welcome-card">
        <h2>Welcome, {user.username || user.email}!</h2>
        <p>You have successfully logged in to your account.</p>
      </div>
    </div>
  );
}

export default DashboardHome;
