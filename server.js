const http = require("node:http");
const { Readable } = require("node:stream");
const { S3Client, PutObjectCommand, GetObjectCommand, ListObjectsV2Command, DeleteObjectCommand } = require("@aws-sdk/client-s3");

const port = Number(process.env.PORT || 8080);
const testKey = "s3-test/hello.txt";
const testContent = "Xin chào từ vibe-node-test\n";

let s3;
function getS3() {
  // Endpoint, region and keys come from the AWS_* runtime variables.
  s3 ??= new S3Client({ forcePathStyle: true });
  return s3;
}

async function s3Test(method) {
  const object = { Bucket: process.env.S3_BUCKET, Key: testKey };
  if (method === "POST") {
    await getS3().send(new PutObjectCommand({ ...object, Body: testContent }));
  }
  const result = await getS3().send(new GetObjectCommand(object));
  const content = await result.Body.transformToString();
  return { key: testKey, wrote: method === "POST", content, matches: content === testContent };
}

const otherBucket = "vibe-6cd65d0688b34e9a8a89de5d082d701f";

async function attempt(operation) {
  try {
    await operation();
    return { allowed: true };
  } catch (error) {
    return { allowed: false, error: error.name, httpStatus: error.$metadata?.httpStatusCode, message: error.message };
  }
}

async function list() {
  const result = await getS3().send(new ListObjectsV2Command({ Bucket: process.env.S3_BUCKET }));
  return { objects: (result.Contents ?? []).map(({ Key, Size }) => ({ key: Key, size: Size })) };
}

async function quotaTest() {
  const size = 201 * 1024 * 1024;
  const chunk = Buffer.alloc(1024 * 1024);
  const body = Readable.from((function* () {
    for (let i = 0; i < 201; i++) yield chunk;
  })(), { objectMode: false });
  const client = new S3Client({ forcePathStyle: true, requestChecksumCalculation: "WHEN_REQUIRED", maxAttempts: 1 });
  const upload = await attempt(() => client.send(new PutObjectCommand({
    Bucket: process.env.S3_BUCKET, Key: "s3-test/over-quota.bin", Body: body, ContentLength: size,
  })));
  return { size, upload };
}

async function crossTest() {
  const object = { Bucket: otherBucket, Key: "s3-test/cross.txt" };
  return {
    bucket: otherBucket,
    list: await attempt(() => getS3().send(new ListObjectsV2Command({ Bucket: otherBucket }))),
    write: await attempt(() => getS3().send(new PutObjectCommand({ ...object, Body: "x" }))),
    read: await attempt(() => getS3().send(new GetObjectCommand(object))),
  };
}

async function remove() {
  await getS3().send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: testKey }));
  return { deleted: testKey, ...(await list()) };
}

const routes = {
  "GET /s3-test": () => s3Test("GET"),
  "POST /s3-test": () => s3Test("POST"),
  "DELETE /s3-test": remove,
  "GET /s3-list": list,
  "POST /s3-quota": quotaTest,
  "POST /s3-cross": crossTest,
};

http.createServer(async (request, response) => {
  const route = routes[`${request.method} ${request.url}`];
  if (route) {
    let status = 200;
    let body;
    try {
      body = await route();
    } catch (error) {
      console.error(error);
      status = 500;
      body = { error: error.name, httpStatus: error.$metadata?.httpStatusCode };
    }
    response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify(body) + "\n");
    return;
  }
  response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  response.end((process.env.GREETING || "Hello from Node.js") + "\n");
}).listen(port, "0.0.0.0");
