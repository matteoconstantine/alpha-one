import * as THREE from 'three';
import { EXIT_RADIUS } from './sim.js';

const tau = Math.PI * 2;
const steel = 0x39464a, trim = 0xadb4b0, yellow = 0xffb933, ink = 0x17252a;
const themes = {
  blackridge: { sky: '#648398', haze: '#cfdfdf', fog: .021, sun: [-28,36,-16], power: 2.1, ambient: 1.8, floor: '#868886' },
  'port-ember': { sky: '#3f6993', haze: '#ffdfbf', fog: .012, sun: [33,24,-18], power: 3.4, ambient: 1.7, floor: '#828287' },
  sunfall: { sky: '#137ec4', haze: '#c3ecff', fog: .009, sun: [-22,40,19], power: 2.45, ambient: 1.85, floor: '#d3bf9e' },
};

function canvas(w,h=w) {
  const el=document.createElement('canvas');
  el.width=w;
  el.height=h;
  return el.getContext('2d');
}

function texture(ctx, aniso) {
  const tex=new THREE.CanvasTexture(ctx.canvas);
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.anisotropy=aniso;
  return tex;
}

// Build a seamless octave of noise with wrapped edge pixels before scaling.
function noise(ctx, size, amount, rand) {
  const src=canvas(size+2);
  const image=src.createImageData(size+2,size+2);
  const row=Array.from({length:size*size},()=>rand()*255);
  for(let i=0;i<image.data.length/4;i++){
    const v=row[Math.floor(i/(size+2))%size*size+i%(size+2)%size];
    image.data.set([v,v,v,255],i*4);
  }
  src.putImageData(image,0,0);
  ctx.globalAlpha=amount;
  ctx.drawImage(src.canvas,1,1,size,size,0,0,ctx.canvas.width,ctx.canvas.height);
  ctx.globalAlpha=1;
}

function lightAndSky(scene,t,rand) {
  scene.background=new THREE.Color(t.haze);
  scene.fog=new THREE.FogExp2(t.haze,t.fog);
  const sun=new THREE.DirectionalLight(t===themes['port-ember']?0xffd8a7:0xffefd6,t.power);
  sun.target.position.set(23,1,27);
  sun.position.set(...t.sun).add(sun.target.position);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-38,right:38,top:38,bottom:-38,near:.1,far:110});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.normalBias=.035;
  sun.shadow.bias=-.00014;
  sun.shadow.radius=2;
  scene.add(sun,sun.target,new THREE.HemisphereLight(0xcee4ff,0xc2a488,t.ambient));

  const ctx=canvas(1024,512);
  for(let i=4;i<=256;i*=2)noise(ctx,i,1.6/Math.sqrt(i),rand);
  const img=ctx.getImageData(0,0,1024,512);
  const rgb=color=>new THREE.Color(color).convertLinearToSRGB().toArray().map(v=>255*v);
  const top=rgb(t.sky),haze=rgb(t.haze);
  for(let y=0;y<512;y++){
    const v=THREE.MathUtils.clamp(1-y/256,0,1);
    const fade=1-Math.exp(-5*v);
    for(let i=y*4096;i<(y+1)*4096;i+=4){
      const cloud=THREE.MathUtils.smoothstep(img.data[i],126,156)*fade*(1-v);
      for(let j=0;j<3;j++)img.data[i+j]=(top[j]*fade+haze[j]*(1-fade))*(1-cloud)+cloud*255;
      img.data[i+3]=255;
    }
  }
  ctx.putImageData(img,0,0);
  const sky=new THREE.Mesh(new THREE.SphereGeometry(155,40,25),new THREE.MeshBasicMaterial({
    map:texture(ctx,1),side:THREE.BackSide,fog:false,depthWrite:false
  }));
  sky.position.set(23,0,27);
  sky.renderOrder=-1;
  scene.add(sky);
}

