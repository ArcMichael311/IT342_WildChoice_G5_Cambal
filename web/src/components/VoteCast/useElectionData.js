import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  calculatePollSummary,
  createElectionPoll,
  deleteElectionPoll,
  formatDateTime,
  formatElectionError,
  getPollStatus,
  loadElectionSnapshot,
  submitElectionVote
} from './electionStore';

const REFRESH_INTERVAL = 15000;

export function useElectionData(user) {
  const [polls, setPolls] = useState([]);
  const [votes, setVotes] = useState([]);
  const [voteMap, setVoteMap] = useState({});
  const [myVotes, setMyVotes] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [lastUpdated, setLastUpdated] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const snapshot = await loadElectionSnapshot({ userId: user?.userId });
      setPolls(snapshot.polls || []);
      setVotes(snapshot.votes || []);
      setVoteMap(snapshot.voteMap || {});
      setMyVotes(snapshot.myVotes || {});

      if (snapshot.source === 'local') {
        setMessage('Using local election storage until Supabase election tables are available.');
      } else {
        setMessage('');
      }

      setLastUpdated(new Date().toLocaleTimeString());

      if (snapshot.error && !snapshot.polls?.length) {
        setError(formatElectionError(snapshot.error) || 'Unable to load elections.');
      }
    } catch (pollError) {
      setError(formatElectionError(pollError) || 'Unable to load elections.');
    } finally {
      setLoading(false);
    }
  }, [user?.userId]);

  useEffect(() => {
    refresh();

    const timer = window.setInterval(() => {
      refresh();
    }, REFRESH_INTERVAL);

    const handleStorage = () => {
      refresh();
    };

    window.addEventListener('storage', handleStorage);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('storage', handleStorage);
    };
  }, [refresh]);

  const activePolls = useMemo(
    () => polls.filter((poll) => getPollStatus(poll) === 'active'),
    [polls]
  );

  const upcomingPolls = useMemo(
    () => polls.filter((poll) => getPollStatus(poll) === 'upcoming'),
    [polls]
  );

  const closedPolls = useMemo(
    () => polls.filter((poll) => getPollStatus(poll) === 'closed'),
    [polls]
  );

  const createPoll = useCallback(
    async (pollForm) => {
      const result = await createElectionPoll({ user, pollForm });
      if (result.error) {
        throw new Error(formatElectionError(result.error) || 'Unable to create poll.');
      }

      setMessage(
        result.source === 'local'
          ? 'VoteCast poll created locally. Create Supabase election tables to share it across accounts.'
          : 'VoteCast poll created successfully.'
      );
      await refresh();
      return result.poll;
    },
    [refresh, user]
  );

  const submitVote = useCallback(
    async (pollId, option) => {
      const result = await submitElectionVote({ user, pollId, option });
      if (result.error) {
        throw new Error(formatElectionError(result.error) || 'Unable to submit vote.');
      }

      setMessage(
        result.source === 'local'
          ? 'Vote submitted locally. Create Supabase election tables to share it across accounts.'
          : 'Vote submitted successfully.'
      );
      await refresh();
      return result.vote;
    },
    [refresh, user]
  );

  const deletePoll = useCallback(
    async (pollId) => {
      const result = await deleteElectionPoll({ user, pollId });
      if (result.error) {
        throw new Error(formatElectionError(result.error) || 'Unable to delete poll.');
      }

      setMessage(
        result.source === 'local'
          ? 'VoteCast poll deleted locally. Create Supabase election tables to sync across accounts.'
          : 'VoteCast poll deleted successfully.'
      );
      await refresh();
      return result.pollId;
    },
    [refresh, user]
  );

  const getPollSummary = useCallback(
    (poll) => calculatePollSummary(poll, votes),
    [votes]
  );

  const clearMessage = useCallback(() => setMessage(''), []);

  return {
    polls,
    votes,
    voteMap,
    myVotes,
    activePolls,
    upcomingPolls,
    closedPolls,
    loading,
    error,
    message,
    lastUpdated,
    createPoll,
    submitVote,
    deletePoll,
    refresh,
    clearMessage,
    getPollSummary,
    getPollStatus,
    formatDateTime
  };
}
