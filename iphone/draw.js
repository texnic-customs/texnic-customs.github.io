const glyphs = {
  info:'M12 11v5m0-9v.4M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  plus:'M12 4v16M4 12h16', close:'M5 5l14 14M19 5L5 19',
  link:'M8 16l8-8M9 7l3-3a5.65 5.65 0 0 1 8 8l-3 3m-2 2-3 3a5.65 5.65 0 0 1-8-8l3-3',
  search:'M15 15l6 6M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
  external:'M5 19L19 5M6 5h13v13', up:'M5 15l7-7 7 7',
  home:'M3 10l9-8 9 8v11h-6v-8H9v8H3Z', library:'M4 4v16M10 4v16M15 4l5 16',
  heart:'M12 21C9 18 2 14 2 8a5.4 5.4 0 0 1 10-2.5A5.4 5.4 0 0 1 22 8c0 6-7 10-10 13Z',
  more:'M4 12a1 1 0 1 0 .1 0M12 12a1 1 0 1 0 .1 0M20 12a1 1 0 1 0 .1 0',
  play:'M7 4L20 12 7 20Z',pause:'M6 5h3v14H6ZM15 5h3v14h-3Z',
  next:'M2 5l9 7-9 7ZM11 5l9 7-9 7ZM21 5v14',prev:'M22 5l-9 7 9 7ZM13 5l-9 7 9 7ZM3 5v14',
  repeat:'M17 2l4 4-4 4M21 6H7a4 4 0 0 0-4 4v2m4 10-4-4 4-4m-4 4h14a4 4 0 0 0 4-4v-2',
  shuffle:'M3 6h2q3 0 5 4m4 4q2 4 5 4h2m-3-3 3 3-3 3M3 18h2c7 0 7-12 14-12h2m-3-3 3 3-3 3',
  text:'M8 6h13M8 12h13M4 18h13M3 6h.4M3 12h.4', queue:'M3 5h18M3 12h10M3 19h10M17 10l5 5-5 5Z',
  sound:'M3 10v4m4-8v12m5-15v18m5-13v8m4-5v2'
};
export function icon(el, name, label, fill=false) {
  el.querySelector('svg')?.remove();
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  const path = document.createElementNS(svg.namespaceURI,'path');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  path.setAttribute('d',glyphs[name]);
  path.setAttribute('stroke','currentColor');
  path.setAttribute('stroke-linecap','round');
  path.setAttribute('stroke-linejoin','round');
  path.setAttribute('stroke-width',2);
  path.setAttribute('fill',fill || ['play','pause','next','prev'].includes(name) ? 'currentColor':'none');
  svg.append(path);
  el.prepend(svg);
  if(label) el.setAttribute('aria-label',label);
}
export function paintIntro(canvas, phase) {
  const c=canvas.getContext('2d');
  c.clearRect(0,0,760,760);
  const glow=c.createRadialGradient(380,380,10,380,380,380);
  glow.addColorStop(0,'#1b0613');glow.addColorStop(.52,'#7c08334a');glow.addColorStop(1,'#0e010a00');
  c.fillStyle=glow;c.fillRect(0,0,760,760);
  c.save();
  c.translate(380,380);
  c.globalCompositeOperation='lighter';
  for(let i=0;i<78;i++) {
    c.strokeStyle='hsla('+(318+i*.41)+',100%,'+(40+i*.2)+'%,'+(.34-i*.0018)+')';
    c.lineWidth=1.35;
    c.beginPath();
    for(let j=0;j<=230;j++){
      const t=j/230*Math.PI*2;
      const r=246+42*Math.sin(3*t+phase+i*.041)+24*Math.cos(4*t-i*.034-phase)-16*Math.cos(2*t+i*.06)+i*.24;
      const x=Math.cos(t)*r,y=Math.sin(t)*r*.94+15*Math.cos(2*t+phase);
      c.lineTo(x,y);
    }
    c.closePath();c.stroke();
  }
  c.restore();
}
export function paintLine(canvas, value, phase) {
  const c=canvas.getContext('2d');
  c.clearRect(0,0,750,70);
  const tip=9+732*value;
  c.lineWidth=6;c.lineCap='round';
  c.strokeStyle='#524d57';c.beginPath();c.moveTo(tip,35);c.lineTo(741,35);c.stroke();
  for(const sign of [-1,1]){
    c.strokeStyle=sign===1?'#ff2883':'#ff68a3a0';
    c.lineWidth=sign===1?6:3;
    c.beginPath();
    for(let x=9;x<tip;x+=2){
      const amount=Math.min(1,(x-9)/20,(tip-x)/22);
      const y=amount*(9+5*Math.sin(x*.027+phase*.35))*Math.sin(x*.061-phase);
      c.lineTo(x,35+sign*y);
    }
    c.lineTo(tip,35);c.stroke();
  }
  c.fillStyle='#ff2883';c.beginPath();c.arc(tip,35,9,0,2*Math.PI);c.fill();
}