function ground(scene,map,t,rand,aniso) {
  const {width:w,depth:d,exit}=map;
  const paving=map.id==='sunfall';
  const ctx=canvas(2048);
  ctx.scale(2048/w,2048/d);
  ctx.fillStyle=t.floor;
  ctx.fillRect(0,0,w,d);
  const dx=paving?1.2:5,dz=paving?.65:5;
  for(let z=0;z<d;z+=dz){
    for(let x=rand()*-dx;x<w;x+=dx) {
      ctx.fillStyle=`rgba(58,42,24,${rand()*.13})`;
      ctx.fillRect(x,z,dx,dz);
      ctx.lineWidth=.027;
      ctx.strokeStyle=paving?'#4a301e50':'#1214144a';
      ctx.strokeRect(x,z,dx,dz);
      ctx.lineWidth=.018;
      ctx.strokeStyle='#fff6d544';
      ctx.strokeRect(x+.027,z+.027,dx-.054,dz-.054);
    }
  }
  if(!paving){
    for(const b of map.blocks){
      if(b.kind==='crate')continue;
      ctx.strokeStyle='#f1bd58c9';
      ctx.lineWidth=.12;
      ctx.strokeRect(b.x-b.w/2-.36,b.z-b.d/2-.36,b.w+.72,b.d+.72);
    }
    for(let i=0;i<32;i++) {
      ctx.save();
      ctx.translate(rand()*w,rand()*d);
      ctx.rotate(rand()*.8-.4);
      for(const x of [-.76,.76])for(let k=0;k<6;k++){
        ctx.fillStyle=`rgba(30,27,24,${rand()*.1})`;
        ctx.fillRect(x+k*.038,0,.034,rand()*3+5);
      }
      ctx.restore();
    }
    for(let z=0;z<d;z+=2.4){
      ctx.fillStyle='#fff6d57d';
      ctx.fillRect(w/2-.06,z,.12,1.15);
    }
    for(let z=6;z<d;z+=12){
      for(const x of [2,w-3]){
        ctx.fillStyle='#464848';
        ctx.fillRect(x,z,1.2,.46);
        ctx.fillStyle='#181919';
        for(let i=.04;i<1.2;i+=.08)ctx.fillRect(x+i,z+.05,.044,.36);
      }
    }
  }
  // Bake contact darkness and dirt along the entire playable footprint.
  for(const b of map.blocks){
    for(let i=1;i<15;i++){
      const s=.07*i*i/14;
      ctx.fillStyle='rgba(30,19,13,.062)';
      ctx.fillRect(b.x-b.w/2-s,b.z-b.d/2-s,b.w+2*s,b.d+2*s);
    }
  }
  ctx.translate(exit.x,exit.z);
  ctx.beginPath();
  ctx.arc(0,0,EXIT_RADIUS,0,tau);
  ctx.fillStyle='#12cec541';
  ctx.fill();
  ctx.strokeStyle='#42f3df';
  ctx.lineWidth=.15;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0,0,EXIT_RADIUS-.23,0,tau);
  ctx.lineWidth=.07;
  ctx.setLineDash([.35,.19]);
  ctx.stroke();
  ctx.fillStyle='#eafffa';
  ctx.textAlign='center';
  ctx.font='bold 48px sans-serif';
  ctx.scale(.016,.016);
  ctx.fillText('EXTRACT',0,16);
  ctx.resetTransform();
  ctx.globalCompositeOperation='overlay';
  noise(ctx,17,.18,rand);
  noise(ctx,97,.13,rand);
  noise(ctx,512,.19,rand);
  for(let i=0;i<140000;i++){
    ctx.fillStyle=i%2?'#18120f61':'#fefce644';
    ctx.fillRect(rand()*2048,rand()*2048,rand()*3,rand()*2);
  }
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshLambertMaterial({map:texture(ctx,aniso)}));
  floor.rotation.x=-tau/4;
  floor.position.set(w/2,0,d/2);
  floor.receiveShadow=true;
  scene.add(floor);
}

