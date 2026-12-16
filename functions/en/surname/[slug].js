import { handleSurnameSeoRequest } from '../../_seo.js';
export async function onRequestGet(ctx) { return handleSurnameSeoRequest(ctx, 'en'); }
