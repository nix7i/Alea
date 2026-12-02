"use strict";
/* ---------- Shader backgrounds ----------
   A tiny WebGL engine: one full-screen triangle and a fragment shader per pattern. The canvas is drawn at 1/3 size and scaled up
   without smoothing, which gives the chunky retro look and keeps it cheap. Colours come from the screen's palette and crossfade when the screen changes. */
const FX_VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FX_HEAD = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nuniform vec2 uRes;uniform float uT;uniform vec3 uC1;uniform vec3 uC2;uniform vec3 uC3;\n';
const FX_FRAG = {
  // Checker: a warped, slowly rotating checkerboard with a colour wave rolling across the light squares
  'fx-checker': `void main(){
    vec2 p=(gl_FragCoord.xy-.5*uRes)/uRes.y; float t=uT;
    p+=.1*vec2(sin(p.y*5.+t*.8),cos(p.x*5.-t*.7)); float r=length(p);
    float c=cos(t*.08+.6), sn=sin(t*.08+.6); p=mat2(c,-sn,sn,c)*p;
    vec2 g=p*8./(1.+.7*r)+vec2(t*.35,t*.22); float ch=mod(floor(g.x)+floor(g.y),2.);
    vec2 f=fract(g); float edge=smoothstep(0.,.07,min(min(f.x,1.-f.x),min(f.y,1.-f.y)));
    float w=.5+.5*sin(r*7.-t*1.3+floor(g.x)*.6); vec3 lit=mix(uC1,uC2,w); vec3 col=mix(uC3*.7,lit,ch); col*=.8+.2*edge;
    col*=.6+.55*smoothstep(1.1,.1,r); gl_FragColor=vec4(col,1.);}`,
  // Waves: Earthbound-style battle backdrop. Rows wobble sideways while posterised bands of colour cycle through the sine field.
  'fx-waves': `void main(){
    vec2 uv=gl_FragCoord.xy/uRes.y; float t=uT;
    uv.x+=.035*sin(uv.y*34.+t*2.2)+.02*sin(uv.y*13.-t*1.4);
    float v=sin(uv.x*8.+t*.9)+sin(uv.y*6.-t*.7+sin(uv.x*4.+t*.5)*2.2)+sin((uv.x+uv.y)*5.+t*.6)+sin(length(uv-vec2(.6,.9))*9.-t);
    float band=v*.9+t*.45; float id=mod(floor(band),3.); float sh=.78+.32*fract(band);
    vec3 col=id<1.?uC1:(id<2.?uC2:uC3); gl_FragColor=vec4(col*sh,1.);}`,
  // Tunnel: concentric rings pulled toward the centre, twisted by an angular wobble
  'fx-rings': `void main(){
    vec2 p=(gl_FragCoord.xy-.5*uRes)/uRes.y; float r=length(p), a=atan(p.y,p.x);
    float tw=sin(a*3.+uT*.6+sin(r*7.-uT)*1.6); float ring=sin(1.8/(r+.12)*3.2-uT*1.7+tw*1.8);
    float m=smoothstep(-.15,.15,ring); float m2=smoothstep(.2,.9,tw*.5+.5);
    vec3 col=mix(uC3,mix(uC1,uC2,m2),m); col*=.55+.6*smoothstep(0.,.5,r); gl_FragColor=vec4(col,1.);}`,
  // Kaleidoscope: fold the plane into mirrored wedges and run an interference pattern through them
  'fx-kaleido': `void main(){
    vec2 p=(gl_FragCoord.xy-.5*uRes)/uRes.y; float r=length(p), a=atan(p.y,p.x)+uT*.06;
    float seg=6.2831853/8.; a=abs(mod(a,seg)-seg*.5); p=r*vec2(cos(a),sin(a))*14.;
    float v=sin(p.x*1.3+uT*.9)+sin(p.y*1.7-uT*.7)+sin(length(p-vec2(5.,1.))*1.6-uT*1.3)+sin(p.x*p.y*.08+uT*.4);
    float k=fract(v*.55+.5); float band=floor(v*.9+uT*.15); vec3 base=mod(band,2.)<1.?uC1:uC2;
    vec3 col=mix(uC3,base,smoothstep(.0,.35,k)*(1.-smoothstep(.75,1.,k))*.9+.1); col*=.65+.5*smoothstep(0.,.6,r); gl_FragColor=vec4(col,1.);}`  ,
  // Sunset: a retro sun sliced by drifting gaps, over a gliding perspective grid
  'fx-plasma': `void main(){
    vec2 p=gl_FragCoord.xy/uRes; float asp=uRes.x/uRes.y; float hz=.42; vec3 col=mix(uC3*.6,uC1,smoothstep(hz,1.,p.y)*.9);
    vec2 q=vec2((p.x-.5)*asp,p.y-.62); float d=length(q); float gaps=step(.0,sin(p.y*70.+uT*.8)+(.55-p.y)*3.2-.4);
    float sun=smoothstep(.27,.26,d)*(p.y>hz?1.:0.)*mix(1.,gaps,smoothstep(.62,.3,p.y)); col=mix(col,mix(uC2,uC1,smoothstep(.9,.35,p.y)),sun);
    if(p.y<hz){ float z=1./(hz-p.y+.02); float gx=abs(fract((p.x-.5)*asp*z*.6)-.5), gz=abs(fract(z*.35-uT*.25)-.5);
      float line=smoothstep(.04*z,.0,min(gx,gz*1.)); col=mix(uC3*.5,uC3*.5+uC2*.55,line*smoothstep(0.,.25,hz-p.y)); }
    gl_FragColor=vec4(col,1.);}`,
  // Aurora: slow curtains of light hanging from the top, with a dark horizon
  'fx-aurora': `void main(){
    vec2 p=gl_FragCoord.xy/uRes; float t=uT*.45; float asp=uRes.x/uRes.y;
    float w=sin(p.x*asp*3.+t)*.12+sin(p.x*asp*7.-t*1.3)*.05;
    float band=smoothstep(.0,.5,1.-abs(p.y-.62-w)*2.6); float rays=.55+.45*sin(p.x*asp*26.+sin(p.x*asp*4.+t)*3.);
    float a=band*rays; vec3 col=mix(uC3*.8,mix(uC1,uC2,.5+.5*sin(p.x*asp*2.+t)),a); col+=uC3*.12*smoothstep(.3,.0,p.y);
    float star=step(.9965,fract(sin(dot(floor(gl_FragCoord.xy/2.),vec2(12.9898,78.233)))*43758.5453)); col+=star*(1.-a)*.6; gl_FragColor=vec4(col,1.);}`,
  // Warp: points of light streaming out of the centre, in three depth layers
  'fx-warp': `float hh(float n){return fract(sin(n*127.1)*43758.5453);}
  void main(){
    vec2 p=(gl_FragCoord.xy-.5*uRes)/uRes.y; float r=length(p), a=atan(p.y,p.x);
    vec3 col=uC3*(.6+.6*smoothstep(.9,.0,r)); float sum=0.;
    for(int i=0;i<3;i++){ float fi=float(i); float n=24.+fi*14.; float id=floor(a/6.2831853*n+.5); float ang=id/n*6.2831853;
      float spd=.18+.12*fi; float ph=fract(hh(id+fi*31.)+uT*spd); float rad=ph*ph*1.2;
      float da=abs(a-ang); da=min(da,6.2831853-da); float along=smoothstep(.05+.03*ph,.0,abs(r-rad)); float side=smoothstep(.035*(.3+ph),.0,da*r);
      sum+=along*side*ph; }
    col=mix(col,mix(uC1,uC2,r),clamp(sum*2.2,0.,1.)); gl_FragColor=vec4(col,1.);}`,
  // Diamonds: a lattice of lozenges whose size pulses in a diagonal wave
  'fx-diamonds': `void main(){
    vec2 p=gl_FragCoord.xy/uRes.y*7.; vec2 g=vec2(p.x+p.y,p.x-p.y)*.7071; vec2 id=floor(g), f=fract(g)-.5;
    float wave=.5+.5*sin(id.x*.55+id.y*.35-uT*1.4); float sz=.18+.3*wave; float d=max(abs(f.x),abs(f.y));
    float m=smoothstep(sz+.03,sz-.03,d); vec3 tile=mix(uC1,uC2,.5+.5*sin(id.x*.4-id.y*.5+uT*.5));
    vec3 col=mix(uC3,tile,m); col*=.82+.3*(1.-d); gl_FragColor=vec4(col,1.);}`,
  // Lava: big slow metaballs rising and merging
  'fx-lava': `void main(){
    vec2 p=(gl_FragCoord.xy-.5*uRes)/uRes.y; float t=uT*.35; float f=0.;
    for(int i=0;i<5;i++){ float fi=float(i); vec2 c=vec2(sin(t*(.7+fi*.23)+fi*2.1)*.55,sin(t*(.5+fi*.31)+fi*1.3)*.8); f+=.16/(dot(p-c,p-c)+.03); }
    float e=smoothstep(.8,1.1,f), core=smoothstep(1.5,2.4,f); vec3 col=mix(uC3,uC1,e); col=mix(col,uC2,core); col+=uC1*.15*smoothstep(.5,1.,f)*(1.-e); gl_FragColor=vec4(col,1.);}`,
  // Ripples: a few rings spreading out from drifting points, like rain on a pond
  'fx-ripple': `float hr(float n){return fract(sin(n*91.3458)*47453.5453);}
  void main(){
    vec2 p=gl_FragCoord.xy/uRes.y; float asp=uRes.x/uRes.y; float v=0.;
    for(int i=0;i<4;i++){ float fi=float(i); float per=5.+fi; float k=floor(uT*.5/per*3.+fi*7.); float ph=fract(uT*.5/per*3.+fi*7.);
      vec2 c=vec2(hr(k+fi*3.)*asp,hr(k*1.7+fi*5.)); float d=length(p-c); float ring=sin((d-ph*.9)*38.)*smoothstep(.12,.0,abs(d-ph*.9))*(1.-ph); v+=ring; }
    vec3 col=mix(uC3,mix(uC1,uC2,p.y),.55); col+=v*.9*uC2+abs(v)*.4*uC1; gl_FragColor=vec4(col,1.);}`
};
/* Transition: when the backdrop changes, a snapshot of the OLD one is drawn on top and "eaten" away from the centre by a ragged, glowing hole that reveals the NEW one. */
const FX_EAT = FX_HEAD.replace(/uniform vec3 uC\d;/g, '') + `uniform sampler2D uTex;uniform float uP;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
  void main(){
    vec2 uv=gl_FragCoord.xy/uRes; vec2 p=(gl_FragCoord.xy-.5*uRes)/uRes.y; float r=length(p);
    float maxR=length(.5*uRes)/uRes.y+.3;
    float edge=r+(nz(p*6.+uP*3.)*.55+nz(p*15.-uP*2.)*.3-.42)*.3;          // ragged, shifting boundary
    float R=uP*maxR; float m=smoothstep(R-.015,R+.015,edge);               // 1 = old still visible, 0 = new revealed
    float rim=smoothstep(.06,0.,abs(edge-R))*(1.-uP*.5);
    vec3 old=texture2D(uTex,uv).rgb; gl_FragColor=vec4(old*m+rim*vec3(1.,.86,.55)*.85,m);}`;
