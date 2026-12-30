const http = require("node:http");
const { S3Client, PutObjectCommand, GetObjectCommand } = require("@aws-sdk/client-s3");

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

http.createServer(async (request, response) => {
  if (request.url === "/s3-test") {
    let status = 200;
    let body;
    try {
      body = await s3Test(request.method);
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
