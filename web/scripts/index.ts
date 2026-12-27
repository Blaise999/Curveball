import {loadEnvConfig} from '@next/env';
loadEnvConfig(process.cwd());
const {indexEvents}=await import('../lib/server/indexer');
const {db}=await import('../lib/server/db');
try {console.log(await indexEvents());} finally {await db().end();}
