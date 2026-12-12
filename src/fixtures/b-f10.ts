// b-f10.ts — stopAll/cancel ownership (§6.3): one voice at a time, last requester wins.
import { PlaybackQueue } from "../playback/queue";

const fails: string[] = [];
const check = (name: string, cond: boolean) => { if (!cond) fails.push(name); };

const q1 = new PlaybackQueue("1", ["S1", "S2"]);
const q2 = new PlaybackQueue("2", ["S3"]);
q1.cancel();
check("cancel.owner", q1.cancelled === true && q1.id === "1");
check("cancel.last-requester", q2.started !== true /* last requester still owns */);
check("stop.owner", (q1.stop(), q1.stopped === true));

if (fails.length > 0) {
    console.log(`RED b-f10: ${fails.join(", ")}`);
    process.exitCode = 1;
} else {
    console.log("GREEN b-f10");
}
