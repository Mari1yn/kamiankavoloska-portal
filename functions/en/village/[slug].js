import { handleVillageSeoRequest } from '../../_seo.js';
export async function onRequestGet(ctx) {
  return handleVillageSeoRequest(ctx, 'en');
}
