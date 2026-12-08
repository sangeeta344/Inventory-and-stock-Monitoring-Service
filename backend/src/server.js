const http = require('http');
const env = require('./config/env');
const prisma = require('./config/prisma');
const app = require('./app');
const { initSocketServer } = require('./sockets');
const { startScheduler, stopScheduler } = require('./jobs/scheduler');

const server = http.createServer(app);
initSocketServer(server);
startScheduler();

server.listen(env.port, () => {
  console.log(`[BACKEND] Smart Supermarket shared API + Socket.IO listening on port ${env.port}`);
  console.log(`[BACKEND] Allowed CORS origins: ${env.corsOrigins.join(', ')}`);
  console.log(
    `[BACKEND] AI Business Assistant: model=${env.geminiModel}, liveKey=${
      env.geminiApiKey ? 'configured' : 'not set (deterministic fallback active)'
    }`
  );
});

async function shutdown(signal) {
  console.log(`[BACKEND] Received ${signal}. Shutting down gracefully...`);
  stopScheduler();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
