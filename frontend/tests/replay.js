import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { decisionRecord, policy } from "../src/decision";

// Use the test runner's loopback service, never an address from the record.
export async function replay(request, file) {
  const log = JSON.parse(await readFile(file, "utf8"));
  if (log.format !== 1 || log.decision.policy !== policy)
    throw Error("Unsupported decision version");
  const post = async (path, data) => {
    const response = await request.post("/api/v2/" + path, {
      data,
      maxRedirects: 0,
    });
    if (!response.ok())
      throw Error(path + " rejected replay input (" + response.status() + ")");
    return response.json();
  };
  const report = await post("assessment", log.assessment);
  const actual = JSON.parse(
    JSON.stringify(decisionRecord(log.assessment.home, report, log.draft)),
  );
  const server = await post("allocation", actual.input);
  const differences = Object.keys(actual).filter(
    (k) => !isDeepStrictEqual(actual[k], log.decision[k]),
  );
  if (!isDeepStrictEqual(actual.output, server))
    differences.push("server allocation");
  if (differences.length)
    throw Error("Replay differs: " + differences.join(", "));
  return log;
}
