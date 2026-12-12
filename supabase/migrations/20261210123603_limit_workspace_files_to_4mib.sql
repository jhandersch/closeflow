-- Keep Storage uploads and downloads within Vercel's default Function payload
-- limit. The API route also enforces this limit before storing a file.
update storage.buckets
set file_size_limit = 4194304
where id = 'closeflow-files';
