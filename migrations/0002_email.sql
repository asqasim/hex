-- Email accounts: one account per email address.
CREATE UNIQUE INDEX users_email ON users(email) WHERE kind = 'email';
