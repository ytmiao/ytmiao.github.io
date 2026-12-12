/**
 * DeviceLabelSystem - 设备上方浮动标签（使用Sprite实现）
 */
(function(){
'use strict';

class DeviceLabelSystem{
  constructor(scene,camera){
    this.scene=scene;
    this.camera=camera;
    this.labels=[];
  }

  addLabel(mesh,icon,name,sceneName){
    // Create canvas for label texture
    const canvas=document.createElement('canvas');
    canvas.width=256;canvas.height=64;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='rgba(0,0,0,.6)';
    ctx.beginPath();
    // Rounded rect
    const rr=(x,y,w,h,r)=>{ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y)};
    rr(10,8,236,48,12);ctx.fill();
    ctx.font='22px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#fff';
    ctx.fillText(`${icon} ${name}`,128,32);

    const tex=new THREE.CanvasTexture(canvas);
    const mat=new THREE.SpriteMaterial({map:tex,transparent:true,opacity:.8,depthTest:false});
    const sprite=new THREE.Sprite(mat);
    sprite.scale.set(1.2,.3,1);

    // Position above the mesh
    const wp=new THREE.Vector3();
    mesh.getWorldPosition(wp);
    sprite.position.set(wp.x,wp.y+2,wp.z);
    this.scene.add(sprite);

    this.labels.push({sprite,mesh,scene:sceneName,highlighted:false,baseOpacity:.8});
  }

  update(player,currentScene){
    const playerPos=new THREE.Vector3(player.x,0,player.z);
    this.labels.forEach(l=>{
      // Only show in current scene
      if(l.scene!==currentScene){l.sprite.visible=false;return}
      l.sprite.visible=true;

      // Update position to follow mesh
      const wp=new THREE.Vector3();
      l.mesh.getWorldPosition(wp);
      l.sprite.position.set(wp.x,wp.y+1.8,wp.z);

      // Distance-based scale and opacity
      const dist=playerPos.distanceTo(new THREE.Vector3(wp.x,0,wp.z));
      if(dist>15){
        l.sprite.material.opacity=0;
      }else if(dist<5){
        l.sprite.material.opacity=l.highlighted?1:.9;
        l.sprite.scale.set(1.5,.38,1);
      }else{
        const t=(dist-5)/10;
        l.sprite.material.opacity=(1-t)*(l.highlighted?1:.7);
        l.sprite.scale.set(1.2,.3,1);
      }
    });
  }

  setHighlight(mesh,highlighted){
    const l=this.labels.find(lb=>lb.mesh===mesh);
    if(l)l.highlighted=highlighted;
  }
}

window.NarrativeDemo=window.NarrativeDemo||{};
window.NarrativeDemo.DeviceLabelSystem=DeviceLabelSystem;

})();