// Static batches: transform primitives once, with per-vertex tint and metre-based
// UVs. Buildings, fittings and scenery share textures, even across paint colors.
function geometry(scene,rand,aniso) {
  const cube=new THREE.BoxGeometry(), shapes=new Map(), batches=new Map();
  const up=new THREE.Vector3(0,1,0),p=new THREE.Vector3(),color=new THREE.Color();
  const atlas=canvas(2048);
  let signs=0;
  function batch(type){
    if(!batches.has(type))batches.set(type,{xyz:[],uv:[],rgb:[],index:[]});
    return batches.get(type);
  }
  function add(type,shape,tint,x,y,z,w,h,d,rotation,uvScale=[w,h,d]) {
    const {position,normal,uv}=shape.attributes;
    const {xyz,rgb,index,uv:coords}=batch(type);
    const offset=xyz.length/3;
    color.set(tint);
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i);
      const ao=h>=1&&shape===cube?.68+(p.y+.5)*.32:1;
      p.set(p.x*w,p.y*h,p.z*d);
      if(rotation)p.applyQuaternion(rotation);
      xyz.push(x+p.x,y+p.y,z+p.z);
      rgb.push(color.r*ao,color.g*ao,color.b*ao);
      const u=normal.getX(i)?uvScale[2]:uvScale[0];
      const v=normal.getY(i)?uvScale[2]:uvScale[1];
      coords.push(uv.getX(i)*u/3,uv.getY(i)*v/3);
    }
    for(const j of shape.index.array)index.push(j+offset);
  }
  function box(x,y,z,w,h,d,tint,type='stone',q) {
    add(type,cube,tint,x,y,z,w,h,d,q);
  }
  function rod(a,b,r,tint,top=r,n=8,type='stone') {
    const dir=new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const q=new THREE.Quaternion().setFromUnitVectors(up,dir.clone().normalize());
    const key=`${n}/${top/r}`;
    if(!shapes.has(key))shapes.set(key,new THREE.CylinderGeometry(top/r,1,1,n));
    add(type,shapes.get(key),tint,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,dir.length(),r,q);
  }
  function quad(a,b,c,d,tint,type='leaf',uv=[0,0,1,1]){
    const batchData=batch(type);
    const i=batchData.xyz.length/3;
    batchData.xyz.push(...a,...b,...c,...d);
    color.set(tint);
    for(let n=0;n<4;n++)batchData.rgb.push(color.r,color.g,color.b);
    const [u,v,s,t]=uv;
    batchData.uv.push(u,v,s,v,s,t,u,t);
    batchData.index.push(i,i+1,i+2,i,i+2,i+3);
  }
  function sign(points,text,bg,fg){
    const col=signs%4,row=Math.floor(signs++/4);
    const x=col*512,y=row*128;
    atlas.fillStyle=bg;
    atlas.fillRect(x,y,512,128);
    atlas.strokeStyle=atlas.fillStyle=fg;
    atlas.lineWidth=4;
    atlas.strokeRect(x+11,y+11,490,106);
    atlas.font='900 92px sans-serif';
    atlas.textAlign='center';
    atlas.fillText(text,x+256,y+97,457);
    quad(...points,0xffffff,'label',[(x+4)/2048,1-(y+124)/2048,(x+508)/2048,1-(y+4)/2048]);
  }
  function finish(){
    for(const [type,{xyz,rgb,index,uv}] of batches){
      const geo=new THREE.BufferGeometry();
      for(const [name,data,stride] of [['position',xyz,3],['color',rgb,3],['uv',uv,2]])
        geo.setAttribute(name,new THREE.Float32BufferAttribute(data,stride));
      geo.setIndex(index);
      geo.computeVertexNormals();
      const ctx=type==='label'?atlas:canvas(512);
      if(type!=='label'){
        ctx.fillStyle='#fafafa';
        ctx.fillRect(0,0,512,512);
        for(const [n,a] of [[7,.065],[35,.085],[127,.07],[512,.13]])noise(ctx,n,a,rand);
        if(type==='sheet'){
          for(let x=0;x<512;x+=32){
            ctx.fillStyle='#3030335c';
            ctx.fillRect(x,0,10,512);
            ctx.fillStyle='#1614177a';
            ctx.fillRect(x,0,3,512);
            ctx.fillStyle='#ffffffbb';
            ctx.fillRect(x+11,0,3,512);
          }
        }
        for(let i=0;i<1200;i++){
          ctx.fillStyle='#33271912';
          ctx.fillRect(rand()*512,rand()*512,rand()*4,rand()**8*76);
        }
      }
      const options={vertexColors:true,side:THREE.DoubleSide,map:texture(ctx,aniso)};
      const mat=type==='light'?new THREE.MeshBasicMaterial(options):new THREE.MeshLambertMaterial(options);
      const mesh=new THREE.Mesh(geo,mat);
      mesh.receiveShadow=type!=='light';
      mesh.castShadow=type!=='light'&&type!=='label'&&type!=='distant';
      scene.add(mesh);
    }
    cube.dispose();
    for(const shape of shapes.values())shape.dispose();
  }
  return {box,rod,quad,sign,finish,rand};
}

