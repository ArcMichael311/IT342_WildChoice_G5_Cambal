import { supabase } from '../../config/supabaseClient';

export const LOCAL_POLLS_KEY = 'wildchoice_local_polls';
export const LOCAL_VOTES_KEY = 'wildchoice_local_poll_votes';

export const isMissingElectionTableError = (error) => {
  const message = (error?.message || '').toLowerCase();
  return (
    message.includes("could not find the table 'public.polls'") ||
    message.includes("could not find the table 'public.poll_votes'") ||
    message.includes('relation "public.polls" does not exist') ||
    message.includes('relation "public.poll_votes" does not exist')
  );
};

export const readLocalJson = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key) || '[]');
  } catch (_error) {
    return [];
  }
};

export const writeLocalJson = (key, value) => {
  localStorage.setItem(key, JSON.stringify(value));
};

export const formatElectionError = (error) => {
  if (!error) {
    return '';
  }

  if (typeof error === 'string') {
    return error;
  }

  if (error.message) {
    return error.message;
  }

  try {
    return JSON.stringify(error);
  } catch (_serializationError) {
    return String(error);
  }
};

const buildFallbackPollId = (entry) => {
  const parts = [
    entry.client_id,
    entry.created_at || entry.createdAt,
    entry.created_by || entry.createdBy,
    entry.start_at || entry.startAt,
    entry.end_at || entry.endAt,
    entry.title
  ].filter(Boolean);

  return parts.join('::');
};

