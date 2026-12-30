// The strip of sand above the question box. It ripples while you type and settles into the calculated outcomes when the answer arrives.
const Dune=(()=>{const cv=$('dune'),N=700,BINS=50;let g=cv.getContext?.('2d'),D=null,on=0,raf=0,W=0,H=74,X=new Float32Array(N),Y=new Float32Array(N),VX=new Float32Array(N),VY=new Float32Array(N),TX=new Float32Array(N),TY=new Float32Array(N);const calm=matchMedia('(prefers-reduced-motion:reduce)'),R=Float32Array.from({length:N},Math.random);
if(!g)return{kick(){},settle(){},clear(){},counts:()=>[]};
const pickD=i=>D[Math.min(D.length-1,Math.floor((i+.5)/N*D.length))],bin=p=>Math.max(0,Math.min(BINS-1,Math.floor(p*BINS)));
function target(){if(D){const n=new Int32Array(BINS),s=new Int32Array(BINS);for(let i=0;i<N;i++)n[bin(pickD(i))]++;const top=Math.max(...n);for(let i=0;i<N;i++){const b=bin(pickD(i));TX[i]=(b+.15+.7*R[i])/BINS*W;TY[i]=H-3-(s[b]++/top)*(H-10)}}
 else for(let i=0;i<N;i++){const u=(i+.5)/N;TX[i]=u*W;TY[i]=H-3-R[i]*(9+7*Math.sin(u*9.4+1)**2)}}
function size(){W=cv.clientWidth;const d=Math.min(2,devicePixelRatio||1);cv.width=W*d;cv.height=H*d;g.setTransform(d,0,0,d,0,0);target();X.set(TX);Y.set(TY);draw()}
function draw(){const s=getComputedStyle(document.documentElement),a=s.getPropertyValue('--hot'),b=s.getPropertyValue('--blue');g.clearRect(0,0,W,H);for(const[c,f]of[[a,i=>!D||(i>=N*.1&&i<N*.9)],[b,i=>D&&(i<N*.1||i>=N*.9)]]){g.fillStyle=c;for(let i=0;i<N;i++)if(f(i))g.fillRect(X[i]-1,Y[i]-1,2,2)}}
function tick(){let e=0;for(let i=0;i<N;i++){VX[i]=(VX[i]+(TX[i]-X[i])*.03)*.86;VY[i]=(VY[i]+(TY[i]-Y[i])*.03+.04)*.86;X[i]+=VX[i];Y[i]=Math.min(H-2,Y[i]+VY[i]);e=Math.max(e,Math.abs(VX[i])+Math.abs(VY[i]))}draw();if(e<.09||--on<=0){X.set(TX);Y.set(TY);draw();raf=0;return}raf=requestAnimationFrame(tick)}
const run=()=>{on=420;if(calm.matches){X.set(TX);Y.set(TY);draw()}else if(!raf)raf=requestAnimationFrame(tick)};
function kick(at=.5){if(D){D=null;target()}if(!calm.matches)for(let i=0;i<N;i++){const d=Math.abs(X[i]/W-at);if(d<.12){const f=1-d/.12;VY[i]-=f*(2+5*R[i]);VX[i]+=(R[i]-.5)*4*f}}run()}
$('q').addEventListener('input',e=>kick(((e.target.value.length*7)%100)/100));new ResizeObserver(()=>{if(cv.clientWidth&&Math.abs(cv.clientWidth-W)>1)size()}).observe(cv);
return{kick,settle(d){D=d;$('dunex').hidden=false;target();run()},clear(){D=null;$('dunex').hidden=true;target();run()},counts(){const c=Array(BINS).fill(0);for(let i=0;i<N;i++)c[Math.max(0,Math.min(BINS-1,Math.floor(TX[i]/W*BINS)))]++;return c}}})();
