/**
 * GuideIndicator - 引导指示器（脉冲发光环+方向箭头）
 */
(function(){
'use strict';

class GuideIndicator{
  constructor(scene){
    this.scene=scene;
    this.target=null;
    this.visible=false;

    // Pulsing glow ring
    this.ring=new THREE.Mesh(
      new THREE.RingGeometry(.5,.65,32),
      new THREE.MeshBasicMaterial({color:0xff6900,transparent:true,opacity:0,side:THREE.DoubleSide})
    );
    this.ring.rotation.x=-Math.PI/2;
    this.ring.visible=false;
    this.scene.add(this.ring);

    // Second ring (outer pulse)
    this.ring2=new THREE.Mesh(
      new THREE.RingGeometry(.7,.8,32),
      new THREE.MeshBasicMaterial({color:0xff6900,transparent:true,opacity:0,side:THREE.DoubleSide})
    );
    this.ring2.rotation.x=-Math.PI/2;
    this.ring2.visible=false;
    this.scene.add(this.ring2);

    // Arrow (cone pointing down)
    this.arrow=new THREE.Mesh(
      new THREE.ConeGeometry(.12,.3,8),
      new THREE.MeshBasicMaterial({color:0xff6900,transparent:true,opacity:0})
    );
    this.arrow.visible=false;
    this.scene.add(this.arrow);
  }

  setTarget(position,options){
    const opts=Object.assign({showArrow:true,pulseColor:0xff6900},options);
    this.target=position.clone();
    this.visible=true;
    this.showArrow=opts.showArrow;
    this.ring.material.color.setHex(opts.pulseColor);
    this.ring2.material.color.setHex(opts.pulseColor);
    this.arrow.material.color.setHex(opts.pulseColor);
    this.ring.position.set(position.x,.05,position.z);
    this.ring2.position.set(position.x,.04,position.z);
    this.arrow.position.set(position.x,2.5,position.z);
    this.ring.visible=true;
    this.ring2.visible=true;
    this.arrow.visible=opts.showArrow;
  }

  clearTarget(){
    this.target=null;
    this.visible=false;
    this.ring.visible=false;
    this.ring2.visible=false;
    this.arrow.visible=false;
  }

  setVisible(v){
    this.visible=v;
    if(!v){
      this.ring.visible=false;
      this.ring2.visible=false;
      this.arrow.visible=false;
    }
  }

  update(t,playerPosition){
    if(!this.visible||!this.target)return;

    // Pulse animation
    const pulse=Math.sin(t*3)*.5+.5;
    this.ring.material.opacity=.3+pulse*.3;
    this.ring.scale.setScalar(1+pulse*.15);
    this.ring.rotation.z=t*.3;

    const pulse2=Math.sin(t*3+1)*.5+.5;
    this.ring2.material.opacity=.1+pulse2*.15;
    this.ring2.scale.setScalar(1+pulse2*.2);

    // Arrow bob
    if(this.arrow.visible){
      this.arrow.position.y=2.2+Math.sin(t*2)*.15;
      this.arrow.material.opacity=.5+pulse*.3;
      this.arrow.rotation.y=t;
    }
  }
}

window.NarrativeDemo=window.NarrativeDemo||{};
window.NarrativeDemo.GuideIndicator=GuideIndicator;

})();
