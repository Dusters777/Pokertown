/* The country going past. One shader per side of the car, drawn only where there is window glass.
   Each pixel looks out along a real ray and meets, in order: poles, near pines, a tree line, hills,
   mountains, sky. Because every layer sits at its own distance the parallax is right for free. */
import * as THREE from 'three';

const FRAG = /* glsl */`
precision highp float;
varying vec3 vP; uniform vec3 uCam; uniform float uX, uT, uNight, uPine, uSnow, uWater, uCity, uHigh, uFlash, uSpeed; uniform vec3 uFlashCol;
float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(h1(i),h1(i+1.),f); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float ridge(float x){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*(1.-abs(2.*n1(x)-1.)); x=x*2.13+7.7; a*=.48; } return s; }
float fb(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*n2(p); p=p*2.1+3.1; a*=.5; } return s; }
// a row of pines: coverage at (x,y) for trees about 'w' wide, blurred by b
float pines(float x,float y,float w,float seed,float dens,float b){
  float c=0.;
  for(int k=-1;k<=1;k++){ float id=floor(x/w)+float(k); if(h1(id+seed)>dens) continue;
    float cx=(id+.5+.55*(h1(id*1.7+seed)-.5))*w, H=w*(1.5+1.5*h1(id*2.3+seed)); float t=y/H; if(t>1.05||t<-.01) continue;
    float saw=.62+.38*fract(-t*(6.+4.*h1(id*4.1))+h1(id)); saw*=.85+.3*h1(floor(t*13.)+id*7.+step(cx,x)*31.); float hw=.30*w*(1.02-t)*saw; if(t<.06) hw=.03*w;
    c=max(c,smoothstep(b,-b,abs(x-cx)-hw)); }
  return c; }
void main(){
  // the eye is taken at seat height so the horizon sits in the glass wherever the camera is
  vec3 e=vec3(uCam.x,1.17,uCam.z); vec3 d=vP-e; d.y+=(uCam.y-1.17)*.10; d/=abs(d.z);
  float a=d.y, night=clamp(uNight,0.,1.), dawn=clamp(uNight-1.,0.,1.); float dusk=1.-night; float glow=max(dusk,dawn);
  vec3 zen=mix(vec3(.010,.017,.045),mix(vec3(.10,.15,.29),vec3(.12,.17,.30),dawn),glow);
  vec3 low=mix(vec3(.030,.046,.085),mix(vec3(.92,.50,.26),vec3(1.0,.50,.28),dawn),glow);
  vec3 mid=mix(vec3(.018,.028,.062),mix(vec3(.42,.29,.36),vec3(.50,.36,.40),dawn),glow);
  float hz=clamp(a*3.2,0.,1.);
  vec3 sky=mix(low,mid,smoothstep(0.,.30,hz)); sky=mix(sky,zen,smoothstep(.20,1.,hz));
  float farX=d.x*9000.+uX;
  vec2 cp=vec2(d.x*2.6+uX*.00007+uT*.002,a*13.); float cl=smoothstep(.46,.80,fb(cp*vec2(1.,1.6)));
  vec3 cc=mix(vec3(.045,.060,.10),mix(vec3(.98,.55,.36),vec3(1.,.68,.52),dawn)*mix(1.,.5,hz),glow);
  sky=mix(sky,cc,cl*.62);
  vec2 sp=vec2(d.x+uX*.000006,a)*230.; vec2 si=floor(sp); float sr=h2(si); 
  sky+=night*(1.-dawn)*(1.-cl)*step(.988,sr)*smoothstep(.45,.0,length(fract(sp)-.5))*vec3(.75,.85,1.)*(.4+.6*h2(si+9.))*smoothstep(.02,.12,a);
  vec2 mp=vec2(d.x-.33,a-.135); float md=length(mp); float moonI=night*(1.-dawn);
  sky+=moonI*(vec3(.95,.97,1.)*smoothstep(.034,.031,md)*(.75+.25*n2(mp*70.))*1.5+vec3(.22,.29,.42)*exp(-md*9.)*.75);
  vec3 col=sky; vec3 key=mix(vec3(.20,.27,.42),mix(vec3(.86,.58,.46),vec3(.95,.66,.50),dawn),glow);  // moonlight or low sun
  // mountains
  float mx=farX*.00033; float m=.035+.150*uHigh*pow(ridge(mx),2.1);
  if(a<m){ float e1=.004; float m2=.035+.150*uHigh*pow(ridge(mx+e1),2.1); float sl=clamp((m2-m)*52.+.5,0.,1.);
    float rk=fb(vec2(mx*46.,a*170.)); float sn=smoothstep(.32,.62,(a/m)*.8+rk*.45-(.42-.40*uSnow)); 
    vec3 rock=mix(vec3(.030,.034,.046),vec3(.17,.125,.15),glow); vec3 c=mix(rock,vec3(.42,.48,.60),sn)*(.16+key*(.35+1.5*sl)*(.75+.5*rk));
    c=mix(c,mix(low,mid,.35),.30+.34*glow*(1.-a/m)); col=mix(c,col,smoothstep(m-.0016,m,a)); }
  // wooded hills and mist
  float hx=(d.x*2400.+uX)*.0011; float hh=.006+.052*n1(hx)*(.6+.4*uHigh)+.012*n1(hx*4.3)+.0030*n1(hx*160.)*uPine;
  if(a<hh){ vec3 c=mix(vec3(.010,.014,.019),vec3(.050,.034,.036),glow)+key*.020*n1(hx*60.)+.05*uSnow*key; c=mix(c,low*.55,.45*exp(-a*42.)+.10); col=mix(c,col,smoothstep(hh-.0010,hh,a)); }
  // distant lights of farms, towns, and the city
  { float lx=(d.x*2100.+uX)/11.; float id=floor(lx); float on=step(1.-.30*clamp(uCity,0.,1.4)-.006,h1(id)); float ly=.002+.018*h1(id*3.1)*(.5+uCity); vec2 q=vec2(fract(lx)-.5,(a-ly)*190.);
    float g=on*(.25+.75*night); vec3 lc=mix(vec3(1.,.62,.26),vec3(1.,.90,.70),h1(id*5.7)); if(h1(id*9.1)>.93) lc=vec3(1.,.16,.10); col+=lc*g*(smoothstep(.36,.10,length(q))*1.5+.10*exp(-3.*length(q)));
    if(uCity>.5){ float bx=(d.x*1500.+uX*.9)/26.; float bi=floor(bx); float bh=(.012+.085*pow(h1(bi*1.9),2.))*smoothstep(.5,1.2,uCity); if(a<bh&&a>0.){ vec3 bc=mix(vec3(.012,.015,.024),vec3(.10,.06,.06),glow); vec2 w=vec2(fract(bx)*7.,a*620.); float wo=step(.52,h2(floor(w)+bi*7.))*step(.25,fract(w.x))*step(.35,fract(w.y)); bc+=wo*vec3(1.,.72,.38)*.55; col=mix(col,bc,step(.06,fract(bx))*step(fract(bx),.94)); } } }
  // ground: meadow, snow or water, streaked by speed
  float eyeH=3.1;
  if(a<.0035){ float gd=eyeH/max(.0035-a,.0008); float gx=d.x*gd+uX; float st=uSpeed*.016; float bl=clamp(gd/90.,0.,1.);
    float tx=mix(fb(vec2(gx*.05/(1.+st*.2),gd*.9)),fb(vec2(gx*.030,gd*.12)),bl);
    vec3 g1=mix(vec3(.014,.019,.016),vec3(.13,.080,.042),glow)*(.5+1.1*tx); vec3 g2=vec3(.36,.42,.54)*(.10+key*.55)*(.75+.4*tx); vec3 c=mix(g1,g2,uSnow*smoothstep(.15,.55,tx+uSnow*.5));
    float wv=fb(vec2(gx*.02,gd*.35+uT*.6)); vec3 wa=mix(zen*1.2+low*.35,mix(low,mid,.4),glow*.8)*(.55+.55*wv); wa+=moonI*vec3(.55,.62,.75)*exp(-pow((d.x-.33)*7.,2.))*smoothstep(.48,.72,wv)*.9; 
    float shore=smoothstep(26.,44.,gd+10.*n1(gx*.02)); c=mix(c,wa,clamp(uWater,0.,1.)*shore);
    c=mix(c,mix(low*.5,c,.4),smoothstep(300.,1500.,gd)); col=c; }
  // tree line 170 m out, then pines at 34 m
  { float x=d.x*170.+uX, y=a*170.+2.6; float c=max(pines(x,y,5.5,3.,uPine*.95,.12),pines(x+2.3,y,3.9,17.,uPine*.95,.12))*(1.-uWater*.8); col=mix(col,mix(vec3(.007,.011,.013),low*.13,.35)+key*.012+uSnow*.05*key*smoothstep(1.,9.,y),c); }
  { float x=d.x*34.+uX, y=a*34.+2.9; float c=pines(x,y,4.6,41.,uPine*.55-.05,.10+uSpeed*.010); vec3 tc=vec3(.004,.007,.008)+key*.010*fb(vec2(x,y)*2.)+uSnow*.06*key*step(.55,fb(vec2(x*1.5,y*3.))); col=mix(col,tc,c*.98); }
  // telegraph poles and their sagging wires, 8 m out
  { float x=d.x*8.+uX, y=a*8.; float sp2=44.; float f=(fract(x/sp2)-.5)*sp2; float b=.05+uSpeed*.009; float p=smoothstep(b,0.,abs(f)-.10)*.75*min(1.,.13/b+.35); float arm=smoothstep(b,0.,abs(f)-.65)*smoothstep(.035,.0,abs(y-1.55)-.04)*.8;
    col=mix(col,vec3(.006,.006,.007),clamp(p+arm,0.,1.)*step(y,1.95));
    for(int k=0;k<2;k++){ float wy=1.66-float(k)*.17-.55*(1.-pow(abs(fract(x/sp2)-.5)*2.,2.)); /* cable */ float w=smoothstep(.022,.0,abs(y-wy)); col=mix(col,vec3(.008),w*.55); } }
  // falling snow, streaming back along the glass
  if(uSnow>.3){ for(int k=0;k<3;k++){ float z=1.2+float(k)*1.3; vec2 q=vec2((d.x*z+uT*(3.2-.5*float(k)))*5.5,(a*z+uT*.32+.05*sin(uT+float(k)))*30.); vec2 i=floor(q); float r=h2(i+float(k)*17.); vec2 f=fract(q)-.5; f.y+=(r-.5)*.6; float s=step(.80,r)*smoothstep(.13,.0,abs(f.y))*smoothstep(.5,.1,abs(f.x)); col+=s*(uSnow-.3)*(key*.40+vec3(.07,.06,.04)); } }
  col+=uFlashCol*uFlash*exp(-abs(d.x)*.6)*.8;
  // the glass itself: a little lamplight and a dirty edge
  col=col*.93+vec3(.013,.0085,.005);
  gl_FragColor=vec4(pow(max(col,0.)*1.12,vec3(2.2))*1.25,1.);
}`;

