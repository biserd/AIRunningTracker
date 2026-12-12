import test from "node:test";
import assert from "node:assert/strict";
import {duration,decimal,paceInput,rateText,solvePace,splits,mile,paceSummary,races} from "./pace";
import {formatDuration} from "./runningCalculators";
test("pace fixtures use full distances and precision",()=>{
  assert.deepEqual(paceSummary(solvePace("pace",5,duration("25:00"),0)).slice(0,3),["5:00/km","8:03/mi","12 km/h"]);
  assert.equal(solvePace("time",10,0,paceInput("5:30","min/km")).seconds,3300);
  assert.deepEqual(paceSummary({km:42.195,seconds:14400}).slice(0,2),["5:41/km","9:09/mi"]);
  assert.equal(7200/21.0975,14400/42.195);
  assert.equal(solvePace("distance",0,1800,360).km,5);
  const one=solvePace("time",mile,0,paceInput("8:00","min/mi"));
  assert.equal(formatDuration(one.seconds),"8:00");assert.equal(paceSummary(one)[0],"4:58/km");
  assert.equal(rateText(300,"km/h"),"12");assert.equal(paceInput("12","km/h"),300);
  assert.equal(rateText(3600/(8*mile),"mph"),"8");
  assert.equal(decimal("3.125"),3.125);assert.equal(duration("100:30:00"),361800);
  assert.equal(formatDuration(3599.99),"1:00:00");
  assert.ok(Math.abs((42.195/mile)*mile-42.195)<1e-10);
});
test("reject invalid inputs and keep fractional final checkpoints exact",()=>{
  for(const t of ["","-1:10","0:00","1.5","1:2","1:60","2:70:00","10","1:02:03:00"])assert.throws(()=>duration(t));
  for(const n of ["","0","-1","1e6","Infinity","NaN"])assert.throws(()=>decimal(n));
  assert.throws(()=>solvePace("distance",0,10,0));
  for(const km of [...Object.values(races),10.001,161.4,500])for(const unit of ["km","miles"] as const){
    const seconds=Math.round(km*359.52), plan=splits({km,seconds},unit);
    assert.equal(plan.rows.at(-1)?.cumulativeSeconds,seconds);
    assert.equal(plan.firstHalfSeconds+plan.secondHalfSeconds,seconds);
    for(const row of plan.rows){
      assert.ok(row.splitSeconds>=0);
      assert.ok(Math.abs(row.cumulativeSeconds-seconds*row.distance/(unit==="km"?km:km/mile))<=0.500001);
    }
  }
});
