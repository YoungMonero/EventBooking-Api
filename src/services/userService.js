import pool from '../config/db.js';
import { hashPassword, verifyPassword } from '../utils/crypto.js';
import { generateToken } from '../utils/jwt.js';

async function registerUser({ username, email, password }) {
  const password_hash = hashPassword(password);

  const result = await pool.query(
    `INSERT INTO users (username, email, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id, username, email, created_at`,
    [username, email.toLowerCase(), password_hash]
  );

  const user = result.rows[0];

  const token = generateToken({
    id: user.id,
    email: user.email,
    username: user.username,
  });

  return {
    user,
    token,
  };
}

async function loginUser({ email, password }) {
  const result = await pool.query(
    `SELECT
       id,
       username,
       email,
       password_hash
     FROM users
     WHERE email = $1`,
    [email.toLowerCase()]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const user = result.rows[0];

  const valid = verifyPassword(
    password,
    user.password_hash
  );

  if (!valid) {
    return null;
  }

  const token = generateToken({
    id: user.id,
    email: user.email,
    username: user.username,
  });

  return {
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
    },
    token,
  };
}

async function getUserById(id) {
  const result = await pool.query(
    `SELECT
       id,
       username,
       email,
       created_at
     FROM users
     WHERE id = $1`,
    [id]
  );

  return result.rows[0] || null;
}

export {
  registerUser,
  loginUser,
  getUserById,
};