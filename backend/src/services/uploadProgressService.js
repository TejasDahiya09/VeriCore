const jobs = new Map();

const JOB_TTL_MS = 15 * 60 * 1000;

function now() {
  return new Date().toISOString();
}

function scheduleExpiry(jobId) {
  const entry = jobs.get(jobId);
  if (!entry) {
    return;
  }

  if (entry.expiryTimer) {
    clearTimeout(entry.expiryTimer);
  }

  entry.expiryTimer = setTimeout(() => {
    jobs.delete(jobId);
  }, JOB_TTL_MS);

  if (typeof entry.expiryTimer.unref === "function") {
    entry.expiryTimer.unref();
  }
}

function sanitizeJob(job) {
  if (!job) {
    return null;
  }

  const { expiryTimer, ...safeJob } = job;
  return safeJob;
}

function upsertJob(jobId, patch = {}) {
  const existing = jobs.get(jobId) || {
    job_id: jobId,
    status: "queued",
    stage: "queued",
    progress: 0,
    message: "Queued for processing",
    detail: "Waiting for the backend to start processing.",
    created_at: now(),
    updated_at: now(),
    completed: false,
    error: null,
    document_id: null,
  };

  const updated = {
    ...existing,
    ...patch,
    job_id: jobId,
    updated_at: now(),
  };

  jobs.set(jobId, updated);
  scheduleExpiry(jobId);
  return updated;
}

function getJob(jobId) {
  return sanitizeJob(jobs.get(jobId));
}

function completeJob(jobId, patch = {}) {
  return upsertJob(jobId, {
    ...patch,
    status: "complete",
    stage: patch.stage || "complete",
    progress: patch.progress ?? 100,
    message: patch.message || "Processing complete",
    completed: true,
    error: null,
  });
}

function failJob(jobId, error, patch = {}) {
  return upsertJob(jobId, {
    ...patch,
    status: "error",
    stage: patch.stage || "error",
    progress: patch.progress ?? 100,
    message: patch.message || "Processing failed",
    detail: patch.detail || error?.message || String(error),
    completed: true,
    error: error?.message || String(error),
  });
}

module.exports = {
  upsertJob,
  getJob,
  completeJob,
  failJob,
};