// Local facade space: +u is right when looking at a wall, +v points outwards.
function facades(g,{x,z,w,d},draw){
  for(const [nx,nz] of [[0,1],[1,0],[0,-1],[-1,0]]){
    const length=nx?d:w;
    const point=(u,y,v=0)=>[x+nx*(w/2+v)+nz*u,y,z+nz*(d/2+v)-nx*u];
    const part=(u,y,v,a,b,c,t,type)=>g.box(...point(u,y,v),nx?c:a,b,nx?a:c,t,type);
    function label(u,y,v,width,text,bg='#233c47',fg='#f4edcb'){
      const h=width/8,l=u-width/2,r=u+width/2;
      g.sign([point(l,y-h,v),point(r,y-h,v),point(r,y+h,v),point(l,y+h,v)],text,bg,fg);
    }
    draw(length,part,point,label,nz);
  }
}

function cover(g,b){
  const {x,z,w,d,h,kind}=b;
  if(kind==='crate'){
    for(let y=0;y<h;y+=1.42){
      g.box(x,y+.71,z,w,1.38,d,0x996438);
      facades(g,b,(l,part,p)=>{
        for(let k=-3;k<=3;k++)part(k*.25,y+.71,.008,.24,1.23,.02,g.rand()<.5?0xbe9158:0xcda163);
        for(const k of [-1,1]){
          part(0,y+.71+k*.6,.04,l,.16,.07,0xd2a975);
          part(k*.68,y+.71,.05,.08,1.38,.08,steel);
        }
        g.rod(p(-.55,y+.2,.04),p(.55,y+1.22,.04),.07,0xd2a36c,.07,4);
        part(.32,y+.54,.08,.29,.21,.02,0xf9f0d8);
        for(let k=0;k<5;k++)part(.22+k*.04,y+.54,.095,.023,.075,.015,ink);
      });
    }
  }else{
    g.box(x,h/2,z,w,h,d,0xb2ada1);
    g.box(x,.16,z,w+.18,.32,d+.18,0x797975);
    facades(g,b,(l,part)=>{
      if(l<2)return;
      part(0,h-.22,.012,l,.32,.025,ink);
      for(let k=-l/2+.22;k<l/2;k+=.59)part(k,h-.22,.03,.28,.31,.024,yellow);
    });
  }
}

