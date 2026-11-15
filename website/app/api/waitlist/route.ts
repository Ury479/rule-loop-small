import {handleWaitlist} from '@/lib/waitlist.mjs';
export const runtime='nodejs';
export async function POST(request:Request){return handleWaitlist(request);}
