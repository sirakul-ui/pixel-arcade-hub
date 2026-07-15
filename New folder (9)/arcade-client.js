// ============================================================
// Pixel Arcade — shared client library
// รวมไว้ในทุกหน้า (hub + เกมทั้ง 3) ด้วย:
//   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
//   <script src="config.js"></script>
//   <script src="arcade-client.js"></script>
// ============================================================
(function(){
  const cfg = window.ARCADE_CONFIG || {};
  const sb = (cfg.SUPABASE_URL && cfg.SUPABASE_URL.indexOf('YOUR-PROJECT') === -1)
    ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
    : null;

  const STALE_MS = 3 * 60 * 1000; // ชื่อที่ไม่มี heartbeat เกิน 3 นาที ถือว่าเลิกเล่นแล้ว ให้คนอื่นใช้ชื่อนั้นได้
  const NAME_KEY = 'arcade_player_name';
  let heartbeatTimer = null;

  function ready(){ return !!sb; }

  // ---------- ชื่อผู้เล่น (ห้ามซ้ำระหว่างที่ยังออนไลน์) ----------
  async function claimName(name){
    if(!ready()) return { ok:false, reason:'no-backend' };
    name = (name||'').trim().slice(0,16);
    if(!name) return { ok:false, reason:'empty' };

    const { data: existing } = await sb.from('active_names').select('*').eq('name', name).maybeSingle();

    if(existing){
      const age = Date.now() - new Date(existing.last_seen).getTime();
      if(age < STALE_MS){
        return { ok:false, reason:'taken' };
      }
      // ชื่อเก่าค้างนานเกินไป (ทิ้งเกมไปแล้ว) -> เคลียร์ให้คนใหม่ใช้ได้
      await sb.from('active_names').delete().eq('name', name);
    }

    const { error } = await sb.from('active_names').insert({ name, last_seen: new Date().toISOString() });
    if(error) return { ok:false, reason:'taken' };

    localStorage.setItem(NAME_KEY, name);
    startHeartbeat(name);
    window.addEventListener('pagehide', () => releaseName(name));
    return { ok:true, name };
  }

  function startHeartbeat(name){
    stopHeartbeat();
    heartbeatTimer = setInterval(() => {
      if(!ready()) return;
      sb.from('active_names').update({ last_seen: new Date().toISOString() }).eq('name', name).then(()=>{});
    }, 45000);
  }
  function stopHeartbeat(){
    if(heartbeatTimer){ clearInterval(heartbeatTimer); heartbeatTimer = null; }
  }

  function releaseName(name){
    name = name || localStorage.getItem(NAME_KEY);
    if(!name || !ready()) return;
    stopHeartbeat();
    localStorage.removeItem(NAME_KEY);
    try{
      fetch(cfg.SUPABASE_URL + '/rest/v1/active_names?name=eq.' + encodeURIComponent(name), {
        method:'DELETE',
        keepalive:true,
        headers:{
          'apikey': cfg.SUPABASE_ANON_KEY,
          'Authorization': 'Bearer ' + cfg.SUPABASE_ANON_KEY
        }
      });
    }catch(e){}
  }

  function getSavedName(){ return localStorage.getItem(NAME_KEY); }

  // ---------- บอร์ดคะแนน ----------
  async function fetchTop(game, limit){
    if(!ready()) return [];
    const { data, error } = await sb
      .from('leaderboard')
      .select('player_name,score,mode,created_at')
      .eq('game', game)
      .order('score', { ascending:false })
      .limit(limit || 3);
    if(error) return [];
    return data;
  }

  async function submitScore(game, playerName, score, mode){
    if(!ready()) return { ok:false };
    const { error } = await sb.from('leaderboard').insert({
      game, player_name: (playerName||'ผู้เล่น').slice(0,16), score, mode: mode || 'offline'
    });
    return { ok: !error };
  }

  // ---------- โหมดแข่งเรียลไทม์ (ไม่บันทึกลง DB ระหว่างแข่ง แค่กระจายสดผ่าน channel) ----------
  function joinRace(game, roomCode, playerName, onUpdate){
    if(!ready()) return null;
    const channelName = 'race:' + game + ':' + roomCode;
    const channel = sb.channel(channelName, { config: { presence: { key: playerName } } });

    channel.on('broadcast', { event: 'score' }, (payload) => {
      onUpdate && onUpdate(payload.payload);
    });
    channel.on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState();
      const players = Object.keys(state).map(k => state[k][0]);
      onUpdate && onUpdate({ presenceUpdate:true, players });
    });

    channel.subscribe(async (status) => {
      if(status === 'SUBSCRIBED'){
        await channel.track({ name: playerName, score: 0, joined_at: Date.now() });
      }
    });

    return {
      channel,
      broadcastScore(score){
        channel.send({ type:'broadcast', event:'score', payload:{ name:playerName, score } });
        channel.track({ name: playerName, score, joined_at: Date.now() });
      },
      leave(){ sb.removeChannel(channel); }
    };
  }

  window.Arcade = { ready, claimName, releaseName, getSavedName, fetchTop, submitScore, joinRace };
})();