function freight(g,b){
  const {x,z,w,d,h}=b;
  const tones=[0xa44228,0xb04824,0x275961,0xc6843b,0x345980,0xbab8a6];
  for(let y=0;y<h-.1;y+=2.6){
    const paint=tones[Math.floor(g.rand()*tones.length)];
    g.box(x,y+1.3,z,w,2.57,d,paint,'sheet');
    facades(g,b,(l,part,p,label)=>{
      for(const k of [-1,1]){
        part(0,y+1.3+k*1.2,.01,l,.14,.11,paint);
        part(k*(l/2-.08),y+1.3,.025,.15,2.56,.11,paint);
        for(const j of [-1,1])part(k*(l/2-.08),y+1.3+j*1.18,.09,.09,.105,.015,ink);
      }
      if(l>3){
        label(-l*.16,y+1.52,.075,3.8,g.rand()>.5?'◢  TIDE':'NORD  / /', '#26343b','#f7e2ba');
      }else{
        part(0,y+1.3,.012,.065,2.38,.04,ink);
        for(const u of [-.91,-.28,.28,.91]){
          part(u,y+1.3,.068,.05,2.42,.08,trim);
          for(const k of [.32,1.75,2.25])part(u,y+k,.11,.14,.09,.08,steel);
          part(u+.1,y+.81,.125,.28,.04,.04,trim);
        }
        part(.59,y+1.88,.024,.4,.31,.04,yellow);
        for(let k=0;k<4;k++)part(-.59,y+1.95-k*.12,.027,.42,.056,.04,0xf4efdb);
      }
    });
  }
}

function plant(g,b,port,num){
  const {x,z,w,d,h}=b;
  const accent=port?0x9c3720:0xe47726;
  const paint=g.rand()<.45?0x597679:0x839196;
  g.box(x,h/2,z,w,h,d,paint,'sheet');
  g.box(x,1.05,z,w+.06,2.1,d+.06,0xa09e96);
  g.box(x,h,z,w+.45,.23,d+.45,steel);
  g.box(x,h-.35,z,w+.1,.45,d+.1,accent);
  g.box(x-1,h+.51,z,2.4,1.1,2.5,trim,'sheet');
  for(const k of [-1,1]){
    g.rod([x+1,h,z+k],[x+1,h+2.4,z+k],.36,steel);
    g.rod([x+1,h+2.28,z+k],[x+1,h+2.51,z+k],.47,trim);
  }
  facades(g,b,(l,part,p,label,nz)=>{
    const len=nz?3.5:1.36;
    const center=-l*.18;
    part(center,1.62,.05,len+.25,3.24,.12,ink);
    part(center,1.54,.12,len,3.08,.06,nz?0x616e72:accent);
    if(nz){
      for(let i=1;i<=16;i++)part(center,i*.18,.158,len,.028,.02,steel);
    }else{
      part(center,2.13,.16,.86,.79,.04,ink);
      part(center+.42,1.17,.18,.36,.06,.1,trim);
    }
    part(center,3.45,.21,len+.32,.14,.65,steel);
    part(center,3.33,.18,1.1,.09,.25,0xffedbe,'light');
    label(l*.29,2.63,.08,Math.min(2.6,l*.38),port?'BAY  0'+num:'HYDRO  '+num);
    for(let i=-l/2+.79;i<l/2-.6;i+=1.05){
      part(i,h-1.22,.045,1.06,1.04,.08,ink);
      part(i,h-1.22,.092,.945,.87,.045,g.rand()<.13?0xffd591:0x385362);
      part(i,h-1.11,.127,.96,.048,.045,steel);
    }
    for(const k of [-1,1]){
      const u=k*(l/2-.2);
      g.rod(p(u,0,.085),p(u,h,.085),.092,steel);
      for(let j=0;j<h;j+=1.75)part(u,j,.09,.23,.105,.23,trim);
    }
  });
}

function palm(g,x,y,z,h){
  const cx=x+g.rand()-.5;
  g.rod([x,y,z],[cx,y+h,z],.24,0x805534,.13,9);
  const crown=y+h;
  for(let i=0;i<16;i++){
    const a=i*2.4, dx=Math.cos(a),dz=Math.sin(a);
    const reach=2.1+g.rand()*1.25,rise=i*.16-.85;
    const tint=[0x527b2e,0x62892b,0x425c1d,0x9ea63e][i%4];
    const pt=(t,s=0,drop=0)=>[cx+dx*reach*t-dz*s,crown+rise*t+Math.sin(t*3.5)-drop,z+dz*reach*t+dx*s];
    for(let j=0;j<10;j++){
      const t=j*.1, span=.38*Math.sin(t*3+.22);
      for(const s of [-span,span])g.quad(pt(t),pt(t+.11),pt(t+.21,s,span*.95),pt(t+.13,s,span),tint);
    }
  }
}

