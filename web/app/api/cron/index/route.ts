import {NextResponse} from 'next/server';
import {indexEvents} from '@/lib/server/indexer';
import {cronAuthorized} from '@/lib/server/security';
export const runtime='nodejs';export const maxDuration=300;
export async function GET(req:Request){
 if(!cronAuthorized(req))return NextResponse.json({error:'Unauthorized'},{status:401});
 try{return NextResponse.json(await indexEvents());}catch(e){console.error('Indexer failed',e);return NextResponse.json({error:'Indexer failed; inspect server logs'},{status:503});}
}
export const POST=GET;
