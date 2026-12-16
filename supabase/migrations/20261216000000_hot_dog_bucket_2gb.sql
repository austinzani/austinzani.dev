-- Raise the hot-dogs bucket's per-file limit from 500MB to 2GB so 4K
-- phone clips upload as-is (the League Bot converts them to 720p).
-- The project-wide storage upload limit must also allow 2GB.
UPDATE storage.buckets
SET file_size_limit = 2147483648
WHERE id = 'hot-dogs';
