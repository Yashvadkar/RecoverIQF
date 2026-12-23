export type Day = {day:string|null; amount:number|null; payments:number|null};
export type Interval = "Daily" | "Weekly" | "Monthly";

const iso = (date:Date) => date.toISOString().slice(0,10);
const dayMs = 86400000;

export function history(rows: Day[], today:string, interval:Interval) {
  const end = new Date(today+"T00:00:00Z");
  const count = interval==="Daily" ? 14 : interval==="Weekly" ? 8 : 6;
  const periods = Array.from({length:2*count}, (_,i)=>{
    const offset = 2*count-1-i;
    const days = interval==="Daily" ? 1 : 7;
    let to = new Date(+end-offset*days*dayMs);
    let from = new Date(+to-(days-1)*dayMs);
    if(interval==="Monthly"){
      const month = end.getUTCMonth()-offset;
      from = new Date(Date.UTC(end.getUTCFullYear(),month,1));
      to = offset ? new Date(Date.UTC(end.getUTCFullYear(),month+1,0)) : end;
    }
    const start = iso(from), finish = iso(to);
    let paise=0, payments=0;
    for(const row of rows){
      if(row.day && row.day>=start && row.day<=finish){
        paise+=Math.round((row.amount??0)*100);
        payments+=row.payments??0;
      }
    }
    return {start,finish,amount:paise/100,payments};
  });
  return [periods.slice(count), periods.slice(0,count)];
}