function villa(g,b,num){
  const {x,z,w,d,h}=b;
  const shutter=num%2?0x247b83:0x356890;
  g.box(x,h/2,z,w,h,d,[0xfff4d8,0xf4dfbe,0xffce83][num%3]);
  g.box(x,.32,z,w+.085,.64,d+.085,shutter);
  g.box(x,h,z,w+.42,.2,d+.42,0xfff4df);
  const a=x-w/2-.25,c=x+w/2+.25;
  for(const s of [-1,1]){
    const e=z+s*(d/2+.25);
    g.quad([a,h+.15,e],[c,h+.15,e],[c,h+1,z],[a,h+1,z],0xc46938,'leaf',[0,0,w/3,d/6]);
    g.quad([a,h+.1,e],[a,h+.1,z],[a,h+1,z],[a,h+.1,e],0xffecd1);
    g.quad([c,h+.1,e],[c,h+.1,z],[c,h+1,z],[c,h+.1,e],0xffecd1);
    for(let u=a;u<c;u+=.24)g.rod([u,h+.14,e],[u,h+1,z],.074,0xda753f,.074,5);
  }
  g.rod([a,h+1,z],[c,h+1,z],.15,0xba512a);
  facades(g,b,(l,part,p,label,nz)=>{
    part(0,1.47,.045,1.86,2.95,.09,0xfff6db);
    part(0,1.4,.099,1.54,2.8,.04,shutter);
    for(const u of [-.36,.36]){
      part(u,.58,.13,.56,.7,.05,0x175164);
      part(u,1.89,.13,.56,1.36,.05,ink);
      for(const yy of [1.65,2.13])part(u,yy,.165,.59,.042,.04,trim);
    }
    if(nz){
      label(0,3.57,.12,2.35,num%2?'SOL MAR':'CAFÉ','#125060','#ffefcd');
      for(let i=-5;i<=5;i++){
        const tint=i%2?0xf9edd8:shutter;
        g.quad(p(i*.28-.14,3.18),p(i*.28+.14,3.18),p(i*.28+.14,2.88,1),p(i*.28-.14,2.88,1),tint);
        part(i*.28,2.78,1,.28,.21,.04,tint);
      }
    }
    for(const k of [-1,1]){
      const u=k*1.23;
      part(u,2.16,.12,.22,.42,.2,steel);
      part(u,2.16,.19,.18,.31,.13,0xffdb91,'light');
    }
    function windowAt(u,y){
      part(u,y,.04,1.38,1.7,.1,0xfffaeb);
      part(u,y,.11,1.15,1.48,.055,ink);
      part(u,y,.145,.063,1.5,.03,0xf4e8d9);
      part(u,y-.87,.1,1.67,.14,.32,0xf9e6cb);
      for(const k of [-1,1]){
        part(u+k*.9,y,.071,.49,1.55,.12,shutter);
        for(let i=-3;i<=3;i++)part(u+k*.9,y+i*.19,.14,.38,.025,.022,0x183e49);
      }
    }
    if(l>7)for(const k of [-1,1])windowAt(k*l*.32,1.89);
    if(h>6){
      const count=Math.floor(l/2.8);
      for(let j=0;j<count;j++)windowAt(l*((j+.5)/count-.5),5.04);
      if(nz){
        part(0,4.04,.45,l*.7,.18,.98,0xfff5db);
        part(0,4.92,.92,l*.7,.062,.062,ink);
        for(let u=-l*.35;u<=l*.35;u+=.21)part(u,4.5,.92,.032,.83,.032,ink);
      }
    }
  });
}

