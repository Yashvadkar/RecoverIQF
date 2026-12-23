import assert from "node:assert/strict";
import { history, type Interval } from "../src/components/charts/collection-history";

const rows = [
  {day:"2024-02-29",amount:3.23,payments:1},
  {day:"2024-03-01",amount:9.22,payments:3},
  {day:"2024-03-31",amount:7.85,payments:2},
  {day:"2024-04-01",amount:100,payments:1},
];
for(const [mode,count] of [["Daily",14],["Weekly",8],["Monthly",6]] as [Interval,number][]){
  const [now,old] = history(rows,"2024-03-31",mode);
  assert.equal(now.length,count);
  assert.equal(old.length,count);
  assert.equal(now.at(-1)?.finish,"2024-03-31");
  const periods = [...old,...now];
  for(let i=1;i<periods.length;i++){
    assert.equal(Date.parse(periods[i].start)-Date.parse(periods[i-1].finish),86400000);
  }
  assert.equal(now.reduce((n,d)=>n+d.payments,0),mode==="Daily"?2:6);
  if(mode==="Monthly"){
    assert.equal(now.at(-1)?.amount,17.07);
    assert.equal(now.at(-2)?.finish,"2024-02-29");
    assert.equal(old[0].start,"2023-04-01");
  }
}
assert.equal(history([],"2024-04-02","Monthly")[0].at(-1)?.finish,"2024-04-02");
console.log("Collection intervals and comparisons passed");
