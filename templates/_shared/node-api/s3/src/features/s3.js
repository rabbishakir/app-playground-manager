import { S3Client, CreateBucketCommand, HeadBucketCommand, ListObjectsV2Command, PutObjectCommand } from '@aws-sdk/client-s3';

export const name = 's3';
export const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION,
  forcePathStyle: true,
  credentials: { accessKeyId: process.env.S3_ACCESS_KEY, secretAccessKey: process.env.S3_SECRET_KEY },
});
const Bucket = process.env.S3_BUCKET;

async function ensureBucket() {
  try { await s3.send(new HeadBucketCommand({ Bucket })); }
  catch { await s3.send(new CreateBucketCommand({ Bucket })); }
}

export function register(app) {
  app.get('/api/storage', async (_req, res) => {
    try {
      await ensureBucket();
      const r = await s3.send(new ListObjectsV2Command({ Bucket }));
      res.json({ bucket: Bucket, objects: (r.Contents || []).map((o) => o.Key) });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });
  app.put('/api/storage/:key', async (req, res) => {
    try {
      await ensureBucket();
      await s3.send(new PutObjectCommand({ Bucket, Key: req.params.key, Body: JSON.stringify(req.body ?? {}) }));
      res.status(201).json({ key: req.params.key });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });
}
