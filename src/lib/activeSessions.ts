import { supabase } from './supabase';

const SESSION_LIST_SELECT = `
      *,
      locations(name),
      folios(
        id,
        status,
        folio_charges(amount, type, voided_at),
        payments(amount)
      )
    `;

async function withBalancePreviews(
  sessions: any[]
): Promise<{ sessions: any[]; previews: Record<string, any> }> {
  const previews: Record<string, any> = {};
  await Promise.all(
    sessions.map(async (s: any) => {
      const { data: preview } = await supabase.rpc('session_balance_preview', {
        p_session_id: s.id,
      });
      if (preview?.success) previews[s.id] = preview;
    })
  );
  return { sessions, previews };
}

/**
 * Active (and overdue) sessions of a listing, newest start first, with each session's
 * live balance preview. Used by the Availability screen's Sessions tab.
 */
export async function fetchActiveSessions(
  locationId: string | null | undefined
): Promise<{ sessions: any[]; previews: Record<string, any> }> {
  await supabase.rpc('refresh_overdue');
  let query = supabase
    .from('parking_sessions')
    .select(SESSION_LIST_SELECT)
    .in('status', ['active', 'overdue'])
    .order('started_at', { ascending: false });
  if (locationId) query = query.eq('location_id', locationId);
  const { data, error } = await query;
  if (error) throw error;
  return withBalancePreviews(data || []);
}

/**
 * Every session and reservation of a listing, newest start first, including ended
 * and cancelled stays. Used by Sessions and Reservations on the listing menu.
 */
export async function fetchListingSessions(
  locationId: string | null | undefined
): Promise<{ sessions: any[]; previews: Record<string, any> }> {
  if (!locationId) return { sessions: [], previews: {} };
  await supabase.rpc('refresh_overdue');
  const { data, error } = await supabase
    .from('parking_sessions')
    .select(SESSION_LIST_SELECT)
    .eq('location_id', locationId)
    .order('started_at', { ascending: false });
  if (error) throw error;
  return withBalancePreviews(data || []);
}
