// b-f09.ts — queue: sentence-chunking + ordering (§6.3) — first chunk starts playback.
import { chunkSentences, PlaybackQueue } from "../playback/queue";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

check("chunk.order", chunkSentences("One. Two. Three.").length === 3);
check("chunk.order.first", chunkSentences("First sentence. Second one.")[0] === "First sentence.");
check("chunk.strip-blank", chunkSentences("").length === 0);
check("queue.first-chunk", PlaybackQueue.firstChunk("One. Two.") === "One.");
check("queue.remain", PlaybackQueue.remaining("One. Two. Three.").length === 2);

if (fails.length > 0) {
    console.log(`RED b-f09: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f09");
}