const FX_NAMES = {'fx-checker':'Checker (shader)', 'fx-waves':'Waves (shader)', 'fx-rings':'Tunnel (shader)', 'fx-kaleido':'Kaleidoscope (shader)',
  'fx-plasma':'Sunset (shader)', 'fx-aurora':'Aurora (shader)', 'fx-warp':'Warp (shader)', 'fx-diamonds':'Diamonds (shader)', 'fx-lava':'Lava (shader)', 'fx-ripple':'Ripples (shader)'};
// Auto picks one shader per screen type from a small pool. The pick is made once per visit, so a session has a theme but every visit looks different.
const FX_POOL = {main:['fx-checker', 'fx-plasma', 'fx-diamonds', 'fx-aurora'], shop:['fx-waves', 'fx-ripple', 'fx-diamonds'], arcana:['fx-kaleido', 'fx-aurora', 'fx-plasma'],
                 celestial:['fx-rings', 'fx-warp', 'fx-aurora'], boss:['fx-waves', 'fx-lava', 'fx-warp']};
const FX_AUTO = {}; Object.keys(FX_POOL).forEach(k => { FX_AUTO[k] = FX_POOL[k][Math.floor(Math.random() * FX_POOL[k].length)]; });
const hex3 = h => [1,3,5].map(i => parseInt(h.slice(i, i+2), 16) / 255);
const FX_PAL = {main:['#f06a8a','#1fb3b0','#110f24'], shop:['#2fbf8a','#1f7fa6','#0c1b22'], arcana:['#9b4fd6','#d14fa8','#150d26'],
                celestial:['#3e8cff','#6fd0ff','#0a1530'], boss:['#ff5a2a','#c4122f','#1c0a0e']}