function garden(g,{x,z,w,d,h}){
  g.box(x,h/2,z,w,h,d,0xf0dbb2);
  g.box(x,h-.17,z,w+.02,.12,d+.02,0x266986);
  g.box(x,h,z,w+.15,.12,d+.15,0xfff7d0);
  g.box(x,h+.07,z,w-.32,.09,d-.32,0x514333);
  if(w>=2&&d>=2)palm(g,x,h,z,4+g.rand()*3);
  for(let i=0;i<w*d*4;i++){
    const u=x+(g.rand()-.5)*(w-.6),v=z+(g.rand()-.5)*(d-.6);
    const height=h+.25+g.rand()*.24;
    g.rod([u,h,v],[u+.2,height,v],.25,i%3?0x55812a:0x83933c,.1,5,'leaf');
    if(i%2)g.box(u+.2,height,v,.18,.12,.17,i%3?0xf5527a:0xb52953);
  }
}

function perimeter(g,{width:w,depth:d,id}){
  const coast=id==='sunfall',pine=id==='blackridge';
  const edge={x:w/2,z:d/2,w,d};
  g.box(w/2,-1,d/2,230,.5,230,pine?0x40553d:0x237995,'distant');
  facades(g,edge,(l,part,p,label,nz)=>{
    const high=pine||nz;
    const h=high?(coast?2.3:2.7):1.05;
    part(0,h/2,.28,l+.55,h,.56,coast?0xffedce:0x8d9292);
    part(0,h,.28,l+.62,.14,.72,coast?0xc36b48:steel);
    for(let u=-l/2;u<l/2;u+=4){
      part(u,h/2,.26,.33,h+.38,.71,coast?0xfff9e5:0x626b70);
      if(coast){
        if(g.rand()>.5)palm(g,...p(u,0,3),6+g.rand()*4);
      }else{
        part(u,h+.5,.32,.09,1,.09,steel);
        if(u%3===0){
          part(u,3.8,.6,.13,7.6,.13,steel);
          part(u,7.6,.05,.11,.15,1.3,steel);
          part(u,7.5,-.4,.84,.19,.54,steel);
          part(u,7.39,-.4,.73,.06,.48,0xfff6c9,'light');
        }
      }
    }
    if(!coast)for(const y of [.54,.95])part(0,h+y,.32,l,.047,.047,steel);
    if(pine){
      for(let j=0;j<54;j++){
        const [x,,z]=p((g.rand()-.5)*(l+30),0,2+g.rand()*19);
        const h=7+g.rand()*12;
        g.rod([x,-1,z],[x,h,z],.26,0x43382d,.06,5,'distant');
        for(let i=0;i<7;i++){
          const y=h*(.17+.115*i);
          const tint=[0x24453e,0x163530,0x315544][j%3];
          g.rod([x,y,z],[x,y+h*.3,z],h*(.18-.016*i),tint,0,7,'distant');
        }
      }
    }else if(nz){
      for(let i=0;i<8;i++){
        const u=i*7-21,h=3+g.rand()*7;
        part(u,h/2,12,7,h,7,coast?0xffdeb0:0x4c636b,'distant');
        part(u,h,12,7.3,.44,7.3,coast?0xbf6240:steel,'distant');
        for(const k of [-2,0,2])part(u+k,h-1.5,8.49,1,1.5,.05,ink,'distant');
      }
    }
  });
  if(pine||coast){
    for(let i=0;i<48;i++){
      const x=w/2+Math.sin(i)*71,z=d/2+Math.cos(i)*71;
      const h=(pine?18:3)+g.rand()*(pine?31:10);
      g.rod([x,-3,z],[x+5,h,z],18,pine?0x506573:0x64807a,1,7,'distant');
    }
  }
}

