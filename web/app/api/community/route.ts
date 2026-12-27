import {NextResponse} from 'next/server';
import {db,scope} from '@/lib/server/db';
import {aggregate,indexedEvents} from '@/lib/server/profiles';
export const dynamic='force-dynamic';
export async function GET(){try {
 const [events,cursor]=await Promise.all([indexedEvents(),db()`SELECT block,updated_at FROM cb_cursor WHERE scope=${scope()}`]);
 const people=aggregate(events);
 return NextResponse.json({profiles:people.slice(0,100),predictionLeaders:[...people].filter(p=>p.freeResolved>0).sort((a,b)=>b.freeCorrect/b.freeResolved-a.freeCorrect/a.freeResolved||b.freeResolved-a.freeResolved).slice(0,100),activity:events.filter(e=>['Bought','Sold','Created','TokenCreated','Graduated','Picked','Winner'].includes(e.name)).slice(-50).reverse(),cursor:cursor[0]||null},{headers:{'Cache-Control':'public, s-maxage=30'}});
 }catch{return NextResponse.json({error:'Database/indexer is not ready. Run the database migration and indexer.'},{status:503});}}
