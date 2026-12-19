const path = require("path");
const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
} = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const region = process.env.AWS_REGION;
const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
const bucketName = process.env.S3_BUCKET_NAME || process.env.AWS_S3_BUCKET;

const s3Client =
  region && accessKeyId && secretAccessKey
    ? new S3Client({
        region,
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
      })
    : null;

function sanitizeFileName(fileName = "file.pdf") {
  return path
    .basename(fileName)
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "file.pdf";
}

function buildObjectKey(fileName) {
  const safeName = sanitizeFileName(fileName);
  const prefix = process.env.AWS_S3_PREFIX || "vericore/uploads";

  return `${prefix}/${Date.now()}-${safeName}`;
}

function buildKeyForCategory(category, fileName, documentId) {
  const safeName = sanitizeFileName(fileName);
  const prefix = process.env.AWS_S3_PREFIX || "vericore";
  const parts = [prefix, category];

  if (documentId) {
    parts.push(documentId);
  }

  parts.push(`${Date.now()}-${safeName}`);
  return parts.filter(Boolean).join("/");
}

function isPrivateBucket() {
  return String(process.env.S3_PRIVATE_BUCKET || "false").toLowerCase() === "true";
}

function buildPublicUrl(key) {
  if (!bucketName || !region) {
    return null;
  }

  return `https://${bucketName}.s3.${region}.amazonaws.com/${key}`;
}

async function buildSignedUrl(key, expiresIn = 3600) {
  if (!s3Client || !bucketName) {
    return null;
  }

  return getSignedUrl(
    s3Client,
    new GetObjectCommand({ Bucket: bucketName, Key: key }),
    { expiresIn }
  );
}

async function uploadFile(buffer, fileName, mimeType = "application/pdf") {
  if (!buffer) {
    throw new Error("File buffer is required");
  }

  if (!s3Client || !bucketName) {
    throw new Error("AWS S3 is not configured");
  }

  const key = buildObjectKey(fileName);

  await s3Client.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      Body: buffer,
      ContentType: mimeType,
    })
  );

  const publicUrl = buildPublicUrl(key);
  const fileUrl = isPrivateBucket()
    ? await buildSignedUrl(key, Number(process.env.S3_SIGNED_URL_EXPIRY_SECONDS || 3600))
    : publicUrl;

  return {
    bucket: bucketName,
    key,
    file_url: fileUrl,
    public_url: publicUrl,
    signed_url: isPrivateBucket() ? fileUrl : null,
    private_bucket: isPrivateBucket(),
  };
}

async function uploadFileWithCategory(buffer, fileName, mimeType = "application/pdf", category = "documents", documentId) {
  if (!buffer) {
    throw new Error("File buffer is required");
  }

  if (!s3Client || !bucketName) {
    throw new Error("AWS S3 is not configured");
  }

  const key = buildKeyForCategory(category, fileName, documentId);

  await s3Client.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      Body: buffer,
      ContentType: mimeType,
    })
  );

  const publicUrl = buildPublicUrl(key);
  const fileUrl = isPrivateBucket()
    ? await buildSignedUrl(key, Number(process.env.S3_SIGNED_URL_EXPIRY_SECONDS || 3600))
    : publicUrl;

  return {
    bucket: bucketName,
    key,
    file_url: fileUrl,
    public_url: publicUrl,
    signed_url: isPrivateBucket() ? fileUrl : null,
    private_bucket: isPrivateBucket(),
  };
}

module.exports = {
  s3Client,
  bucketName,
  uploadFile,
  uploadFileWithCategory,
  buildPublicUrl,
  buildSignedUrl,
  buildObjectKey,
  buildKeyForCategory,
  sanitizeFileName,
};