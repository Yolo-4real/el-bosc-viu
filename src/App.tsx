import React, { useState, useRef, useEffect, useCallback } from "react";
import { initializeApp } from "firebase/app";
import { getFirestore, collection, addDoc, onSnapshot, doc, updateDoc, increment } from "firebase/firestore";

// ─── FIREBASE CONFIG ────────────────────────────────────────────────────────
const firebaseConfig = {
  apiKey: "AIzaSyCnRqF5dBV98KyuuGVtrahDwD4_UcwYQZk",
  authDomain: "el-bosc-viu.firebaseapp.com",
  projectId: "el-bosc-viu",
  storageBucket: "el-bosc-viu.firebasestorage.app",
  messagingSenderId: "103823748414",
  appId: "1:103823748414:web:798376fb9d555a9321106f",
};
const firebaseApp = initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp);

const FONT_IMPORT = `@import url('https://fonts.googleapis.com/css2?family=Crimson+Pro:ital,wght@0,400;0,600;1,400;1,600&family=Nunito:wght@400;600;700;800&display=swap');`;

const COLORS = [
  '#1a0800','#5c2a00','#a0522d','#d4a56a',
  '#0d2e0d','#1e6b1e','#4caf50','#a8e063',
  '#1a1a3e','#6a3fa0','#b06adf','#e0a0ff',
  '#8b0000','#e63946','#ff9f1c','#fff3b0',
  '#003049','#1a6fa8','#4fc3f7','#ffffff',
];

const TYPES = {
  mushroom: { emoji:'🍄', label:'Bolet',    desc:'Creix tranquil al terra del bosc',          glow:'rgba(220,80,60,0.5)'  },
  bug:      { emoji:'🪲', label:'Bitxarro', desc:'Camina entre arrels o vola entre branques', glow:'rgba(39,174,96,0.5)'  },
  plant:    { emoji:'🌿', label:'Planta',   desc:"Es gronxa amb la brisa entre les branques", glow:'rgba(41,128,185,0.5)' },
};

function svgToUrl(svg) { return `data:image/svg+xml,${encodeURIComponent(svg)}`; }

const SPORES = Array.from({length:22},(_,i)=>({
  id:i, left:(i*47+13)%100, dur:9+(i*3.7)%14, delay:(i*2.3)%12, size:2+(i*1.7)%5,
}));

