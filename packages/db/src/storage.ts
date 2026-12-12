/** Fillagring via S3-API:et. Lokalt SeaweedFS i Docker, i drift valfri S3-kompatibel tjänst. */
import { CreateBucketCommand, GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

let client: S3Client | undefined;

function s3() {
  client ??= new S3Client({
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION ?? 'us-east-1',
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY ?? '',
      secretAccessKey: process.env.S3_SECRET_KEY ?? '',
    },
  });
  return client;
}

const bucket = () => process.env.S3_BUCKET ?? 'takt-exports';

/** Skapar bucketen om den inte finns. Anropas när workern startar. */
export async function ensureBucket() {
  try {
    await s3().send(new HeadBucketCommand({ Bucket: bucket() }));
    return;
  } catch {
    // Finns inte, eller så får nyckeln inte fråga. Försök skapa den.
  }
  try {
    await s3().send(new CreateBucketCommand({ Bucket: bucket() }));
  } catch (e) {
    // I drift skapas bucketen oftast i förväg, och nycklarna får bara läsa och skriva filer.
    console.warn(`Kunde inte kontrollera eller skapa bucketen ${bucket()}; antar att den finns.`, (e as Error).message);
  }
}

export async function putFile(key: string, body: Uint8Array, contentType: string) {
  await s3().send(new PutObjectCommand({ Bucket: bucket(), Key: key, Body: body, ContentType: contentType }));
}

/** En tidsbegränsad länk för att ladda ner filen direkt från lagringen. */
export async function downloadUrl(key: string, filename: string, expiresIn = 3600) {
  return getSignedUrl(
    s3(),
    new GetObjectCommand({ Bucket: bucket(), Key: key, ResponseContentDisposition: `attachment; filename="${filename}"` }),
    { expiresIn }
  );
}
