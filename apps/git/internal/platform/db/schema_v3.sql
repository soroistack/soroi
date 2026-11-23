-- theme is 'system', 'light' or 'dark'. 'system' follows the operating system setting.
ALTER TABLE users ADD COLUMN theme TEXT NOT NULL DEFAULT 'system';
