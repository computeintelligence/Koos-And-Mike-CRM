import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL } from '@/lib/supabaseUrl';

// Supabase's publishable key (sb_publishable_...) is used instead of the legacy
// anon key. Both are public and Row Level Security enforces access, but the anon
// key is a JWT and deploy-time secret scanners (Netlify) flag any JWT in the
// build output, failing the deploy. The publishable key is not a JWT.
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const supabase = createClient(SUPABASE_URL, supabaseKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

// Entity name -> Supabase table
const TABLES = {
  Lead: 'leads',
  Vehicle: 'vehicles',
  Consultant: 'consultants',
  Advert: 'adverts',
  CarRequest: 'car_requests',
  TradeIn: 'trade_ins',
  DailyTask: 'daily_tasks',
  LeadFollowUp: 'lead_follow_ups',
  WhatsAppMessage: 'whatsapp_messages',
  WhatsAppCall: 'whatsapp_calls',
  AutoTraderUpload: 'autotrader_uploads',
  AutoTraderComment: 'autotrader_comments',
  SocialPost: 'social_posts',
  SocialIntegration: 'social_integrations',
  SocialAnalytics: 'social_analytics',
  PushSubscription: 'push_subscriptions',
  Notification: 'notifications',
  User: 'profiles',
  AuditLog: 'audit_log',
};

const unwrap = ({ data, error }) => {
  if (error) throw error;
  return data;
};

// Base44-style sort string: "-created_date" (desc), "created_date" (asc), "" (none)
const withOrder = (query, sort) => {
  if (!sort) return query;
  const desc = sort.startsWith('-');
  return query.order(desc ? sort.slice(1) : sort, { ascending: !desc });
};

const hasSession = async () => {
  const { data } = await supabase.auth.getSession();
  return !!data.session;
};

const entity = (table) => ({
  async list(sort, limit = 100, skip = 0) {
    const rows = unwrap(await withOrder(supabase.from(table).select('*'), sort).range(skip, skip + limit - 1));
    return rows || [];
  },
  // Fetches every row, paging past Supabase's 1000-row response cap
  async listAll(sort) {
    const pageSize = 1000;
    let rows = [];
    for (let skip = 0; ; skip += pageSize) {
      const page = unwrap(await withOrder(supabase.from(table).select('*'), sort).range(skip, skip + pageSize - 1));
      rows = rows.concat(page || []);
      if (!page || page.length < pageSize) break;
    }
    return rows;
  },
  async count(query = {}) {
    let q = supabase.from(table).select('id', { count: 'exact', head: true });
    for (const [key, value] of Object.entries(query || {})) {
      if (value === undefined) continue;
      q = value === null ? q.is(key, null) : q.eq(key, value);
    }
    const { count, error } = await q;
    if (error) throw error;
    return count || 0;
  },
  async filter(query = {}, sort, limit = 100, skip = 0) {
    let q = supabase.from(table).select('*');
    for (const [key, value] of Object.entries(query || {})) {
      if (value === undefined) continue;
      q = q.eq(key, value);
    }
    const rows = unwrap(await withOrder(q, sort).range(skip, skip + limit - 1));
    return rows || [];
  },
  // Paged list with equality filters plus one free-text term, and the total
  // number of matching rows so a paginated table can show its page count.
  async search({ term, match = {}, notNull = [], exclude = {}, sort, limit = 50, skip = 0 } = {}) {
    let q = supabase.from(table).select('*', { count: 'exact' });
    for (const [key, value] of Object.entries(match || {})) {
      if (value === undefined || value === null || value === '') continue;
      q = q.eq(key, value);
    }
    for (const column of notNull) {
      q = q.not(column, 'is', null);
    }
    for (const [key, values] of Object.entries(exclude || {})) {
      if (!values?.length) continue;
      q = q.not(key, 'in', `(${values.map((value) => `"${value}"`).join(',')})`);
    }
    const safe = (term || '').replace(/[(),]/g, ' ').trim();
    if (safe) {
      q = q.or(['actor_email', 'record_label', 'table_name', 'record_id'].map((c) => `${c}.ilike.%${safe}%`).join(','));
    }
    const { data, error, count } = await withOrder(q, sort).range(skip, skip + limit - 1);
    if (error) throw error;
    return { rows: data || [], count: count || 0 };
  },
  async get(id) {
    const rows = unwrap(await supabase.from(table).select('*').eq('id', id).limit(1));
    if (!rows || rows.length === 0) throw new Error(`${table} record not found`);
    return rows[0];
  },
  async create(data) {
    if (await hasSession()) {
      return unwrap(await supabase.from(table).insert(data).select().single());
    }
    // Anonymous visitors (public forms) can insert but cannot read the row back
    const res = await supabase.from(table).insert(data);
    if (res.error) throw res.error;
    return { ...data };
  },
  async bulkCreate(rows) {
    if (await hasSession()) {
      return unwrap(await supabase.from(table).insert(rows).select());
    }
    const res = await supabase.from(table).insert(rows);
    if (res.error) throw res.error;
    return rows;
  },
  async update(id, data) {
    return unwrap(await supabase.from(table).update(data).eq('id', id).select().single());
  },
  // Updates every matching row in one request; null means "is null".
  async updateWhere(query = {}, data = {}) {
    let q = supabase.from(table).update(data);
    for (const [key, value] of Object.entries(query || {})) {
      if (value === undefined) continue;
      q = value === null ? q.is(key, null) : q.eq(key, value);
    }
    return unwrap(await q.select());
  },
  async delete(id) {
    unwrap(await supabase.from(table).delete().eq('id', id));
    return { id };
  },
  async deleteMany(ids) {
    if (!ids?.length) return 0;
    unwrap(await supabase.from(table).delete().in('id', ids));
    return ids.length;
  },
  subscribe(callback) {
    const channel = supabase
      .channel(`realtime:${table}`)
      .on('postgres_changes', { event: '*', schema: 'public', table }, (payload) =>
        callback({ type: payload.eventType, data: payload.new || payload.old })
      )
      .subscribe();
    return () => supabase.removeChannel(channel);
  },
});

const entities = Object.fromEntries(Object.keys(TABLES).map((name) => [name, entity(TABLES[name])]));

const profileToUser = async (authUser) => {
  if (!authUser) return null;
  const { data: profile } = await supabase.from('profiles').select('*').eq('id', authUser.id).maybeSingle();
  return {
    id: authUser.id,
    email: authUser.email,
    full_name: profile?.full_name || authUser.user_metadata?.full_name || authUser.email,
    role: profile?.role || 'user',
    created_date: profile?.created_date || authUser.created_at,
  };
};

const auth = {
  async me() {
    const { data } = await supabase.auth.getUser();
    if (!data?.user) {
      throw Object.assign(new Error('Authentication required'), { status: 401 });
    }
    return profileToUser(data.user);
  },
  async isAuthenticated() {
    return hasSession();
  },
  async login(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  },
  async logout(target) {
    await supabase.auth.signOut();
    if (typeof target === 'string' && target) window.location.href = target;
  },
  redirectToLogin(target) {
    const path = target && target !== '/' ? `/Login?redirect=${encodeURIComponent(target)}` : '/Login';
    window.location.href = path;
  },
  profileToUser,
};

const functions = {
  async invoke(name, body) {
    const { data, error } = await supabase.functions.invoke(name, { body: body ?? {} });
    if (error) {
      let message = error.message || `Function ${name} failed`;
      try {
        const payload = await error.context?.json?.();
        if (payload?.error) message = payload.error;
      } catch {
        // response body was not JSON — keep the transport message
      }
      throw new Error(message);
    }
    if (data?.error) throw new Error(data.error);
    return { data };
  },
};

const BUCKETS = { vehicles: 'vehicle-images', adverts: 'advert-images', tradeIns: 'trade-in-images', socialMedia: 'social-media' };

const integrations = {
  Core: {
    async UploadFile({ file, bucket = BUCKETS.vehicles }) {
      const extension = (file.name?.split('.').pop() || 'bin').toLowerCase();
      const path = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${extension}`;
      const { error } = await supabase.storage.from(bucket).upload(path, file, {
        upsert: true,
        contentType: file.type || undefined,
        // Every path is unique, so the file never changes — let the browser
        // keep it instead of downloading it again on each visit.
        cacheControl: '31536000',
      });
      if (error) throw error;
      const { data } = supabase.storage.from(bucket).getPublicUrl(path);
      return { file_url: data.publicUrl };
    },
    async SendEmail({ to, subject, body }) {
      const { data } = await functions.invoke('sendEmail', { to, subject, html: body });
      return data;
    },
  },
};

const rpc = async (name, args = {}) => {
  unwrap(await supabase.rpc(name, args));
  return true;
};

export const api = { entities, auth, functions, integrations, rpc };
export { BUCKETS };
