const os = require('os');
const prisma = require('../config/prisma');
const env = require('../config/env');
const inventoryService = require('../services/inventoryService');
const aiService = require('../services/aiService');
const notificationService = require('../services/notificationService');

const INSTANCE_ID = `${os.hostname()}-${process.pid}`;

/**
 * Acquires a distributed DB lease lock so multiple replicas/pods never run the same job concurrently.
 */
async function acquireJobLock(jobName, ttlMs = 120_000) {
  const now = new Date();
  const nextLease = new Date(now.getTime() + ttlMs);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.jobLock.findUnique({ where: { jobName } });
    if (!existing) {
      await tx.jobLock.create({
        data: { jobName, lockedBy: INSTANCE_ID, lockedUntil: nextLease }
      });
      return true;
    }

    if (existing.lockedUntil > now && existing.lockedBy !== INSTANCE_ID) {
      return false;
    }

    await tx.jobLock.update({
      where: { jobName },
      data: { lockedBy: INSTANCE_ID, lockedUntil: nextLease }
    });
    return true;
  });
}

async function releaseJobLock(jobName) {
  try {
    await prisma.jobLock.updateMany({
      where: { jobName, lockedBy: INSTANCE_ID },
      data: { lockedUntil: new Date(0) }
    });
  } catch (_err) {
    // ignore cleanup failures
  }
}

async function executeLockedJob(jobName, handlerFn) {
  let locked = false;
  try {
    locked = await acquireJobLock(jobName);
  } catch (err) {
    console.warn(`[JOB ${jobName}] Could not check DB lock:`, err.message);
    return { skipped: true, reason: 'LOCK_CHECK_FAILED' };
  }

  if (!locked) {
    return { skipped: true, reason: 'LOCKED_BY_ANOTHER_INSTANCE' };
  }

  const logEntry = await prisma.jobExecutionLog.create({
    data: {
      jobName,
      status: 'RUNNING',
      instanceId: INSTANCE_ID
    }
  });

  try {
    const summary = await handlerFn();
    await prisma.jobExecutionLog.update({
      where: { id: logEntry.id },
      data: {
        status: 'SUCCESS',
        summary: typeof summary === 'string' ? summary : JSON.stringify(summary),
        finishedAt: new Date()
      }
    });
    return { skipped: false, status: 'SUCCESS', summary };
  } catch (err) {
    await prisma.jobExecutionLog.update({
      where: { id: logEntry.id },
      data: {
        status: 'FAILED',
        errorDetail: err.message,
        finishedAt: new Date()
      }
    });
    console.error(`[JOB ${jobName} FAILED]`, err.message);
    return { skipped: false, status: 'FAILED', error: err.message };
  } finally {
    await releaseJobLock(jobName);
  }
}

async function runExpiryAndStockScanJob() {
  return executeLockedJob('EXPIRY_AND_STOCK_SCAN', async () => {
    const res = await inventoryService.scanSystemAlerts({ emitRealtime: true });
    return {
      scannedProducts: res.scannedProducts,
      scannedBatches: res.scannedBatches,
      newNotificationsCount: res.newNotificationsCount
    };
  });
}

async function runDailySummaryJob() {
  return executeLockedJob('DAILY_BUSINESS_SUMMARY', async () => {
    const summary = await aiService.generateBusinessSummary({ preset: 'today' });
    const dayKey = summary.period.endDate;
    await notificationService.createDeduplicatedNotification({
      category: 'SYSTEM',
      severity: 'INFO',
      title: `Daily Business Summary (${dayKey})`,
      message: summary.answer.slice(0, 1200),
      dedupKey: `daily-summary:${dayKey}`,
      audience: 'OWNER'
    });
    return { period: summary.period, mode: summary.mode };
  });
}

let scanTimer = null;
let summaryTimer = null;

function startScheduler() {
  if (process.env.ENABLE_SCHEDULER === 'false' || env.nodeEnv === 'test') {
    return;
  }

  const scanIntervalMs = Math.max(1, env.expiryScanIntervalMinutes) * 60 * 1000;
  scanTimer = setInterval(() => {
    runExpiryAndStockScanJob().catch(() => {});
  }, scanIntervalMs);
  if (typeof scanTimer.unref === 'function') scanTimer.unref();

  // Check daily summary once every 6 hours (dedupKey ensures max 1 summary per day)
  summaryTimer = setInterval(() => {
    runDailySummaryJob().catch(() => {});
  }, 6 * 60 * 60 * 1000);
  if (typeof summaryTimer.unref === 'function') summaryTimer.unref();
}

function stopScheduler() {
  if (scanTimer) clearInterval(scanTimer);
  if (summaryTimer) clearInterval(summaryTimer);
}

module.exports = {
  acquireJobLock,
  releaseJobLock,
  executeLockedJob,
  runExpiryAndStockScanJob,
  runDailySummaryJob,
  startScheduler,
  stopScheduler
};
