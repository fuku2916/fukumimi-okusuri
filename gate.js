// お薬検索（独立したアプリ）の入口の番人。
// このアプリは、名簿もパスワードも持たない。
//   1. 開いたときに、「トップページでログインした、当院のスタッフか」を確かめる。
//   2. ログインしていれば、薬のデータを読みこんで、画面を出す。
//   3. ログインしていなければ、トップページのログインへ案内する（ログインのあと、ここへ戻る）。
// ほかのアプリの部品（hb.js など）は使わない。この1つのファイルで足りる。
// データを入れかえたときは、ページ側の v（版の番号）を1つ上げる。
window.TOOLDATA=(function(){
  // ── このアプリの設定（変えるのは、ここだけ）──
  const TOP='../fukumimi-portal/';                         // トップページ（同じ住所の下の、となりの置き場）
  const SB_URL='https://hwctwbnzjjdllqsmlvqm.supabase.co'; // スタッフの名簿（ログイン）と、薬のデータの置き場
  const SB_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh3Y3R3Ym56ampkbGxxc21sdnFtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA4NzkzMDQsImV4cCI6MjA5NjQ1NTMwNH0.quP2UmR59c1ULUgZkqaq0kzeD8VlOY3cKH4ZaZJwtf0';
  const BUCKET='tools-data';                               // 薬のデータの入れ物（本番に入れるときに、お薬検索専用の入れ物に変える）
  const SB_LIB='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
  const CACHE='okusuri_tooldata';                          // この端末の中の覚え書きの名前

  const LOCAL=/^(localhost$|127\.|192\.168\.|10\.)/.test(location.hostname)||location.protocol==='file:';
  const MOCK_KEY='portal_mock_login';                      // 見本だけ：トップページの見本ログインの印
  const addText=t=>{ const s=document.createElement('script'); s.text=t; document.head.appendChild(s); };
  const addSrc=u=>new Promise((ok,ng)=>{ const s=document.createElement('script'); s.src=u; s.onload=ok; s.onerror=()=>ng(new Error('読みこめませんでした：'+u)); document.head.appendChild(s); });
  // 端末の中の覚え書き（IndexedDB）。使えないときは、毎回読みこむだけ
  const idb=()=>new Promise(ok=>{ try{ const r=indexedDB.open(CACHE,1); r.onupgradeneeded=()=>r.result.createObjectStore('f'); r.onsuccess=()=>ok(r.result); r.onerror=()=>ok(null); }catch(e){ ok(null); } });
  const cget=async k=>{ const d=await idb(); if(!d) return null; return new Promise(ok=>{ try{ const q=d.transaction('f').objectStore('f').get(k); q.onsuccess=()=>ok(q.result||null); q.onerror=()=>ok(null); }catch(e){ ok(null); } }); };
  const cput=async(k,v)=>{ const d=await idb(); if(!d) return; try{ d.transaction('f','readwrite').objectStore('f').put(v,k); }catch(e){} };
  const cdrop=async()=>{ try{ indexedDB.deleteDatabase(CACHE); }catch(e){} };

  let box=null;
  function say(html){ if(!box){ box=document.createElement('div'); box.className='hint'; box.style.cssText='margin:12px 0;padding:14px;background:#fff;border-radius:14px;line-height:1.7';
      const w=document.querySelector('.wrap')||document.body; w.insertBefore(box,w.firstChild); }
    if(html===null){ box.remove(); box=null; } else box.innerHTML=html; }

  // トップページのログインへ。back＝ログインのあとに戻る場所（このページ）
  const loginUrl=()=>TOP+'?back='+encodeURIComponent(location.pathname+location.search);
  function askLogin(){
    say('🔑 <b>トップページでログインすると、使えます</b><br>ログインのあと、この画面に戻ります。<br>'
      +'<a class="big-btn" href="'+loginUrl()+'" style="display:block;text-align:center;margin-top:10px;padding:12px;text-decoration:none">トップページでログインする</a>');
    // 中身は見せない（案内の箱と、上の帯だけを残す）
    box.id='gateBox'; const st=document.createElement('style');
    st.textContent='body>*:not(.top):not(.wrap){display:none!important} .wrap>*:not(#gateBox){display:none!important}'; document.head.appendChild(st);
  }

  // 「← もどる」など、トップページへ戻るリンク（data-top の付いたもの）に、行き先を入れる
  function wireTop(){ document.querySelectorAll('a[data-top]').forEach(a=>{ a.href=TOP; }); }

  let st=null;   // ログインのあとの、つなぎ先と、その人の番号
  async function one(f){
    const key=st.uid+'|'+f.n; let c=await cget(key);
    if(!c||c.v!==f.v){
      // 入れ物の決まりで、「今も在籍しているスタッフ」だけが読める。退職した人は、ここで読めなくなる
      const r=await st.db.storage.from(BUCKET).download(f.n);
      if(r.error) throw new Error(f.n+'：'+(r.error.message||'読みこめませんでした'));
      c={v:f.v,t:await r.data.text()}; cput(key,c);
    }
    addText(c.t);
  }
  // あとから足すデータ（用法・用量など。開いたときにだけ読む）。load のあとで呼ぶ。読めたら true
  async function more(files){
    try{ for(const f of files){ if(LOCAL) await addSrc(f.n+'?v='+f.v); else{ if(!st) return false; await one(f); } } return true; }catch(e){ return false; }
  }
  async function load(files){
    wireTop();
    try{
      if(LOCAL){
        // 見本：トップページの見本ログインの印を見る（本物の名簿には、つながない）
        let ok=false; try{ ok=!!localStorage.getItem(MOCK_KEY); }catch(e){}
        if(!ok){ askLogin(); return false; }
        for(const f of files) await addSrc(f.n+'?v='+f.v);
      }else{
        say('データを読みこんでいます…');
        if(!window.supabase) await addSrc(SB_LIB);
        const db=supabase.createClient(SB_URL,SB_KEY);
        const ses=(await db.auth.getSession()).data.session;
        if(!ses){ cdrop(); askLogin(); return false; }
        st={db,uid:ses.user.id};
        for(const f of files) await one(f);
        say(null);
      }
      const m=document.getElementById('main-code'); if(m) addText(m.textContent);
      return true;
    }catch(e){ say('⚠️ データを読みこめませんでした。電波のよい所で、もう一度開いてください。<br><small>'+String(e.message||e).replace(/</g,'&lt;')+'</small>'); return false; }
  }
  return {load,more,LOCAL,TOP};
})();
