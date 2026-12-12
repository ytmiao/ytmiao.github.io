/**
 * FlowParticleSystem - 流光粒子、NFC波纹、语音波形、声波扩散等视觉效果
 * 从 game.js 提取并增强
 */
(function(){
'use strict';

const MAX_ACTIVE=10;
const ORANGE=0xff6900;

class FlowParticleSystem{
  constructor(scene,clock){
    this.scene=scene;
    this.clock=clock;
    this.flows=[];
    this.ripples=[];
    this.waves=[];
  }

  /** 流光粒子（设备间数据传输） */
  createFlow(from,to,options){
    const opts=Object.assign({duration:1.5,loop:false,color:ORANGE,onComplete:null},options);
    if(this.flows.length>=MAX_ACTIVE)this._removeOldest();
    const fl={from:from.clone(),to:to.clone(),dur:opts.duration,loop:opts.loop,
      start:this.clock.elapsedTime,particles:[],stopped:false,onComplete:opts.onComplete};
    // Core particles (tiny, bright)
    for(let i=0;i<24;i++){
      const size=.004+Math.random()*.006;
      const p=new THREE.Mesh(
        new THREE.SphereGeometry(size,4,4),
        new THREE.MeshBasicMaterial({color:opts.color,transparent:true,opacity:0})
      );
      p.position.copy(from);this.scene.add(p);
      fl.particles.push({mesh:p,delay:i*.035,offset:(Math.random()-.5)*.04,type:'core'});
    }
    // Halo particles (larger, soft glow)
    for(let i=0;i<10;i++){
      const p=new THREE.Mesh(
        new THREE.SphereGeometry(.02+Math.random()*.015,6,6),
        new THREE.MeshBasicMaterial({color:0xffaa44,transparent:true,opacity:0,depthWrite:false})
      );
      p.position.copy(from);this.scene.add(p);
      fl.particles.push({mesh:p,delay:i*.08,offset:(Math.random()-.5)*.06,type:'halo'});
    }
    this.flows.push(fl);
    return fl;
  }

  stopFlow(fl){if(fl)fl.stopped=true}

  /** NFC波纹 */
  createNFCRipple(position,options){
    const opts=Object.assign({count:3,color:ORANGE},options);
    for(let i=0;i<opts.count;i++){
      setTimeout(()=>{
        const ring=new THREE.Mesh(
          new THREE.RingGeometry(.1,.15,24),
          new THREE.MeshBasicMaterial({color:opts.color,transparent:true,opacity:.6,side:THREE.DoubleSide})
        );
        ring.position.copy(position);ring.rotation.x=-Math.PI/2;
        this.scene.add(ring);
        this.ripples.push({ring,start:this.clock.elapsedTime,dur:1.2});
      },i*300);
    }
  }

  /** 语音波形 */
  createVoiceWave(position,options){
    const opts=Object.assign({duration:1.5,color:ORANGE},options);
    const bars=[];
    for(let i=0;i<12;i++){
      const bar=new THREE.Mesh(
        new THREE.BoxGeometry(.015,.05,.015),
        new THREE.MeshBasicMaterial({color:opts.color,transparent:true,opacity:.7})
      );
      bar.position.set(position.x+(i-6)*.04,position.y,position.z);
      this.scene.add(bar);
      bars.push(bar);
    }
    this.waves.push({bars,start:this.clock.elapsedTime,dur:opts.duration,pos:position});
  }

  /** 声波扩散环 */
  createSoundWave(position,options){
    const opts=Object.assign({count:3,radius:1.5,color:ORANGE},options);
    for(let i=0;i<opts.count;i++){
      setTimeout(()=>{
        const ring=new THREE.Mesh(
          new THREE.RingGeometry(.05,.08,24),
          new THREE.MeshBasicMaterial({color:opts.color,transparent:true,opacity:.5,side:THREE.DoubleSide})
        );
        ring.position.copy(position);
        this.scene.add(ring);
        this.ripples.push({ring,start:this.clock.elapsedTime,dur:1.5,maxScale:opts.radius*3});
      },i*400);
    }
  }

  /** 每帧更新 */
  update(dt){
    const t=this.clock.elapsedTime;
    this._updateFlows(t);
    this._updateRipples(t);
    this._updateWaves(t);
  }

  _updateFlows(t){
    for(let i=this.flows.length-1;i>=0;i--){
      const fl=this.flows[i];
      const elapsed=t-fl.start;
      let allDone=true;
      fl.particles.forEach(p=>{
        let localT=(elapsed-p.delay)/fl.dur;
        if(fl.loop&&!fl.stopped){localT=((localT%1)+1)%1;allDone=false}
        if(localT<0){p.mesh.material.opacity=0;allDone=false;return}
        if(localT>=1&&!fl.loop){
          p.mesh.material.opacity*=.85;
          if(p.mesh.material.opacity<.005)p.mesh.material.opacity=0;
          return;
        }
        allDone=false;
        p.mesh.position.lerpVectors(fl.from,fl.to,localT);
        p.mesh.position.y+=Math.sin(localT*Math.PI)*.06+p.offset*.5;
        p.mesh.position.x+=Math.sin(localT*Math.PI*2.5)*p.offset;
        const fadeIn=Math.min(localT/.1,1);
        const fadeOut=Math.min((1-localT)/.15,1);
        const envelope=fadeIn*fadeOut;
        if(p.type==='core'){
          const twinkle=.7+Math.sin(localT*Math.PI*8+p.delay*20)*.3;
          p.mesh.material.opacity=envelope*.9*twinkle;
          if(localT<.3)p.mesh.material.color.setHex(ORANGE);
          else if(localT<.6)p.mesh.material.color.setHex(0xffbb44);
          else p.mesh.material.color.setHex(0xffdd88);
          const s=.6+Math.sin(localT*Math.PI*6)*.4;
          p.mesh.scale.setScalar(s);
        }else{
          p.mesh.material.opacity=envelope*.18;
          p.mesh.material.color.setHex(0xffaa33);
          const s=1.2+Math.sin(localT*Math.PI*3)*.5;
          p.mesh.scale.setScalar(s);
        }
      });
      if(allDone||(fl.stopped&&elapsed>fl.dur+.5)){
        fl.particles.forEach(p=>this.scene.remove(p.mesh));
        if(fl.onComplete)fl.onComplete();
        this.flows.splice(i,1);
      }
      if(fl.loop&&!fl.stopped&&elapsed>fl.dur*.9){fl.start=t}
    }
  }

  _updateRipples(t){
    for(let i=this.ripples.length-1;i>=0;i--){
      const r=this.ripples[i];
      const p=(t-r.start)/r.dur;
      if(p>=1){this.scene.remove(r.ring);this.ripples.splice(i,1)}
      else{
        const s=1+p*(r.maxScale||3);
        r.ring.scale.set(s,s,s);
        r.ring.material.opacity=.6*(1-p);
      }
    }
  }

  _updateWaves(t){
    for(let i=this.waves.length-1;i>=0;i--){
      const w=this.waves[i];
      const p=(t-w.start)/w.dur;
      if(p>=1){
        w.bars.forEach(b=>this.scene.remove(b));
        this.waves.splice(i,1);
      }else{
        w.bars.forEach((b,j)=>{
          const h=.02+Math.abs(Math.sin(t*8+j*.5))*.08;
          b.scale.y=h/.05;
          b.material.opacity=.7*(1-p*.5);
        });
      }
    }
  }

  _removeOldest(){
    if(this.flows.length>0){
      const oldest=this.flows.shift();
      oldest.particles.forEach(p=>this.scene.remove(p.mesh));
    }
  }

  getActiveCount(){return this.flows.length+this.ripples.length+this.waves.length}

  cleanup(){
    this.flows.forEach(fl=>fl.particles.forEach(p=>this.scene.remove(p.mesh)));
    this.ripples.forEach(r=>this.scene.remove(r.ring));
    this.waves.forEach(w=>w.bars.forEach(b=>this.scene.remove(b)));
    this.flows=[];this.ripples=[];this.waves=[];
  }
}

window.NarrativeDemo=window.NarrativeDemo||{};
window.NarrativeDemo.FlowParticleSystem=FlowParticleSystem;

})();
