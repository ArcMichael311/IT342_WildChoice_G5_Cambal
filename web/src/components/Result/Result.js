import React from 'react';
import { useElectionData } from '../VoteCast/useElectionData';
import { formatDateTime, formatElectionError } from '../VoteCast/electionStore';
import './Result.css';

function Result({ user = {} }) {
  const userRole = user?.role || 'student';
  const { closedPolls, loading, error, message, lastUpdated, getPollSummary, myVotes } = useElectionData(user);

  return (
    <div className="content-section result-section">
      <div className="section-header-row">
        <h2>Results</h2>
        <span className="section-status">Live{lastUpdated ? ` • Updated ${lastUpdated}` : ''}</span>
      </div>

      <p className="result-note">Results are visible only after the poll is closed.</p>

      {userRole === 'student' && closedPolls.length === 0 && (
        <p className="result-note">Student access will show the poll after it closes.</p>
      )}

      {loading ? (
        <p>Loading results...</p>
      ) : error ? (
        <p>{formatElectionError(error)}</p>
      ) : closedPolls.length === 0 ? (
        <p>No closed polls available yet.</p>
      ) : (
        <div className="result-list">
          {closedPolls.map((poll) => {
            const summary = getPollSummary(poll);
            const winnerText = summary.winner ? `${summary.winner.option} (${summary.winner.percent}%)` : 'No votes cast';

            return (
              <div className="result-card" key={poll.id}>
                <div className="schedule-card-top">
                  <h3>{poll.title}</h3>
                  <span className="poll-state state-closed">Closed</span>
                </div>
                <p>{poll.description || 'No description provided.'}</p>
                <p><strong>Closed:</strong> {formatDateTime(poll.endAt)}</p>
                <p><strong>Winner:</strong> {winnerText}</p>
                <p><strong>You voted:</strong> {myVotes[poll.id] || 'No recorded vote'}</p>

                <div className="result-bars">
                  {summary.stats.map((item) => (
                    <div className="result-bar-row" key={`${poll.id}-${item.option}`}>
                      <div className="result-bar-head">
                        <span>{item.option}</span>
                        <span>{item.count} votes</span>
                      </div>
                      <div className="result-bar-track">
                        <div className="result-bar-fill" style={{ width: `${item.percent}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {message && <p className="result-message">{message}</p>}
    </div>
  );
}

export default Result;
