import React, { useMemo, useState } from 'react';
import { useElectionData } from '../VoteCast/useElectionData';
import { formatDateTime, formatElectionError, getPollStatus } from '../VoteCast/electionStore';
import './VotingPoll.css';

function VotingPoll({ user = {} }) {
  const userRole = user?.role || 'student';
  const { polls, loading, error, message, lastUpdated, submitVote, refresh, voteMap, myVotes, getPollSummary } = useElectionData(user);
  const [selectedVotes, setSelectedVotes] = useState({});
  const [submittingPollId, setSubmittingPollId] = useState('');

  const sortedPolls = useMemo(
    () => [...polls].sort((first, second) => new Date(first.startAt || first.endAt) - new Date(second.startAt || second.endAt)),
    [polls]
  );

  const handleVote = async (pollId) => {
    const selectedOption = selectedVotes[pollId];
    if (!selectedOption) {
      return;
    }

    setSubmittingPollId(pollId);
    try {
      await submitVote(pollId, selectedOption);
      await refresh();
    } finally {
      setSubmittingPollId('');
    }
  };

  return (
    <div className="content-section voting-poll-section">
      <div className="section-header-row">
        <h2>Voting Poll</h2>
        <span className="section-status">Live{lastUpdated ? ` • Updated ${lastUpdated}` : ''}</span>
      </div>

      {userRole !== 'student' ? (
        <p>Only students can vote in this section.</p>
      ) : loading ? (
        <p>Loading polls...</p>
      ) : error ? (
        <p>{formatElectionError(error)}</p>
      ) : (
        <>
          <div className="vote-poll-panel">
            <h3>Available Elections</h3>
            {sortedPolls.length === 0 ? (
              <p>No elections available yet.</p>
            ) : (
              <div className="vote-poll-list">
                {sortedPolls.map((poll) => {
                  const status = getPollStatus(poll);
                  const summary = getPollSummary(poll);

                  return (
                    <div className="vote-poll-card" key={poll.id}>
                      <div className="schedule-card-top">
                        <h4>{poll.title}</h4>
                        <span className={`poll-state state-${status}`}>{status}</span>
                      </div>
                      <p>{poll.description || 'No description provided.'}</p>
                      <p><strong>Starts:</strong> {formatDateTime(poll.startAt)}</p>
                      <p><strong>Ends:</strong> {formatDateTime(poll.endAt)}</p>

                      {status === 'active' ? (
                        <>
                          <div className="vote-options-list">
                            {poll.options.map((option) => (
                              <label className="vote-option-row" key={`${poll.id}-${option}`}>
                                <input
                                  type="radio"
                                  name={`vote-${poll.id}`}
                                  checked={selectedVotes[poll.id] === option}
                                  onChange={() => setSelectedVotes((prev) => ({ ...prev, [poll.id]: option }))}
                                />
                                <span>{option}</span>
                                <span className="vote-count">{voteMap[poll.id]?.[option] || 0} votes</span>
                              </label>
                            ))}
                          </div>
                          <div className="vote-poll-footer">
                            <button
                              className="btn-action"
                              onClick={() => handleVote(poll.id)}
                              disabled={!selectedVotes[poll.id] || submittingPollId === poll.id}
                            >
                              {submittingPollId === poll.id ? 'Submitting...' : 'Submit Vote'}
                            </button>
                            {myVotes[poll.id] && <span className="my-vote-note">You voted: {myVotes[poll.id]}</span>}
                          </div>
                        </>
                      ) : (
                        <div className="poll-preview-note">
                          {status === 'upcoming'
                            ? 'Voting is not open yet. Check the schedule above for the start time.'
                            : 'This election is closed. See results in the Results page.'}
                        </div>
                      )}

                      <div className="poll-progress-inline">
                        {summary.stats.map((item) => (
                          <div className="progress-inline-item" key={`${poll.id}-${item.option}-active`}>
                            <span className="progress-inline-label">{item.option}</span>
                            <div className="progress-inline-bar">
                              <div className="progress-inline-fill" style={{ width: `${item.percent}%` }} />
                            </div>
                            <span className="progress-inline-meta">{item.percent}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {message && <p className="voting-poll-message">{message}</p>}
        </>
      )}
    </div>
  );
}

export default VotingPoll;
