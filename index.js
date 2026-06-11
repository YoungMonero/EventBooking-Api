import 'dotenv/config';

import app from './src/app.js';
import pool from './src/config/db.js';


const PORT = process.env.PORT || 3000;

async function start() {
  try {
    const client = await pool.connect();

    console.log('✅ Database connected successfully');

    client.release();

    app.listen(PORT, () => {
      console.log(
        `🚀 Event Booking API running on http://localhost:${PORT}`
      );

      console.log(
        `   Environment: ${process.env.NODE_ENV || 'development'}`
      );

      console.log(
        `   Health check: http://localhost:${PORT}/health`
      );
    });
  } catch (err) {
    console.error(
      '❌ Failed to start server:',
      err.message
    );

    process.exit(1);
  }
}

process.on('SIGTERM', async () => {
  console.log('Shutting down gracefully...');

  await pool.end();

  process.exit(0);
});

start();