const { S3Client } = require("@aws-sdk/client-s3");
const { createClient } = require("@supabase/supabase-js");

const awsRegion = process.env.AWS_REGION;
const awsAccessKeyId = process.env.AWS_ACCESS_KEY_ID;
const awsSecretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
const awsBucket = process.env.S3_BUCKET_NAME || process.env.AWS_S3_BUCKET;

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const s3Client =
  awsRegion && awsAccessKeyId && awsSecretAccessKey
    ? new S3Client({
        region: awsRegion,
        credentials: {
          accessKeyId: awsAccessKeyId,
          secretAccessKey: awsSecretAccessKey,
        },
      })
    : null;

const supabaseClient =
  supabaseUrl && supabaseServiceRoleKey
    ? createClient(supabaseUrl, supabaseServiceRoleKey, {
        auth: { persistSession: false },
      })
    : null;

function getIntegrationStatus() {
  return {
    s3: {
      configured: Boolean(s3Client && awsBucket),
      bucket: awsBucket || null,
      region: awsRegion || null,
    },
    supabase: {
      configured: Boolean(supabaseClient),
      url: supabaseUrl || null,
    },
  };
}

module.exports = {
  awsBucket,
  s3Client,
  supabaseClient,
  getIntegrationStatus,
};