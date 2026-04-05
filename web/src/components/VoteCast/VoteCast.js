import React, { useMemo, useState } from 'react';
import { useElectionData } from './useElectionData';
import { formatDateTime, getPollStatus } from './electionStore';
import './VoteCast.css';

function VoteCast({ user }) {
  const { polls, loading, error, message, lastUpdated, createPoll, deletePoll, refresh } = useElectionData(user);
  const [pollForm, setPollForm] = useState({
    title: '',
    description: '',
    options: ['', ''],
    startAt: '',
    endAt: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [deletingPollId, setDeletingPollId] = useState('');

  const visiblePolls = useMemo(
    () => [...polls].sort((first, second) => new Date(first.startAt || first.endAt) - new Date(second.startAt || second.endAt)),
    [polls]
  );

  const handleFieldChange = (event) => {
    const { name, value } = event.target;
    setPollForm((prev) => ({
      ...prev,
      [name]: value
    }));
  };

  const handleOptionChange = (index, value) => {
    setPollForm((prev) => {
      const nextOptions = [...prev.options];
      nextOptions[index] = value;
      return {
        ...prev,
        options: nextOptions
      };
    });
  };

  const addOption = () => {
    setPollForm((prev) => ({
      ...prev,
      options: [...prev.options, '']
    }));
  };

  const removeOption = (index) => {
    setPollForm((prev) => {
      if (prev.options.length <= 2) {
        return prev;
      }

      return {
        ...prev,
        options: prev.options.filter((_, optionIndex) => optionIndex !== index)
      };
    });
  };

  const resetForm = () => {
    setPollForm({
      title: '',
      description: '',
      options: ['', ''],
      startAt: '',
      endAt: ''
    });
  };

  const handleCreatePoll = async (event) => {
    event.preventDefault();

    if (!user || (user.role !== 'admin' && user.role !== 'teacher')) {
      return;
    }

    const cleanOptions = pollForm.options.map((option) => option.trim()).filter(Boolean);

    if (!pollForm.title.trim() || cleanOptions.length < 2 || !pollForm.startAt || !pollForm.endAt) {
      return;
    }

    if (new Date(pollForm.endAt) <= new Date(pollForm.startAt)) {
      return;
    }

    setSubmitting(true);
    try {
      await createPoll({
        title: pollForm.title,
        description: pollForm.description,
        options: cleanOptions,
        startAt: pollForm.startAt,
        endAt: pollForm.endAt
      });
      resetForm();
      await refresh();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePoll = async (poll) => {
    if (!poll?.id) {
      return;
    }

    const shouldDelete = window.confirm(`Delete "${poll.title}"? This action cannot be undone.`);
    if (!shouldDelete) {
      return;
    }

    setDeletingPollId(poll.id);
    try {
      await deletePoll(poll.id);
      await refresh();
    } finally {
      setDeletingPollId('');
    }
  };

  return (
    <div className="content-section votecast-section">
      <div className="section-header-row">
        <h2>VoteCast</h2>
        <span className="section-status">Live{lastUpdated ? ` • Updated ${lastUpdated}` : ''}</span>
      </div>

      {user.role !== 'admin' && user.role !== 'teacher' ? (
        <p>You do not have access to VoteCast in this account role.</p>
      ) : (
        <>
          <form className="votecast-form" onSubmit={handleCreatePoll}>
            <div className="votecast-grid">
              <div className="field-group field-span-2">
                <label htmlFor="title">Poll Title</label>
                <input id="title" name="title" type="text" value={pollForm.title} onChange={handleFieldChange} placeholder="Enter poll title" />
              </div>

              <div className="field-group field-span-2">
                <label htmlFor="description">Description</label>
                <textarea id="description" name="description" rows="3" value={pollForm.description} onChange={handleFieldChange} placeholder="Enter poll description" />
              </div>

              <div className="field-group field-span-2">
                <div className="field-header-row">
                  <label>Options</label>
                  <button type="button" className="add-option-btn" onClick={addOption}>+ Add Option</button>
                </div>
                <div className="option-builder-list">
                  {pollForm.options.map((option, index) => (
                    <div className="option-builder-row" key={`option-${index}`}>
                      <input
                        type="text"
                        value={option}
                        placeholder={`Option ${index + 1}`}
                        onChange={(event) => handleOptionChange(index, event.target.value)}
                      />
                      <button type="button" className="remove-option-btn" disabled={pollForm.options.length <= 2} onClick={() => removeOption(index)}>
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="field-group">
                <label htmlFor="startAt">Voting Starts</label>
                <input id="startAt" name="startAt" type="datetime-local" value={pollForm.startAt} onChange={handleFieldChange} />
              </div>

              <div className="field-group">
                <label htmlFor="endAt">Voting Ends</label>
                <input id="endAt" name="endAt" type="datetime-local" value={pollForm.endAt} onChange={handleFieldChange} />
              </div>
            </div>

            <button className="btn-action" type="submit" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create VoteCast Poll'}
            </button>
          </form>

          {message && <p className="votecast-message">{message}</p>}
          {error && <p className="votecast-error">{error}</p>}

          <div className="scheduled-polls-panel">
            <div className="section-header-row">
              <h3>Scheduled Polls</h3>
              <span className="section-status">Real-time schedule</span>
            </div>

            {loading ? (
              <p>Loading polls...</p>
            ) : visiblePolls.length === 0 ? (
              <p>No polls scheduled yet.</p>
            ) : (
              <div className="schedule-list votecast-schedule-list">
                {visiblePolls.map((poll) => {
                  const status = getPollStatus(poll);

                  return (
                    <div className="schedule-card" key={poll.id}>
                      <div className="schedule-card-top">
                        <h4>{poll.title}</h4>
                        <div className="schedule-card-actions">
                          <span className={`poll-state state-${status}`}>{status}</span>
                          <button
                            type="button"
                            className="delete-poll-btn"
                            onClick={() => handleDeletePoll(poll)}
                            disabled={deletingPollId === poll.id}
                          >
                            {deletingPollId === poll.id ? 'Deleting...' : 'Delete'}
                          </button>
                        </div>
                      </div>
                      <p>{poll.description || 'No description provided.'}</p>
                      <p><strong>Starts:</strong> {formatDateTime(poll.startAt)}</p>
                      <p><strong>Ends:</strong> {formatDateTime(poll.endAt)}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default VoteCast;
