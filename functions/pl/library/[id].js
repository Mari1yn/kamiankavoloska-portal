import { handleLibrarySeoRequest } from '../../_seo.js';
export async function onRequestGet(ctx) { return handleLibrarySeoRequest(ctx, 'pl'); }