export class Scenery {
  constructor(){
    this.group = new THREE.Group(); this.x = 0; this.speed = 0;
    this.u = {uCam: {value: new THREE.Vector3()}, uX: {value: 0}, uT: {value: 0}, uNight: {value: 0}, uPine: {value: .5}, uSnow: {value: 0}, uWater: {value: 0}, uCity: {value: 0}, uHigh: {value: 1},
      uFlash: {value: 0}, uFlashCol: {value: new THREE.Color(1, .6, .25)}, uSpeed: {value: 0}};
    const mat = new THREE.ShaderMaterial({uniforms: this.u, fragmentShader: FRAG, vertexShader: 'varying vec3 vP; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }', side: THREE.DoubleSide, toneMapped: true});
    mat.vertexShader = 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
    this.sides = [-1, 1].map(s => { const g = new THREE.PlaneGeometry(9.2, 1.1); g.translate(0, 1.39, s * 1.80); const m = new THREE.Mesh(g, mat); this.group.add(m); return m; });
    this.flashes = 6;
  }
  set(leg){ this.u.uNight.value = leg.night; this.u.uPine.value = leg.pine; this.u.uSnow.value = leg.snow; this.u.uWater.value = leg.water; this.u.uCity.value = leg.city; this.u.uHigh.value = leg.high; }
  update(dt, camera){
    this.x += this.speed * dt; this.u.uX.value = this.x; this.u.uT.value += dt; this.u.uSpeed.value = this.speed;
    this.group.updateWorldMatrix(true, false); this.group.worldToLocal(this.u.uCam.value.copy(camera.position));
    // now and then a trackside lamp sweeps past
    this.flashes -= dt * this.speed / 22; const f = this.u.uFlash; f.value *= Math.exp(-dt * 7);
    if (this.flashes < 0){ this.flashes = 9 + Math.random() * 22; f.value = 1; this.sweep = 1; }
  }
}