/* ─── APP ─────────────────────────────────────────────────────────────────── */
export default function App() {
  const [screen, setScreen]             = useState('intro');
  const [creatureType, setCreatureType] = useState(null);
  const [creatures, setCreatures]       = useState([]);
  const [loading, setLoading]           = useState(true);
  const [color, setColor]               = useState('#a0522d');
  const [brushSize, setBrushSize]       = useState(5);
  const [eraser, setEraser]             = useState(false);
  const [canUndo, setCanUndo]           = useState(false);
  const [voted, setVoted]               = useState(new Set());
  const [pendingImage, setPendingImage] = useState(null);

  const canvasRef = useRef(null);
  const drawing   = useRef(false);
  const lastPos   = useRef(null);
  const history   = useRef([]);

  // ─── Carrega éssers en temps real des de Firebase
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "creatures"), (snapshot) => {
      const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      // ordenar per data de creació
      data.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      setCreatures(data);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (screen !== 'draw' || !canvasRef.current) return;
    canvasRef.current.getContext('2d').clearRect(0,0,400,400);
    history.current = []; setCanUndo(false);
  }, [screen]);

  const saveSnapshot = useCallback(() => {
    const ctx = canvasRef.current.getContext('2d');
    history.current.push(ctx.getImageData(0,0,400,400));
    if (history.current.length > 40) history.current.shift();
    setCanUndo(true);
  }, []);

  const undo = useCallback(() => {
    if (!history.current.length) return;
    canvasRef.current.getContext('2d').putImageData(history.current.pop(),0,0);
    setCanUndo(history.current.length > 0);
  }, []);

  const getXY = (e, canvas) => {
    const r = canvas.getBoundingClientRect();
    const src = e.touches ? e.touches[0] : e;
    return { x:(src.clientX-r.left)*(canvas.width/r.width), y:(src.clientY-r.top)*(canvas.height/r.height) };
  };

  const onDown = useCallback((e) => {
    e.preventDefault(); saveSnapshot();
    drawing.current = true; lastPos.current = getXY(e,canvasRef.current);
  }, [saveSnapshot]);

  const onMove = useCallback((e) => {
    e.preventDefault(); if (!drawing.current) return;
    const ctx = canvasRef.current.getContext('2d');
    const pos = getXY(e, canvasRef.current);
    ctx.beginPath(); ctx.moveTo(lastPos.current.x,lastPos.current.y); ctx.lineTo(pos.x,pos.y);
    if (eraser) { ctx.globalCompositeOperation='destination-out'; ctx.strokeStyle='rgba(0,0,0,1)'; ctx.lineWidth=brushSize*3; }
    else        { ctx.globalCompositeOperation='source-over'; ctx.strokeStyle=color; ctx.lineWidth=brushSize; }
    ctx.lineCap='round'; ctx.lineJoin='round'; ctx.stroke();
    ctx.globalCompositeOperation='source-over'; lastPos.current=pos;
  }, [color, brushSize, eraser]);

  const onUp = useCallback(() => { drawing.current=false; },[]);
  const clearCanvas = () => { saveSnapshot(); canvasRef.current.getContext('2d').clearRect(0,0,400,400); };

  const goToName = () => {
    setPendingImage(canvasRef.current.toDataURL('image/png'));
    setScreen('name');
  };

  // ─── Guarda l'ésser a Firebase
  const release = async (name) => {
    const t = TYPES[creatureType];
    await addDoc(collection(db, "creatures"), {
      type: creatureType,
      imageData: pendingImage,
      name: (name||'').trim() || t.label,
      x: 5 + Math.random() * 80,
      size: 58 + Math.random() * 24,
      fly: creatureType === 'bug' && Math.random() > 0.45,
      animDelay: `${(Math.random()*2).toFixed(1)}s`,
      votes: 0,
      createdAt: Date.now(),
    });
    setPendingImage(null);
    setScreen('ecosystem');
  };

  // ─── Guarda el vot a Firebase
  const vote = async (id) => {
    if (voted.has(id)) return;
    setVoted(prev => new Set([...prev, id]));
    await updateDoc(doc(db, "creatures", id), { votes: increment(1) });
  };

  return (
    <>
      <style>{CSS}</style>
      <div className="app">
        {screen==='intro'     && <Intro onStart={()=>setScreen('select')} count={creatures.length} loading={loading} />}
        {screen==='select'    && <Select onPick={t=>{setCreatureType(t);setScreen('draw');}} onView={()=>setScreen('ecosystem')} />}
        {screen==='draw'      && <Draw type={creatureType} canvasRef={canvasRef} color={color} setColor={setColor} brushSize={brushSize} setBrushSize={setBrushSize} eraser={eraser} setEraser={setEraser} canUndo={canUndo} onUndo={undo} onDown={onDown} onMove={onMove} onUp={onUp} onClear={clearCanvas} onRelease={goToName} onBack={()=>setScreen('select')} />}
        {screen==='name'      && <NameScreen type={creatureType} image={pendingImage} onRelease={release} onBack={()=>setScreen('draw')} />}
        {screen==='ecosystem' && <Ecosystem creatures={creatures} voted={voted} onVote={vote} onDraw={()=>setScreen('select')} onRanking={()=>setScreen('ranking')} />}
        {screen==='ranking'   && <Ranking creatures={creatures} voted={voted} onVote={vote} onBack={()=>setScreen('ecosystem')} />}
      </div>
    </>
  );
}

/* ─── INTRO ────────────────────────────────────────────────────────────────── */
function Intro({ onStart, count, loading }) {
  return (
    <div className="intro">
      <div className="intro-bg" />
      <div className="intro-center">
        <p className="eyebrow">un ecosistema dibuixat entre tots</p>
        <h1 className="big-title">El Bosc<br /><em>Viu</em></h1>
        <p className="subtitle">Dibuixa un bolet, un bitxarro o una planta.<br />Allibera'l. Fes-lo part del bosc.</p>
        <button className="btn-green" onClick={onStart}>Començar a dibuixar</button>
        <p className="counter">{loading ? 'Carregant el bosc...' : `${count} éssers viuen al bosc ara mateix`}</p>
      </div>
      <div className="intro-emojis">
        {['🍄','🪲','🌿','🦋','🍄','🪲','🌱'].map((e,i)=>(
          <span key={i} className="emoji-drift" style={{animationDelay:`${i*.55}s`}}>{e}</span>
        ))}
      </div>
    </div>
  );
}

/* ─── SELECT ───────────────────────────────────────────────────────────────── */
function Select({ onPick, onView }) {
  return (
    <div className="select">
      <h2 className="select-h">Quin ésser vols dibuixar?</h2>
      <p className="select-sub">Cada un troba el seu lloc a l'ecosistema</p>
      <div className="type-grid">
        {Object.entries(TYPES).map(([key,t])=>(
          <button key={key} className="type-card" onClick={()=>onPick(key)} style={{'--glow':t.glow}}>
            <span className="type-emoji">{t.emoji}</span>
            <span className="type-name">{t.label}</span>
            <span className="type-desc">{t.desc}</span>
          </button>
        ))}
      </div>
      <button className="btn-outline" onClick={onView}>Explorar el bosc →</button>
    </div>
  );
}