export const normalizePollRecord = (entry) => {
  let options = [];

  if (Array.isArray(entry.options)) {
    options = entry.options;
  } else if (typeof entry.options === 'string') {
    try {
      const parsed = JSON.parse(entry.options);
      if (Array.isArray(parsed)) {
        options = parsed;
      }
    } catch (_error) {
      options = entry.options
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }

  return {
    id: entry.clientId || entry.client_id || entry.id || buildFallbackPollId(entry),
    clientId: entry.clientId || entry.client_id || entry.id || buildFallbackPollId(entry),
    title: entry.title || 'Untitled Poll',
    description: entry.description || '',
    options: options.filter(Boolean),
    startAt: entry.start_at || entry.startAt || '',
    endAt: entry.end_at || entry.endAt || '',
    createdBy: entry.created_by || entry.createdBy || '',
    createdByName: entry.created_by_name || entry.createdByName || 'Unknown',
    createdAt: entry.created_at || entry.createdAt || ''
  };
};

export const normalizeVoteRecord = (entry) => ({
  id: entry.id || `${entry.poll_id || entry.pollId}:${entry.voter_id || entry.voterId}`,
  poll_id: entry.poll_id || entry.pollId,
  voter_id: entry.voter_id || entry.voterId,
  option: entry.option || '',
  created_at: entry.created_at || entry.createdAt || ''
});

export const upsertLocalPollRecord = (poll) => ({
  id: poll.clientId || poll.client_id || poll.id,
  client_id: poll.clientId || poll.client_id || poll.id,
  title: poll.title,
  description: poll.description,
  options: poll.options,
  start_at: poll.startAt,
  end_at: poll.endAt,
  created_by: poll.createdBy,
  created_by_name: poll.createdByName,
  created_at: poll.createdAt
});

export const upsertLocalVoteRecord = (vote) => ({
  id: `${vote.pollId || vote.poll_id}:${vote.voterId || vote.voter_id}`,
  poll_id: vote.pollId || vote.poll_id,
  voter_id: vote.voterId || vote.voter_id,
  option: vote.option,
  created_at: vote.createdAt || vote.created_at
});

export const mergePollRecords = (serverPolls, localPolls) => {
  const mergedMap = new Map();

  [...localPolls, ...serverPolls].forEach((poll) => {
    if (poll?.id) {
      mergedMap.set(poll.id, poll);
    }
  });

  return Array.from(mergedMap.values());
};

export const mergeVoteRecords = (serverVotes, localVotes) => {
  const mergedMap = new Map();

  [...localVotes, ...serverVotes].forEach((vote) => {
    const normalizedVote = normalizeVoteRecord(vote);
    const key = `${normalizedVote.poll_id}:${normalizedVote.voter_id}`;
    mergedMap.set(key, normalizedVote);
  });

  return Array.from(mergedMap.values());
};

export const getPollStatus = (poll, referenceDate = new Date()) => {
  const now = new Date(referenceDate);
  const start = poll.startAt ? new Date(poll.startAt) : null;
  const end = poll.endAt ? new Date(poll.endAt) : null;

  if (start && now < start) {
    return 'upcoming';
  }

  if (end && now > end) {
    return 'closed';
  }

  return 'active';
};

export const formatDateTime = (value) => {
  if (!value) {
    return 'N/A';
  }

  return new Date(value).toLocaleString();
};

export const calculatePollSummary = (poll, votes = []) => {
  const counts = {};
  const options = Array.isArray(poll?.options) ? poll.options : [];
  const pollVotes = votes.filter((vote) => vote.poll_id === poll.id);
  const totalVotes = pollVotes.length;

  options.forEach((option) => {
    counts[option] = 0;
  });

  pollVotes.forEach((vote) => {
    if (!Object.prototype.hasOwnProperty.call(counts, vote.option)) {
      counts[vote.option] = 0;
    }
    counts[vote.option] += 1;
  });

  const stats = options.map((option) => ({
    option,
    count: counts[option] || 0,
    percent: totalVotes > 0 ? Math.round(((counts[option] || 0) / totalVotes) * 100) : 0
  }));

  const winner = stats.reduce((best, current) => {
    if (!best || current.count > best.count) {
      return current;
    }
    return best;
  }, null);

  return {
    totalVotes,
    stats,
    winner: winner?.count ? winner : null,
    closed: getPollStatus(poll) === 'closed'
  };
};

export const loadElectionSnapshot = async ({ userId }) => {
  try {
    const localPolls = readLocalJson(LOCAL_POLLS_KEY).map(normalizePollRecord);
    const localVotes = readLocalJson(LOCAL_VOTES_KEY).map(normalizeVoteRecord);

    const { data: pollRows, error: pollError } = await supabase
      .from('polls')
      .select('*')
      .order('start_at', { ascending: true });

    let serverPolls = [];
    if (pollError) {
      if (!isMissingElectionTableError(pollError)) {
        throw pollError;
      }

      const localVoteMap = {};
      const localMyVotes = {};

      localVotes.forEach((vote) => {
        if (!localVoteMap[vote.poll_id]) {
          localVoteMap[vote.poll_id] = {};
        }
        localVoteMap[vote.poll_id][vote.option] = (localVoteMap[vote.poll_id][vote.option] || 0) + 1;

        if (userId && vote.voter_id === userId) {
          localMyVotes[vote.poll_id] = vote.option;
        }
      });

      return {
        polls: localPolls,
        votes: localVotes,
        voteMap: localVoteMap,
        myVotes: localMyVotes,
        source: 'local'
      };
    } else {
      serverPolls = (pollRows || []).map(normalizePollRecord);
    }

    const pollIds = serverPolls.map((poll) => poll.id).filter(Boolean);
    let serverVotes = [];

    if (pollIds.length > 0) {
      const { data: voteRows, error: voteError } = await supabase
        .from('poll_votes')
        .select('id, poll_id, voter_id, option, created_at')
        .in('poll_id', pollIds);

      if (voteError) {
        if (!isMissingElectionTableError(voteError)) {
          throw voteError;
        }
      } else {
        serverVotes = (voteRows || []).map(normalizeVoteRecord);
      }
    }

    const voteMap = {};
    const myVotes = {};

    serverVotes.forEach((vote) => {
      if (!voteMap[vote.poll_id]) {
        voteMap[vote.poll_id] = {};
      }
      voteMap[vote.poll_id][vote.option] = (voteMap[vote.poll_id][vote.option] || 0) + 1;

      if (userId && vote.voter_id === userId) {
        myVotes[vote.poll_id] = vote.option;
      }
    });

    return {
      polls: serverPolls,
      votes: serverVotes,
      voteMap,
      myVotes,
      source: 'supabase'
    };
  } catch (error) {
    return {
      polls: [],
      votes: [],
      voteMap: {},
      myVotes: {},
      source: 'supabase',
      error
    };
  }
};

export const createElectionPoll = async ({ user, pollForm }) => {
  const clientId = crypto.randomUUID();
  const payload = {
    clientId,
    title: pollForm.title.trim(),
    description: pollForm.description.trim(),
    options: pollForm.options.map((option) => option.trim()).filter(Boolean),
    startAt: new Date(pollForm.startAt).toISOString(),
    endAt: new Date(pollForm.endAt).toISOString(),
    createdBy: user.userId,
    createdByName: user.username || user.email,
    createdAt: new Date().toISOString()
  };

  try {
    const { data, error: pollError } = await supabase.from('polls').upsert({
      client_id: clientId,
      title: payload.title,
      description: payload.description,
      options: payload.options,
      start_at: payload.startAt,
      end_at: payload.endAt,
      created_by: payload.createdBy,
      created_by_name: payload.createdByName,
      created_at: payload.createdAt
    }, { onConflict: 'client_id' }).select().maybeSingle();

    if (pollError) {
      if (isMissingElectionTableError(pollError)) {
        const localRecord = normalizePollRecord({
          id: clientId,
          client_id: clientId,
          title: payload.title,
          description: payload.description,
          options: payload.options,
          start_at: payload.startAt,
          end_at: payload.endAt,
          created_by: payload.createdBy,
          created_by_name: payload.createdByName,
          created_at: payload.createdAt
        });

        const localPolls = readLocalJson(LOCAL_POLLS_KEY);
        const filteredPolls = localPolls.filter((poll) => (poll.client_id || poll.id) !== localRecord.clientId);
        filteredPolls.push(upsertLocalPollRecord(localRecord));
        writeLocalJson(LOCAL_POLLS_KEY, filteredPolls);

        return { poll: localRecord, source: 'local' };
      }

      return { error: pollError };
    }

    const savedPoll = normalizePollRecord(data || {
      id: clientId,
      clientId,
      title: payload.title,
      description: payload.description,
      options: payload.options,
      start_at: payload.startAt,
      end_at: payload.endAt,
      created_by: payload.createdBy,
      created_by_name: payload.createdByName,
      created_at: payload.createdAt
    });
    return { poll: savedPoll, source: 'supabase' };
  } catch (error) {
    return { error };
  }
};

export const submitElectionVote = async ({ user, pollId, option }) => {
  const payload = {
    pollId,
    voterId: user.userId,
    option,
    createdAt: new Date().toISOString()
  };

  try {
    const { error: voteError } = await supabase
      .from('poll_votes')
      .upsert({
        poll_id: pollId,
        voter_id: user.userId,
        option,
        created_at: payload.createdAt
      }, { onConflict: 'poll_id,voter_id' });

    if (voteError) {
      if (!isMissingElectionTableError(voteError)) {
        return { error: voteError };
      }

      const localVotes = readLocalJson(LOCAL_VOTES_KEY).map(normalizeVoteRecord).filter(
        (vote) => !(vote.poll_id === pollId && vote.voter_id === user.userId)
      );
      localVotes.push(
        upsertLocalVoteRecord({
          pollId,
          voterId: user.userId,
          option,
          createdAt: payload.createdAt
        })
      );
      writeLocalJson(LOCAL_VOTES_KEY, localVotes);

      return { vote: payload, source: 'local' };
    }

    return { vote: payload, source: 'supabase' };
  } catch (error) {
    return { error };
  }
};

export const deleteElectionPoll = async ({ user, pollId }) => {
  if (!user || (user.role !== 'admin' && user.role !== 'teacher')) {
    return { error: new Error('Only teachers or admins can delete polls.') };
  }

  if (!pollId) {
    return { error: new Error('Poll ID is required to delete a poll.') };
  }

  try {
    const { error: voteDeleteError } = await supabase
      .from('poll_votes')
      .delete()
      .eq('poll_id', pollId);

    if (voteDeleteError && !isMissingElectionTableError(voteDeleteError)) {
      return { error: voteDeleteError };
    }

    const { error: pollDeleteError } = await supabase
      .from('polls')
      .delete()
      .or(`id.eq.${pollId},client_id.eq.${pollId}`);

    if (pollDeleteError) {
      if (!isMissingElectionTableError(pollDeleteError)) {
        return { error: pollDeleteError };
      }
    }

    const localPolls = readLocalJson(LOCAL_POLLS_KEY).map(normalizePollRecord);
    const localVotes = readLocalJson(LOCAL_VOTES_KEY).map(normalizeVoteRecord);

    const nextLocalPolls = localPolls
      .filter((poll) => poll.id !== pollId && poll.clientId !== pollId)
      .map(upsertLocalPollRecord);
    const nextLocalVotes = localVotes
      .filter((vote) => vote.poll_id !== pollId)
      .map(upsertLocalVoteRecord);

    writeLocalJson(LOCAL_POLLS_KEY, nextLocalPolls);
    writeLocalJson(LOCAL_VOTES_KEY, nextLocalVotes);

    return {
      pollId,
      source: pollDeleteError || voteDeleteError ? 'local' : 'supabase'
    };
  } catch (error) {
    return { error };
  }
};