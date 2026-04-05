import React from 'react';
import { useElectionData } from '../VoteCast/useElectionData';
import { formatElectionError } from '../VoteCast/electionStore';
import './DashboardHome.css';

function DashboardHome({ user }) {
  const userRole = user?.role || 'student';
  const { activePolls, upcomingPolls, loading, error, message, lastUpdated, getPollSummary, formatDateTime } = useElectionData(user);
  const palette = ['#4a0000', '#c0392b', '#f39c12', '#2ecc71', '#3498db', '#8e44ad'];

  const buildConicGradient = (stats) => {
    const positiveStats = stats.filter((item) => item.count > 0);

    if (positiveStats.length === 0) {
      return 'conic-gradient(#e5e5e5 0% 100%)';
    }

    let current = 0;
    const segments = positiveStats.map((item, index) => {
      const start = current;
      current += item.percent;
      const color = palette[index % palette.length];
      return `${color} ${start}% ${current}%`;
    });

    if (current < 100) {
      segments.push(`#e5e5e5 ${current}% 100%`);
    }

    return `conic-gradient(${segments.join(', ')})`;
  };

  const renderChart = (poll) => {
    const summary = getPollSummary(poll);

    return (
      <div className="poll-chart-card" key={poll.id}>
        <div className="poll-chart-header">
          <div>
            <h3>{poll.title}</h3>
            <p>{poll.description || 'No description provided.'}</p>
          </div>
          <div className="poll-chart-status">Active</div>
        </div>

        <div className="poll-chart-body">
          <div className="donut-chart" style={{ background: buildConicGradient(summary.stats) }}>
            <div className="donut-hole">
              <span className="donut-value">{summary.totalVotes}</span>
              <span className="donut-label">votes</span>
            </div>
          </div>

          <div className="poll-chart-legend">
            {summary.stats.length === 0 ? (
              <p>No options available.</p>
            ) : (
              summary.stats.map((item, index) => (
                <div className="legend-row" key={`${poll.id}-${item.option}`}>
                  <span className="legend-swatch" style={{ background: palette[index % palette.length] }} />
                  <span className="legend-option">{item.option}</span>
                  <span className="legend-meta">{item.count} votes ({item.percent}%)</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="dashboard-home-shell">
      <div className="content-section dashboard-home-section">
        <div className="welcome-card">
          <h2>Welcome, {user.username || user.email}!</h2>
          <p>You have successfully logged in to your account.</p>
        </div>
      </div>

      <div className="content-section dashboard-home-section">
        <div className="section-header-row">
          <h2>Upcoming Voting Schedule</h2>
          <span className="section-status">Live{lastUpdated ? ` • Updated ${lastUpdated}` : ''}</span>
        </div>
        <p className="dashboard-note">Signed in as {userRole}.</p>
        {loading ? (
          <p>Loading schedules...</p>
        ) : error ? (
          <p>{formatElectionError(error)}</p>
        ) : upcomingPolls.length === 0 ? (
          <p>No upcoming schedules yet.</p>
        ) : (
          <div className="schedule-list dashboard-schedule-list">
            {upcomingPolls.map((poll) => (
              <div className="schedule-card" key={poll.id}>
                <h3>{poll.title}</h3>
                <p>{poll.description || 'No description provided.'}</p>
                <p><strong>Starts:</strong> {formatDateTime(poll.startAt)}</p>
                <p><strong>Ends:</strong> {formatDateTime(poll.endAt)}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="content-section dashboard-home-section">
        <div className="section-header-row">
          <h2>Live Election Percentages</h2>
          <span className="section-status">Real-time</span>
        </div>
        {loading ? (
          <p>Loading election charts...</p>
        ) : activePolls.length === 0 ? (
          <p>No active elections at the moment.</p>
        ) : (
          <div className="chart-grid">
            {activePolls.map((poll) => renderChart(poll))}
          </div>
        )}
      </div>

      {message && (
        <div className="content-section dashboard-home-section dashboard-message-section">
          <p className="dashboard-note">{message}</p>
        </div>
      )}
      </div>
  );
}

export default DashboardHome;