/* ─── DRAW ─────────────────────────────────────────────────────────────────── */
function Draw({ type, canvasRef, color, setColor, brushSize, setBrushSize,
  eraser, setEraser, canUndo, onUndo, onDown, onMove, onUp, onClear, onRelease, onBack }) {
  const t = TYPES[type];
  return (
    <div className="draw">
      <button className="back-btn" onClick={onBack}>← Canviar ésser</button>
      <div className="draw-header">
        <span className="draw-emoji">{t.emoji}</span>
        <div>
          <h2 className="draw-title">Dibuixa el teu {t.label}</h2>
          <p className="draw-hint">Sense pressió — el bosc accepta qualsevol forma</p>
        </div>
      </div>
      <div className="canvas-wrap">
        <canvas ref={canvasRef} width={400} height={400} className="canvas"
          onMouseDown={onDown} onMouseMove={onMove} onMouseUp={onUp} onMouseLeave={onUp}
          onTouchStart={onDown} onTouchMove={onMove} onTouchEnd={onUp} />
      </div>
      <div className="tools">
        <div className="palette">
          {COLORS.map(c=>(
            <button key={c} className={`dot ${color===c&&!eraser?'dot-active':''}`}
              style={{background:c,border:(c==='#ffffff'||c==='#fff3b0')?'1.5px solid #555':'none'}}
              onClick={()=>{setColor(c);setEraser(false);}} />
          ))}
        </div>
        <div className="tool-row">
          <div className="brush-row">
            {[3,6,10,16].map(s=>(
              <button key={s} className={`sz-btn ${brushSize===s&&!eraser?'sz-active':''}`}
                onClick={()=>{setBrushSize(s);setEraser(false);}}>
                <span className="dot-inner" style={{width:s+4,height:s+4}} />
              </button>
            ))}
          </div>
          <button className={`tool-btn ${eraser?'tool-eraser':''}`} onClick={()=>setEraser(!eraser)}>✕ Goma</button>
          <button className={`tool-btn ${!canUndo?'tool-disabled':''}`} onClick={onUndo} disabled={!canUndo}>↩ Desfer</button>
          <button className="tool-btn" onClick={onClear}>Netejar</button>
        </div>
      </div>
      <button className="btn-release" onClick={onRelease}>🌿 Alliberar al bosc</button>
    </div>
  );
}

/* ─── NAME SCREEN ──────────────────────────────────────────────────────────── */
function NameScreen({ type, image, onRelease, onBack }) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const t = TYPES[type];
  const handleRelease = async () => {
    setSaving(true);
    await onRelease(name);
    setSaving(false);
  };
  return (
    <div className="name-screen">
      <button className="back-btn" onClick={onBack}>← Tornar a dibuixar</button>
      <div className="name-center">
        <span className="name-emoji">{t.emoji}</span>
        <h2 className="name-title">Posa-li nom!</h2>
        <p className="name-hint">Com s'anomena aquest {t.label}?</p>
        {image && <img src={image} className="name-preview" alt="la teva creació" />}
        <input
          className="name-input"
          type="text"
          placeholder="Ex: En Boletàs, La Petita..."
          value={name}
          maxLength={24}
          onChange={e => setName(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && !saving && handleRelease()}
          autoFocus
        />
        <button className="btn-release" onClick={handleRelease} disabled={saving}>
          {saving ? '🌿 Guardant...' : '🌿 Alliberar al bosc'}
        </button>
      </div>
    </div>
  );
}

/* ─── ECOSYSTEM ────────────────────────────────────────────────────────────── */
function Ecosystem({ creatures, voted, onVote, onDraw, onRanking }) {
  const mushrooms = creatures.filter(c=>c.type==='mushroom');
  const plants    = creatures.filter(c=>c.type==='plant');
  const walkers   = creatures.filter(c=>c.type==='bug'&&!c.fly);
  const flyers    = creatures.filter(c=>c.type==='bug'&&c.fly);
  return (
    <div className="eco">
      <div className="sky">
        <div className="stars" />
        {SPORES.map(s=>(
          <div key={s.id} className="spore" style={{left:`${s.left}%`,width:s.size,height:s.size,animationDuration:`${s.dur}s`,animationDelay:`${s.delay}s`}} />
        ))}
        {flyers.map(c=><C key={c.id} c={c} cls="fly" voted={voted} onVote={onVote} />)}
      </div>
      <div className="canopy" />
      <div className="mid">{walkers.map(c=><C key={c.id} c={c} cls="walk" voted={voted} onVote={onVote} />)}</div>
      <div className="ground">
        <div className="ground-fill" />
        {plants.map(c=><C key={c.id} c={c} cls="sway" voted={voted} onVote={onVote} />)}
        {mushrooms.map(c=><C key={c.id} c={c} cls="bob" voted={voted} onVote={onVote} />)}
      </div>
      <div className="hud">
        <span className="hud-title">El Bosc Viu</span>
        <span className="hud-count">{creatures.length} éssers</span>
        <button className="hud-btn trophy" onClick={onRanking}>🏆 Rànquing</button>
        <button className="hud-btn" onClick={onDraw}>+ Dibuixar</button>
      </div>
      <div className="legend">
        <span>🍄 {mushrooms.length}</span>
        <span>🪲 {walkers.length+flyers.length}</span>
        <span>🌿 {plants.length}</span>
      </div>
    </div>
  );
}

