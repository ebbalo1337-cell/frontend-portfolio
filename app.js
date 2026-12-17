const {email,telegram}=CONTACTS, form=document.querySelector('form'),statusLine=form.querySelector('p');
for(const [title,url] of [[email,'mailto:'+email],['@'+telegram,'https://t.me/'+telegram]]){
 const a=document.createElement('a');a.textContent=title;a.href=url;a.className='link';document.querySelector('#links').append(a);
}
function message(){
 const d=new FormData(form);
 return 'Имя: '+d.get('person')+'\nКонтакт: '+d.get('reply')+'\n\n'+d.get('brief');
}
form.onsubmit=e=>{
 e.preventDefault();
 location.href='mailto:'+email+'?subject='+encodeURIComponent('Обсуждение проекта')+'&body='+encodeURIComponent(message());
 statusLine.textContent='Если почта не открылась, скопируйте заявку и отправьте её в Telegram.';
};
form.querySelector('[type=button]').onclick=async()=>{
 if(!form.reportValidity())return;
 const box=form.lastElementChild;
 try{await navigator.clipboard.writeText(message());statusLine.textContent='Заявка скопирована. Отправьте её в Telegram или по почте.'}
 catch{box.hidden=false;box.value=message();box.select();statusLine.textContent='Скопируйте выделенный текст.'}
};
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const observer=new IntersectionObserver(entries=>entries.forEach(({target,isIntersecting})=>{
 if(isIntersecting){if(!reduced.matches)target.animate([{opacity:0,transform:'translateY(22px)'},{opacity:1,transform:'none'}],{duration:720,easing:'ease-out'});observer.unobserve(target)}
}));
document.querySelectorAll('section:not(#hero)').forEach(s=>observer.observe(s));
const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d'),{sin,cos,PI}=Math;
let paused=reduced.matches;let figure=0,phase=0,last=0,visible=true;
function resize(){
 canvas.width=canvas.height=Math.min(1700,Math.ceil(canvas.clientWidth*Math.max(1.6,devicePixelRatio)));
 draw();
}
function draw(canvas=document.querySelector('canvas'),count=195){
 const ctx=canvas.getContext('2d');
 const n=canvas.width;
 ctx.setTransform(n/800,0,0,n/800,n/2,n/2);
 ctx.clearRect(-400,-400,800,800);
 const halo=ctx.createRadialGradient(0,0,20,0,0,398);
 halo.addColorStop(0,'#a76d271c');halo.addColorStop(1,'#c4964500');ctx.fillStyle=halo;ctx.fillRect(-400,-400,800,800);
 ctx.rotate(-.64);
 const rings=[];
 for(let i=0;i<count;i++){
 const a=i*2*PI/count, t=a*(figure+1.5)+phase,rad=222+22*cos(3*a+phase),z=78*sin(2*a+phase);
 const path=new Path2D();
 for(let j=0;j<=96;j++){
 const b=j*PI/48,u=144*cos(b),v=(figure===1?73:44)*sin(b),r=rad+u*cos(t)-v*sin(t);
 const x=r*cos(a), y=.72*r*sin(a)+.69*(z+u*sin(t)+v*cos(t));
 if(j)path.lineTo(x,y);else path.moveTo(x,y)
 }
 rings.push({path,depth:.72*z-.69*rad*sin(a),a});
 }
 rings.sort((a,b)=>a.depth-b.depth);
 for(const {path,depth,a} of rings){
 ctx.fillStyle='rgba(12,10,8,.28)';ctx.fill(path);
 const shine=.5+.5*cos(5*a+phase);
 ctx.strokeStyle='rgba(255,'+Math.round(186+52*shine)+','+Math.round(107+92*shine)+','+(.44+.37*shine+depth/1250)+')';
 ctx.lineWidth=.85+shine*.72;ctx.stroke(path)
 }
}
function tick(time){
 if(visible&&!paused&&time-last>55){phase+=.005;draw();last=time}
 requestAnimationFrame(tick)
}
new IntersectionObserver(([e])=>visible=e.isIntersecting).observe(canvas);
window.addEventListener('resize',resize);resize();requestAnimationFrame(tick);
document.querySelectorAll('.controls button:not(#pause)').forEach((el,i)=>el.onclick=()=>{
 figure=(figure+(i?1:2))%3;phase=.4*figure;draw();
 document.querySelector('output').value='0'+(figure+1)+' / 03';
 if(!reduced.matches)canvas.animate([{opacity:.25},{opacity:1}],{duration:420});
});
const pauseBtn=document.querySelector('#pause');
function pauseMotion(value){
 paused=value;
 pauseBtn.innerHTML='<svg style="margin:auto" width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d="'+(paused?'M4 2L14 8L4 14Z':'M3 2H6V14H3ZM10 2H13V14H10Z')+'"/></svg>';
 pauseBtn.setAttribute('aria-label',paused?'Запустить анимацию':'Остановить анимацию');
}
pauseBtn.onclick=()=>pauseMotion(!paused);
pauseMotion(paused);
reduced.addEventListener('change',()=>pauseMotion(reduced.matches));
const model=document.querySelector('.sample canvas'),slider=document.querySelector('#density');
function preview(){
 model.width=model.height=Math.min(1200,model.clientWidth*2);
 document.querySelector('.lab strong').textContent=slider.value;
 draw(model,Number(slider.value));
}
document.querySelector('code').textContent=draw.toString();
slider.oninput=preview;
window.addEventListener('resize',preview);preview();
