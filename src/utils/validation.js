function isValidEmail(email) {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  return re.test(
    String(email).toLowerCase()
  );
}

function isStrongPassword(password) {
  if (
    typeof password !== 'string' ||
    password.length < 8
  ) {
    return false;
  }

  if (!/[A-Z]/.test(password)) {
    return false;
  }

  if (!/[a-z]/.test(password)) {
    return false;
  }

  if (!/[0-9]/.test(password)) {
    return false;
  }

  return true;
}

function isFutureDate(dateStr) {
  const date = new Date(dateStr);

  if (isNaN(date.getTime())) {
    return false;
  }

  return date > new Date();
}

function parsePagination(query) {
  const limit = Math.min(
    parseInt(query.limit) || 10,
    100
  );

  const offset = Math.max(
    parseInt(query.offset) || 0,
    0
  );

  return {
    limit,
    offset,
  };
}

export {
  isValidEmail,
  isStrongPassword,
  isFutureDate,
  parsePagination,
};