function hydro(g){
  const pipe=0xcf6227;
  // Riveted plinth, intake drum and two suspended penstocks.
  g.box(24,2.125,28,6,4.25,6,0x809195,'sheet');
  g.rod([24,4,28],[24,8,28],2.78,0xaab5b1,2.78,32);
  for(const y of [4.27,5.9,6.65,7.96])
    g.rod([24,y,28],[24,y+.14,28],2.88,pipe,2.88,32);
  for(let j=0;j<20;j++){
    const x=24+Math.cos(j*tau/20)*2.77,z=28+Math.sin(j*tau/20)*2.77;
    g.rod([x,8,z],[x,9,z],.036,steel);
    g.rod([x,9,z],[24+Math.cos((j+1)*tau/20)*2.77,9,28+Math.sin((j+1)*tau/20)*2.77],.044,yellow);
  }
  g.sign([[21.9,1.77,31.02],[26.1,1.77,31.02],[26.1,2.82,31.02],[21.9,2.82,31.02]],'INTAKE  02','#ed7a27','#151b21');
  for(const z of [28,29.2]){
    g.rod([-1,5,z],[24,5,z],.47,pipe,.47,16);
    for(let x=0;x<22;x+=2.1)g.rod([x,5,z],[x+.12,5,z],.55,steel,.55,16);
  }
  for(const z of [4,35]){
    const x=z===4?31:1;
    for(const k of [-1,1]){
      g.rod([x+k*3,0,z],[x+k*.34,19,z],.135,steel);
      g.rod([x-4,17+k*1.6,z],[x+4,17+k*1.6,z],.14,steel);
      for(let j=0;j<8;j++){
        g.rod([x+k*(3-.3*j),j*2.3,z],[x-k*(2.7-.3*j),j*2.3+2.3,z],.08,steel);
      }
    }
  }
  for(const k of [-3,3]){
    function cable(t){return [31-30*t+k,18.6-2.2*Math.sin(Math.PI*t),4+31*t]}
    for(let i=0;i<16;i++)g.rod(cable(i/16),cable((i+1)/16),.035,ink);
  }
}

function crane(g,x,z,s){
  const red=0xcb4b24;
  const p=(a,y,b=0)=>[x+a*s,y,z+b];
  for(const k of [-1,1]){
    for(const a of [-4,4]){
      g.rod(p(a,0,k*4),p(0,16,k),.52,red,.41,6);
      g.rod(p(a,0,k*4),p(-a,8,k*2.5),.16,red);
    }
    for(const y of [15,17])g.rod(p(-9,y,k),p(27,y,k),.31,red);
    for(let i=-9;i<27;i+=2)g.rod(p(i,16+Math.sin(Math.PI*i/2),k),p(i+2,16-Math.sin(Math.PI*i/2),k),.14,red);
    g.rod(p(-1,15,k),p(-1,24,k),.45,red);
    for(const a of [-9,14,26])g.rod(p(-1,24,k),p(a,17,k),.073,ink);
    g.rod(p(18,15,k),p(18,9,k),.051,ink);
  }
  g.box(...p(18,9),1,.66,3,yellow);
  g.box(...p(-5,17.3),6.5,3.3,4,0xe6d8b4,'sheet');
  g.box(...p(4,14),2,2,2.5,0xffc568);
  g.box(...p(4,14.23),2.1,1,2.6,ink);
}

export function buildWorld(scene,map,renderer){
  let seed=23047;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const t=themes[map.id],aniso=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  lightAndSky(scene,t,rand);
  ground(scene,map,t,rand,aniso);
  const g=geometry(scene,rand,aniso);
  const port=map.id==='port-ember';
  let num=0;
  for(const b of map.blocks){
    switch(b.kind){
      case 'plant':plant(g,b,port,++num);break;
      case 'villa':villa(g,b,++num);break;
      case 'freight':freight(g,b);break;
      case 'garden':garden(g,b);break;
      case 'tank':hydro(g);break;
      default:cover(g,b);
    }
  }
  perimeter(g,map);
  if(port){
    crane(g,53,14,-1);
    crane(g,-6,22,1);
    crane(g,53,49,-1);
  }
  g.finish();
}