/* ─── CREATURE ──────────────────────────────────────────────────────────────── */
function C({ c, cls, voted, onVote }) {
  const [hover, setHover] = useState(false);
  const src = c.imageData || (c.svg ? svgToUrl(c.svg) : null);
  if (!src) return null;
  const hasVoted = voted.has(c.id);
  return (
    <div className={`cr-wrap ${cls}`}
      style={{left:`${c.x}%`,width:c.size,height:c.size,animationDelay:c.animDelay}}
      onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)}>
      <img src={src} className="cr-img" alt=""
        style={{filter:c.isNew?`drop-shadow(0 0 10px ${TYPES[c.type]?.glow||'rgba(100,255,100,0.7)'})`:undefined}} />
      {hover && (
        <div className="cr-tooltip">
          {c.name && <span className="cr-name">{c.name}</span>}
          <button className={`vote-btn ${hasVoted?'vote-done':''}`} onClick={()=>onVote(c.id)}>
            {hasVoted?'⭐':'☆'} {c.votes||0}
          </button>
        </div>
      )}
    </div>
  );
}

/* ─── RANKING ──────────────────────────────────────────────────────────────── */
function Ranking({ creatures, voted, onVote, onBack }) {
  const [filter, setFilter] = useState('all');
  const filtered = [...creatures]
    .filter(c=>filter==='all'||c.type===filter)
    .sort((a,b)=>(b.votes||0)-(a.votes||0));
  const medals = ['🥇','🥈','🥉'];
  const maxVotes = Math.max(...filtered.map(c=>c.votes||0), 1);

  return (
    <div className="ranking">
      <div className="rank-header">
        <button className="rank-back" onClick={onBack}>← Tornar al bosc</button>
        <h2 className="rank-title">🏆 Rànquing del Bosc</h2>
        <p className="rank-sub">Vota els teus éssers preferits</p>
      </div>
      <div className="filter-tabs">
        {[['all','Tots','🌿'],['mushroom','Bolets','🍄'],['bug','Bitxarros','🪲'],['plant','Plantes','🌱']].map(([k,l,e])=>(
          <button key={k} className={`tab ${filter===k?'tab-active':''}`} onClick={()=>setFilter(k)}>{e} {l}</button>
        ))}
      </div>
      {filter==='all' && filtered.length>=3 && (
        <div className="podium">
          {[filtered[1],filtered[0],filtered[2]].map((c,i)=>{
            const rank = i===1?0:i===0?1:2;
            const src = c.imageData||(c.svg?svgToUrl(c.svg):null);
            return (
              <div key={c.id} className={`podium-slot rank-${rank}`}>
                <div className="podium-medal">{medals[rank]}</div>
                <div className="podium-img-wrap">
                  {src&&<img src={src} className="podium-img" alt="" />}
                </div>
                <div className="podium-name">{c.name||TYPES[c.type]?.label}</div>
                <div className="podium-type">{TYPES[c.type]?.emoji} {TYPES[c.type]?.label}</div>
                <button className={`vote-btn-rank ${voted.has(c.id)?'vote-done':''}`} onClick={()=>onVote(c.id)}>
                  {voted.has(c.id)?'⭐':'☆'} {c.votes||0}
                </button>
              </div>
            );
          })}
        </div>
      )}
      <div className="rank-list">
        {filtered.map((c,i)=>{
          const src = c.imageData||(c.svg?svgToUrl(c.svg):null);
          const hasVoted = voted.has(c.id);
          return (
            <div key={c.id} className="rank-row">
              <span className="rank-pos">{i<3&&filter==='all'?medals[i]:`#${i+1}`}</span>
              <div className="rank-thumb-wrap">
                {src&&<img src={src} className="rank-thumb" alt="" />}
              </div>
              <div className="rank-name-col">
                <span className="rank-name">{c.name||TYPES[c.type]?.label}</span>
                <span className="rank-type-small">{TYPES[c.type]?.emoji} {TYPES[c.type]?.label}</span>
              </div>
              <div className="rank-bar-wrap">
                <div className="rank-bar" style={{width:`${((c.votes||0)/maxVotes)*100}%`}} />
              </div>
              <button className={`vote-btn-sm ${hasVoted?'vote-done':''}`} onClick={()=>onVote(c.id)}>
                {hasVoted?'⭐':'☆'} {c.votes||0}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ─── CSS ──────────────────────────────────────────────────────────────────── */
const CSS = `
${FONT_IMPORT}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}
body{font-family:'Nunito',sans-serif;}
.app{min-height:100vh;overflow:hidden;}
.intro{min-height:100vh;background:radial-gradient(ellipse at 25% 15%,#152815 0%,#091409 50%,#040904 100%);display:flex;align-items:center;justify-content:center;position:relative;overflow:hidden;}
.intro-bg{position:absolute;inset:0;background-image:radial-gradient(circle at 20% 30%,rgba(80,200,60,.07) 0%,transparent 40%),radial-gradient(circle at 80% 70%,rgba(40,120,80,.09) 0%,transparent 40%);animation:bg-drift 25s linear infinite;}
@keyframes bg-drift{to{background-position:80px 80px;}}
.intro-center{text-align:center;z-index:2;padding:2rem;}
.eyebrow{font-size:.78rem;letter-spacing:.22em;text-transform:uppercase;color:#6bba5e;margin-bottom:1.2rem;}
.big-title{font-family:'Crimson Pro',serif;font-size:clamp(3.8rem,13vw,7rem);font-weight:600;line-height:1.0;color:#e2f4dc;margin-bottom:1.4rem;}
.big-title em{color:#88d97e;font-style:italic;}
.subtitle{font-size:1.05rem;color:#8db887;line-height:1.65;margin-bottom:2.4rem;}
.btn-green{background:#6bba5e;color:#061206;border:none;padding:.9rem 2.6rem;border-radius:50px;font-family:'Nunito',sans-serif;font-size:1rem;font-weight:800;cursor:pointer;transition:all .2s;box-shadow:0 4px 20px rgba(107,186,94,.3);}
.btn-green:hover{background:#85d479;transform:translateY(-2px);}
.counter{margin-top:1.1rem;font-size:.8rem;color:#4a7a44;}
.intro-emojis{position:absolute;bottom:0;left:0;right:0;display:flex;justify-content:space-around;padding:0 1rem;pointer-events:none;}
.emoji-drift{font-size:1.8rem;animation:float-up 3.5s ease-in-out infinite;display:inline-block;}
@keyframes float-up{0%,100%{transform:translateY(0);opacity:.6;}50%{transform:translateY(-20px);opacity:1;}}
.select{min-height:100vh;background:linear-gradient(150deg,#0a1a0a 0%,#152815 55%,#0a1a0a 100%);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:2rem;}
.select-h{font-family:'Crimson Pro',serif;font-size:2.4rem;color:#e2f4dc;margin-bottom:.5rem;text-align:center;}
.select-sub{color:#638a5e;font-size:.9rem;margin-bottom:2.2rem;text-align:center;}
.type-grid{display:flex;gap:1.2rem;flex-wrap:wrap;justify-content:center;margin-bottom:2rem;}
.type-card{background:rgba(255,255,255,.04);border:1.5px solid rgba(107,186,94,.18);border-radius:18px;padding:1.8rem 1.3rem;width:155px;display:flex;flex-direction:column;align-items:center;gap:.55rem;cursor:pointer;transition:all .22s;color:white;position:relative;overflow:hidden;}
.type-card::before{content:'';position:absolute;inset:0;border-radius:inherit;background:var(--glow,transparent);opacity:0;transition:opacity .25s;}
.type-card:hover{border-color:#6bba5e;transform:translateY(-5px);}
.type-card:hover::before{opacity:.12;}
.type-emoji{font-size:2.6rem;}.type-name{font-weight:800;font-size:.95rem;color:#e2f4dc;}.type-desc{font-size:.72rem;color:#6a8e64;text-align:center;line-height:1.4;}
.btn-outline{background:transparent;border:1.5px solid rgba(107,186,94,.3);color:#6bba5e;padding:.65rem 1.8rem;border-radius:50px;font-family:'Nunito',sans-serif;font-size:.9rem;cursor:pointer;transition:all .2s;}
.btn-outline:hover{border-color:#6bba5e;background:rgba(107,186,94,.08);}
.draw{min-height:100vh;background:linear-gradient(150deg,#0a1a0a 0%,#152815 100%);display:flex;flex-direction:column;align-items:center;padding:1.2rem 1rem 1.5rem;position:relative;}
.back-btn{position:absolute;top:1rem;left:1rem;background:none;border:none;color:#6bba5e;font-family:'Nunito',sans-serif;font-size:.88rem;cursor:pointer;padding:.3rem .7rem;}
.draw-header{display:flex;align-items:center;gap:1rem;margin-bottom:.8rem;margin-top:2rem;}
.draw-emoji{font-size:2.2rem;}.draw-title{font-family:'Crimson Pro',serif;font-size:1.7rem;color:#e2f4dc;}.draw-hint{font-size:.78rem;color:#638a5e;}
.canvas-wrap{border:2px solid rgba(107,186,94,.22);border-radius:14px;overflow:hidden;box-shadow:0 0 50px rgba(0,0,0,.6);}
.canvas{display:block;cursor:crosshair;width:min(340px,92vw);height:min(340px,92vw);touch-action:none;background:#f5eed8;border-radius:12px;}
.tools{margin-top:.9rem;width:min(340px,92vw);}
.palette{display:flex;flex-wrap:wrap;gap:5px;justify-content:center;margin-bottom:.7rem;}
.dot{width:24px;height:24px;border-radius:50%;cursor:pointer;outline:none;transition:transform .12s;}
.dot:hover{transform:scale(1.22);}.dot-active{transform:scale(1.32)!important;box-shadow:0 0 0 3px rgba(107,186,94,.65);}
.tool-row{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;justify-content:center;}
.brush-row{display:flex;gap:4px;align-items:center;}
.sz-btn{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.14);border-radius:7px;padding:4px 6px;cursor:pointer;display:flex;align-items:center;justify-content:center;}
.sz-active{background:rgba(107,186,94,.28)!important;border-color:#6bba5e!important;}
.dot-inner{background:#e2f4dc;border-radius:50%;min-width:4px;min-height:4px;display:block;}
.tool-btn{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);color:#8db887;padding:.35rem .85rem;border-radius:8px;font-family:'Nunito',sans-serif;font-size:.78rem;cursor:pointer;transition:all .15s;}
.tool-btn:hover:not(:disabled){background:rgba(255,255,255,.12);}
.tool-eraser{background:rgba(220,80,80,.18)!important;border-color:#e07070!important;color:#e07070!important;}
.tool-disabled{opacity:.3;cursor:not-allowed!important;}
.btn-release{margin-top:1.2rem;background:linear-gradient(135deg,#3a8e30,#6bba5e);color:#050f05;border:none;padding:.95rem 2.5rem;border-radius:50px;font-family:'Nunito',sans-serif;font-size:1rem;font-weight:800;cursor:pointer;transition:all .2s;box-shadow:0 4px 16px rgba(58,142,48,.35);}
.btn-release:hover:not(:disabled){transform:translateY(-2px);}
.btn-release:disabled{opacity:.6;cursor:not-allowed;}
.eco{width:100vw;height:100vh;position:relative;overflow:hidden;background:linear-gradient(180deg,#7ec8e3 0%,#b8dff0 30%,#c8e8c0 48%,#4a8c2a 50%,#2d6b18 65%,#1e4d10 82%,#152e0a 100%);}
.sky{position:absolute;top:0;left:0;width:100%;height:52%;}
.stars{position:absolute;inset:0;background-image:radial-gradient(ellipse 90px 28px at 15% 30%,rgba(255,255,255,.8) 0%,transparent 70%),radial-gradient(ellipse 55px 18px at 14% 24%,rgba(255,255,255,.9) 0%,transparent 70%),radial-gradient(ellipse 65px 22px at 38% 20%,rgba(255,255,255,.7) 0%,transparent 70%),radial-gradient(ellipse 110px 32px at 60% 28%,rgba(255,255,255,.75) 0%,transparent 70%),radial-gradient(ellipse 80px 25px at 83% 22%,rgba(255,255,255,.7) 0%,transparent 70%);animation:clouds-drift 50s linear infinite;}
@keyframes clouds-drift{0%{background-position:0 0;}100%{background-position:300px 0;}}
.canopy{position:absolute;top:38%;left:0;width:100%;height:22%;background:radial-gradient(ellipse 70px 90px at 5% 100%,#1a4d0e 0%,transparent 65%),radial-gradient(ellipse 90px 110px at 14% 100%,#20600f 0%,transparent 65%),radial-gradient(ellipse 60px 80px at 25% 100%,#1a4d0e 0%,transparent 65%),radial-gradient(ellipse 95px 115px at 37% 100%,#286614 0%,transparent 65%),radial-gradient(ellipse 75px 95px at 50% 100%,#20600f 0%,transparent 65%),radial-gradient(ellipse 85px 105px at 63% 100%,#1a4d0e 0%,transparent 65%),radial-gradient(ellipse 65px 85px at 76% 100%,#286614 0%,transparent 65%),radial-gradient(ellipse 90px 110px at 88% 100%,#20600f 0%,transparent 65%),radial-gradient(ellipse 70px 90px at 97% 100%,#1a4d0e 0%,transparent 65%);}
.mid{position:absolute;top:48%;left:0;width:100%;height:22%;}
.ground{position:absolute;bottom:0;left:0;width:100%;height:46%;}
.ground-fill{position:absolute;bottom:0;width:100%;height:100%;background:linear-gradient(180deg,transparent 0%,rgba(10,30,5,.3) 50%,rgba(5,20,2,.5) 100%);}
.spore{position:absolute;bottom:-8px;border-radius:50%;background:rgba(100,200,60,.55);animation:spore-rise linear infinite;pointer-events:none;}
@keyframes spore-rise{0%{transform:translateY(0) translateX(0);opacity:0;}15%{opacity:.85;}80%{opacity:.3;}100%{transform:translateY(-55vh) translateX(25px);opacity:0;}}
.cr-wrap{position:absolute;display:flex;flex-direction:column;align-items:center;}
.cr-img{width:100%;height:100%;object-fit:contain;image-rendering:crisp-edges;}
.cr-tooltip{position:absolute;top:-44px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:3px;z-index:10;}
.cr-name{background:rgba(0,0,0,.75);color:#e2f4dc;font-family:'Nunito',sans-serif;font-size:.72rem;font-weight:800;padding:2px 8px;border-radius:10px;white-space:nowrap;backdrop-filter:blur(6px);}
.vote-btn{background:rgba(0,0,0,.7);border:1px solid rgba(107,186,94,.4);color:#a8e063;border-radius:20px;padding:2px 10px;font-size:.75rem;font-family:'Nunito',sans-serif;font-weight:700;cursor:pointer;white-space:nowrap;transition:all .15s;backdrop-filter:blur(6px);}
.vote-btn:hover{background:rgba(107,186,94,.25);border-color:#6bba5e;}
.vote-btn.vote-done{color:#ffd166;border-color:rgba(255,209,102,.4);cursor:default;}
.bob{bottom:8%!important;transform-origin:bottom center;animation:mushroom-bob 3.2s ease-in-out infinite;}
@keyframes mushroom-bob{0%,100%{transform:translateY(0) scale(1);}50%{transform:translateY(-5px) scale(1.03);}}
.sway{bottom:6%!important;transform-origin:bottom center;animation:plant-sway 4.5s ease-in-out infinite;}
@keyframes plant-sway{0%,100%{transform:rotate(-5deg);}50%{transform:rotate(5deg);}}
.walk{bottom:18%!important;animation:bug-walk 14s linear infinite;}
@keyframes bug-walk{0%{left:-6%!important;transform:scaleX(1);}49%{transform:scaleX(1);}50%{transform:scaleX(-1);left:100%!important;}100%{left:-6%!important;transform:scaleX(-1);}}
.fly{top:20%!important;animation:bug-fly 18s ease-in-out infinite;}
@keyframes bug-fly{0%{transform:translate(0,0);}20%{transform:translate(18vw,-8vh);}45%{transform:translate(-4vw,-18vh);}65%{transform:translate(22vw,-5vh);}85%{transform:translate(5vw,-12vh);}100%{transform:translate(0,0);}}
.hud{position:absolute;top:1.3rem;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:.8rem;background:rgba(255,255,255,.55);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.8);padding:.6rem 1.4rem;border-radius:50px;white-space:nowrap;box-shadow:0 2px 16px rgba(0,0,0,.1);}
.hud-title{font-family:'Crimson Pro',serif;font-size:1.05rem;color:#2d5a1e;font-style:italic;}
.hud-count{font-size:.75rem;color:#4a8a38;}
.hud-btn{background:#4a9c33;color:#fff;border:none;padding:.35rem 1.1rem;border-radius:20px;font-family:'Nunito',sans-serif;font-size:.82rem;font-weight:800;cursor:pointer;transition:background .2s;}
.hud-btn:hover{background:#5cb844;}
.hud-btn.trophy{background:rgba(180,130,0,.15);color:#8a6200;border:1px solid rgba(180,130,0,.3);}
.hud-btn.trophy:hover{background:rgba(180,130,0,.25);}
.legend{position:absolute;bottom:1.2rem;left:50%;transform:translateX(-50%);display:flex;gap:1.2rem;background:rgba(255,255,255,.5);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.7);padding:.45rem 1.2rem;border-radius:40px;font-size:.85rem;color:#3a6e20;box-shadow:0 2px 10px rgba(0,0,0,.08);}
.ranking{min-height:100vh;overflow-y:auto;background:linear-gradient(160deg,#050f05 0%,#0d1f0d 40%,#050f05 100%);padding:1.5rem 1rem 3rem;display:flex;flex-direction:column;align-items:center;}
.rank-header{text-align:center;margin-bottom:1.5rem;width:100%;}
.rank-back{background:none;border:none;color:#6bba5e;font-family:'Nunito',sans-serif;font-size:.88rem;cursor:pointer;padding:.3rem .7rem;margin-bottom:.5rem;display:block;}
.rank-title{font-family:'Crimson Pro',serif;font-size:2rem;color:#e2f4dc;margin-bottom:.3rem;}
.rank-sub{color:#638a5e;font-size:.85rem;}
.filter-tabs{display:flex;gap:.5rem;margin-bottom:1.8rem;flex-wrap:wrap;justify-content:center;}
.tab{background:rgba(255,255,255,.05);border:1px solid rgba(107,186,94,.18);color:#8db887;padding:.4rem 1rem;border-radius:20px;font-family:'Nunito',sans-serif;font-size:.82rem;cursor:pointer;transition:all .15s;}
.tab:hover{border-color:#6bba5e;}
.tab-active{background:rgba(107,186,94,.18)!important;border-color:#6bba5e!important;color:#e2f4dc!important;font-weight:700;}
.podium{display:flex;align-items:flex-end;gap:1rem;margin-bottom:2rem;justify-content:center;}
.podium-slot{display:flex;flex-direction:column;align-items:center;gap:.4rem;}
.rank-0 .podium-img-wrap{height:110px;width:90px;background:rgba(255,215,0,.1);border:1px solid rgba(255,215,0,.2);}
.rank-1 .podium-img-wrap,.rank-2 .podium-img-wrap{height:80px;width:70px;background:rgba(192,192,192,.08);border:1px solid rgba(192,192,192,.15);}
.podium-img-wrap{border-radius:12px;padding:.4rem;display:flex;align-items:center;justify-content:center;}
.podium-img{max-width:100%;max-height:100%;object-fit:contain;}
.podium-medal{font-size:1.6rem;}
.podium-name{font-size:.82rem;color:#e2f4dc;font-weight:800;text-align:center;max-width:80px;word-break:break-word;}
.podium-type{font-size:.72rem;color:#6a8e64;}
.vote-btn-rank{background:rgba(0,0,0,.4);border:1px solid rgba(107,186,94,.3);color:#a8e063;border-radius:16px;padding:.25rem .8rem;font-size:.8rem;font-family:'Nunito',sans-serif;font-weight:700;cursor:pointer;transition:all .15s;}
.vote-btn-rank:hover{background:rgba(107,186,94,.2);}
.vote-btn-rank.vote-done{color:#ffd166;border-color:rgba(255,209,102,.3);cursor:default;}
.rank-list{width:100%;max-width:500px;display:flex;flex-direction:column;gap:.6rem;}
.rank-row{display:flex;align-items:center;gap:.8rem;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.06);border-radius:12px;padding:.6rem 1rem;transition:background .15s;}
.rank-row:hover{background:rgba(255,255,255,.055);}
.rank-pos{font-size:1rem;min-width:28px;text-align:center;color:#6bba5e;font-weight:800;}
.rank-thumb-wrap{width:44px;height:44px;flex-shrink:0;display:flex;align-items:center;justify-content:center;}
.rank-thumb{max-width:44px;max-height:44px;object-fit:contain;}
.rank-name-col{display:flex;flex-direction:column;min-width:80px;}
.rank-name{font-size:.82rem;color:#e2f4dc;font-weight:700;line-height:1.2;}
.rank-type-small{font-size:.66rem;color:#6a8e64;}
.rank-bar-wrap{flex:1;height:6px;background:rgba(255,255,255,.06);border-radius:4px;overflow:hidden;}
.rank-bar{height:100%;background:linear-gradient(90deg,#3a8e30,#6bba5e);border-radius:4px;transition:width .5s ease;}
.vote-btn-sm{background:rgba(0,0,0,.3);border:1px solid rgba(107,186,94,.25);color:#a8e063;border-radius:14px;padding:.2rem .7rem;font-size:.78rem;font-family:'Nunito',sans-serif;font-weight:700;cursor:pointer;white-space:nowrap;flex-shrink:0;transition:all .15s;}
.vote-btn-sm:hover{background:rgba(107,186,94,.18);}
.vote-btn-sm.vote-done{color:#ffd166;border-color:rgba(255,209,102,.3);cursor:default;}
.name-screen{min-height:100vh;background:linear-gradient(150deg,#0a1a0a 0%,#152815 100%);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:2rem;position:relative;}
.name-center{display:flex;flex-direction:column;align-items:center;gap:1rem;width:100%;max-width:360px;text-align:center;}
.name-emoji{font-size:2.8rem;}
.name-title{font-family:'Crimson Pro',serif;font-size:2.2rem;color:#e2f4dc;}
.name-hint{font-size:.88rem;color:#638a5e;margin-bottom:.3rem;}
.name-preview{width:160px;height:160px;object-fit:contain;border:2px solid rgba(107,186,94,.25);border-radius:16px;background:rgba(255,255,255,.04);padding:.4rem;}
.name-input{width:100%;background:rgba(255,255,255,.07);border:1.5px solid rgba(107,186,94,.3);border-radius:12px;padding:.75rem 1.1rem;color:#e2f4dc;font-family:'Nunito',sans-serif;font-size:1.1rem;font-weight:700;text-align:center;outline:none;transition:border-color .2s;}
.name-input::placeholder{color:#4a7a44;font-weight:400;}
.name-input:focus{border-color:#6bba5e;background:rgba(255,255,255,.1);}
`;