Object.keys(FX_PAL).forEach(k => { FX_PAL[k] = FX_PAL[k].map(hex3); });
const fx = {tex:null, fbo:null, eat:null, tr:null, cv:null, gl:null, progs:{}, pat:null, cur:FX_PAL.main.map(c => c.slice()), tgt:FX_PAL.main, raf:0, t:0, last:0, fail:false, loc:null};
function fxInit(){
  if(fx.gl || fx.fail) return !!fx.gl;
  try{
    const cv = document.createElement('canvas'), gl = cv.getContext('webgl', {antialias:false, alpha:false, powerPreference:'low-power'});
    if(!gl) throw 0;
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
    fx.cv = cv; fx.gl = gl; $('#bg').prepend(cv);
    const pf = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT); fx.hp = !!(pf && pf.precision > 0);
    fxResize();
  }catch(e){ fx.fail = true; return false; }
  return true;
}
function fxProgram(name){
  if(fx.progs[name]) return fx.progs[name];
  const gl = fx.gl, mk = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); if(!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
  const pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, FX_VERT)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, FX_HEAD + FX_FRAG[name])); gl.linkProgram(pr);
  const u = n => gl.getUniformLocation(pr, n);
  return fx.progs[name] = {pr, p:gl.getAttribLocation(pr, 'p'), uRes:u('uRes'), uT:u('uT'), c:[u('uC1'), u('uC2'), u('uC3')]};
}
function fxResize(){
  if(!fx.cv) return; const px = QPX[Q.tier] || 3;
  fx.cv.width = Math.max(16, Math.ceil(FR.w / px)); fx.cv.height = Math.max(16, Math.ceil(FR.h / px));
  if(fx.gl){
    const gl = fx.gl; gl.viewport(0, 0, fx.cv.width, fx.cv.height);
    if(fx.tex) gl.deleteTexture(fx.tex); if(fx.fbo) gl.deleteFramebuffer(fx.fbo);
    fx.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, fx.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fx.cv.width, fx.cv.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    fx.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fx.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fx.tex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    fx.tr = null;                                                     // a resize cancels any transition in progress
  }
  if(fx.pat) fxDraw();
}
function fxDraw(){
  const gl = fx.gl, P = fx.pat && fxProgram(fx.pat); if(!P) return;
  gl.useProgram(P.pr); gl.enableVertexAttribArray(P.p); gl.vertexAttribPointer(P.p, 2, gl.FLOAT, false, 0, 0);
  gl.uniform2f(P.uRes, fx.cv.width, fx.cv.height); gl.uniform1f(P.uT, fx.hp ? fx.t : fx.t % 90);   // 16-bit GPUs lose detail on big numbers, so they get a wrapped clock
  for(let i = 0; i < 3; i++) gl.uniform3fv(P.c[i], fx.cur[i]);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
function fxSnapshot(){                      // draw the CURRENT backdrop into the texture (before we change anything)
  const gl = fx.gl; if(!gl || !fx.fbo || !fx.pat) return false;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fx.fbo); fxDraw(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return true;
}
function fxEatDraw(p){
  const gl = fx.gl;
  if(!fx.eat){ const mk = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); return sh; };
    const pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, FX_VERT)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, FX_EAT)); gl.linkProgram(pr);
    fx.eat = {pr, p:gl.getAttribLocation(pr, 'p'), uRes:gl.getUniformLocation(pr, 'uRes'), uP:gl.getUniformLocation(pr, 'uP'), uTex:gl.getUniformLocation(pr, 'uTex')}; }
  const E = fx.eat; gl.useProgram(E.pr); gl.enableVertexAttribArray(E.p); gl.vertexAttribPointer(E.p, 2, gl.FLOAT, false, 0, 0);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fx.tex); gl.uniform1i(E.uTex, 0);
  gl.uniform2f(E.uRes, fx.cv.width, fx.cv.height); gl.uniform1f(E.uP, p);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);     // premultiplied: old * mask + glow, over the new backdrop
  gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND);
}
function fxLoop(now){
  fx.raf = 0; if(!fx.pat || document.hidden || $('#bg').hidden) return;
  const animated = settings.motion && settings.bgAnim, dt = Math.min(.1, (now - (fx.prev || now)) / 1000); fx.prev = now;
  let moving = false;
  for(let i = 0; i < 3; i++) for(let k = 0; k < 3; k++){ const d = fx.tgt[i][k] - fx.cur[i][k]; if(Math.abs(d) > .002){ fx.cur[i][k] += d * Math.min(1, dt * 4); moving = true; } }   // colour crossfade
  if(animated) fx.t += dt * .75;
  if(fx.tr){                                                           // the eat transition: new backdrop underneath, old one being eaten on top
    const u = Math.min(1, (now - fx.tr.t0) / fx.tr.dur), e = u * u * (3 - 2 * u);
    fxDraw(); fxEatDraw(e); stageMirror(true); if(u >= 1) fx.tr = null; fx.raf = requestAnimationFrame(fxLoop); return;
  }
  if(!animated && !moving){ fxDraw(); stageMirror(true); fx.prev = 0; return; }       // still: draw one final frame and let the loop sleep
  if(!QGAP[Q.tier] || moving || now - fx.last > QGAP[Q.tier]){ fx.last = now; fxDraw(); stageMirror(); }   // medium draws about 30 times a second, low about 15
  qualityWatch(now);
  fx.raf = requestAnimationFrame(fxLoop);
}
function fxKick(){ if(!fx.raf){ fx.prev = 0; fx.raf = requestAnimationFrame(fxLoop); } }
document.addEventListener('visibilitychange', () => { if(!document.hidden && fx.pat) fxKick(); });
function fxShow(name, ctx){
  if(!fxInit()) return false;
  try{ fxProgram(name); }catch(e){ fx.fail = true; return false; }
  const tgt = FX_PAL[ctx] || FX_PAL.main, changed = fx.pat && (fx.pat !== name || fx.tgt !== tgt);
  if(changed && settings.motion && !document.hidden && fxSnapshot()){      // eat the old backdrop away; the new colours apply at once
    fx.tr = {t0: performance.now(), dur: 750}; fx.cur = tgt.map(c => c.slice());
  }
  fx.pat = name; fx.tgt = tgt; if(!fx.t) fx.t = 14;     // start partway in, so a still frame is never blank
  fx.cv.hidden = false; fxKick(); return true;
}
function updateBg(ctx){
  const el = $('#bg'); let name = settings.bg;
  if(name === 'off'){ el.hidden = true; document.documentElement.dataset.bgt = 'off'; return; }
  if(name === 'auto' && Q.tier === 'low') name = ctx === 'boss' ? (G && G.mode === 'pig' ? 'tiles05' : 'circles05') : (BG_AUTO[ctx] || 'weird03');   // weak device: pictures instead of shaders
  else if(name === 'auto' || (name.startsWith('fx-') && !FX_FRAG[name])) name = FX_AUTO[ctx] || 'fx-checker';   // (also rescues saved settings that name a removed shader)
  el.hidden = false;
  if(name.startsWith('fx-')){
    const key = name + ':' + ctx;
    if(fxShow(name, ctx)){
      document.documentElement.dataset.bgt = 'fx-' + ctx; el.style.backgroundImage = 'none';
      bgShown = key;
      return;
    }
    name = ctx === 'boss' ? (G && G.mode === 'pig' ? 'tiles05' : 'circles05') : (BG_AUTO[ctx] || 'weird03');   // no WebGL: fall back to a picture
  }
  if(fx.cv) fx.cv.hidden = true;
  fx.pat = null;
  document.documentElement.dataset.bgt = name;
  const url = `img/bg/${name}.${settings.motion && settings.bgAnim ? 'gif' : 'png'}`;
  if(url !== bgShown){ const first = !bgShown; bgShown = url; const set = () => { el.style.backgroundImage = `url(${assetURL(url)})`; };
    set(); }
}
function updateMusic(){ const ctx = musicContext(); musicWant = ctx; syncMusic(); updateBg(ctx); }
function unlockAudio(){
  if(!ensureAudio()) return;
  if(actx.state === 'suspended') actx.resume();
  if(!audioUnlocked){ audioUnlocked = true; SFX_FILES.forEach(loadSfx); }
  syncMusic();                                   // also retries music a browser refused earlier
}
['pointerdown','keydown'].forEach(ev => document.addEventListener(ev, unlockAudio, {passive:true}));
document.addEventListener('visibilitychange', () => { if(!actx) return; if(document.hidden) actx.suspend(); else actx.resume(); });
