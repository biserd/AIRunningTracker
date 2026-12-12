import test from "node:test";
import assert from "node:assert/strict";
import { recordedSplits } from "../recordedSplits";

test("no lap or synchronized sample data means no splits, not simulated metrics", () => {
  assert.deepEqual(recordedSplits(), []);
  assert.deepEqual(recordedSplits([{distance: 0, moving_time: 4}, {distance: 500}]), []);
  for (const [d, t] of [
    [[0, 1000],[0]], [[0, 1000],[0, 0]], [[0, 500, 1000],[0, 120, 91]],
    [[0, 700, 200],[0, 120, 190]], [[0, 900],[0, 240]], [[0, 1000],[0, NaN]], [[0, 3000],[0, 900]],
  ]) assert.deepEqual(recordedSplits([], {distance:{data:d},time:{data:t}}), []);
});

test("valid device laps take precedence and preserve measured units and missing fields", () => {
  const rows = recordedSplits([{distance:1609.344, moving_time:539.9, average_heartrate:147.3},
    {distance:0, moving_time:18}], {distance:{data:[0,1610]}, time:{data:[0,420]}}, "miles");
  assert.equal(rows.length,1);
  assert.equal(rows[0].source, "lap");
  assert.equal(rows[0].distanceFormatted,"1.00 mi");
  assert.equal(rows[0].paceFormatted,"9:00");
  assert.equal(rows[0].avgHeartRate,147);
  assert.equal(rows[0].elevation,undefined);
});

test("stream splits use measured elapsed time and the correct interval for each sensor", () => {
  const rows = recordedSplits([], {distance:{data:[0,500,1000,1500,2000]}, time:{data:[0,155,310,460,610]},
    altitude:{data:[20,30,25,23,27]}, heartrate:{data:[112,150,152,138,140]}});
  assert.deepEqual(rows.map(x=>[x.source,x.time,x.elevation,x.avgHeartRate]), [["stream",310,10,151],["stream",300,4,139]]);
  const [mile] = recordedSplits([], {distance:{data:[0,1610]}, time:{data:[0,540]}}, "miles");
  assert.equal(mile.avgHeartRate, undefined);
  assert.equal(mile.elevation, undefined);
});
