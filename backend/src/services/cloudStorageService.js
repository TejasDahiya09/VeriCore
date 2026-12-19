const path = require("path");
const { PutObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");
const { awsBucket, s3Client } = require("../config/integrations");

function sanitizeName(name = "file") {
  return path
    .basename(name)
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "file";
}

function buildObjectKey({ category = "documents", documentId, originalName }) {
  const safeName = sanitizeName(originalName);
  const parts = [process.env.AWS_S3_PREFIX || "vericore", category];
  if (documentId) {
    parts.push(documentId);
  }
  parts.push(`${Date.now()}-${safeName}`);
  return parts.filter(Boolean).join("/");
}

function getPublicS3Url(key) {
  if (!awsBucket || !key || !process.env.AWS_REGION) {
    return null;
  }

  return `https://${awsBucket}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;
}

async function uploadFileToS3() {
  // Disk-based file uploads are intentionally disabled.
  // Use `uploadBufferToS3({ buffer, originalName, contentType, category, documentId })` instead.
  throw new Error("uploadFileToS3(filePath, ...) is disabled. Use uploadBufferToS3 with an in-memory Buffer instead.");
}

async function uploadBufferToS3({ buffer, originalName, contentType, category, documentId }) {
  if (!s3Client || !awsBucket) {
    return {
      provider: "local",
      configured: false,
      uploaded: false,
    };
  }

  const key = buildObjectKey({ category, documentId, originalName });

  await s3Client.send(
    new PutObjectCommand({
      Bucket: awsBucket,
      Key: key,
      Body: buffer,
      ContentType: contentType || "application/octet-stream",
    })
  );

  return {
    provider: "s3",
    configured: true,
    uploaded: true,
    bucket: awsBucket,
    key,
    url: getPublicS3Url(key),
  };
}

async function deleteFromS3(key) {
  if (!s3Client || !awsBucket || !key) {
    return false;
  }

  await s3Client.send(
    new DeleteObjectCommand({
      Bucket: awsBucket,
      Key: key,
    })
  );

  return true;
}

module.exports = {
  uploadFileToS3,
  uploadBufferToS3,
  deleteFromS3,
  buildObjectKey,
  getPublicS3Url,
};