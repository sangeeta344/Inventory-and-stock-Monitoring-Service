const prisma = require('../config/prisma');
const { runExpiryAndStockScanJob, runDailySummaryJob } = require('./scheduler');

async function main() {
  const job = process.argv[2] || 'EXPIRY_AND_STOCK_SCAN';
  console.log(`[CRON JOB] Running ${job}...`);

  let result;
  if (job === 'DAILY_BUSINESS_SUMMARY') {
    result = await runDailySummaryJob();
  } else {
    result = await runExpiryAndStockScanJob();
  }

  console.log('[CRON JOB RESULT]', JSON.stringify(result));
  if (result.status === 'FAILED') {
    process.exitCode = 1;
  }
}

main()
  .catch((err) => {
    console.error('[CRON JOB ERROR]', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
