(function(){
'use strict';

// === COLORS (LEGO vibrant palette) ===
const C={
  orange:0xff6900,warm:0xffd89b,cool:0x88ccff,
  sky:0x8ad4f8,road:0x9a9898,sidewalk:0xd8d0c8,grass:0x6ab848,
  wall:0x8a8a90,wood:0xc8a468,woodDk:0x9a7040,
  white:0xf5f0ea,skin:0xf5d0a8,skinF:0xf5c8a0,skinOld:0xe8c8a8,skinKid:0xf5d0b0,
  hair:0x5a3828,hairF:0x4a2818,hairOld:0xc0b8a8,hairKid:0x5a4030,
  shirtM:0x6aaa88,shirtF:0x6aaa88,shirtOld:0x6a9a5a,shirtKid:0xf0c020,
  pantsM:0x4a6a5a,pantsF:0xc8a090,pantsKid:0x5a7a6a,
  carBody:0x3888d8,glass:0x88bbdd,
  sofa:0x6aaa6a,sofaCushion:0x78b878,carpet:0xc8a078,
  desk:0xc8a468,chair:0x8a8a90,screen:0x141c28,glow:0x44aaee,
  offFloor:0xc8b898,offWall:0xe8e0d0,
  homeFloor:0xc8a468,homeWall:0xf0e8d8,
  bldgWall:0xe0d8c8,roofRed:0xcc6050,roofBlue:0x5080a0,
  appliance:0xe8e0d8,appDark:0x706860,washer:0xe0d8d0,
  bathFloor:0xd0d8e0,bathWall:0xc8d8e8,bathTile:0xa8c8e0,
};

const SPEED=0.12, INTERACT_DIST=3.5;
let scene,camera,renderer,clock;
let player={x:0,y:0,z:8,angle:0};
let playerMesh,phoneMesh;
let keys={},mouseDown=false,mx=0,my=0;
let camH=Math.PI*.25,camV=0.5,camDist=12;
let currentScene='street';
let interactables=[];
let nearestItem=null;
let phoneOpen=false;
let transitioning=false;
let glowRings=[];
let streetGroup,homeGroup,carInsideGroup,officeGroup,deskInsideGroup;
let carMesh,homeLights=[],carScreenMesh;
let autoEvents={enteredHome:false,enteredCar:false,enteredOffice:false};
let playerInBed=true; // Player starts in bed, set false after first WASD press in home

// === HELPERS ===
// Lego plastic material (smooth, slightly shiny)
function lmt(c,o={}){const {r,m,e,ei,...rest}=o;return new THREE.MeshStandardMaterial({color:c,roughness:r||.45,metalness:m||.02,emissive:e||0,emissiveIntensity:ei||0,...rest})}
function mt(c,o={}){return lmt(c,o)} // alias
function bx(w,h,d,c,o){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),lmt(c,o));m.castShadow=true;m.receiveShadow=true;return m}
function cy(rt,rb,h,s,c,o){const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,s),lmt(c,o));m.castShadow=true;m.receiveShadow=true;return m}

// Lego stud (the round bump on top of bricks)
function legoStud(c){
  const g=new THREE.Group();
  const stud=new THREE.Mesh(new THREE.CylinderGeometry(.08,.08,.06,12),lmt(c||0xdddddd));
  stud.position.y=.03;stud.castShadow=true;
  g.add(stud);
  return g;
}

// Lego brick with studs on top
function legoBrick(w,h,d,c,studsX,studsZ){
  const g=new THREE.Group();
  const brick=bx(w,h,d,c);
  brick.position.y=h/2;g.add(brick);
  // Add studs
  const sx=studsX||Math.max(1,Math.round(w/.25));
  const sz=studsZ||Math.max(1,Math.round(d/.25));
  for(let ix=0;ix<sx;ix++){
    for(let iz=0;iz<sz;iz++){
      const stud=legoStud(c);
      stud.position.set(
        -w/2+.125+ix*(w/sx),
        h,
        -d/2+.125+iz*(d/sz)
      );
      g.add(stud);
    }
  }
  g.castShadow=true;
  return g;
}

// Flat plate (no studs)
function legoPlate(w,d,c,studSpacing){
  const plate=bx(w,.08,d,c);
  plate.position.y=.04;plate.receiveShadow=true;
  return plate;
}

// Lego minifigure (classic lego person)
function legoMinifig(bodyColor,legColor,headColor,hairColor,hairStyle){
  const g=new THREE.Group();
  const skinC=headColor||0xf5c6a0;
  const bodyC=bodyColor||0x3080d0;
  const legC=legColor||0x2050a0;
  const hairC=hairColor||0x4a3020;

  // Legs (two separate blocks with knee detail)
  for(let x of[-.08,.08]){
    const leg=bx(.14,.4,.16,legC);leg.position.set(x,.2,0);g.add(leg);
    // Knee line
    const knee=bx(.12,.01,.14,legC===0x2050a0?0x1a4088:0x000000);knee.material.opacity=.15;knee.material.transparent=true;
    knee.position.set(x,.22,.01);g.add(knee);
    // Foot (with sole)
    const foot=bx(.14,.06,.2,legC);foot.position.set(x,.03,.02);g.add(foot);
    const sole=bx(.13,.015,.19,0x333333);sole.position.set(x,.008,.02);g.add(sole);
  }
  // Hips connector + belt
  const hips=bx(.3,.06,.16,legC);hips.position.set(0,.42,0);g.add(hips);
  const belt=bx(.32,.03,.18,0x444444);belt.position.set(0,.44,0);g.add(belt);
  const buckle=bx(.04,.025,.02,0xccaa44);buckle.position.set(0,.44,.09);g.add(buckle);

  // Torso (rectangular block with collar)
  const torso=bx(.35,.4,.2,bodyC);torso.position.set(0,.65,0);g.add(torso);
  // Collar / neckline
  const collar=bx(.2,.04,.04,skinC);collar.position.set(0,.84,.08);g.add(collar);
  // Shirt detail line
  const shirtLine=bx(.01,.25,.01,0x000000);shirtLine.material.opacity=.08;shirtLine.material.transparent=true;
  shirtLine.position.set(0,.65,.11);g.add(shirtLine);

  // Arms (upper + lower with elbow)
  for(let side of[-1,1]){
    // Shoulder joint
    const shoulder=new THREE.Mesh(new THREE.SphereGeometry(.055,8,6),lmt(bodyC));
    shoulder.position.set(side*.22,.78,0);g.add(shoulder);
    // Upper arm
    const upperArm=new THREE.Mesh(new THREE.CylinderGeometry(.05,.045,.2,8),lmt(bodyC));
    upperArm.position.set(side*.24,.65,0);upperArm.rotation.z=side*.12;g.add(upperArm);
    // Lower arm (skin color)
    const lowerArm=new THREE.Mesh(new THREE.CylinderGeometry(.045,.04,.18,8),lmt(skinC));
    lowerArm.position.set(side*.26,.5,0);lowerArm.rotation.z=side*.1;g.add(lowerArm);
    // Hand (C-shape)
    const hand=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.05,8),lmt(skinC));
    hand.position.set(side*.27,.38,0);g.add(hand);
  }

  // Neck stud
  const neck=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,.06,8),lmt(skinC));
  neck.position.set(0,.88,0);g.add(neck);

  // Head (cylinder, classic lego head)
  const head=new THREE.Mesh(new THREE.CylinderGeometry(.14,.14,.22,12),lmt(skinC));
  head.position.set(0,1.02,0);head.castShadow=true;g.add(head);
  // Head stud on top
  const headStud=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,.04,8),lmt(skinC));
  headStud.position.set(0,1.15,0);g.add(headStud);

  // Face: eyes with pupils, eyebrows, smile
  const eyeWhiteGeo=new THREE.SphereGeometry(.025,6,6);
  const eyeWhiteMat=lmt(0xffffff);
  for(let ex of[-.05,.05]){
    const ew=new THREE.Mesh(eyeWhiteGeo,eyeWhiteMat);ew.position.set(ex,1.04,.13);g.add(ew);
    const pupil=new THREE.Mesh(new THREE.SphereGeometry(.015,6,6),lmt(0x222222));
    pupil.position.set(ex,1.04,.14);g.add(pupil);
    // Eyebrow
    const brow=bx(.04,.008,.01,0x333333);brow.position.set(ex,1.08,.14);g.add(brow);
  }
  // Smile (curved)
  const smile=bx(.07,.012,.01,0xcc4444);smile.position.set(0,.96,.14);g.add(smile);
  // Nose (tiny bump)
  const nose=new THREE.Mesh(new THREE.SphereGeometry(.012,4,4),lmt(skinC));
  nose.position.set(0,1.0,.15);g.add(nose);

  // Hair
  if(hairStyle==='short'||!hairStyle){
    const hair=bx(.3,.1,.22,hairC);hair.position.set(0,1.16,-.01);g.add(hair);
    // Side burns
    const sideL=bx(.04,.08,.04,hairC);sideL.position.set(-.15,1.06,-.08);g.add(sideL);
    const sideR=bx(.04,.08,.04,hairC);sideR.position.set(.15,1.06,-.08);g.add(sideR);
  }else if(hairStyle==='long'){
    const hair=bx(.3,.1,.22,hairC);hair.position.set(0,1.16,-.01);g.add(hair);
    const back=bx(.28,.22,.06,hairC);back.position.set(0,.98,-.12);g.add(back);
    // Side strands
    for(let sx of[-.14,.14]){
      const strand=bx(.04,.15,.04,hairC);strand.position.set(sx,1.0,.1);g.add(strand);
    }
  }else if(hairStyle==='bald'){
    // no hair
  }

  return g;
}

// Seated lego minifig
function legoMinifigSeated(bodyColor,legColor,headColor,hairColor,hairStyle){
  const g=legoMinifig(bodyColor,legColor,headColor,hairColor,hairStyle);
  // Bend legs forward (rotate leg meshes)
  g.children.forEach(c=>{
    if(c.position.y<.45&&c.position.y>.1&&Math.abs(c.position.x)<.15){
      c.rotation.x=Math.PI*.4;c.position.z+=.1;c.position.y-=.05;
    }
  });
  return g;
}

// Lego child (smaller minifig, no leg articulation)
function legoChild(bodyColor,legColor,headColor,hairColor){
  const g=new THREE.Group();
  const skinC=headColor||0xf5d0b0;
  // Short legs (single block)
  const legs=bx(.2,.2,.14,legColor||0x5577aa);legs.position.set(0,.1,0);g.add(legs);
  // Torso
  const torso=bx(.25,.25,.14,bodyColor||0xe8c840);torso.position.set(0,.35,0);g.add(torso);
  // Arms
  for(let s of[-1,1]){
    const arm=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.2,6),lmt(bodyColor||0xe8c840));
    arm.position.set(s*.16,.32,0);arm.castShadow=true;g.add(arm);
  }
  // Head
  const head=new THREE.Mesh(new THREE.CylinderGeometry(.1,.1,.16,10),lmt(skinC));
  head.position.set(0,.58,0);head.castShadow=true;g.add(head);
  const headStud=new THREE.Mesh(new THREE.CylinderGeometry(.04,.04,.03,8),lmt(skinC));
  headStud.position.set(0,.68,0);g.add(headStud);
  // Hair
  const hair=bx(.22,.08,.16,hairColor||0x4a3020);hair.position.set(0,.7,0);g.add(hair);
  // Eyes
  for(let x of[-.035,.035]){
    const eye=new THREE.Mesh(new THREE.SphereGeometry(.015,6,6),lmt(0x111111));
    eye.position.set(x,.6,.09);g.add(eye);
  }
  return g;
}
function pl(parent,c,i,dist,x,y,z){const l=new THREE.PointLight(c,i,dist);l.position.set(x,y,z);parent.add(l);return l}

function addI(group,mesh,name,icon,desc,scn,action,opts){
  mesh.userData.hcDevice=name;
  const obj={mesh,name,icon,desc,scene:scn,action};
  interactables.push(obj);
  if(opts&&opts.noGlow)return obj;
  const wp=new THREE.Vector3();mesh.getWorldPosition(wp);

  // Ground glow ring
  const rg=new THREE.Mesh(new THREE.RingGeometry(.35,.45,24),new THREE.MeshBasicMaterial({color:C.orange,transparent:true,opacity:.4,side:THREE.DoubleSide}));
  rg.rotation.x=-Math.PI/2;
  rg.position.set(wp.x,0.05,wp.z);
  group.add(rg);

  // Upward light beam (centered on device)
  const beamGeo=new THREE.CylinderGeometry(.06,.22,2.5,8,1,true);
  const beamMat=new THREE.MeshBasicMaterial({color:C.orange,transparent:true,opacity:.1,side:THREE.DoubleSide,depthWrite:false});
  const beam=new THREE.Mesh(beamGeo,beamMat);
  beam.position.set(wp.x,1.25,wp.z);
  group.add(beam);

  const coreGeo=new THREE.CylinderGeometry(.02,.06,2.5,6,1,true);
  const coreMat=new THREE.MeshBasicMaterial({color:0xffaa44,transparent:true,opacity:.18,side:THREE.DoubleSide,depthWrite:false});
  const core=new THREE.Mesh(coreGeo,coreMat);
  core.position.set(wp.x,1.25,wp.z);
  group.add(core);

  glowRings.push({ring:rg,beam,core,t:Math.random()*6,name,particles:[]});

  // Add floating particles around the glow
  const particleGroup=new THREE.Group();
  for(let i=0;i<8;i++){
    const pGeo=new THREE.SphereGeometry(.025,4,4);
    const pMat=new THREE.MeshBasicMaterial({color:0xffaa44,transparent:true,opacity:.5,depthWrite:false});
    const p=new THREE.Mesh(pGeo,pMat);
    p.userData={angle:i*Math.PI*.25,speed:.8+Math.random()*.6,radius:.3+Math.random()*.25,yOff:Math.random()*1.5};
    particleGroup.add(p);
  }
  particleGroup.position.set(wp.x,0,wp.z);
  group.add(particleGroup);
  glowRings[glowRings.length-1].particleGroup=particleGroup;

  return obj;
}


// === INIT ===
function init(){
  clock=new THREE.Clock();
  scene=new THREE.Scene();
  scene.background=new THREE.Color(C.sky);
  scene.fog=new THREE.FogExp2(C.sky,.006);

  camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,.1,300);
  renderer=new THREE.WebGLRenderer({canvas:document.getElementById('game-canvas'),antialias:true});
  renderer.setSize(innerWidth,innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.2;

  // Lights (LEGO style)
  const ambLight=new THREE.AmbientLight(0xffffff,.35);scene.add(ambLight);
  const hemiLight=new THREE.HemisphereLight(0x88ccff,0x88aa66,.3);scene.add(hemiLight);
  const sun=new THREE.DirectionalLight(0xffffff,.9);
  window._sceneLights={ambLight,hemiLight,sun};
  sun.position.set(25,35,20);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  const sc=sun.shadow.camera;sc.near=1;sc.far=100;sc.left=-40;sc.right=40;sc.top=40;sc.bottom=-40;
  scene.add(sun);

  initCanvasTextures();
  createPlayer();
  buildStreet();
  buildHome();
  buildCarInside();
  buildOffice();
  buildDeskInside();
  switchScene('street');
  window._gameInteractables=interactables; // expose for ProgressTracker
  setupInput();
  setupPhone();
  setupCarActions();
  setupDeskActions();
  setupTutorial();
  setupTaskTracker();
  animate();
  finishLoading();
}

// === CANVAS TEXTURES (dynamic screen content) ===
let tvCanvasTex,tvCtx,tvCanvas;
let carNavCanvasTex,carNavCtx,carNavCanvas;
let carMirrorCanvasTex,carMirrorCtx,carMirrorCanvas;
let tvAnimating=false, carNavAnimating=false;
let tvCasting=false;

function initCanvasTextures(){
  // TV screen canvas
  tvCanvas=document.createElement('canvas');tvCanvas.width=1024;tvCanvas.height=576;
  tvCanvas._lw=512;tvCanvas._lh=288; // logical size for drawing
  tvCtx=tvCanvas.getContext('2d');tvCtx.scale(2,2);
  tvCanvasTex=new THREE.CanvasTexture(tvCanvas);
  tvCanvasTex.minFilter=THREE.LinearFilter;tvCanvasTex.magFilter=THREE.LinearFilter;

  // Car nav canvas
  carNavCanvas=document.createElement('canvas');carNavCanvas.width=800;carNavCanvas.height=480;
  carNavCanvas._lw=400;carNavCanvas._lh=240;
  carNavCtx=carNavCanvas.getContext('2d');carNavCtx.scale(2,2);
  carNavCanvasTex=new THREE.CanvasTexture(carNavCanvas);
  carNavCanvasTex.minFilter=THREE.LinearFilter;carNavCanvasTex.magFilter=THREE.LinearFilter;

  // Car mirror/call canvas
  carMirrorCanvas=document.createElement('canvas');carMirrorCanvas.width=300;carMirrorCanvas.height=180;
  carMirrorCtx=carMirrorCanvas.getContext('2d');
  carMirrorCanvasTex=new THREE.CanvasTexture(carMirrorCanvas);

  // Initialize ScreenContentAnimator
  if(window.NarrativeDemo&&window.NarrativeDemo.ScreenContentAnimator){
    const SCA=window.NarrativeDemo.ScreenContentAnimator;
    const screenAnimator=new SCA();
    screenAnimator.register('tv',tvCanvas,tvCtx,tvCanvasTex);
    screenAnimator.register('carNav',carNavCanvas,carNavCtx,carNavCanvasTex);
    window.NarrativeDemo.screenAnimator=screenAnimator;
    window.NarrativeDemo.CONTENT=window.NarrativeDemo.CONTENT;
  }

  // Initialize FlowParticleSystem
  if(window.NarrativeDemo&&window.NarrativeDemo.FlowParticleSystem){
    window.NarrativeDemo.flowSystem=new window.NarrativeDemo.FlowParticleSystem(scene,clock);
  }

  // Initialize NotificationQueue
  if(window.NarrativeDemo&&window.NarrativeDemo.NotificationQueue){
    window.NarrativeDemo.notifQueue=new window.NarrativeDemo.NotificationQueue();
  }

  // Initialize ProgressTracker
  if(window.NarrativeDemo&&window.NarrativeDemo.ProgressTracker){
    window.NarrativeDemo.progressTracker=new window.NarrativeDemo.ProgressTracker();
  }

  // Initialize StoryUI
  if(window.NarrativeDemo&&window.NarrativeDemo.StoryUI){
    window.NarrativeDemo.storyUI=new window.NarrativeDemo.StoryUI();
  }

  // Initialize GuideIndicator
  if(window.NarrativeDemo&&window.NarrativeDemo.GuideIndicator){
    window.NarrativeDemo.guideIndicator=new window.NarrativeDemo.GuideIndicator(scene);
  }

  // Initialize DeviceLabelSystem
  if(window.NarrativeDemo&&window.NarrativeDemo.DeviceLabelSystem){
    window.NarrativeDemo.labelSystem=new window.NarrativeDemo.DeviceLabelSystem(scene,camera);
  }

  // Initialize NarrativeEngine (after all subsystems)
  if(window.NarrativeDemo&&window.NarrativeDemo.NarrativeEngine){
    const ND=window.NarrativeDemo;
    ND.engine=new ND.NarrativeEngine({
      storyUI:ND.storyUI,progressTracker:ND.progressTracker,
      notifQueue:ND.notifQueue,guideIndicator:ND.guideIndicator,
      flowSystem:ND.flowSystem,screenAnimator:ND.screenAnimator
    });
    // Scene request callback
    ND.engine.onSceneRequest(function(sceneName){
      if(sceneName&&sceneName!==currentScene)doTransition(sceneName);
    });
    // Device position finder
    ND.engine.setDevicePositionFinder(function(deviceName,sceneName){
      const item=interactables.find(i=>i.name===deviceName&&i.scene===sceneName);
      if(item&&item.mesh){
        const wp=new THREE.Vector3();item.mesh.getWorldPosition(wp);return wp;
      }
      return null;
    });
    // Car screen content callback
    ND.engine.onCarScreen(function(content){
      if(content==='nav'){carNavAnimating=true;carScreenMode=2}
      else if(content==='music'){musicAnimating=true;carScreenMode=3}
      else if(content==='desktop'){carNavAnimating=false;drawCarDesktop(0);carScreenMode=1}
      else{carNavAnimating=false;musicAnimating=false;drawCarScreenOff();carScreenMode=0}
    });
    // Car music playback callback
    ND.engine.onCarMusic(function(play){
      if(play){
        musicAnimating=true;carScreenMode=3;
        _playDemoMusic();_spawnMusicNotes();
      }else{
        musicAnimating=false;_stopDemoMusic();
      }
    });
    // Desk effect callback
    ND.engine.onDeskEffect(function(effect){
      if(window._deskEffects&&window._deskEffects[effect]){
        window._deskEffects[effect]();
      }
    });
    // Restart: reset all game state
    ND.engine.onRestart(function(){
      // Reset player to bed
      playerInBed=true;
      autoEvents={enteredHome:false,enteredCar:false,enteredOffice:false};
      // Reset home lights to dark
      if(homeGroup){
        homeGroup.traverse(ch=>{if(ch.isPointLight)ch.intensity*=.02});
        // Reset curtains to closed
        if(homeGroup.userData&&homeGroup.userData.curtainL){
          const wX=homeGroup.userData.winX||-7;
          homeGroup.userData.curtainL.position.x=wX-.78;
          homeGroup.userData.curtainR.position.x=wX+.78;
          homeGroup.userData.curtainL.scale.x=1;
          homeGroup.userData.curtainR.scale.x=1;
          if(homeGroup.userData.tieL)homeGroup.userData.tieL.visible=false;
          if(homeGroup.userData.tieR)homeGroup.userData.tieR.visible=false;
        }
        // Reset window sky to daytime
        if(homeGroup.userData&&homeGroup.userData.skyCtx){
          const c=homeGroup.userData.skyCtx,cv=homeGroup.userData.skyCanvas;
          const w=cv.width,h=cv.height;
          const g=c.createLinearGradient(0,0,0,h);
          g.addColorStop(0,'#4a9ae0');g.addColorStop(.3,'#6ab8f0');g.addColorStop(.55,'#88d4ff');g.addColorStop(.7,'#b0e8ff');g.addColorStop(1,'#d0f0ff');
          c.fillStyle=g;c.fillRect(0,0,w,h);
          c.fillStyle='rgba(255,255,255,.7)';
          [[w*.15,h*.15,w*.1,h*.07],[w*.4,h*.23,w*.09,h*.06],[w*.66,h*.13,w*.12,h*.08],[w*.88,h*.2,w*.08,h*.05]].forEach(([cx,cy2,rx,ry])=>{
            c.beginPath();c.ellipse(cx,cy2,rx,ry,0,0,Math.PI*2);c.fill();
          });
          c.fillStyle='#5aaa4a';
          for(let tx=0;tx<w;tx+=8){const th=h*.04+Math.sin(tx*.03)*h*.02+Math.random()*h*.015;c.fillRect(tx,h*.73-th,10,th+h*.05)}
          c.fillStyle='#6ab848';c.fillRect(0,h*.75,w,h*.25);
          homeGroup.userData.skyTex.needsUpdate=true;
        }
      }
      // Reset TV
      drawTVStandby();
      tvAnimating=false;tvCasting=false;
      // Reset car screen
      drawCarScreenOff();
      carNavAnimating=false;musicAnimating=false;
      carScreenMode=0;
      // Reset car unlock
      interactables.forEach(it=>{
        if(it.autoTrigger)it.autoTriggered=false;
        if(it.disabled&&it.name==='上车')it.disabled=true;
      });
      // Stop any music
      _stopDemoMusic();
      if(typeof _stopDemoMusic2==='function')_stopDemoMusic2();
      // Force switch to home scene with player in bed
      switchScene('home','restart');
    });
  }

  // Draw initial states using animator or fallback
  drawTVStandby();
  drawCarScreenOff();
}

function drawTVStandby(){
  const c=tvCtx,w=tvCanvas._lw||tvCanvas.width,h=tvCanvas._lh||tvCanvas.height;
  c.fillStyle='#0a1520';c.fillRect(0,0,w,h);
  c.fillStyle='#1a3050';c.font='24px sans-serif';c.textAlign='center';
  c.fillText('电视',w/2,h/2-10);
  c.font='14px sans-serif';c.fillStyle='#2a4a6a';
  c.fillText('待机中',w/2,h/2+15);
  tvCanvasTex.needsUpdate=true;
}

function drawTVCasting(t){
  const c=tvCtx,w=tvCanvas._lw||tvCanvas.width,h=tvCanvas._lh||tvCanvas.height;
  // News broadcast style
  c.fillStyle='#1a1a28';c.fillRect(0,0,w,h);
  // News scene: city skyline background
  const skyGrad=c.createLinearGradient(0,0,0,h*.6);
  skyGrad.addColorStop(0,'#2a4060');skyGrad.addColorStop(1,'#4a6888');
  c.fillStyle=skyGrad;c.fillRect(0,0,w,h*.6);
  // Buildings silhouette
  c.fillStyle='#1a2a3a';
  const blds=[[80,120],[180,180],[300,150],[420,200],[550,160],[680,190],[800,140],[900,170]];
  blds.forEach(([bx2,bh])=>{c.fillRect(bx2,h*.6-bh,60,bh)});
  // Windows on buildings
  c.fillStyle='rgba(255,220,120,.4)';
  blds.forEach(([bx2,bh])=>{for(let wy=0;wy<bh-20;wy+=18){for(let wx=8;wx<50;wx+=14){c.fillRect(bx2+wx,h*.6-bh+10+wy,6,8)}}});
  // Ground
  c.fillStyle='#1a2a3a';c.fillRect(0,h*.6,w,h*.4);
  // News ticker bar (red)
  c.fillStyle='#cc2020';c.fillRect(0,h-70,w,36);
  c.fillStyle='#fff';c.font='bold 18px sans-serif';c.textAlign='left';
  const tickerText='【早间新闻】今日天气晴好，最高温度26°C　|　科技：发布互联系统 3.0系统　|　财经：A股三大指数集体高开';
  const scrollX=((t*80)%1200)-200;
  c.fillText(tickerText,-scrollX,h-46);
  // News logo
  c.fillStyle='rgba(0,0,0,.7)';c.fillRect(0,0,w,44);
  c.fillStyle='#cc2020';c.fillRect(0,0,140,44);
  c.fillStyle='#fff';c.font='bold 22px sans-serif';c.textAlign='center';c.fillText('早间新闻',70,30);
  c.fillStyle='#aaa';c.font='16px sans-serif';c.textAlign='right';c.fillText('LIVE',w-20,30);
  // Live dot
  c.fillStyle=Math.sin(t*4)>.3?'#ff3333':'#661111';c.beginPath();c.arc(w-60,24,6,0,Math.PI*2);c.fill();
  // Time
  c.fillStyle='#888';c.font='14px sans-serif';c.fillText('07:32',w-100,30);
  // Anchor area (lower third)
  c.fillStyle='rgba(0,0,0,.5)';c.fillRect(0,h-110,w,40);
  c.fillStyle='#fff';c.font='20px sans-serif';c.textAlign='left';c.fillText('发布新一代人车家全生态互联系统',20,h-84);
  tvCanvasTex.needsUpdate=true;
}

// Doorbell camera view on TV
function drawTVDoorbell(){
  const c=tvCtx,w=tvCanvas._lw||tvCanvas.width,h=tvCanvas._lh||tvCanvas.height;
  // First draw the evening movie as background (keep watching)
  drawTVEvening();
  // Then overlay PiP doorbell camera in top-right corner
  const pw=w*.38,ph=h*.42; // PiP size
  const px=w-pw-12,py=10;  // PiP position (top-right)
  // PiP border
  c.fillStyle='#fff';c.fillRect(px-2,py-2,pw+4,ph+4);
  // PiP background
  const nightGrad=c.createLinearGradient(px,py,px,py+ph);
  nightGrad.addColorStop(0,'#0a1020');nightGrad.addColorStop(.5,'#1a2030');nightGrad.addColorStop(1,'#2a2830');
  c.fillStyle=nightGrad;c.fillRect(px,py,pw,ph);
  // Porch floor
  c.fillStyle='#3a3530';c.fillRect(px,py+ph*.6,pw,ph*.4);
  // Door
  c.fillStyle='#5a4830';c.fillRect(px+pw*.05,py+ph*.05,pw*.25,ph*.55);
  c.fillStyle='#4a3820';c.fillRect(px+pw*.08,py+ph*.1,pw*.19,ph*.2);
  c.fillStyle='#4a3820';c.fillRect(px+pw*.08,py+ph*.35,pw*.19,ph*.2);
  // Courier
  c.fillStyle='#f0c8a0';c.beginPath();c.arc(px+pw*.55,py+ph*.2,pw*.06,0,Math.PI*2);c.fill();
  c.fillStyle='#3a5a8a';c.fillRect(px+pw*.55-pw*.06,py+ph*.2+pw*.04,pw*.12,ph*.25);
  c.fillStyle='#2a3a4a';c.fillRect(px+pw*.55-pw*.04,py+ph*.2+pw*.04+ph*.25,pw*.04,ph*.18);
  c.fillRect(px+pw*.55+pw*.01,py+ph*.2+pw*.04+ph*.25,pw*.04,ph*.18);
  // Package
  c.fillStyle='#c8a060';c.fillRect(px+pw*.48,py+ph*.38,pw*.14,ph*.12);
  // Porch light glow
  c.fillStyle='rgba(255,220,150,.12)';c.beginPath();c.arc(px+pw*.3,py+ph*.12,pw*.15,0,Math.PI*2);c.fill();
  // Vignette
  const vig=c.createRadialGradient(px+pw/2,py+ph/2,pw*.2,px+pw/2,py+ph/2,pw*.5);
  vig.addColorStop(0,'rgba(0,0,0,0)');vig.addColorStop(1,'rgba(0,0,0,.35)');
  c.fillStyle=vig;c.fillRect(px,py,pw,ph);
  // REC dot
  c.fillStyle='#ff3333';c.beginPath();c.arc(px+8,py+10,3,0,Math.PI*2);c.fill();
  c.fillStyle='#fff';c.font='9px sans-serif';c.textAlign='left';c.fillText('REC',px+14,py+13);
  // PiP label bar
  c.fillStyle='rgba(0,0,0,.7)';c.fillRect(px,py+ph-18,pw,18);
  c.fillStyle='#FF6900';c.font='bold 9px sans-serif';c.fillText('🔔 门铃 · 快递员',px+4,py+ph-5);
  c.fillStyle='#44aaee';c.font='9px sans-serif';c.textAlign='right';c.fillText('📞 对讲',px+pw-4,py+ph-5);
  tvCanvasTex.needsUpdate=true;
}
window._showTVDoorbell=function(){
  tvAnimating=false;
  drawTVDoorbell();
  playSFX('doorbell');
  // Camera is already at TV from evening viewing — just update hold time
  // After 5 seconds of doorbell view, return camera
  if(_camCutscene){
    _camCutscene.phase='hold';
    _camCutscene.t=0;
    _camCutscene.holdTime=5;
    _camCutscene.onDone=null; // BGM keeps playing
  }
};

// Evening TV program
function drawTVEvening(){
  const c=tvCtx,w=tvCanvas._lw||tvCanvas.width,h=tvCanvas._lh||tvCanvas.height;
  // Warm movie scene — sunset landscape
  const grad=c.createLinearGradient(0,0,0,h);
  grad.addColorStop(0,'#1a1028');grad.addColorStop(.3,'#3a2040');
  grad.addColorStop(.5,'#c06030');grad.addColorStop(.65,'#e8a050');
  grad.addColorStop(.7,'#2a3020');grad.addColorStop(1,'#1a2018');
  c.fillStyle=grad;c.fillRect(0,0,w,h);
  // Sun/moon glow
  c.fillStyle='rgba(255,180,80,.6)';c.beginPath();c.arc(w*.65,h*.45,30,0,Math.PI*2);c.fill();
  c.fillStyle='rgba(255,200,120,.3)';c.beginPath();c.arc(w*.65,h*.45,50,0,Math.PI*2);c.fill();
  // Tree silhouettes on horizon
  c.fillStyle='#1a2818';
  for(let tx of[60,140,200,320,400]){
    const th=40+Math.random()*30;
    c.beginPath();c.moveTo(tx-15,h*.68);c.lineTo(tx,h*.68-th);c.lineTo(tx+15,h*.68);c.fill();
  }
  // Ground
  c.fillStyle='#1a2818';c.fillRect(0,h*.68,w,h*.32);
  // Subtitles
  c.fillStyle='rgba(0,0,0,.5)';c.fillRect(0,h-40,w,22);
  c.fillStyle='#fff';c.font='12px sans-serif';c.textAlign='center';
  c.fillText('"每一个日落，都是明天的序章"',w/2,h-24);
  // Channel info bar
  c.fillStyle='rgba(0,0,0,.6)';c.fillRect(0,0,w,20);
  c.fillStyle='#aaa';c.font='10px sans-serif';c.textAlign='left';c.fillText('🎬 电影频道 · 晚间影院',10,14);
  c.fillStyle='#FF6900';c.textAlign='right';c.fillText('HD',w-10,14);
  tvCanvasTex.needsUpdate=true;
}
window._showTVEvening=function(){
  tvAnimating=false;
  drawTVEvening();
};

function drawCarScreenOff(){
  const c=carNavCtx,w=carNavCanvas._lw||carNavCanvas.width,h=carNavCanvas._lh||carNavCanvas.height;
  c.fillStyle='#080810';c.fillRect(0,0,w,h);
  carNavCanvasTex.needsUpdate=true;
}

function drawCarNav(t){
  const c=carNavCtx,w=carNavCanvas._lw||carNavCanvas.width,h=carNavCanvas._lh||carNavCanvas.height;
  c.fillStyle='#0f1a25';c.fillRect(0,0,w,h);
  // Roads
  c.strokeStyle='#2a3a4a';c.lineWidth=12;
  c.beginPath();c.moveTo(40,h-30);c.lineTo(w-40,30);c.stroke();
  c.beginPath();c.moveTo(20,h/2);c.lineTo(w-20,h/2);c.stroke();
  c.beginPath();c.moveTo(w/2,10);c.lineTo(w/2,h-10);c.stroke();
  // Route (blue)
  c.strokeStyle='#3388ff';c.lineWidth=4;c.setLineDash([8,4]);
  c.beginPath();c.moveTo(60,h-40);c.quadraticCurveTo(w/2,h/2,w-60,40);c.stroke();
  c.setLineDash([]);
  // Moving dot
  const progress=(t*0.15)%1;
  const dx=60+(w-120)*progress;
  const dy=(h-40)-(h-80)*progress+Math.sin(progress*Math.PI)*-30;
  c.fillStyle='#3388ff';c.beginPath();c.arc(dx,dy,6,0,Math.PI*2);c.fill();
  c.fillStyle='#88bbff';c.beginPath();c.arc(dx,dy,3,0,Math.PI*2);c.fill();
  // Destination pin
  c.fillStyle='#ff4444';c.font='18px sans-serif';c.fillText('📍',w-70,35);
  // Label
  c.fillStyle='rgba(0,0,0,.6)';c.fillRect(0,0,w,24);
  c.fillStyle='#3388ff';c.font='bold 12px sans-serif';c.textAlign='left';
  c.fillText('🗺️ 导航中 → 办公园区  3.2km',8,16);
  carNavCanvasTex.needsUpdate=true;
}

function drawCarDesktop(t){
  const c=carNavCtx,w=carNavCanvas._lw||carNavCanvas.width,h=carNavCanvas._lh||carNavCanvas.height;
  c.fillStyle='#1a1a2a';c.fillRect(0,0,w,h);
  // Simulated phone desktop on car screen
  const icons=['📱','💬','🎵','📷','🎮','📺','🗺️','⚙️'];
  const names=['手机','微信','音乐','相机','游戏','视频','地图','设置'];
  c.font='24px sans-serif';c.textAlign='center';
  for(let i=0;i<8;i++){
    const col=i%4,row=Math.floor(i/4);
    const ix=60+col*80,iy=60+row*90;
    c.fillStyle='rgba(255,255,255,.08)';
    c.fillRect(ix-25,iy-25,50,50);
    c.fillText(icons[i],ix,iy+8);
    c.fillStyle='#aaa';c.font='10px sans-serif';c.fillText(names[i],ix,iy+35);
    c.font='24px sans-serif';
  }
  c.fillStyle='rgba(0,0,0,.5)';c.fillRect(0,0,w,22);
  c.fillStyle='#FF6900';c.font='bold 11px sans-serif';c.textAlign='left';
  c.fillText('🖥️ 妙享桌面 - 本人手机',8,15);
  carNavCanvasTex.needsUpdate=true;
}

function drawCallScreen(){
  const c=carNavCtx,w=carNavCanvas._lw||carNavCanvas.width,h=carNavCanvas._lh||carNavCanvas.height;
  c.fillStyle='#1a1a2a';c.fillRect(0,0,w,h);
  c.fillStyle='#333';c.beginPath();c.arc(w/2,70,30,0,Math.PI*2);c.fill();
  c.fillStyle='#fff';c.font='28px sans-serif';c.textAlign='center';c.fillText('👤',w/2,80);
  c.font='16px sans-serif';c.fillText('张三',w/2,120);
  c.font='12px sans-serif';c.fillStyle='#888';c.fillText('微信语音通话',w/2,140);
  c.fillStyle='#22cc44';c.beginPath();c.arc(w/2-50,h-40,20,0,Math.PI*2);c.fill();
  c.fillStyle='#ff3333';c.beginPath();c.arc(w/2+50,h-40,20,0,Math.PI*2);c.fill();
  c.fillStyle='#fff';c.font='16px sans-serif';
  c.fillText('📞',w/2-50,h-35);c.fillText('📵',w/2+50,h-35);
  carNavCanvasTex.needsUpdate=true;
}

// Phone auto-connect screen
function drawPhoneConnected(){
  const c=carNavCtx,w=carNavCanvas._lw||carNavCanvas.width,h=carNavCanvas._lh||carNavCanvas.height;
  c.fillStyle='#0f1520';c.fillRect(0,0,w,h);
  // Phone icon connecting animation
  c.fillStyle='#FF6900';c.font='36px sans-serif';c.textAlign='center';
  c.fillText('📱',w/2-60,h/2+10);
  c.fillStyle='#44aaee';c.fillText('🚗',w/2+60,h/2+10);
  // Connection line
  c.strokeStyle='#FF6900';c.lineWidth=2;c.setLineDash([6,4]);
  c.beginPath();c.moveTo(w/2-35,h/2);c.lineTo(w/2+35,h/2);c.stroke();c.setLineDash([]);
  c.fillStyle='#fff';c.font='14px sans-serif';
  c.fillText('本人手机 已自动连接',w/2,h/2+45);
  c.fillStyle='#FF6900';c.font='11px sans-serif';
  c.fillText('互联 · 无感连接',w/2,h/2+65);
  carNavCanvasTex.needsUpdate=true;
}

// PIN apps screen
function drawPinApps(){
  const c=carNavCtx,w=carNavCanvas._lw||carNavCanvas.width,h=carNavCanvas._lh||carNavCanvas.height;
  c.fillStyle='#0f1520';c.fillRect(0,0,w,h);
  const apps=[{icon:'💬',name:'微信'},{icon:'🎵',name:'音乐'},{icon:'📹',name:'抖音'},{icon:'🗺️',name:'高德'},{icon:'📷',name:'相机'},{icon:'🎮',name:'游戏'}];
  c.font='22px sans-serif';c.textAlign='center';
  apps.forEach((a,i)=>{
    const col=i%3,row=Math.floor(i/3);
    const ax=80+col*120,ay=55+row*95;
    c.fillStyle='rgba(255,255,255,.06)';
    c.fillRect(ax-28,ay-28,56,56);
    c.fillText(a.icon,ax,ay+8);
    c.fillStyle='#aaa';c.font='10px sans-serif';c.fillText(a.name,ax,ay+35);
    c.font='22px sans-serif';
  });
  c.fillStyle='rgba(0,0,0,.6)';c.fillRect(0,0,w,24);
  c.fillStyle='#FF6900';c.font='bold 11px sans-serif';c.textAlign='left';
  c.fillText('📌 PIN应用 - 手机应用秒变车机原生',8,16);
  carNavCanvasTex.needsUpdate=true;
}

// XiaoAi voice assistant screen
function drawVoiceAssistant(text){
  const c=carNavCtx,w=carNavCanvas._lw||carNavCanvas.width,h=carNavCanvas._lh||carNavCanvas.height;
  c.fillStyle='#0a0f18';c.fillRect(0,0,w,h);
  // Waveform
  const t=clock.elapsedTime;
  c.strokeStyle='#FF6900';c.lineWidth=2;c.beginPath();
  for(let x=0;x<w;x+=3){
    const y=h/2+Math.sin(x*.03+t*5)*20*Math.sin(x*.01)*Math.cos(t*3);
    x===0?c.moveTo(x,y):c.lineTo(x,y);
  }
  c.stroke();
  // Text
  c.fillStyle='#fff';c.font='14px sans-serif';c.textAlign='center';
  c.fillText(text||'"语音助手，导航去最近的咖啡店"',w/2,h-50);
  c.fillStyle='#FF6900';c.font='bold 12px sans-serif';
  c.fillText('🎙️ 语音助手 · 正在聆听',w/2,35);
  carNavCanvasTex.needsUpdate=true;
}

// Home camera view screen
function drawHomeCameraView(){
  const c=carNavCtx,w=carNavCanvas._lw||carNavCanvas.width,h=carNavCanvas._lh||carNavCanvas.height;
  // Living room camera view matching actual scene layout
  c.fillStyle='#2a2520';c.fillRect(0,0,w,h);
  // Warm wooden floor
  c.fillStyle='#8a7050';c.fillRect(0,h*.55,w,h*.45);
  // Floor wood grain lines
  c.strokeStyle='rgba(0,0,0,.08)';c.lineWidth=1;
  for(let fy=h*.55;fy<h;fy+=12){c.beginPath();c.moveTo(0,fy);c.lineTo(w,fy);c.stroke()}
  // Back wall (cream)
  c.fillStyle='#d8d0c0';c.fillRect(0,0,w,h*.55);
  // TV on back wall (center-right)
  c.fillStyle='#1a1a1a';c.fillRect(w*.5,h*.08,w*.3,h*.25);
  c.fillStyle='#2a3a4a';c.fillRect(w*.52,h*.1,w*.26,h*.21); // screen glow
  // TV stand
  c.fillStyle='#8a7050';c.fillRect(w*.48,h*.34,w*.34,h*.06);
  // Green sofa (center)
  c.fillStyle='#5a9a5a';c.fillRect(w*.35,h*.42,w*.35,h*.15);
  c.fillStyle='#4a8a4a';c.fillRect(w*.35,h*.42,w*.35,h*.04); // back
  // Coffee table
  c.fillStyle='#a08050';c.fillRect(w*.42,h*.58,w*.2,h*.06);
  // Carpet
  c.fillStyle='#b08060';c.fillRect(w*.3,h*.52,w*.44,h*.18);
  // Child on carpet
  c.fillStyle='#f0c8a0';c.beginPath();c.arc(w*.4,h*.62,8,0,Math.PI*2);c.fill();
  c.fillStyle='#f0c020';c.fillRect(w*.4-5,h*.62+6,10,12);
  // Woman on sofa
  c.fillStyle='#f0c0a0';c.beginPath();c.arc(w*.55,h*.4,7,0,Math.PI*2);c.fill();
  c.fillStyle='#d05080';c.fillRect(w*.55-5,h*.4+5,10,10);
  // Bookshelf (right wall)
  c.fillStyle='#8a7050';c.fillRect(w*.85,h*.1,w*.12,h*.4);
  // Plant (left)
  c.fillStyle='#5a4030';c.fillRect(w*.08,h*.4,12,20);
  c.fillStyle='#4aaa3a';c.beginPath();c.arc(w*.09,h*.38,15,0,Math.PI*2);c.fill();
  // REC indicator
  c.fillStyle='#ff3333';c.beginPath();c.arc(15,14,4,0,Math.PI*2);c.fill();
  c.fillStyle='#fff';c.font='10px sans-serif';c.textAlign='left';c.fillText('REC · 客厅摄像头',26,18);
  c.fillStyle='#aaa';c.font='9px sans-serif';c.textAlign='right';c.fillText('14:25:08',w-8,18);
  // Bottom bar
  c.fillStyle='rgba(0,0,0,.7)';c.fillRect(0,h-24,w,24);
  c.fillStyle='#FF6900';c.font='bold 10px sans-serif';c.textAlign='left';
  c.fillText('🏠 智能家居 · 客厅实时画面',8,h-8);
  c.fillStyle='#44aaee';c.textAlign='right';c.fillText('🔔 门铃 · 对讲',w-8,h-8);
  carNavCanvasTex.needsUpdate=true;
}

// Music playing screen
function drawMusicPlaying(t){
  const c=carNavCtx,w=carNavCanvas._lw||carNavCanvas.width,h=carNavCanvas._lh||carNavCanvas.height;
  c.fillStyle='#0f1018';c.fillRect(0,0,w,h);
  // Album art placeholder
  c.fillStyle='#1a2a3a';c.fillRect(w/2-40,30,80,80);
  c.fillStyle='#FF6900';c.font='36px sans-serif';c.textAlign='center';c.fillText('🎵',w/2,80);
  // Song info
  c.fillStyle='#fff';c.font='14px sans-serif';c.fillText('Chrome Velocity - Neon Drive',w/2,135);
  c.fillStyle='#888';c.font='11px sans-serif';c.fillText('Synthwave · 2024',w/2,155);
  // Progress bar
  const prog=(t*.08)%1;
  c.fillStyle='#333';c.fillRect(40,175,w-80,4);
  c.fillStyle='#FF6900';c.fillRect(40,175,(w-80)*prog,4);
  // Controls
  c.fillStyle='#fff';c.font='20px sans-serif';
  c.fillText('⏮',w/2-60,h-25);c.fillText('⏸',w/2,h-25);c.fillText('⏭',w/2+60,h-25);
  // Source label
  c.fillStyle='#FF6900';c.font='10px sans-serif';c.fillText('📱 从手机无缝接续',w/2,h-5);
  carNavCanvasTex.needsUpdate=true;
}

// === FLOW PARTICLE EFFECT (fine glowing particles with halos, looping) ===
let flowLines=[];
function createFlowLine(fromPos,toPos,duration,loop){
  const dur=duration||1.5;
  const fl={from:fromPos.clone(),to:toPos.clone(),dur,loop:!!loop,start:clock.elapsedTime,particles:[],stopped:false};
  // Core particles (very tiny, bright, more numerous)
  for(let i=0;i<32;i++){
    const size=.002+Math.random()*.004;
    const p=new THREE.Mesh(
      new THREE.SphereGeometry(size,4,4),
      new THREE.MeshBasicMaterial({color:C.orange,transparent:true,opacity:0})
    );
    p.position.copy(fromPos);scene.add(p);
    fl.particles.push({mesh:p,delay:i*.028,offset:(Math.random()-.5)*.03,type:'core'});
  }
  // Glow trail particles (medium, soft)
  for(let i=0;i<16;i++){
    const p=new THREE.Mesh(
      new THREE.SphereGeometry(.008+Math.random()*.006,6,6),
      new THREE.MeshBasicMaterial({color:0xffcc66,transparent:true,opacity:0,depthWrite:false})
    );
    p.position.copy(fromPos);scene.add(p);
    fl.particles.push({mesh:p,delay:i*.05,offset:(Math.random()-.5)*.04,type:'trail'});
  }
  // Outer halo (large, very faint)
  for(let i=0;i<6;i++){
    const p=new THREE.Mesh(
      new THREE.SphereGeometry(.02+Math.random()*.01,6,6),
      new THREE.MeshBasicMaterial({color:0xffaa33,transparent:true,opacity:0,depthWrite:false})
    );
    p.position.copy(fromPos);scene.add(p);
    fl.particles.push({mesh:p,delay:i*.12,offset:(Math.random()-.5)*.05,type:'halo'});
  }
  flowLines.push(fl);
  return fl;
}

function stopFlowLine(fl){if(fl)fl.stopped=true}

function updateFlowLines(){
  const t=clock.elapsedTime;
  for(let i=flowLines.length-1;i>=0;i--){
    const fl=flowLines[i];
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
      // Position along curved path
      p.mesh.position.lerpVectors(fl.from,fl.to,localT);
      p.mesh.position.y+=Math.sin(localT*Math.PI)*.06+p.offset*.5;
      p.mesh.position.x+=Math.sin(localT*Math.PI*2.5)*p.offset;

      // Smooth fade envelope
      const fadeIn=Math.min(localT/.1,1);
      const fadeOut=Math.min((1-localT)/.15,1);
      const envelope=fadeIn*fadeOut;

      if(p.type==='core'){
        const twinkle=.7+Math.sin(localT*Math.PI*8+p.delay*20)*.3;
        p.mesh.material.opacity=envelope*.95*twinkle;
        if(localT<.3)p.mesh.material.color.setHex(C.orange);
        else if(localT<.6)p.mesh.material.color.setHex(0xffcc55);
        else p.mesh.material.color.setHex(0xffeeaa);
        p.mesh.scale.setScalar(.5+Math.sin(localT*Math.PI*6)*.5);
      }else if(p.type==='trail'){
        p.mesh.material.opacity=envelope*.4;
        p.mesh.material.color.setHex(0xffbb44);
        p.mesh.scale.setScalar(.8+Math.sin(localT*Math.PI*4)*.3);
      }else{
        // Halo: large, very soft, pulsing
        p.mesh.material.opacity=envelope*.18;
        p.mesh.material.color.setHex(0xffaa33);
        const s=1.2+Math.sin(localT*Math.PI*3)*.5;
        p.mesh.scale.setScalar(s);
      }
    });

    if(allDone||(fl.stopped&&elapsed>fl.dur+.5)){
      fl.particles.forEach(p=>scene.remove(p.mesh));
      flowLines.splice(i,1);
    }
    if(fl.loop&&!fl.stopped&&elapsed>fl.dur*.9){fl.start=t}
  }
}

// === SOUND EFFECTS (Web Audio API) ===
let audioCtx=null;
function getAudioCtx(){if(!audioCtx)audioCtx=new(window.AudioContext||window.webkitAudioContext)();return audioCtx}

function playUnlockSound(){
  try{
    const ctx=getAudioCtx();
    // Two-tone beep: beep-beep (like car unlock)
    [0,0.15].forEach(delay=>{
      const osc=ctx.createOscillator();
      const gain=ctx.createGain();
      osc.connect(gain);gain.connect(ctx.destination);
      osc.frequency.value=1200;
      osc.type='sine';
      gain.gain.setValueAtTime(0.15,ctx.currentTime+delay);
      gain.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+delay+0.1);
      osc.start(ctx.currentTime+delay);
      osc.stop(ctx.currentTime+delay+0.1);
    });
  }catch(e){}
}

function playBeep(freq,dur){
  try{
    const ctx=getAudioCtx();
    const osc=ctx.createOscillator();const gain=ctx.createGain();
    osc.connect(gain);gain.connect(ctx.destination);
    osc.frequency.value=freq||800;osc.type='sine';
    gain.gain.setValueAtTime(0.1,ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+(dur||0.15));
    osc.start();osc.stop(ctx.currentTime+(dur||0.15));
  }catch(e){}
}

// === BACKGROUND MUSIC ===
let _bgm=null,_bgmGain=null;
function initBGM(){
  try{
    _bgm=new Audio('assets/home.mp3');
    _bgm.loop=true;
    _bgm.volume=0.15; // low volume
    // Also create a gain node version for smoother control
  }catch(e){}
}
function playBGM(){
  if(!_bgm)initBGM();
  if(_bgm&&_bgm.paused){
    _bgm.play().catch(()=>{});
  }
}
function pauseBGM(){
  if(_bgm&&!_bgm.paused){
    _bgm.pause();
  }
}
function setBGMVolume(v){
  if(_bgm)_bgm.volume=Math.max(0,Math.min(1,v));
}

// === INTERACTION SOUND EFFECTS ===
function playSFX(type){
  try{
    const ctx=getAudioCtx();
    const gain=ctx.createGain();
    gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0.15,ctx.currentTime);

    if(type==='interact'){
      // Soft click + chime
      const o1=ctx.createOscillator();o1.connect(gain);o1.frequency.value=880;o1.type='sine';
      gain.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+0.15);
      o1.start();o1.stop(ctx.currentTime+0.15);
      // Second tone
      setTimeout(()=>{
        const g2=ctx.createGain();g2.connect(ctx.destination);g2.gain.setValueAtTime(0.08,ctx.currentTime);
        g2.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+0.2);
        const o2=ctx.createOscillator();o2.connect(g2);o2.frequency.value=1320;o2.type='sine';
        o2.start();o2.stop(ctx.currentTime+0.2);
      },80);
    }else if(type==='transition'){
      // Whoosh sweep
      const o=ctx.createOscillator();o.connect(gain);o.type='sine';
      o.frequency.setValueAtTime(200,ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(800,ctx.currentTime+0.3);
      gain.gain.setValueAtTime(0.08,ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+0.4);
      o.start();o.stop(ctx.currentTime+0.4);
    }else if(type==='success'){
      // Rising chime (task complete)
      [660,880,1100].forEach((f,i)=>{
        const g=ctx.createGain();g.connect(ctx.destination);
        g.gain.setValueAtTime(0.1,ctx.currentTime+i*0.1);
        g.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+i*0.1+0.2);
        const o=ctx.createOscillator();o.connect(g);o.frequency.value=f;o.type='sine';
        o.start(ctx.currentTime+i*0.1);o.stop(ctx.currentTime+i*0.1+0.2);
      });
    }else if(type==='notification'){
      // Soft ding
      const o=ctx.createOscillator();o.connect(gain);o.frequency.value=1046;o.type='sine';
      gain.gain.setValueAtTime(0.1,ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+0.25);
      o.start();o.stop(ctx.currentTime+0.25);
    }else if(type==='curtain'){
      // Soft sliding sound
      const buf=ctx.createBuffer(1,ctx.sampleRate*0.5,ctx.sampleRate);
      const data=buf.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*0.02;
      const src=ctx.createBufferSource();src.buffer=buf;
      const filt=ctx.createBiquadFilter();filt.type='lowpass';filt.frequency.value=800;
      src.connect(filt);filt.connect(gain);
      gain.gain.setValueAtTime(0.06,ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+0.5);
      src.start();
    }else if(type==='doorbell'){
      // Ding-dong
      [1046,784].forEach((f,i)=>{
        const g=ctx.createGain();g.connect(ctx.destination);
        g.gain.setValueAtTime(0.15,ctx.currentTime+i*0.3);
        g.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+i*0.3+0.4);
        const o=ctx.createOscillator();o.connect(g);o.frequency.value=f;o.type='sine';
        o.start(ctx.currentTime+i*0.3);o.stop(ctx.currentTime+i*0.3+0.4);
      });
    }else if(type==='light'){
      // Soft click
      const o=ctx.createOscillator();o.connect(gain);o.frequency.value=600;o.type='triangle';
      gain.gain.setValueAtTime(0.06,ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+0.08);
      o.start();o.stop(ctx.currentTime+0.08);
    }
  }catch(e){}
}

// === TV AUDIO (synthesized news jingle & movie ambient) ===
let _tvAudioNodes=null;
function playTVNewsAudio(){
  _stopTVAudio();
  try{
    const ctx=getAudioCtx();
    const master=ctx.createGain();master.gain.value=0.08;master.connect(ctx.destination);
    // News jingle: bright, rhythmic tones
    const jingle=[784,880,988,1047,988,880,784,659,784,880,988,1175,1047,988,880,784];
    jingle.forEach((f,i)=>{
      const o=ctx.createOscillator();const g=ctx.createGain();
      o.connect(g);g.connect(master);o.frequency.value=f;o.type='square';
      const t=ctx.currentTime+i*.18;
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.6,t+.02);
      g.gain.exponentialRampToValueAtTime(.01,t+.15);
      o.start(t);o.stop(t+.16);
    });
    // Background hum (news studio ambience)
    const hum=ctx.createOscillator();const humG=ctx.createGain();
    hum.connect(humG);humG.connect(master);hum.frequency.value=110;hum.type='sine';
    humG.gain.value=.15;hum.start();
    _tvAudioNodes={master,hum,type:'news'};
    // Auto-stop after 8s
    setTimeout(()=>{if(_tvAudioNodes&&_tvAudioNodes.type==='news')_stopTVAudio()},8000);
  }catch(e){}
}
function playTVMovieAudio(){
  _stopTVAudio();
  try{
    const ctx=getAudioCtx();
    const master=ctx.createGain();master.gain.value=0.06;master.connect(ctx.destination);
    // Cinematic ambient pad (warm, slow)
    const pad1=ctx.createOscillator();const g1=ctx.createGain();
    pad1.connect(g1);g1.connect(master);pad1.frequency.value=220;pad1.type='sine';
    g1.gain.setValueAtTime(0,ctx.currentTime);g1.gain.linearRampToValueAtTime(.4,ctx.currentTime+1);
    pad1.start();
    const pad2=ctx.createOscillator();const g2=ctx.createGain();
    pad2.connect(g2);g2.connect(master);pad2.frequency.value=330;pad2.type='sine';
    g2.gain.setValueAtTime(0,ctx.currentTime);g2.gain.linearRampToValueAtTime(.25,ctx.currentTime+1.5);
    pad2.start();
    const pad3=ctx.createOscillator();const g3=ctx.createGain();
    pad3.connect(g3);g3.connect(master);pad3.frequency.value=440;pad3.type='triangle';
    g3.gain.setValueAtTime(0,ctx.currentTime);g3.gain.linearRampToValueAtTime(.15,ctx.currentTime+2);
    pad3.start();
    _tvAudioNodes={master,oscs:[pad1,pad2,pad3],type:'movie'};
  }catch(e){}
}
function _stopTVAudio(){
  if(!_tvAudioNodes)return;
  try{
    _tvAudioNodes.master.gain.setValueAtTime(_tvAudioNodes.master.gain.value,getAudioCtx().currentTime);
    _tvAudioNodes.master.gain.exponentialRampToValueAtTime(.001,getAudioCtx().currentTime+.5);
    const nodes=_tvAudioNodes;
    setTimeout(()=>{
      try{if(nodes.hum)nodes.hum.stop();if(nodes.oscs)nodes.oscs.forEach(o=>o.stop())}catch(e){}
    },600);
  }catch(e){}
  _tvAudioNodes=null;
}

// === DEMO MUSIC PLAYBACK (synthesized melody) ===
let _demoMusicNodes=null;
let _demoMusic2Nodes=null;
let _musicNotes3D=[];

let _demoAudio=null;
let _demoAudio2=null;

// Pre-create audio elements
function _initDemoAudio(){
  if(!_demoAudio){_demoAudio=new Audio('assets/Chrome_Velocity.mp3');_demoAudio.loop=true}
  if(!_demoAudio2){_demoAudio2=new Audio('assets/home.mp3');_demoAudio2.loop=true}
}

function _playDemoMusic(){
  _initDemoAudio();
  _demoAudio.currentTime=0;
  _demoAudio.volume=0.3;
  _demoAudio.play().catch(()=>{});
  _demoMusicNodes={active:true};
}

function _stopDemoMusic(){
  if(_demoAudio){try{_demoAudio.pause()}catch(e){}}
  _demoMusicNodes=null;
}

function _playDemoMusic2(){
  _initDemoAudio();
  _demoAudio2.currentTime=0;
  _demoAudio2.volume=0.3;
  _demoAudio2.play().catch(()=>{});
  _demoMusic2Nodes={active:true};
}
function _stopDemoMusic2(){
  if(_demoAudio2){try{_demoAudio2.pause()}catch(e){}}
  _demoMusic2Nodes=null;
}

function _spawnMusicNotes(){
  // Create 3D floating music note sprites in the car interior
  const noteChars=['♪','♫','♬','🎵','🎶'];
  for(let i=0;i<12;i++){
    setTimeout(()=>{
      if(!carInsideGroup||currentScene!=='carInside')return;
      const canvas=document.createElement('canvas');
      canvas.width=64;canvas.height=64;
      const c=canvas.getContext('2d');
      c.font='40px sans-serif';c.textAlign='center';c.textBaseline='middle';
      c.fillText(noteChars[i%noteChars.length],32,32);
      const tex=new THREE.CanvasTexture(canvas);
      const mat=new THREE.SpriteMaterial({map:tex,transparent:true,opacity:.8,depthWrite:false});
      const sprite=new THREE.Sprite(mat);
      sprite.scale.set(.15,.15,1);
      // Random position around the dashboard area
      const angle=Math.random()*Math.PI*2;
      const r=.3+Math.random()*.5;
      sprite.position.set(
        Math.cos(angle)*r,
        .8+Math.random()*.6,
        -.5+Math.random()*.4
      );
      carInsideGroup.add(sprite);
      _musicNotes3D.push({sprite,born:clock.elapsedTime,life:2.5+Math.random()*1.5,vx:(Math.random()-.5)*.15,vy:.2+Math.random()*.15});
    },i*250);
  }
}

function _updateMusicNotes(){
  const t=clock.elapsedTime;
  for(let i=_musicNotes3D.length-1;i>=0;i--){
    const n=_musicNotes3D[i];
    const age=t-n.born;
    if(age>n.life){
      if(n.sprite.parent)n.sprite.parent.remove(n.sprite);
      n.sprite.material.dispose();n.sprite.material.map.dispose();
      _musicNotes3D.splice(i,1);continue;
    }
    const frac=age/n.life;
    n.sprite.position.y+=n.vy*0.016;
    n.sprite.position.x+=n.vx*0.016;
    n.sprite.material.opacity=.8*(1-frac*frac);
    n.sprite.scale.setScalar(.15+frac*.08);
    n.sprite.material.rotation=Math.sin(t*2+i)*.3;
  }
}

// === NFC RIPPLE EFFECT (3D) ===
let ripples=[];
function createRipple(pos,count){
  for(let i=0;i<(count||3);i++){
    setTimeout(()=>{
      const ring=new THREE.Mesh(
        new THREE.RingGeometry(.1,.15,24),
        new THREE.MeshBasicMaterial({color:C.orange,transparent:true,opacity:.6,side:THREE.DoubleSide})
      );
      ring.position.copy(pos);ring.rotation.x=-Math.PI/2;
      scene.add(ring);
      ripples.push({ring,start:clock.elapsedTime,dur:1.2});
    },i*300);
  }
}

function updateRipples(){
  const t=clock.elapsedTime;
  for(let i=ripples.length-1;i>=0;i--){
    const r=ripples[i];
    const p=(t-r.start)/r.dur;
    if(p>=1){scene.remove(r.ring);ripples.splice(i,1)}
    else{
      const s=1+p*3;
      r.ring.scale.set(s,s,s);
      r.ring.material.opacity=.6*(1-p);
    }
  }
}

// === TUTORIAL SYSTEM ===
let tutorialStep=0;
const tutorialSteps=[
  {title:'欢迎来到人车家互联体验',icon:'🏘️',text:'在这里，你可以亲身体验全生态智能互联的魅力'},
  {title:'移动与视角',icon:'🎮',text:'使用 <span class="tut-keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span> 移动角色<br>鼠标拖拽旋转视角，滚轮缩放'},
  {title:'与设备交互',icon:'✨',text:'靠近发光的设备，按 <span class="tut-keys"><kbd>E</kbd></span> 进行交互'},
  {title:'随时掏出手机',icon:'📱',text:'按 <span class="tut-keys"><kbd>F</kbd></span> 打开手机，使用智能家居、智能汽车等App'},
  {title:'开始体验吧！',icon:'🚗',text:'先去看看你的智能汽车吧！<br>靠近它体验蓝牙感应解锁',btn:'开始体验'},
];

function setupTutorial(){
  const overlay=document.getElementById('tutorial-overlay');
  const btn=document.getElementById('tutorial-btn');
  // Hide player during tutorial
  if(playerMesh)playerMesh.visible=false;
  showTutorialStep();
  btn.addEventListener('click',()=>{
    tutorialStep++;
    if(tutorialStep>=tutorialSteps.length){
      overlay.classList.add('hidden');
      // Show player after tutorial
      if(playerMesh)playerMesh.visible=true;
      // Start background music
      playBGM();
      // Start narrative engine after tutorial
      if(window.NarrativeDemo&&window.NarrativeDemo.engine){
        window.NarrativeDemo.engine.start();
      }
    }else{
      showTutorialStep();
    }
  });
}

function showTutorialStep(){
  const s=tutorialSteps[tutorialStep];
  const el=document.getElementById('tutorial-step');
  el.innerHTML=`<span class="tut-icon">${s.icon}</span><div class="tut-title">${s.title}</div><div>${s.text}</div>`;
  document.getElementById('tutorial-btn').textContent=s.btn||'继续';
}

// === TASK TRACKER ===
let tasks={unlock:false,'enter-car':false,'enter-home':false,'tv-cast':false,'enter-office':false,'remote-car':false};

function setupTaskTracker(){
  const toggle=document.getElementById('task-toggle');
  if(!toggle)return; // old task tracker removed, using ProgressTracker instead
  toggle.addEventListener('click',function(){
    this.classList.toggle('collapsed');
    document.getElementById('task-list').classList.toggle('collapsed');
  });
}

function completeTask(id){
  if(tasks[id])return;
  tasks[id]=true;
  const el=document.querySelector(`.task-item[data-task="${id}"]`);
  if(el){el.classList.add('done');el.querySelector('.task-check').textContent='✅'}
  // Highlight next incomplete task
  const next=document.querySelector('.task-item:not(.done)');
  if(next)next.classList.add('active');
}

// === PLAYER (FBX skinned model + Mixamo animations) ===
let playerLoaded=false;
let playerModelGroup;
let playerMixer=null;
let playerIdleAction=null, playerWalkAction=null;
let walkTime=0;
let isWalking=false;

function createPlayer(){
  playerMesh=new THREE.Group();
  scene.add(playerMesh);

  const loader=new THREE.FBXLoader();

  // Step 1: Load the rigged/skinned model
  loader.load('assets/dad/withSkin.fbx', function(fbx){
    playerModelGroup=fbx;

    // Load original textures and apply to the skinned model
    const texLoader=new THREE.TextureLoader();
    const diffuse=texLoader.load('assets/dad/texture_diffuse.png');
    const normal=texLoader.load('assets/dad/texture_normal.png');
    const roughness=texLoader.load('assets/dad/texture_roughness.png');
    const metallic=texLoader.load('assets/dad/texture_metallic.png');

    fbx.traverse(function(child){
      if(child.isMesh){
        child.castShadow=true;
        child.receiveShadow=true;
        child.material=new THREE.MeshStandardMaterial({
          map:diffuse,
          normalMap:normal,
          roughnessMap:roughness,
          metalnessMap:metallic,
          color:0xb0a898, // slightly darker tint
          roughness:0.6,
          metalness:0.05,
          skinning:true,
        });
      }
    });

    // Scale to ~1.7 units tall
    const box3=new THREE.Box3().setFromObject(fbx);
    const size=new THREE.Vector3();box3.getSize(size);
    const s=1.7/size.y;
    fbx.scale.set(s,s,s);

    // Recompute and ground the model
    box3.setFromObject(fbx);
    const center=new THREE.Vector3();box3.getCenter(center);
    fbx.position.set(-center.x, -box3.min.y, -center.z);

    playerMesh.add(fbx);
    // Keep hidden if tutorial is still showing
    const tutEl=document.getElementById('tutorial-overlay');
    if(tutEl&&!tutEl.classList.contains('hidden'))playerMesh.visible=false;

    // Create mixer on the skinned model
    playerMixer=new THREE.AnimationMixer(fbx);

    // Step 2: Load Idle animation
    loader.load('assets/dad/Idle.fbx', function(idleFbx){
      if(idleFbx.animations && idleFbx.animations.length>0){
        playerIdleAction=playerMixer.clipAction(idleFbx.animations[0]);
        playerIdleAction.play();
      }

      // Step 3: Load Walking animation
      loader.load('assets/dad/Walking.fbx', function(walkFbx){
        if(walkFbx.animations && walkFbx.animations.length>0){
          playerWalkAction=playerMixer.clipAction(walkFbx.animations[0]);
          playerWalkAction.play();
          playerWalkAction.setEffectiveWeight(0);
        }

        // Phone in hand
        phoneMesh=bx(.04,.07,.01,0x333333,{r:.4});
        const phoneScr=bx(.035,.055,.005,C.screen,{e:C.glow,ei:.4});
        phoneScr.position.z=.008;phoneMesh.add(phoneScr);
        phoneMesh.position.set(.25,.85,.15);
        phoneMesh.visible=true;
        playerMesh.add(phoneMesh);

        playerLoaded=true;
      });
    });
  });
}

// === NPC builders (LEGO style wrappers) ===
function buildNPC(skinC,hairC,shirtC,pantsC,hairStyle){
  return legoMinifig(shirtC,pantsC,skinC,hairC,hairStyle||'short');
}
function buildSeatedNPC(skinC,hairC,shirtC,pantsC,hairStyle){
  return legoMinifigSeated(shirtC,pantsC,skinC,hairC,hairStyle||'short');
}
function buildChildNPC(){
  return legoChild(C.shirtKid,C.pantsKid,C.skinKid,C.hairKid);
}


// === STREET SCENE (hub) ===
function buildStreet(){
  streetGroup=new THREE.Group();

  // Road (dark gray lego plate)
  const road=legoPlate(60,14,C.road,1);road.position.set(0,-.04,0);streetGroup.add(road);
  // Lane markings
  for(let x=-28;x<=28;x+=4){const m=bx(2,.02,.15,0xccccaa);m.position.set(x,.01,0);streetGroup.add(m)}
  // Sidewalks
  for(let z of[-8.5,8.5]){const s=bx(60,.25,3,C.sidewalk);s.position.set(0,.12,z);streetGroup.add(s)}
  // Grass (green lego plates)
  for(let z of[-12,12]){const g=legoPlate(60,5,C.grass,1);g.position.set(0,-.04,z);streetGroup.add(g)}

  // === HOME BUILDING (left side) ===
  const home=new THREE.Group();
  // walls
  home.add(pos(bx(8,5,.3,C.homeWall),0,2.5,-4));
  home.add(pos(bx(.3,5,8,C.homeWall),-4,2.5,0));
  home.add(pos(bx(.3,5,8,C.homeWall),4,2.5,0));
  home.add(pos(bx(8,5,.3,C.homeWall),0,2.5,4));
  // roof
  const roof=new THREE.Mesh(new THREE.ConeGeometry(6.5,2.5,4),mt(C.roofRed,{r:.8}));
  roof.position.set(0,6.2,0);roof.rotation.y=Math.PI/4;roof.castShadow=true;home.add(roof);
  // door
  const door=bx(1.2,2.5,.15,C.woodDk);door.position.set(0,1.25,4.1);home.add(door);
  // windows
  for(let x of[-2,2]){const w=bx(.8,1,.1,C.glass,{r:.2,transparent:true,opacity:.5});w.position.set(x,2.8,4.15);home.add(w)}
  // warm light from windows
  homeLights.push(pl(home,C.warm,.5,6,0,2.5,3.5));
  // label
  home.position.set(-18,0,-12);
  streetGroup.add(home);

  // Home door interactable
  door.userData.hcDevice='进入家';
  const homeDoor=door.clone();homeDoor.position.copy(door.position);homeDoor.position.add(home.position);
  addI(streetGroup,homeDoor,'进入家','🏠','按E进入家中','street',()=>doTransition('home'));

  // === OFFICE BUILDING (right side) ===
  const office=new THREE.Group();
  office.add(pos(bx(10,6,.3,C.bldgWall),0,3,-4));
  office.add(pos(bx(.3,6,8,C.bldgWall),-5,3,0));
  office.add(pos(bx(.3,6,8,C.bldgWall),5,3,0));
  office.add(pos(bx(10,6,.3,C.bldgWall),0,3,4));
  // flat roof
  office.add(pos(bx(10,.3,8,C.roofBlue),0,6,0));
  // door
  const oDoor=bx(1.5,2.8,.15,0x556677);oDoor.position.set(0,1.4,4.1);office.add(oDoor);
  // glass windows
  for(let x=-3;x<=3;x+=2){for(let y=2;y<=4.5;y+=1.5){
    const w=bx(.7,.8,.08,C.glass,{r:.15,transparent:true,opacity:.4,e:C.glow,ei:.1});
    w.position.set(x,y,4.15);office.add(w);
  }}
  pl(office,C.cool,.3,6,0,3,3.5);
  office.position.set(18,0,-12);
  streetGroup.add(office);

  const offDoor=oDoor.clone();offDoor.position.copy(oDoor.position).add(office.position);
  addI(streetGroup,offDoor,'进入办公室','🏢','按E进入办公室','street',()=>doTransition('office'));

  // === 智能汽车 CAR (rotated to face along street) ===
  carMesh=buildCarModel();carMesh.userData.hcDevice='上车';
  carMesh.position.set(-12,0,-2);
  carMesh.rotation.y=Math.PI/2; // face along the street (X axis)
  streetGroup.add(carMesh);

  // Car door interactable (large range so player can press E right after unlock)
  const carDoor=bx(.1,1,1.2,C.carBody);carDoor.position.set(-10.8,.8,-2);carDoor.visible=false;
  streetGroup.add(carDoor);
  addI(streetGroup,carDoor,'上车','🚗','按E进入车内','street',()=>doTransition('carInside'),{noGlow:true});
  interactables[interactables.length-1].interactRange=5;
  const carDoorItem=interactables[interactables.length-1];
  carDoorItem.disabled=true; // hidden until car is unlocked

  // Car proximity unlock (auto-trigger, no E needed)
  const carSensor=bx(.1,.1,.1,0x000000);carSensor.visible=false;carSensor.position.set(-10.8,.4,-2);
  streetGroup.add(carSensor);
  let carUnlocked=false;
  addI(streetGroup,carSensor,'智能汽车','🔓','靠近自动感应解锁','street',()=>{
    if(carUnlocked)return;
    carUnlocked=true;
    carDoorItem.disabled=false; // enable car door after unlock
    playUnlockSound();
    notify('🔓','蓝牙感应解锁 - 欢迎回来');
    flashCarLights();
    createRipple(new THREE.Vector3(-10.8,.4,-2),3);
    completeTask('unlock');
  });
  // Mark as auto-trigger
  interactables[interactables.length-1].autoTrigger=true;
  interactables[interactables.length-1].autoRange=4.5;
  // Remove glow for car sensor (it's inside the car model)
  const sensorGlow=glowRings[glowRings.length-1];
  if(sensorGlow){sensorGlow.ring.visible=false;if(sensorGlow.beam)sensorGlow.beam.visible=false;if(sensorGlow.core)sensorGlow.core.visible=false;if(sensorGlow.particleGroup)sensorGlow.particleGroup.visible=false;sensorGlow._disabled=true}

  // Street lights (detailed: ornate pole, lantern) — on sidewalk
  const swY=.245; // sidewalk top surface height
  for(let x=-24;x<=24;x+=12){
    const lampG=new THREE.Group();
    lampG.add(pos(cy(.06,.1,.08,8,0x4a4a48),0,.04,0));        // base
    lampG.add(pos(cy(.04,.04,4.5,6,0x5a5a58,{m:.2}),0,2.3,0)); // pole
    lampG.add(pos(bx(.04,.04,.8,0x5a5a58,{m:.2}),.4,4.5,0));  // arm
    // Lantern
    lampG.add(pos(cy(.08,.06,.15,6,0x4a4a48,{m:.2}),.8,4.5,0));
    lampG.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.06,8,8),lmt(0xfff0c0,{e:0xfff0c0,ei:.4})),.8,4.4,0));
    lampG.position.set(x,swY,-8.5);streetGroup.add(lampG);
    pl(streetGroup,C.warm,.4,10,x+.8,swY+4.4,-8.5);
  }

  // Trees (rounded, multi-layer foliage)
  for(let x=-25;x<=25;x+=7){for(let z of[-14,14]){
    const treeG=new THREE.Group();
    const tx=x+Math.random()*2;
    // Trunk
    treeG.add(pos(cy(.08,.1,.7,8,0x8a6040),0,.35,0));
    // Foliage layers (rounded spheres)
    treeG.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.5,8,6),lmt(0x4aaa3a,{r:.85})),0,.9,0));
    treeG.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.35,8,6),lmt(0x5abb4a,{r:.85})),-.15,1.2,.1));
    treeG.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.3,8,6),lmt(0x3a9a2a,{r:.85})),.2,1.15,-.1));
    treeG.position.set(tx,0,z);streetGroup.add(treeG);
  }}

  // Benches along sidewalk (on top of sidewalk)
  for(let x of[-15,-3,9,21]){
    const bench=new THREE.Group();
    for(let bx2 of[-.4,.4]){
      bench.add(pos(bx(.06,.3,.04,0x5a5a58,{m:.2}),bx2,.15,-.15));
      bench.add(pos(bx(.06,.3,.04,0x5a5a58,{m:.2}),bx2,.15,.15));
    }
    for(let sz=-.12;sz<=.12;sz+=.08){
      bench.add(pos(bx(1,.03,.06,0xc8a468),0,.32,sz));
    }
    for(let sy=.38;sy<=.55;sy+=.08){
      bench.add(pos(bx(1,.06,.03,0xc8a468),0,sy,-.18));
    }
    bench.position.set(x,swY,-8.5);streetGroup.add(bench);
  }

  // Flower planters (on sidewalk)
  for(let x of[-20,-8,4,16]){
    const planter=new THREE.Group();
    planter.add(pos(bx(.8,.3,.4,0xc8a468),0,.15,0));
    planter.add(pos(bx(.82,.03,.42,0xb89458),0,.31,0));
    planter.add(pos(bx(.7,.02,.32,0x5a4030),0,.3,0));
    planter.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.18,8,6),lmt(0x4aaa3a,{r:.85})),-.2,.45,0));
    planter.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.15,8,6),lmt(0x5abb4a,{r:.85})),.15,.42,0));
    planter.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.04,6,6),lmt(0xf0a0b0)),-.1,.55,.05));
    planter.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.035,6,6),lmt(0xf0d060)),.2,.52,-.03));
    planter.position.set(x,swY,-8);streetGroup.add(planter);
  }

  // Pedestrian NPCs on sidewalks
  const pedColors=[[0x6aaa88,0x4a6a5a],[0xc08868,0x8a6050],[0x88a0c0,0x5a7090],[0xc0a070,0x8a7050],[0xa08888,0x706060],[0x80b0a0,0x508878]];
  // Standing on near-side sidewalk
  for(let i=0;i<3;i++){
    const px=-18+i*12+Math.random()*3;
    const ci=i%pedColors.length;
    const ped=legoMinifig(pedColors[ci][0],pedColors[ci][1],C.skin,C.hair,i%2===0?'short':'long');
    ped.position.set(px,swY,-9+Math.random()*.8);
    ped.rotation.y=Math.random()*Math.PI*2;
    streetGroup.add(ped);
  }
  // Standing on far-side sidewalk
  for(let i=0;i<3;i++){
    const px=-14+i*12+Math.random()*3;
    const ci=(i+3)%pedColors.length;
    const ped=legoMinifig(pedColors[ci][0],pedColors[ci][1],C.skin,C.hair,i%2===0?'long':'short');
    ped.position.set(px,swY,8+Math.random()*.8);
    ped.rotation.y=Math.random()*Math.PI*2;
    streetGroup.add(ped);
  }
  // Seated on benches (near-side)
  for(let i=0;i<2;i++){
    const bx2=[-15,9][i];
    const ci=(i+2)%pedColors.length;
    const seated=buildSeatedNPC(pedColors[ci][0],pedColors[ci][1],C.skin,C.hair,i%2===0?'short':'long');
    seated.position.set(bx2,swY+.3,-8.5);
    seated.rotation.y=Math.PI;
    streetGroup.add(seated);
  }

  scene.add(streetGroup);
}

function pos(m,x,y,z){m.position.set(x,y,z);return m}

// Lego-style box (same as bx, rbox is alias for compatibility)
function rbox(w,h,d,c,o){return bx(w,h,d,c,o)}
// Capsule helper (elongated sphere)
function capsule(r,len,c,o){
  const geo=new THREE.CapsuleGeometry?new THREE.CapsuleGeometry(r,len,6,12):new THREE.SphereGeometry(r,12,10);
  const m=new THREE.Mesh(geo,mt(c,o));m.castShadow=true;return m;
}

function buildCarModel(){
  const g=new THREE.Group();

  // Load FBX car model with external textures (toon/cartoon style)
  const loader=new THREE.FBXLoader();
  const texLoader=new THREE.TextureLoader();
  const diffuse=texLoader.load('assets/car/texture_diffuse.png');

  loader.load('assets/car/base.fbx',function(fbx){
    const toonMat=new THREE.MeshStandardMaterial({
      map:diffuse,
      color:0x7888a0,
      roughness:0.88,
      metalness:0,
    });
    fbx.traverse(function(child){
      if(child.isMesh){
        child.material=toonMat;
        child.castShadow=true;
        child.receiveShadow=true;
      }
    });

    // Scale and ground the model
    const box3=new THREE.Box3().setFromObject(fbx);
    const size=new THREE.Vector3();box3.getSize(size);
    const s=3/size.x;
    fbx.scale.set(s,s,s);
    box3.setFromObject(fbx);
    const center=new THREE.Vector3();box3.getCenter(center);
    fbx.position.set(-center.x,-box3.min.y,-center.z);
    g.add(fbx);
  });

  return g;
}

let carLightFlash=0;
let carFlashLights=[];
let carFlashPointLights=[];

function addCarFlashLights(){
  if(carFlashLights.length>0)return; // already added
  // Headlights (front, along local +X of car model)
  const hlMat=()=>new THREE.MeshBasicMaterial({color:0xffffaa,transparent:true,opacity:0});
  for(let z of[-.7,.7]){
    const hl=new THREE.Mesh(new THREE.SphereGeometry(.15,8,8),hlMat());
    hl.position.set(2.7,.65,z);
    carMesh.add(hl);carFlashLights.push(hl);
    const pl2=new THREE.PointLight(0xffffaa,0,4);pl2.position.set(2.9,.65,z);
    carMesh.add(pl2);carFlashPointLights.push(pl2);
  }
  // Taillights (rear, along local -X)
  const tlMat=()=>new THREE.MeshBasicMaterial({color:0xff3333,transparent:true,opacity:0});
  for(let z of[-.5,0,.5]){
    const tl=new THREE.Mesh(new THREE.SphereGeometry(.1,6,6),tlMat());
    tl.position.set(-2.7,.65,z);tl.scale.set(.6,.6,1.5);
    carMesh.add(tl);carFlashLights.push(tl);
    const pl2=new THREE.PointLight(0xff3333,0,3);pl2.position.set(-2.9,.65,z);
    carMesh.add(pl2);carFlashPointLights.push(pl2);
  }
}

function flashCarLights(){
  carLightFlash=clock.elapsedTime;
  addCarFlashLights();
}

function updateCarLights(){
  if(!carLightFlash||carFlashLights.length===0)return;
  const elapsed=clock.elapsedTime-carLightFlash;
  if(elapsed>2.5){
    carLightFlash=0;
    carFlashLights.forEach(l=>{l.material.opacity=0});
    carFlashPointLights.forEach(l=>{l.intensity=0});
    return;
  }
  const flash=Math.sin(elapsed*10)>.2;
  carFlashLights.forEach(l=>{l.material.opacity=flash?1:0});
  carFlashPointLights.forEach(l=>{l.intensity=flash?2:0});
}


// === HOME SCENE (micro-clay style) ===
function buildHome(){
  homeGroup=new THREE.Group();
  const W=C.homeWall,WD=C.woodDk;

  // Floor
  const fl=bx(22,.06,20,C.homeFloor);fl.position.y=.03;fl.receiveShadow=true;homeGroup.add(fl);

  // === OUTER WALLS (22w x 20d, door at front-center) ===
  // Back wall: split into segments leaving gap for bedroom window
  // Window centered in bedroom (x:-11~-3), center at x=-7, width 3.2 → x:-8.6 to x:-5.4
  homeGroup.add(pos(bx(2.4,3.5,.2,W),-9.8,1.75,-10));  // left of window (x:-11 to -8.6)
  homeGroup.add(pos(bx(3.2,.3,.2,W),-7,3.4,-10));       // above window
  homeGroup.add(pos(bx(3.2,.7,.2,W),-7,.35,-10));        // below window
  homeGroup.add(pos(bx(16.4,3.5,.2,W),2.8,1.75,-10));   // right of window (x:-5.4 to 11)
  homeGroup.add(pos(bx(.2,3.5,20,W),-11,1.75,0));
  homeGroup.add(pos(bx(.2,3.5,20,W),11,1.75,0));
  homeGroup.add(pos(bx(9,3.5,.2,W),-6.5,1.75,10));
  homeGroup.add(pos(bx(9,3.5,.2,W),6.5,1.75,10));

  // === LAYOUT: 一室一厅一厨一卫 ===
  // Bedroom: top-left (x:-11~-3, z:-10~0)
  // Living room: top-right + center (x:-3~11, z:-10~2) - LARGEST
  // Kitchen: bottom-left (x:-11~-3, z:0~10)
  // Bathroom: bottom-right corner (x:5~11, z:5~10)

  // Bedroom wall (x=-3, z=-10 to 0, doorway z=-2 to 0)
  homeGroup.add(pos(bx(.2,3.5,8,W),-3,1.75,-6));   // z=-10 to -2
  homeGroup.add(pos(bx(.2,1,2,W),-3,3,-1));          // above door

  // Kitchen wall (x=-3, z=0 to 10, doorway z=2 to 4)
  homeGroup.add(pos(bx(.2,3.5,1,W),-3,1.75,.5));    // z=0 to 1
  homeGroup.add(pos(bx(.2,3.5,5.5,W),-3,1.75,7.25));// z=4.5 to 10
  homeGroup.add(pos(bx(.2,1,2.5,W),-3,3,3));         // above door

  // Bathroom walls (corner room, with doorway in z=5 wall at x=6~8)
  homeGroup.add(pos(bx(1,3.5,.2,W),5.5,1.75,5));     // z=5 wall left section x=5~6
  homeGroup.add(pos(bx(2.5,3.5,.2,W),9.75,1.75,5));   // z=5 wall right section x=8.5~11
  homeGroup.add(pos(bx(2,1,.2,W),7,3,5));              // above bathroom door
  homeGroup.add(pos(bx(.2,3.5,4.5,W),5,1.75,7.25));   // x=5 wall, z=5~9.5

  // Kitchen-bedroom horizontal wall (z=0, full wall from x=-11 to x=-3, no door)
  homeGroup.add(pos(bx(8,3.5,.2,W),-7,1.75,0));

  // === BEDROOM (top-left) ===
  // Bed (detailed: frame with legs, headboard with panels, mattress, pillows with dents, blanket with folds)
  const bedG=new THREE.Group();
  // Frame base
  bedG.add(pos(bx(2.2,.08,3,WD),0,.1,0));
  // Frame side rails
  bedG.add(pos(bx(.08,.15,3,WD),-1.06,.12,0));
  bedG.add(pos(bx(.08,.15,3,WD),1.06,.12,0));
  // Frame end rail
  bedG.add(pos(bx(2.2,.15,.08,WD),0,.12,1.46));
  // Legs (4 tapered)
  for(let[lx,lz]of[[-1,1.4],[1,1.4],[-1,-1.4],[1,-1.4]]){
    bedG.add(pos(cy(.04,.06,.1,6,WD),lx,.05,lz));
  }
  // Headboard (tall vertical board with panel detail)
  bedG.add(pos(bx(2.2,.9,.08,WD),0,.6,-1.42));
  bedG.add(pos(bx(.9,.7,.04,0x7a5828),-.45,.6,-1.38)); // panel L
  bedG.add(pos(bx(.9,.7,.04,0x7a5828),.45,.6,-1.38));  // panel R
  // Mattress (thick, soft look)
  bedG.add(pos(bx(2,.2,2.8,0xf0e8d8),0,.25,0));
  // Mattress piping edge
  bedG.add(pos(bx(2,.02,2.8,0xe8dcc8),0,.35,0));
  // Pillows (plump, with indent)
  for(let px of[-.45,.45]){
    const pillow=new THREE.Group();
    pillow.add(pos(bx(.65,.12,.35,0xf5efe5),0,0,0));
    pillow.add(pos(bx(.55,.04,.28,0xeee8d8),0,.04,0)); // top surface
    pillow.add(pos(bx(.3,.02,.15,0xe0d8c8),0,.06,0));   // indent
    pillow.position.set(px,.38,-1.05);bedG.add(pillow);
  }
  // Blanket (folded, with wrinkle lines)
  const blanket=new THREE.Group();
  blanket.add(pos(bx(1.8,.08,1.8,0x3060a0),0,0,0));
  blanket.add(pos(bx(1.75,.03,1.75,0x2850a0),0,.04,0)); // top layer
  // Fold at top edge
  blanket.add(pos(bx(1.8,.1,.15,0x3868b0),0,.05,-.85));
  // Wrinkle lines
  for(let wz of[-.3,.1,.5]){
    blanket.add(pos(bx(1.2,.01,.02,0x2848a0),0,.06,wz));
  }
  blanket.position.set(0,.32,.35);bedG.add(blanket);
  bedG.position.set(-8,0,-8);homeGroup.add(bedG);

  // Nightstand (detailed: body, top surface, drawer with handle, lower shelf, lamp)
  const ns=new THREE.Group();
  ns.add(pos(bx(.5,.4,.4,WD),0,.2,0));           // body
  ns.add(pos(bx(.52,.03,.42,0x8a6830),0,.41,0)); // top surface (darker)
  ns.add(pos(bx(.42,.14,.02,0xa08040),0,.28,.2)); // upper drawer
  ns.add(pos(bx(.04,.03,.04,0x888888,{m:.4}),0,.28,.22)); // upper knob
  ns.add(pos(bx(.42,.14,.02,0xa08040),0,.12,.2)); // lower drawer
  ns.add(pos(bx(.04,.03,.04,0x888888,{m:.4}),0,.12,.22)); // lower knob
  // Legs
  for(let[lx,lz]of[[-.2,-.15],[.2,-.15],[-.2,.15],[.2,.15]]){
    ns.add(pos(bx(.04,.04,.04,WD),lx,.02,lz));
  }
  ns.position.set(-5.8,0,-9.2);homeGroup.add(ns);

  // Lamp (detailed: weighted base, chrome pole, fabric shade with ribs, bulb glow)
  const lampG=new THREE.Group();
  lampG.add(pos(cy(.1,.12,.03,10,0x444444,{m:.3}),0,.015,0)); // heavy base
  lampG.add(pos(cy(.04,.04,.02,8,0x555555,{m:.3}),0,.035,0)); // base ring
  lampG.add(pos(cy(.015,.015,.45,6,0xaaaaaa,{m:.5}),0,.26,0)); // chrome pole
  // Shade (truncated cone shape using multiple rings)
  const shadeG=new THREE.Group();
  shadeG.add(pos(cy(.08,.14,.16,12,0xf0e0c8),0,0,0)); // shade body
  shadeG.add(pos(cy(.08,.08,.01,12,0xe8d8c0),0,.08,0)); // top rim
  shadeG.add(pos(cy(.14,.14,.01,12,0xe8d8c0),0,-.08,0)); // bottom rim
  // Shade ribs
  for(let a=0;a<6;a++){
    const r=a*Math.PI/3;
    const rib=bx(.005,.15,.005,0xd8c8b0);
    rib.position.set(Math.cos(r)*.11,0,Math.sin(r)*.11);shadeG.add(rib);
  }
  shadeG.position.set(0,.56,0);lampG.add(shadeG);
  lampG.position.set(-5.8,.42,-9.2);homeGroup.add(lampG);
  const lampLight=pl(homeGroup,C.warm,.35,4,-5.8,.95,-9.2);
  addI(homeGroup,lampG.children[0],'智能台灯','💡','按E开关灯','home',()=>{
    const on=lampLight.intensity>.1;lampLight.intensity=on?0:.35;
    notify('💡',on?'灯已关闭':'灯已开启');
  });

  // === WINDOW (centered in bedroom back wall, embedded in wall at z=-10) ===
  const winX=-7,winY=2.05,winZ=-9.95;

  // Window frame (white, 3w x 2.4h, flush with wall)
  homeGroup.add(pos(bx(3.2,.08,.08,0xf0ece0),winX,winY+1.2,winZ));   // top
  homeGroup.add(pos(bx(3.2,.08,.08,0xf0ece0),winX,winY-1.2,winZ));   // bottom
  homeGroup.add(pos(bx(.08,2.4,.08,0xf0ece0),winX-1.56,winY,winZ));  // left
  homeGroup.add(pos(bx(.08,2.4,.08,0xf0ece0),winX+1.56,winY,winZ));  // right
  // Horizontal bar (center divider)
  homeGroup.add(pos(bx(3,.04,.04,0xf0ece0),winX,winY,winZ));

  // Sky background (behind wall, larger than window to avoid gaps)
  const skyCanvas=document.createElement('canvas');skyCanvas.width=512;skyCanvas.height=384;
  const skyCtx2=skyCanvas.getContext('2d');
  // Morning sky gradient
  const grad=skyCtx2.createLinearGradient(0,0,0,384);
  grad.addColorStop(0,'#4a9ae0');grad.addColorStop(.3,'#6ab8f0');grad.addColorStop(.55,'#88d4ff');grad.addColorStop(.7,'#b0e8ff');grad.addColorStop(1,'#d0f0ff');
  skyCtx2.fillStyle=grad;skyCtx2.fillRect(0,0,512,384);
  // Clouds (multiple, varied)
  skyCtx2.fillStyle='rgba(255,255,255,.7)';
  [[80,60,55,28],[200,90,48,24],[340,50,60,30],[450,80,40,20],[150,130,35,18]].forEach(([cx,cy2,rx,ry])=>{
    skyCtx2.beginPath();skyCtx2.ellipse(cx,cy2,rx,ry,0,0,Math.PI*2);skyCtx2.fill();
  });
  skyCtx2.fillStyle='rgba(255,255,255,.5)';
  [[120,75,35,16],[250,65,30,14],[380,95,28,12],[60,110,25,12]].forEach(([cx,cy2,rx,ry])=>{
    skyCtx2.beginPath();skyCtx2.ellipse(cx,cy2,rx,ry,0,0,Math.PI*2);skyCtx2.fill();
  });
  // Distant trees/hills on horizon
  skyCtx2.fillStyle='#5aaa4a';
  for(let tx=0;tx<512;tx+=8){
    const th=15+Math.sin(tx*.03)*8+Math.random()*6;
    skyCtx2.fillRect(tx,280-th,10,th+20);
  }
  // Ground hint
  skyCtx2.fillStyle='#6ab848';skyCtx2.fillRect(0,290,512,94);
  skyCtx2.fillStyle='#5aa838';skyCtx2.fillRect(0,300,512,84);
  const skyTex2=new THREE.CanvasTexture(skyCanvas);skyTex2.minFilter=THREE.LinearFilter;
  const skyPlane=new THREE.Mesh(new THREE.PlaneGeometry(4,3),new THREE.MeshBasicMaterial({map:skyTex2}));
  skyPlane.position.set(winX,winY,winZ-.1);homeGroup.add(skyPlane);

  // Glass (just inside wall)
  homeGroup.add(pos(bx(2.9,2.2,.02,0x88ccee,{transparent:true,opacity:.08}),winX,winY,winZ-.03));

  // Window sill
  homeGroup.add(pos(bx(3.3,.07,.18,0xf0ece0),winX,winY-1.23,winZ+.08));

  // Flower pots on sill
  for(let i=0;i<3;i++){
    const fx=winX-.8+i*.8;
    homeGroup.add(pos(cy(.06,.07,.08,6,0xaa6633),fx,winY-1.15,winZ+.12));
    homeGroup.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.045,6,6),lmt([0xdd4444,0xff8833,0xffcc22][i])),fx,winY-1.06,winZ+.12));
    homeGroup.add(pos(cy(.008,.008,.07,4,0x44aa33),fx,winY-1.1,winZ+.12));
  }

  // Curtain rod (horizontal, thin, light color)
  const rodZ=-9.75;
  const curtainRod=cy(.015,.015,3.6,8,0xd0c8b8);
  curtainRod.rotation.z=Math.PI/2; // rotate to horizontal
  curtainRod.position.set(winX,winY+1.3,rodZ);
  homeGroup.add(curtainRod);
  homeGroup.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.025,6,6),lmt(0xd0c8b8)),winX-1.8,winY+1.3,rodZ));
  homeGroup.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.025,6,6),lmt(0xd0c8b8)),winX+1.8,winY+1.3,rodZ));

  // Curtains (golden, CLOSED, slightly in front of window — z=-9.65)
  const curtainZ=-9.65;
  const curtainL=bx(1.55,2.4,.04,0xf0cc66);
  curtainL.position.set(winX-.78,winY,curtainZ);homeGroup.add(curtainL);
  const curtainR=bx(1.55,2.4,.04,0xf0cc66);
  curtainR.position.set(winX+.78,winY,curtainZ);homeGroup.add(curtainR);
  const tieL=cy(.02,.02,.06,6,0xaa5533);tieL.position.set(winX-1.7,winY-.2,curtainZ);tieL.visible=false;homeGroup.add(tieL);
  const tieR=cy(.02,.02,.06,6,0xaa5533);tieR.position.set(winX+1.7,winY-.2,curtainZ);tieR.visible=false;homeGroup.add(tieR);

  homeGroup.userData={curtainL,curtainR,tieL,tieR,winX,skyCtx:skyCtx2,skyTex:skyTex2,skyCanvas};

  // Wardrobe (detailed: body + doors + handles)
  const ward=new THREE.Group();
  ward.add(pos(bx(1.2,1.9,.5,0xc8a050),0,.95,0));
  ward.add(pos(bx(.02,1.7,.01,0xaa8844),0,.95,.26));  // door line
  ward.add(pos(bx(.04,.12,.04,0x888888,{m:.4}),-.15,1,.27)); // handle L
  ward.add(pos(bx(.04,.12,.04,0x888888,{m:.4}),.15,1,.27));  // handle R
  ward.position.set(-10.3,0,-9.2);homeGroup.add(ward);

  // Bedroom rug (larger, at foot of bed)
  homeGroup.add(pos(bx(3,.02,2,0xc8a078),-7.5,.07,-5.5));

  pl(homeGroup,C.warm,.1,5,-7,3.2,-7);

  // === LIVING ROOM (top-right, largest) ===
  // TV on back wall (detailed: thin frame + stand legs)
  const tvG=new THREE.Group();tvG.userData.hcDevice='电视';
  tvG.add(pos(bx(3,1.8,.06,0x1a1a1a),0,1.1,0));      // frame
  tvG.add(pos(bx(.08,.25,.3,0x333333),-.6,.15,0));     // leg L
  tvG.add(pos(bx(.08,.25,.3,0x333333),.6,.15,0));      // leg R
  const tvScr=bx(2.8,1.6,.03,C.screen,{e:C.glow,ei:.15});tvScr.position.set(0,1.1,.04);tvG.add(tvScr);
  homeGroup.userData.continuityTV=tvScr;tvScr.userData.hcScreen='tv';tvScr.material.map=tvCanvasTex;tvScr.material.emissive=new THREE.Color(0xffffff);tvScr.material.emissiveMap=tvCanvasTex;tvScr.material.emissiveIntensity=.5;tvScr.material.needsUpdate=true;
  tvG.position.set(3,0,-9.6);homeGroup.add(tvG);

  // TV stand (detailed: shelf + compartments)
  const tvStand=new THREE.Group();
  tvStand.add(pos(bx(2.8,.08,.5,WD),0,.35,0));        // top
  tvStand.add(pos(bx(2.8,.08,.5,WD),0,.04,0));        // bottom
  tvStand.add(pos(bx(.06,.27,.48,WD),-.9,.2,0));      // divider L
  tvStand.add(pos(bx(.06,.27,.48,WD),.9,.2,0));       // divider R
  tvStand.add(pos(bx(.06,.27,.48,WD),0,.2,0));        // divider M
  tvStand.position.set(3,0,-9.3);homeGroup.add(tvStand);

  tvCasting=false;
  // TV trigger near sofa
  const tvTrigger=bx(.1,.1,.1,0x000000);tvTrigger.visible=false;tvTrigger.position.set(3,.5,-6);homeGroup.add(tvTrigger);
  addI(homeGroup,tvTrigger,'电视','📺','按E操作电视','home',()=>{
    const eng=window.NarrativeDemo&&window.NarrativeDemo.engine;
    const isEvening=eng&&eng.chapters[eng.currentChapter]&&eng.chapters[eng.currentChapter].id==='evening-home';
    if(isEvening){
      // Evening: just turn on TV to watch
      tvAnimating=false;
      drawTVEvening();
      notify('📺','电视已打开 - 正在播放晚间电视剧');
      // Camera stays at TV for the rest of the evening scene (no return)
      startCameraFocus({x:3,y:1.5,z:-7},{x:3,y:1.1,z:-9.5},999);
    }else{
      // Morning: cast phone to TV
      if(!tvCasting){
        tvCasting=true;tvAnimating=true;
        createFlowLine(new THREE.Vector3(player.x,1,player.z),new THREE.Vector3(3,1.1,-9.55),1.2);
        notify('📺','手机画面已投屏到电视');
        completeTask('tv-cast');
        // Camera focus on TV (BGM keeps playing)
        startCameraFocus({x:3,y:1.5,z:-7},{x:3,y:1.1,z:-9.5},3);
      }
    }
  });

  // Sofa (detailed: wooden frame, individual seat cushions, back cushions, arms with padding, throw pillows)
  const sofaG=new THREE.Group();
  // Wooden frame
  sofaG.add(pos(bx(3,.1,1,WD),0,.05,0));
  sofaG.add(pos(bx(3,.04,.06,WD),0,.12,-.47)); // front rail
  sofaG.add(pos(bx(3,.04,.06,WD),0,.12,.47));  // back rail
  // Frame legs (tapered, wooden)
  for(let[lx,lz]of[[-1.35,-.4],[1.35,-.4],[-1.35,.4],[1.35,.4]]){
    sofaG.add(pos(cy(.03,.04,.1,6,WD),lx,.05,lz));
  }
  // Individual seat cushions (3 sections with gaps)
  for(let i=-1;i<=1;i++){
    const cush=new THREE.Group();
    cush.add(pos(bx(.85,.16,.75,C.sofa),0,0,0));
    cush.add(pos(bx(.78,.02,.68,0x78b878),0,.09,0)); // top highlight (smaller, on top)
    cush.position.set(i*.92,.22,-.02);sofaG.add(cush);
  }
  // Back cushions (3 sections, taller)
  for(let i=-1;i<=1;i++){
    const bc=new THREE.Group();
    bc.add(pos(bx(.82,.32,.11,C.sofa),0,0,0));
    bc.add(pos(bx(.74,.26,.02,0x78b878),0,0,.06)); // front face (offset forward)
    bc.position.set(i*.92,.42,.38);sofaG.add(bc);
  }
  // Arms (rounded top, with padding)
  for(let side of[-1,1]){
    const arm=new THREE.Group();
    arm.add(pos(bx(.18,.28,.85,C.sofa),0,.05,0));     // arm body
    arm.add(pos(bx(.16,.04,.8,0x78b878),0,.2,0));     // arm top pad
    arm.position.set(side*1.45,.18,0);sofaG.add(arm);
  }
  // Throw pillows (with detail)
  const tp1=new THREE.Group();
  tp1.add(pos(bx(.28,.24,.08,0xcc4040),0,0,0));
  tp1.add(pos(bx(.22,.18,.02,0xdd5050),0,0,.04)); // front pattern
  tp1.add(pos(bx(.08,.08,.01,0xee6060),0,0,.05)); // center diamond
  tp1.position.set(-1,.42,.28);tp1.rotation.y=.15;sofaG.add(tp1);
  const tp2=new THREE.Group();
  tp2.add(pos(bx(.28,.24,.08,0x4070c0),0,0,0));
  tp2.add(pos(bx(.22,.18,.02,0x5080d0),0,0,.04));
  tp2.add(pos(bx(.08,.08,.01,0x6090e0),0,0,.05));
  tp2.position.set(1,.42,.28);tp2.rotation.y=-.1;sofaG.add(tp2);
  sofaG.position.set(3,0,-5);homeGroup.add(sofaG);

  const woman=buildSeatedNPC(C.skinF,C.hairF,C.shirtF,C.shirtF,'long');
  homeGroup.userData.continuityPeople=[woman];
  woman.position.set(3.5,.3,-5);woman.rotation.y=Math.PI;woman.scale.set(1,1,1);homeGroup.add(woman);

  // Coffee table (detailed: glass top, metal frame, lower shelf, magazine, remote)
  const ct=new THREE.Group();
  // Metal frame
  for(let[lx,lz]of[[-.5,-.22],[.5,-.22],[-.5,.22],[.5,.22]]){
    ct.add(pos(cy(.02,.02,.32,6,0x888888,{m:.4}),lx,.16,lz)); // legs
  }
  ct.add(pos(bx(1,.02,.02,0x888888,{m:.4}),0,.32,-.22)); // front rail
  ct.add(pos(bx(1,.02,.02,0x888888,{m:.4}),0,.32,.22));  // back rail
  // Glass top
  ct.add(pos(bx(1.2,.03,.6,0x88bbcc,{transparent:true,opacity:.2,m:.2}),0,.33,0));
  // Top surface (thin wood veneer)
  ct.add(pos(bx(1.15,.015,.55,WD),0,.34,0));
  // Lower shelf
  ct.add(pos(bx(1,.03,.45,WD),0,.1,0));
  // Magazine on shelf
  ct.add(pos(bx(.2,.01,.15,0xdd4444),-.2,.12,0));
  ct.add(pos(bx(.2,.01,.15,0x4488cc),.1,.13,0));
  // Remote control on top
  ct.add(pos(bx(.12,.015,.04,0x333333),-.3,.36,.1));
  ct.add(pos(bx(.02,.005,.02,0xdd3333),-.32,.37,.1)); // power button
  ct.position.set(3,0,-7.2);homeGroup.add(ct);

  // Carpet
  homeGroup.add(pos(bx(4,.025,3,C.carpet),3,.08,-7));

  // Child + toys
  const child2=buildChildNPC();homeGroup.userData.continuityPeople.push(child2);child2.position.set(2,0,-7.5);child2.rotation.y=.5;homeGroup.add(child2);
  for(let i=0;i<5;i++){homeGroup.add(pos(bx(.1,.1,.1,[0xdd3322,0x3366cc,0xf0c020,0x22aa44,0xff6600][i]),3.5+i*.2,.08,-8))}

  // Smart speaker (on TV stand)
  const spk=new THREE.Group();
  spk.add(pos(cy(.1,.12,.22,10,C.appDark),0,.11,0));
  spk.add(pos(cy(.11,.11,.02,12,C.orange,{e:C.orange,ei:.4}),0,.23,0));
  homeGroup.userData.continuitySpeaker=spk;spk.userData.hcDevice='语音助手音箱';
  spk.position.set(4.5,.38,-9.3);homeGroup.add(spk);
  addI(homeGroup,spk.children[0],'语音助手音箱','🔊','对语音助手说话','home',()=>{
    notify('🔊','"语音助手，打开客厅灯"',{contextHint:'语音控制全屋智能设备，也可以播放音乐、查天气、设闹钟'});
    spk.children[1].material.emissiveIntensity=1;
    setTimeout(()=>{spk.children[1].material.emissiveIntensity=.4},2000);
  });

  // Bookshelf
  const bs=new THREE.Group();
  bs.add(pos(bx(.5,1.8,1.2,WD),0,.9,0));
  for(let y of[.4,.8,1.2]){
    bs.add(pos(bx(.45,.04,1.1,WD),0,y,0));            // shelves
    // Books
    for(let bx2=-0.4;bx2<.4;bx2+=.12){
      const bookC=[0xdd3322,0x3366cc,0x22aa44,0xf0c020,0xcc44aa][Math.floor(Math.random()*5)];
      bs.add(pos(bx(.08,.15+Math.random()*.05,.06,bookC),bx2,y+.1,Math.random()*.2-.1));
    }
  }
  bs.position.set(10.3,0,-6);homeGroup.add(bs);

  // Floor lamp
  const flamp=new THREE.Group();
  flamp.add(pos(cy(.08,.1,.04,8,C.appDark),0,.02,0));
  flamp.add(pos(cy(.02,.02,1.1,6,C.appDark),0,.57,0));
  flamp.add(pos(bx(.22,.12,.22,0xf8e8d0,{e:C.warm,ei:.25}),0,1.18,0));
  flamp.position.set(8,0,-9);homeGroup.add(flamp);
  pl(homeGroup,C.warm,.15,3,8,1.3,-9);

  // Plant
  homeGroup.add(pos(cy(.1,.13,.25,8,0x8B4513),-2,.12,-8));
  homeGroup.add(pos(bx(.45,.45,.45,0x22aa22),-2,.4,-8));

  pl(homeGroup,C.warm,.2,7,3,3.2,-6);

  // === KITCHEN (bottom-left: x:-11~-3, z:0~10) ===
  // L-shaped counter (along left wall + back)
  homeGroup.add(pos(bx(.6,.8,4,C.wood),-10.4,.4,3));  // left wall counter
  homeGroup.add(pos(bx(4,.8,.55,C.wood),-8.5,.4,.3)); // back counter

  // Cooktop (on back counter)
  homeGroup.add(pos(bx(.8,.04,.45,0x2a2a2a),-7.5,.82,.3));
  for(let[bx2,bz]of[[-.15,-.08],[.15,-.08],[-.15,.08],[.15,.08]]){
    homeGroup.add(pos(cy(.05,.05,.01,10,0x444444),-7.5+bx2,.84,.3+bz));
  }

  // Range hood
  homeGroup.add(pos(bx(.9,.3,.45,C.appDark),-7.5,2.5,.3));

  // Sink (on left counter)
  homeGroup.add(pos(bx(.4,.06,.35,0xaaaaaa,{m:.3}),-10.4,.83,2));

  // Fridge (detailed: body + handles + door line)
  const fridgeG=new THREE.Group();
  fridgeG.add(pos(bx(.75,1.9,.55,C.appliance),0,.95,0));
  fridgeG.add(pos(bx(.7,.02,.01,C.appDark),0,.7,.28));  // door line
  fridgeG.add(pos(cy(.015,.015,.5,6,C.appDark),.32,1.2,.28)); // handle top
  fridgeG.add(pos(cy(.015,.015,.35,6,C.appDark),.32,.4,.28)); // handle bottom
  fridgeG.position.set(-10,0,6);homeGroup.add(fridgeG);
  addI(homeGroup,fridgeG.children[0],'智能冰箱','🧊','查看冰箱状态','home',()=>{
    notify('🧊','冰箱温度 3°C · 运行正常',{contextHint:'冰箱屏幕显示温度和食材保鲜状态'});
  });

  // Dining table + chairs (detailed)
  const dt=new THREE.Group();
  dt.add(pos(bx(1.6,.06,.9,C.wood),0,.65,0));         // top
  for(let[lx,lz]of[[-.65,-.35],[.65,-.35],[-.65,.35],[.65,.35]]){
    dt.add(pos(bx(.06,.6,.06,C.wood),lx,.32,lz));     // legs
  }
  dt.position.set(-7,0,5);homeGroup.add(dt);
  for(let[dx,dz]of[[-.5,-.7],[.5,-.7],[-.5,.7],[.5,.7]]){
    const ch=new THREE.Group();
    ch.add(pos(bx(.3,.04,.3,C.chair),0,.35,0));        // seat
    ch.add(pos(bx(.3,.35,.04,C.chair),0,.55,-.13));    // back
    for(let[cx,cz]of[[-.1,-.1],[.1,-.1],[-.1,.1],[.1,.1]]){
      ch.add(pos(bx(.03,.3,.03,C.chair),cx,.15,cz));  // legs
    }
    ch.position.set(-7+dx,0,5+dz);homeGroup.add(ch);
  }

  pl(homeGroup,C.warm,.12,5,-7,3.2,4);

  // === BATHROOM (bottom-right corner: x:5~11, z:5~10) ===
  // Soft blue/white tile floor
  homeGroup.add(pos(bx(5.5,.04,4.5,C.bathFloor),8,.08,7.5));
  // Tile accent strip on walls (lower half)
  homeGroup.add(pos(bx(5.5,1.2,.04,C.bathTile),8,0.6,5.05));  // front wall tiles
  homeGroup.add(pos(bx(.04,1.2,4.5,C.bathTile),10.95,0.6,7.5)); // right wall tiles

  // Toilet (rounded, detailed)
  const toilet=new THREE.Group();
  toilet.add(pos(cy(.18,.2,.25,10,0xf0f0f0),0,.12,0));       // base
  toilet.add(pos(cy(.16,.17,.04,10,0xf0f0f0),0,.27,0));       // rim
  toilet.add(pos(cy(.14,.14,.02,10,0xe8e8f0),0,.29,0));       // seat
  toilet.add(pos(bx(.3,.3,.05,0xf0f0f0),0,.4,-.15));          // tank
  toilet.add(pos(cy(.02,.02,.06,6,0xcccccc,{m:.3}),0,.5,-.12)); // flush handle
  toilet.position.set(10,0,8.5);homeGroup.add(toilet);
  // Toilet paper holder
  homeGroup.add(pos(bx(.04,.04,.12,0xcccccc,{m:.2}),10.7,.6,8.5));
  homeGroup.add(pos(cy(.04,.04,.08,8,0xf0f0f0),10.7,.6,8.3));

  // Sink vanity (rounded basin on cabinet)
  const sinkV=new THREE.Group();
  sinkV.add(pos(bx(.6,.55,.4,0xf0f0f0),0,.28,0));            // cabinet
  sinkV.add(pos(bx(.55,.02,.38,0xe8e0d8),0,.56,0));           // countertop
  // Basin (bowl shape)
  sinkV.add(pos(cy(.15,.18,.08,12,0xf8f8f8),0,.58,0));        // basin outer
  sinkV.add(pos(cy(.12,.12,.06,12,0xf0f0f8),0,.6,0));         // basin inner
  // Faucet
  sinkV.add(pos(cy(.015,.015,.12,6,0xcccccc,{m:.4}),0,.62,-.12));
  sinkV.add(pos(bx(.03,.02,.08,0xcccccc,{m:.4}),0,.72,-.08)); // spout
  // Cabinet doors
  sinkV.add(pos(bx(.25,.4,.02,0xe8e0d8),-.13,.28,.2));
  sinkV.add(pos(bx(.25,.4,.02,0xe8e0d8),.13,.28,.2));
  sinkV.add(pos(cy(.015,.015,.02,6,0xcccccc,{m:.3}),-.13,.3,.22)); // knob L
  sinkV.add(pos(cy(.015,.015,.02,6,0xcccccc,{m:.3}),.13,.3,.22));  // knob R
  sinkV.position.set(8,0,9.3);homeGroup.add(sinkV);

  // Round mirror with frame + lights
  const mirrorG=new THREE.Group();
  mirrorG.add(pos(cy(.25,.25,.02,20,0xd0c8c0),0,0,0));       // frame
  mirrorG.add(pos(cy(.22,.22,.015,20,0xdde8f0,{m:.3}),0,0,.01)); // mirror glass
  // Vanity lights
  mirrorG.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.04,8,8),lmt(0xfff8e0,{e:0xfff8e0,ei:.3})),-.28,0,.02));
  mirrorG.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.04,8,8),lmt(0xfff8e0,{e:0xfff8e0,ei:.3})),.28,0,.02));
  mirrorG.position.set(8,1.3,9.88);homeGroup.add(mirrorG);

  // Towel shelf with rolled towels
  const towelShelf=new THREE.Group();
  towelShelf.add(pos(bx(.5,.03,.2,0xc8a468),0,0,0));          // shelf
  towelShelf.add(pos(bx(.04,.15,.04,0xc8a468),-.22,-.08,0));   // bracket L
  towelShelf.add(pos(bx(.04,.15,.04,0xc8a468),.22,-.08,0));    // bracket R
  // Rolled towels
  towelShelf.add(pos(cy(.06,.06,.18,8,0xf0f0f0),-.12,.08,0));
  towelShelf.add(pos(cy(.06,.06,.18,8,0xd0e8f0),.05,.08,0));
  towelShelf.add(pos(cy(.05,.05,.16,8,0xf0e8e0),.2,.07,0));
  towelShelf.position.set(5.5,1.5,9.5);homeGroup.add(towelShelf);

  // Shower area (glass partition + shower head)
  homeGroup.add(pos(bx(.04,2,1.5,0x88ccee,{transparent:true,opacity:.15}),6,1,8));
  // Shower head
  homeGroup.add(pos(cy(.015,.015,.5,6,0xcccccc,{m:.3}),5.5,2.2,7));
  homeGroup.add(pos(cy(.06,.06,.02,8,0xcccccc,{m:.3}),5.5,2.2,6.75));
  // Shampoo bottles on shelf
  const shelfB=new THREE.Group();
  shelfB.add(pos(bx(.3,.02,.1,0xcccccc),0,0,0));
  shelfB.add(pos(cy(.025,.025,.08,6,0xf0a0b0),-.08,.04,0));   // pink bottle
  shelfB.add(pos(cy(.02,.02,.1,6,0xa0d0f0),.05,.05,0));       // blue bottle
  shelfB.add(pos(cy(.03,.03,.06,6,0xf0e8a0),.12,.03,0));      // yellow jar
  shelfB.position.set(5.3,1.2,7);homeGroup.add(shelfB);

  // Bath mat
  homeGroup.add(pos(bx(.6,.02,.4,0xf0e8e0),7.5,.1,8.5));

  // Small plant
  homeGroup.add(pos(cy(.05,.06,.06,6,0xc8a468),9.5,.1,6));
  homeGroup.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.06,6,6),lmt(0x5aaa4a)),9.5,.2,6));

  // Rubber duck
  const duck=new THREE.Group();
  duck.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.04,8,8),lmt(0xf0d040)),0,0,0)); // body
  duck.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.025,8,8),lmt(0xf0d040)),0,.04,.03)); // head
  duck.add(pos(bx(.02,.01,.02,0xf0a030),0,.04,.05)); // beak
  duck.position.set(7,.12,7.5);homeGroup.add(duck);

  // Washer (detailed with more parts)
  const washer=new THREE.Group();
  washer.add(pos(bx(.65,.7,.52,C.washer),0,.35,0));           // body
  washer.add(pos(bx(.67,.04,.54,0xd8d0c8),0,.71,0));          // top surface
  const drumRing=new THREE.Mesh(new THREE.RingGeometry(.1,.15,14),lmt(C.appDark,{side:THREE.DoubleSide}));
  drumRing.position.set(0,.38,.27);washer.add(drumRing);
  const drumGlass=new THREE.Mesh(new THREE.CircleGeometry(.1,14),lmt(0x88bbdd,{transparent:true,opacity:.3,side:THREE.DoubleSide}));
  drumGlass.position.set(0,.38,.27);washer.add(drumGlass);
  washer.add(pos(bx(.5,.06,.02,C.appDark),0,.66,.26));        // control panel
  washer.add(pos(cy(.02,.02,.015,8,0xcccccc,{m:.3}),.15,.66,.27)); // dial
  washer.add(pos(cy(.02,.02,.015,8,0xcccccc,{m:.3}),-.15,.66,.27)); // dial 2
  washer.add(pos(bx(.06,.02,.02,0x44aa44,{e:0x44aa44,ei:.3}),0,.66,.27)); // LED
  // Laundry basket next to washer
  washer.add(pos(cy(.15,.18,.2,8,0xc8a468),.5,.1,0));
  washer.add(pos(bx(.12,.04,.08,0x88bbdd),.5,.22,0));         // clothes peeking out
  washer.position.set(6,0,6);homeGroup.add(washer);
  addI(homeGroup,washer.children[0],'智能洗衣机','🫧','启动洗衣','home',()=>{
    notify('🫧','洗衣机已启动 · 预计45分钟完成',{contextHint:'出门后可在手机智能家居App远程查看洗衣进度'});
  });

  pl(homeGroup,C.cool,.15,4,8,3.2,7.5);
  pl(homeGroup,C.warm,.1,3,8,1.5,9.3); // vanity light

  // === FRONT DOOR (larger, with frame, lock integrated) ===
  // Door frame
  homeGroup.add(pos(bx(.15,2.8,.15,WD),-.9,1.4,9.9));  // left frame
  homeGroup.add(pos(bx(.15,2.8,.15,WD),.9,1.4,9.9));   // right frame
  homeGroup.add(pos(bx(1.95,.15,.15,WD),0,2.85,9.9));   // top frame

  // Door panel (wider, taller)
  const doorPanel=bx(1.6,2.6,.08,0x8B6B3E);
  doorPanel.position.set(0,1.35,9.88);homeGroup.add(doorPanel);

  // Door details: panels
  homeGroup.add(pos(bx(1.2,.9,.02,0x7a5c30),0,2.1,9.93));  // upper panel
  homeGroup.add(pos(bx(1.2,.9,.02,0x7a5c30),0,.9,9.93));   // lower panel

  // Door handle + lock (right side)
  homeGroup.add(pos(bx(.12,.04,.06,0x888888,{m:.4}),-.55,1.3,9.94)); // handle
  const lockFace=bx(.08,.12,.03,0x333333,{m:.3});
  lockFace.position.set(-.55,1.5,9.94);homeGroup.add(lockFace);
  // Lock LED indicator
  homeGroup.add(pos(bx(.03,.03,.01,0x44ff44,{e:0x44ff44,ei:.3}),-.55,1.55,9.96));

  // Peephole
  homeGroup.add(pos(cy(.025,.025,.02,8,0x222222,{m:.4}),0,1.8,9.94));

  // Wall fill around door (close the gap between door frame and the 9-unit wall segments)
  // Front wall segments are at x:-6.5 (width 9, so x:-11 to -2) and x:6.5 (width 9, so x:2 to 11)
  // Door frame is x:-0.9 to 0.9, so fill x:-2 to -0.9 and x:0.9 to 2
  homeGroup.add(pos(bx(1.1,3.5,.2,W),-1.45,1.75,10));  // left of door
  homeGroup.add(pos(bx(1.1,3.5,.2,W),1.45,1.75,10));   // right of door
  homeGroup.add(pos(bx(1.8,.5,.2,W),0,3.25,10));        // above door

  // Shoe rack beside door
  const shoeRack=new THREE.Group();
  shoeRack.add(pos(bx(.8,.5,.3,WD),0,.25,0));
  shoeRack.add(pos(bx(.75,.04,.28,WD),0,.15,0));  // shelf
  // Shoes
  shoeRack.add(pos(bx(.12,.06,.18,0x333333),-.2,.04,.05));
  shoeRack.add(pos(bx(.12,.06,.18,0x333333),-.05,.04,.05));
  shoeRack.add(pos(bx(.12,.06,.18,0xcc4444),.15,.04,.05));
  shoeRack.add(pos(bx(.12,.06,.18,0xcc4444),.3,.04,.05));
  shoeRack.position.set(2.5,0,9.3);homeGroup.add(shoeRack);

  // Coat hooks on wall beside door
  for(let i=0;i<3;i++){
    homeGroup.add(pos(bx(.04,.04,.08,0x888888,{m:.3}),-2.5+i*.3,1.6,9.8));
  }

  // Welcome mat
  homeGroup.add(pos(bx(1.2,.02,.6,0x886644),0,.04,9.2));

  // Combined door interactable (lock + exit in one)
  addI(homeGroup,doorPanel,'出门','🚪','按E出门','home',()=>{
    createRipple(new THREE.Vector3(0,1.3,9.88),3);
    doTransition('street');
  });

  // Vacuum
  const vac=cy(.2,.2,.06,14,C.appliance);vac.position.set(9,.04,-2);homeGroup.add(vac);
  homeGroup.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.025,6,6),lmt(C.orange,{e:C.orange,ei:.5})),9,.08,-1.8));
  let vacMoving=false,vacAngle=0;
  addI(homeGroup,vac,'扫地机器人','🤖','语音启动清扫','home',()=>{
    notify('🤖','"语音助手，开始扫地" · 扫地机器人已启动');
    if(!vacMoving){
      vacMoving=true;
      const startX=vac.position.x,startZ=vac.position.z;
      vacAngle=0;
      const vacMove=setInterval(()=>{
        if(!vacMoving){clearInterval(vacMove);return}
        vacAngle+=.03;
        // Clamp to living room bounds (x:0~10, z:-9~-1)
        vac.position.x=Math.max(0,Math.min(10,startX+Math.sin(vacAngle)*1.2));
        vac.position.z=Math.max(-9,Math.min(-1,startZ+Math.cos(vacAngle*1.3)*.8));
      },50);
      setTimeout(()=>{vacMoving=false},15000); // stop after 15s
    }
  });

  // Ceiling lights (point lights only, no visible boxes)
  for(let[lx,lz]of[[-7,-5],[3,-6],[-7,4],[8,7.5]]){
    pl(homeGroup,C.warm,.08,4,lx,3.2,lz);
  }

  scene.add(homeGroup);
}


// === CAR INSIDE SCENE (智能汽车 cockpit - beige leather, floating screen) ===
let carScreenMode=0;
function buildCarInside(){
  carInsideGroup=new THREE.Group();
  const leatherC=0xd0c0a8;
  const metalTrim=mt(0x888480,{m:.4,r:.3});

  // === CABIN SHELL ===
  carInsideGroup.add(pos(bx(4,.04,2.8,0x1a1818,{r:.9}),0,-.02,0)); // floor
  carInsideGroup.add(pos(bx(3.6,.03,2.2,0xd0c8c0,{r:.85}),0,1.6,-.15)); // ceiling

  // === WINDSHIELD + SKY ===
  const ws=bx(3.4,.03,1.6,0x6a8aa8,{transparent:true,opacity:.12});
  ws.position.set(0,1.3,-1.4);ws.rotation.x=.3;carInsideGroup.add(ws);
  const skyCvs=document.createElement('canvas');skyCvs.width=512;skyCvs.height=256;
  const skyC=skyCvs.getContext('2d');
  const sg=skyC.createLinearGradient(0,0,0,256);
  sg.addColorStop(0,'#1a2848');sg.addColorStop(.4,'#3a5878');sg.addColorStop(.55,'#6a8aa8');sg.addColorStop(1,'#4a6878');
  skyC.fillStyle=sg;skyC.fillRect(0,0,512,256);
  for(let i=0;i<30;i++){skyC.fillStyle=`rgba(255,220,150,${.2+Math.random()*.3})`;skyC.fillRect(Math.random()*512,120+Math.random()*20,2+Math.random()*3,1+Math.random()*4)}
  const skyTex=new THREE.CanvasTexture(skyCvs);
  const skyMat=new THREE.MeshBasicMaterial({map:skyTex});
  // Front sky
  const skyP=new THREE.Mesh(new THREE.PlaneGeometry(6,2.5),skyMat);
  skyP.position.set(0,1.35,-2.5);carInsideGroup.add(skyP);
  // Left sky
  const skyL=new THREE.Mesh(new THREE.PlaneGeometry(5,2.5),skyMat.clone());
  skyL.position.set(-3,1.35,0);skyL.rotation.y=Math.PI/2;carInsideGroup.add(skyL);
  // Right sky
  const skyR=new THREE.Mesh(new THREE.PlaneGeometry(5,2.5),skyMat.clone());
  skyR.position.set(3,1.35,0);skyR.rotation.y=-Math.PI/2;carInsideGroup.add(skyR);
  // Rear sky
  const skyB=new THREE.Mesh(new THREE.PlaneGeometry(6,2.5),skyMat.clone());
  skyB.position.set(0,1.35,2.5);skyB.rotation.y=Math.PI;carInsideGroup.add(skyB);

  // === DASHBOARD — 智能汽车 style ===
  // Lower dash body (dark, sweeping)
  carInsideGroup.add(pos(bx(4.2,.35,.65,0x1a1818,{r:.6}),0,.38,-1.3));
  // Upper dash surface
  carInsideGroup.add(pos(bx(4.2,.06,.5,0x1e1c1a,{r:.7}),0,.58,-1.2));
  // Dash top (narrow ledge)
  carInsideGroup.add(pos(bx(4.2,.02,.15,0x222020,{r:.7}),0,.62,-.98));

  // === HORIZON SCREEN (flat wide strip on dash top) ===
  const hBezel=bx(3.2,.13,.025,0x080808);hBezel.position.set(0,.67,-.94);carInsideGroup.add(hBezel);
  // Screen content plane slightly in front of bezel to avoid z-fighting
  // (drawn after canvas setup below)
  const horizCvs=document.createElement('canvas');horizCvs.width=1200;horizCvs.height=160;
  const horizCtx=horizCvs.getContext('2d');
  // Draw horizon screen content
  function drawHorizonScreen(){
    const c=horizCtx,w=1200,h=160;
    // Base dark background
    c.fillStyle='#06080c';c.fillRect(0,0,w,h);

    // === LEFT SECTION: Speed & Drive Info ===
    const lgL=c.createLinearGradient(0,0,380,0);
    lgL.addColorStop(0,'#0a0e18');lgL.addColorStop(.5,'#101828');lgL.addColorStop(1,'#06080c');
    c.fillStyle=lgL;c.fillRect(0,0,380,h);
    // Speed number
    c.fillStyle='#ffffff';c.font='700 64px sans-serif';c.textAlign='center';c.fillText('60',120,95);
    c.fillStyle='rgba(255,255,255,.4)';c.font='300 16px sans-serif';c.fillText('km/h',120,120);
    // Speed limit indicator
    c.strokeStyle='rgba(255,80,80,.5)';c.lineWidth=2;c.beginPath();c.arc(220,70,18,0,Math.PI*2);c.stroke();
    c.fillStyle='rgba(255,80,80,.7)';c.font='bold 16px sans-serif';c.fillText('80',220,76);
    // Drive mode
    c.fillStyle='rgba(255,255,255,.3)';c.font='12px sans-serif';c.fillText('舒适模式',310,50);
    // Range bar
    c.fillStyle='rgba(255,255,255,.08)';c.fillRect(260,70,100,6);
    c.fillStyle='#44cc88';c.fillRect(260,70,78,6);
    c.fillStyle='rgba(255,255,255,.5)';c.font='12px sans-serif';c.fillText('520km',310,100);

    // === CENTER SECTION: Gear & Status ===
    const lgC=c.createLinearGradient(420,0,780,0);
    lgC.addColorStop(0,'#06080c');lgC.addColorStop(.3,'#10142a');lgC.addColorStop(.5,'#181838');lgC.addColorStop(.7,'#10142a');lgC.addColorStop(1,'#06080c');
    c.fillStyle=lgC;c.fillRect(420,0,360,h);
    // Gear indicator with purple glow
    const gx=600,gy=72;
    // Purple arc glow
    c.shadowColor='#8855cc';c.shadowBlur=20;
    c.strokeStyle='rgba(136,85,204,.6)';c.lineWidth=3;
    c.beginPath();c.arc(gx,gy,30,Math.PI*.7,Math.PI*2.3);c.stroke();
    c.shadowBlur=0;
    // Gear letter
    c.fillStyle='#c8aaee';c.font='bold 36px sans-serif';c.fillText('P',gx,gy+12);
    // Gear options
    c.fillStyle='rgba(255,255,255,.2)';c.font='14px sans-serif';
    ['R','N','D'].forEach((g,i)=>{c.fillText(g,gx-60+i*60,gy+50)});
    c.fillStyle='rgba(136,85,204,.5)';c.fillText('P',gx+60,gy+50);

    // === RIGHT SECTION: Battery & Time ===
    const lgR=c.createLinearGradient(820,0,w,0);
    lgR.addColorStop(0,'#06080c');lgR.addColorStop(.5,'#0c1420');lgR.addColorStop(1,'#0a0e18');
    c.fillStyle=lgR;c.fillRect(820,0,380,h);
    // Battery icon
    c.fillStyle='rgba(68,204,136,.8)';c.fillRect(900,40,10,60);
    c.fillStyle='rgba(42,138,90,.8)';c.fillRect(900,40,10,20);
    c.fillStyle='rgba(68,204,136,.5)';c.fillRect(898,36,14,6);
    // Battery percentage
    c.fillStyle='#ffffff';c.font='bold 28px sans-serif';c.fillText('78',950,72);
    c.fillStyle='rgba(255,255,255,.4)';c.font='16px sans-serif';c.fillText('%',978,72);
    // Temperature
    c.fillStyle='rgba(255,255,255,.3)';c.font='14px sans-serif';c.fillText('24°C',950,105);
    // Time
    c.fillStyle='rgba(255,255,255,.6)';c.font='300 24px sans-serif';c.fillText('20:36',1100,70);
    // Date
    c.fillStyle='rgba(255,255,255,.2)';c.font='12px sans-serif';c.fillText('4月13日 周一',1100,100);
    // Signal icons
    c.fillStyle='rgba(255,255,255,.3)';c.font='12px sans-serif';c.fillText('📶  🔋',1100,130);

    // Subtle top/bottom border glow
    const borderGrad=c.createLinearGradient(0,0,0,4);
    borderGrad.addColorStop(0,'rgba(136,85,204,.3)');borderGrad.addColorStop(1,'rgba(0,0,0,0)');
    c.fillStyle=borderGrad;c.fillRect(0,0,w,4);
    const borderGrad2=c.createLinearGradient(0,h-4,0,h);
    borderGrad2.addColorStop(0,'rgba(0,0,0,0)');borderGrad2.addColorStop(1,'rgba(136,85,204,.15)');
    c.fillStyle=borderGrad2;c.fillRect(0,h-4,w,4);
  }
  drawHorizonScreen();
  const hTex=new THREE.CanvasTexture(horizCvs);hTex.minFilter=THREE.LinearFilter;
  const hScr=new THREE.Mesh(new THREE.PlaneGeometry(3,.11),new THREE.MeshBasicMaterial({map:hTex}));
  hScr.position.set(0,.67,-.925);carInsideGroup.add(hScr); // z offset from bezel to avoid z-fighting

  // === CENTER TOUCHSCREEN (16" separate tablet, mounted on console, tilted toward driver) ===
  // Screen mount/stand (rising from center console)
  carInsideGroup.add(pos(bx(.08,.2,.06,0x1a1818),0,.55,-.82));
  // Screen bezel (thin, dark)
  const ctrBezel=bx(1.1,.7,.025,0x0a0a0a,{r:.3});
  ctrBezel.position.set(.05,.78,-.78);ctrBezel.rotation.y=-.03;
  carInsideGroup.add(ctrBezel);
  // Main touchscreen (interactive)
  carScreenMesh=new THREE.Mesh(
    new THREE.PlaneGeometry(1.0,.62),
    new THREE.MeshStandardMaterial({map:carNavCanvasTex,emissive:new THREE.Color(0xffffff),emissiveMap:carNavCanvasTex,emissiveIntensity:.7,roughness:.12})
  );
  carScreenMesh.position.set(.05,.78,-.76);carScreenMesh.rotation.y=-.03;
  carInsideGroup.add(carScreenMesh);

  // === 智能汽车 STEERING WHEEL (two-spoke, flat-bottom, dark leather) ===
  const steerGroup=new THREE.Group();
  const steerLeather=new THREE.MeshStandardMaterial({color:0x1a1818,roughness:.6,metalness:0,side:THREE.DoubleSide});
  const steerMat=new THREE.MeshStandardMaterial({color:0x151515,roughness:.5,metalness:.02,side:THREE.DoubleSide});
  // Main ring (leather wrapped, thick)
  const steerRing=new THREE.Mesh(new THREE.TorusGeometry(.155,.026,14,48),steerLeather);
  steerGroup.add(steerRing);
  // Flat bottom bar
  const flatBar=new THREE.Mesh(new THREE.BoxGeometry(.24,.028,.028),steerMat);
  flatBar.position.set(0,-.133,0);steerGroup.add(flatBar);
  // Chrome accent on flat bottom
  const btmChrome=new THREE.Mesh(new THREE.BoxGeometry(.2,.006,.032),new THREE.MeshStandardMaterial({color:0x999999,metalness:.5,roughness:.2}));
  btmChrome.position.set(0,-.148,0);steerGroup.add(btmChrome);
  // Center hub (double layer, rotated to face driver like the ring)
  const hubOuter=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,.02,20),steerMat);
  hubOuter.rotation.x=Math.PI/2; // face same direction as torus ring
  steerGroup.add(hubOuter);
  const hubInner=new THREE.Mesh(new THREE.CylinderGeometry(.03,.03,.022,16),new THREE.MeshStandardMaterial({color:0x222222,roughness:.3}));
  hubInner.rotation.x=Math.PI/2;
  steerGroup.add(hubInner);
  // Two horizontal spokes with touch pads
  for(let side of[-1,1]){
    const spoke=new THREE.Mesh(new THREE.BoxGeometry(.08,.022,.022),steerMat);
    spoke.position.set(side*.1,0,0);steerGroup.add(spoke);
    // Touch pad (glossy)
    const pad=new THREE.Mesh(new THREE.BoxGeometry(.035,.014,.026),new THREE.MeshStandardMaterial({color:0x0a0a0a,roughness:.08,metalness:.05}));
    pad.position.set(side*.1,0,.013);steerGroup.add(pad);
    // Scroll wheel (on top of spoke, oriented along X)
    const scroll=new THREE.Mesh(new THREE.CylinderGeometry(.007,.007,.018,8),new THREE.MeshStandardMaterial({color:0x555555,metalness:.3,roughness:.3}));
    scroll.rotation.z=Math.PI/2;scroll.position.set(side*.1,.035,0);steerGroup.add(scroll);
  }
  steerGroup.rotation.x=-0.42;
  steerGroup.position.set(-.65,.74,-.65);
  carInsideGroup.add(steerGroup);

  // === SEATS (detailed: cushion sections, bolsters, stitching, headrest) ===
  for(let[sx,isDriver]of[[-.6,true],[.6,false]]){
    const seat=new THREE.Group();
    // Seat base frame
    seat.add(pos(bx(.52,.04,.58,0x2a2520),0,-.02,0));
    // Cushion (multi-section)
    seat.add(pos(bx(.48,.06,.52,0xd8c8b0,{r:.65}),0,.04,0));
    seat.add(pos(bx(.42,.03,.46,0xd4c4a8),0,.08,0)); // top surface
    // Cushion stitch lines
    for(let sz of[-.12,.12]){seat.add(pos(bx(.38,.005,.005,0xc0b098),0,.09,sz))}
    // Side bolsters (raised edges)
    for(let bx2 of[-.24,.24]){
      seat.add(pos(bx(.06,.1,.5,0xd0c0a8,{r:.7}),bx2,.08,0));
    }
    // Backrest
    seat.add(pos(bx(.46,.44,.06,0xd8c8b0,{r:.65}),0,.3,.28));
    seat.add(pos(bx(.4,.38,.02,0xd4c4a8),0,.3,.3)); // front face
    // Backrest stitch lines
    for(let sy of[-.08,.08]){seat.add(pos(bx(.34,.005,.005,0xc0b098),0,.3+sy,.31))}
    // Backrest side bolsters
    for(let bx2 of[-.22,.22]){
      seat.add(pos(bx(.06,.35,.08,0xd0c0a8,{r:.7}),bx2,.3,.26));
    }
    // Headrest
    seat.add(pos(bx(.2,.12,.06,0xd8c8b0,{r:.65}),0,.58,.28));
    seat.add(pos(bx(.16,.08,.02,0xd4c4a8),0,.58,.3)); // front
    // Headrest posts
    for(let hx of[-.06,.06]){seat.add(pos(cy(.01,.01,.06,6,0x888888,{m:.4}),hx,.5,.28))}
    // Seatbelt buckle (driver side)
    if(isDriver){
      seat.add(pos(bx(.03,.08,.02,0xcc3333),-.28,.15,.15)); // red buckle
      seat.add(pos(bx(.025,.04,.015,0x888888,{m:.4}),-.28,.08,.15)); // metal part
    }
    seat.position.set(sx,.18,.35);seat.userData.continuitySeat=isDriver?'driver':'passenger';(carInsideGroup.userData.continuityFrontSeats ||= []).push(seat);
    carInsideGroup.add(seat);
  }

  // === CENTER CONSOLE (detailed: body, armrest, cup holders, gear, charging pad, storage) ===
  const console=new THREE.Group();
  console.add(pos(bx(.38,.28,1.2,0xd0c0a8,{r:.65}),0,.2,-.1));
  // Armrest pad with stitch
  console.add(pos(bx(.36,.06,.42,0xd8c8b0,{r:.6}),0,.36,.2));
  console.add(pos(bx(.3,.005,.36,0xc0b098),0,.39,.2)); // stitch line
  // Armrest hinge line
  console.add(pos(bx(.36,.005,.02,0xb0a090),0,.34,.0));
  // Cup holders (detailed rings)
  for(let cz of[-.15,-.35]){
    const cup=new THREE.Mesh(new THREE.RingGeometry(.04,.055,12),mt(0x3a3530,{side:THREE.DoubleSide}));
    cup.rotation.x=-Math.PI/2;cup.position.set(0,.36,cz);console.add(cup);
    // Inner ring
    const inner=new THREE.Mesh(new THREE.RingGeometry(.025,.035,12),mt(0x2a2520,{side:THREE.DoubleSide}));
    inner.rotation.x=-Math.PI/2;inner.position.set(0,.355,cz);console.add(inner);
  }
  // Gear selector
  const gearKnob=new THREE.Mesh(new THREE.SphereGeometry(.025,8,8),metalTrim);
  gearKnob.position.set(0,.38,-.55);console.add(gearKnob);
  // Gear indicator (P R N D)
  console.add(pos(bx(.06,.015,.12,0x1a1a1a),0,.36,-.55));
  // Wireless charging pad
  console.add(pos(bx(.25,.015,.15,0x2a2520,{r:.6}),0,.36,-.7));
  // Charging coil indicator
  console.add(pos(cy(.03,.03,.005,12,0x333333),0,.37,-.7));
  // Small storage cubby
  console.add(pos(bx(.15,.08,.1,0x222222),0,.3,-.85));
  console.position.set(0,0,.1);
  carInsideGroup.add(console);

  // === HIDDEN VENT SLOT ===
  carInsideGroup.add(pos(bx(2.8,.004,.015,0x1a1818),0,.58,-.98));

  // === GLASS ROOF ===
  carInsideGroup.add(pos(bx(3,.015,1.6,0x4a6878,{transparent:true,opacity:.08}),0,1.61,-.2));

  // === PHONE on wireless charger ===
  const phoneInCar=bx(.065,.11,.012,0x222222,{r:.4});
  phoneInCar.position.set(0,.39,-.6);phoneInCar.rotation.x=-.1;
  carInsideGroup.add(phoneInCar);
  const phoneScr=bx(.055,.09,.005,C.screen,{e:C.glow,ei:.3});
  phoneScr.position.set(0,.4,-.59);phoneScr.rotation.x=-.1;
  carInsideGroup.add(phoneScr);

  // === DOORS + WINDOWS + PILLARS (integrated structure) ===
  for(let side of[-1,1]){
    const dx=side*1.85;
    // Door panel (lower half only, below window line)
    carInsideGroup.add(pos(bx(.05,.55,1.8,0x1e1c1a,{r:.65}),dx,.28,-.1));
    // Leather insert on door
    carInsideGroup.add(pos(bx(.04,.2,1.2,leatherC,{r:.7}),dx,.4,-.05));
    // Armrest
    carInsideGroup.add(pos(bx(.06,.035,.5,leatherC,{r:.6}),dx,.48,.1));
    // Door handle
    carInsideGroup.add(pos(bx(.015,.025,.12,0x888480,{m:.4}),dx,.48,.3));
    // Ambient light strip on door
    const dls=cy(.003,.003,1.4,6,C.orange,{e:C.orange,ei:.35});
    dls.rotation.z=Math.PI/2;dls.rotation.y=Math.PI/2;dls.position.set(dx,.56,-.1);carInsideGroup.add(dls);
    // Window glass (thin, transparent, from door top to roof)
    carInsideGroup.add(pos(bx(.015,.5,1.6,0x6a8aa8,{transparent:true,opacity:.1}),dx,.82,-.1));
  }

  // === AMBIENT LIGHTING ===
  const dStrip=cy(.004,.004,3,6,C.orange,{e:C.orange,ei:.5});
  dStrip.rotation.z=Math.PI/2;dStrip.position.set(0,.58,-.94);carInsideGroup.add(dStrip);
  for(let dx of[-1.83,1.83]){
    const ds=cy(.003,.003,1.5,6,C.orange,{e:C.orange,ei:.35});
    ds.rotation.z=Math.PI/2;ds.rotation.y=Math.PI/2;ds.position.set(dx,.58,-.1);carInsideGroup.add(ds);
  }

  // === REARVIEW MIRROR ===
  const mirrorArm=bx(.03,.1,.03,0x3a3530,{r:.6});mirrorArm.position.set(-.2,1.55,-1.2);carInsideGroup.add(mirrorArm);
  const mirrorBody=rbox(.2,.09,.04,0x2a2520,{r:.5});mirrorBody.position.set(-.2,1.45,-1.2);carInsideGroup.add(mirrorBody);

  // === INTERACTABLES ===
  addI(carInsideGroup,carScreenMesh,'中控屏','🖥️','按E切换：妙享桌面 / 导航','carInside',()=>{
    carScreenMode=(carScreenMode%3)+1;
    if(carScreenMode===1){carNavAnimating=false;drawCarDesktop(0);createFlowLine(new THREE.Vector3(0,.4,-.59),new THREE.Vector3(.08,.88,-.86),1);notify('🖥️','妙享桌面 - 手机画面同步到车机')}
    else if(carScreenMode===2){carNavAnimating=true;notify('🗺️','导航模式')}
    else{carScreenMode=0;carNavAnimating=false;drawCarScreenOff();notify('🖥️','屏幕已关闭')}
  });

  addI(carInsideGroup,steerRing,'方向盘','🎮','方控接电话','carInside',()=>{
    carNavAnimating=false;musicAnimating=false;voiceAnimating=false; // stop other animations
    drawCallScreen();
    carNavCanvasTex.needsUpdate=true;
    notify('📞','微信来电 - 按方向盘按键接听');
    setTimeout(()=>{const c=carNavCtx,w=carNavCanvas._lw||carNavCanvas.width,h=carNavCanvas._lh||carNavCanvas.height;c.fillStyle='#1a2a1a';c.fillRect(0,0,w,h);c.fillStyle='#22cc44';c.font='16px sans-serif';c.textAlign='center';c.fillText('📞 通话中 00:03',w/2,h/2);carNavCanvasTex.needsUpdate=true},1500);
    setTimeout(()=>{if(carScreenMode===2)drawCarNav(clock.elapsedTime);else if(carScreenMode===1)drawCarDesktop(0);else drawCarScreenOff()},4000);
  });

  addI(carInsideGroup,phoneInCar,'手机','📱','按E打开手机','carInside',()=>openPhone());

  const exitArea=bx(.25,.5,.7,0x333333,{transparent:true,opacity:.03});exitArea.position.set(2,.8,.3);carInsideGroup.add(exitArea);
  addI(carInsideGroup,exitArea,'下车','🚪','按E下车','carInside',()=>{
    const eng=window.NarrativeDemo&&window.NarrativeDemo.engine;
    const isCommute=eng&&eng.chapters[eng.currentChapter]&&eng.chapters[eng.currentChapter].id==='commute-car';
    doTransition(isCommute?'office':'street');
  });

  // === LIGHTING ===
  pl(carInsideGroup,0xf0e8d8,.5,5,0,1.6,0); // ceiling warm
  pl(carInsideGroup,0x88aacc,.35,4,.05,1.2,-.96); // screen glow
  pl(carInsideGroup,0xf0e8d8,.2,3,-1.5,1.1,0); // left ambient
  pl(carInsideGroup,0xf0e8d8,.2,3,1.5,1.1,0); // right ambient
  pl(carInsideGroup,0xf0e8d8,.15,2,0,.5,.3); // footwell

  scene.add(carInsideGroup);
}


// === OFFICE SCENE (micro-clay style) ===
function buildOffice(){
  officeGroup=new THREE.Group();
  const fl=legoPlate(22,18,C.offFloor,.8);fl.position.y=-.04;officeGroup.add(fl);
  // Outer walls
  officeGroup.add(pos(bx(22,4,.3,C.offWall),0,2,-9));
  officeGroup.add(pos(bx(.3,4,18,C.offWall),-11,2,0));
  officeGroup.add(pos(bx(.3,4,18,C.offWall),11,2,0));
  officeGroup.add(pos(bx(9,4,.3,C.offWall),-6.5,2,9));
  officeGroup.add(pos(bx(9,4,.3,C.offWall),6.5,2,9));
  // Fill wall around door (gap x:-2 to 2, door x:-0.6 to 0.6)
  officeGroup.add(pos(bx(1.4,4,.3,C.offWall),-1.3,2,9));   // left of door
  officeGroup.add(pos(bx(1.4,4,.3,C.offWall),1.3,2,9));    // right of door
  officeGroup.add(pos(bx(1.2,1.5,.3,C.offWall),0,3.25,9)); // above door

  // === DIVIDING WALL: Meeting room (left) | Open office (right) ===
  // Wall at x=-3, z=-9 to 9, with glass doorway z=-2 to 0
  officeGroup.add(pos(bx(.15,4,7,C.offWall),-3,2,-5.5));   // z=-9 to -2
  officeGroup.add(pos(bx(.15,4,7,C.offWall),-3,2,5.5));    // z=2 to 9
  officeGroup.add(pos(bx(.15,1.2,2,C.offWall),-3,3.4,-1)); // above doorway
  // Glass partition (decorative)
  officeGroup.add(pos(bx(.06,2.5,1.8,0x88bbcc,{transparent:true,opacity:.15}),-3,1.25,-1));

  // ============================================
  // === MEETING ROOM (left: x:-11 to -3) ===
  // ============================================

  // Conference table (centered in meeting room at x=-7, z=-1)
  const confTable=bx(3.5,.08,1.6,C.desk,{r:.7});confTable.position.set(-7,.74,-1);officeGroup.add(confTable);
  for(let[cx,cz]of[[-1.5,-.65],[1.5,-.65],[-1.5,.65],[1.5,.65]]){
    officeGroup.add(pos(cy(.05,.06,.7,6,C.desk,{r:.7}),-7+cx,.37,-1+cz));
  }

  // Meeting TV (large, on back wall) with canvas texture
  const meetCvs=document.createElement('canvas');meetCvs.width=800;meetCvs.height=440;
  const meetCtx=meetCvs.getContext('2d');meetCtx.scale(2,2);
  const meetTex=new THREE.CanvasTexture(meetCvs);
  meetTex.minFilter=THREE.LinearFilter;meetTex.magFilter=THREE.LinearFilter;
  // Default: off
  meetCtx.fillStyle='#0a0a14';meetCtx.fillRect(0,0,400,220);
  meetCtx.fillStyle='#222';meetCtx.font='14px sans-serif';meetCtx.textAlign='center';meetCtx.fillText('会议大屏',200,110);
  meetTex.needsUpdate=true;

  const meetFrame=bx(3.5,2,.08,0x2a2a2a,{r:.5});meetFrame.position.set(-7,2.2,-8.7);officeGroup.add(meetFrame);
  const meetDisp=new THREE.Mesh(new THREE.PlaneGeometry(3.3,1.8),new THREE.MeshBasicMaterial({map:meetTex}));
  meetDisp.position.set(-7,2.2,-8.65);officeGroup.add(meetDisp);

  function drawMeetPPT(){
    const c=meetCtx,w=400,h=220;
    // Slide background (white with blue accent)
    c.fillStyle='#ffffff';c.fillRect(0,0,w,h);
    // Top accent bar
    c.fillStyle='#FF6900';c.fillRect(0,0,w,6);
    // Title
    c.fillStyle='#222';c.font='bold 20px sans-serif';c.textAlign='left';c.fillText('Q4 产品规划汇报',30,40);
    // Subtitle
    c.fillStyle='#888';c.font='12px sans-serif';c.fillText('体验设计团队 · 2026年4月',30,60);
    // Divider
    c.fillStyle='#eee';c.fillRect(30,70,w-60,1);
    // Bullet points
    c.fillStyle='#333';c.font='13px sans-serif';
    const items=['✦ 人车家全生态互联覆盖率提升至 85%','✦ HyperConnect 2.0 跨端协议升级','✦ 新增 15+ 智能场景联动模板','✦ 车机-手机无感连接延迟 < 200ms'];
    items.forEach((txt,i)=>{c.fillText(txt,40,95+i*24)});
    // Chart area (simple bar chart)
    c.fillStyle='#f8f8f8';c.fillRect(250,85,130,110);
    c.fillStyle='#ddd';c.font='9px sans-serif';c.textAlign='center';c.fillText('互联设备增长',315,98);
    const bars=[{h:40,c:'#FF6900',l:'Q1'},{h:55,c:'#ff8533',l:'Q2'},{h:65,c:'#ffaa66',l:'Q3'},{h:85,c:'#FF6900',l:'Q4'}];
    bars.forEach((b,i)=>{
      c.fillStyle=b.c;c.fillRect(265+i*28,190-b.h,20,b.h);
      c.fillStyle='#666';c.font='8px sans-serif';c.fillText(b.l,275+i*28,200);
    });
    // Page number
    c.fillStyle='#bbb';c.font='10px sans-serif';c.textAlign='right';c.fillText('3 / 12',w-20,h-8);
    // Casting indicator
    c.fillStyle='rgba(255,105,0,.9)';c.font='bold 9px sans-serif';c.textAlign='left';c.fillText('📱 投屏中 - 本人手机',10,h-8);
    meetTex.needsUpdate=true;
  }

  // Trigger point at the table
  const meetTrigger=bx(.3,.3,.3,0x000000);meetTrigger.visible=false;meetTrigger.position.set(-7,.5,-1);officeGroup.add(meetTrigger);
  addI(officeGroup,meetTrigger,'会议大屏','📊','按E投屏到会议大屏','office',()=>{
    createFlowLine(new THREE.Vector3(-7,1,-1),new THREE.Vector3(-7,2.2,-8.65),1.2);
    notify('📊','手机画面已无线投屏到会议大屏');
    setTimeout(()=>drawMeetPPT(),800);
    // Update clock to 6:00 PM (meeting done, time to go home)
    if(window._setOfficeClock)window._setOfficeClock(18,0);
    // Camera focus on meeting screen
    startCameraFocus({x:-7,y:2.2,z:-5},{x:-7,y:2.2,z:-8.65},3);
  });

  // Meeting chairs (6 chairs: 3 on each long side of table)
  // Left side (x=-9.2), facing right (+x toward table)
  for(let cz of[-2,-.8,.4]){
    const mc=new THREE.Group();
    mc.add(pos(cy(.18,.18,.02,5,C.chair,{m:.2}),0,.18,0));
    mc.add(pos(cy(.03,.03,.18,6,C.chair,{m:.2}),0,.28,0));
    const seat=new THREE.Mesh(new THREE.SphereGeometry(.2,8,6),mt(C.chair,{r:.7}));
    seat.scale.set(1,.35,1);seat.position.y=.42;mc.add(seat);
    const back=new THREE.Mesh(new THREE.SphereGeometry(.16,8,6),mt(C.chair,{r:.7}));
    back.scale.set(1,1.2,.3);back.position.set(-.18,.65,0);mc.add(back);
    mc.position.set(-9.2,0,cz);officeGroup.add(mc);
  }
  // Right side (x=-4.8), facing left (-x toward table)
  for(let cz of[-2,-.8,.4]){
    const mc=new THREE.Group();
    mc.add(pos(cy(.18,.18,.02,5,C.chair,{m:.2}),0,.18,0));
    mc.add(pos(cy(.03,.03,.18,6,C.chair,{m:.2}),0,.28,0));
    const seat=new THREE.Mesh(new THREE.SphereGeometry(.2,8,6),mt(C.chair,{r:.7}));
    seat.scale.set(1,.35,1);seat.position.y=.42;mc.add(seat);
    const back=new THREE.Mesh(new THREE.SphereGeometry(.16,8,6),mt(C.chair,{r:.7}));
    back.scale.set(1,1.2,.3);back.position.set(.18,.65,0);mc.add(back);
    mc.position.set(-4.8,0,cz);officeGroup.add(mc);
  }

  // Meeting room NPCs (4 colleagues seated around table)
  const meetNpcColors=[[0x6aaa88,0x4a6a5a],[0xc08868,0x8a6050],[0x88a0c0,0x5a7090],[0xc0a070,0x8a7050]];
  // Left side (facing right toward table center)
  for(let i=0;i<2;i++){
    const npc=buildSeatedNPC(C.skin,meetNpcColors[i][0],meetNpcColors[i][0],meetNpcColors[i][1],i===0?'short':'long');
    npc.position.set(-9.2,.3,[-2,-.8][i]);
    npc.rotation.y=Math.PI/2; // face +x (toward table)
    officeGroup.add(npc);
  }
  // Right side (facing left toward table center)
  for(let i=0;i<2;i++){
    const npc=buildSeatedNPC(C.skinF,meetNpcColors[i+2][0],meetNpcColors[i+2][0],meetNpcColors[i+2][1],i===0?'long':'short');
    npc.position.set(-4.8,.3,[-.8,.4][i]);
    npc.rotation.y=-Math.PI/2; // face -x (toward table)
    officeGroup.add(npc);
  }

  // Whiteboard in meeting room
  const wbFrame=bx(2.5,1.6,.1,C.appDark);wbFrame.position.set(-7,1.8,3);officeGroup.add(wbFrame);
  const wbSurface=bx(2.2,1.3,.05,0xf5f5f0);wbSurface.position.set(-7,1.8,3.06);officeGroup.add(wbSurface);

  // ============================================
  // === OPEN OFFICE (right: x:-3 to 11) ===
  // ============================================

  // Helper: create a workstation (desk + monitor + chair)
  function makeWorkstation(x,z,facingZ,hasNPC){
    const ws=new THREE.Group();
    const fz=facingZ>0?1:-1;
    // Desk (detailed: top with edge banding, cable grommet, legs with crossbar)
    ws.add(pos(bx(2,.06,1,C.desk,{r:.7}),0,.74,0));
    ws.add(pos(bx(2,.02,.04,0x8a7040),0,.76,.48*fz)); // front edge band
    ws.add(pos(bx(2,.02,.04,0x8a7040),0,.76,-.48*fz)); // back edge band
    // Cable grommet
    ws.add(pos(cy(.04,.04,.02,10,0x555555,{m:.2}),-.6,.76,-.3*fz));
    // Legs with crossbar
    for(let[dx,dz]of[[-.85,-.42],[.85,-.42],[-.85,.42],[.85,.42]]){
      ws.add(pos(cy(.03,.04,.72,6,0x888888,{m:.3}),dx,.37,dz));
    }
    ws.add(pos(bx(1.7,.03,.03,0x888888,{m:.3}),0,.15,-.42)); // crossbar
    ws.add(pos(bx(1.7,.03,.03,0x888888,{m:.3}),0,.15,.42));
    // Monitor (with thin bezel, stand arm)
    ws.add(pos(cy(.04,.08,.03,8,C.appDark,{m:.3}),0,.78,.44*fz)); // base
    ws.add(pos(cy(.02,.02,.28,6,C.appDark,{m:.3}),0,.92,.44*fz)); // neck
    const mf=bx(1.4,.85,.04,0x222228,{r:.5});mf.position.set(0,1.45,.48*fz);ws.add(mf);
    // Thin bezel frame
    ws.add(pos(bx(1.42,.02,.02,0x333338),0,1.88,.48*fz)); // top bezel
    ws.add(pos(bx(1.42,.02,.02,0x333338),0,1.03,.48*fz)); // bottom bezel
    const ms=bx(1.3,.75,.03,C.screen,{e:C.glow,ei:.12});ms.position.set(0,1.45,.5*fz);ws.add(ms);
    // Keyboard (with key rows)
    const kbG=new THREE.Group();
    kbG.add(pos(bx(.5,.015,.18,0x3a3a3a,{r:.5}),0,0,0));
    for(let r=0;r<3;r++){for(let k=0;k<10;k++){
      kbG.add(pos(bx(.035,.008,.03,0x505050),-.2+k*.042,.01,-.05+r*.04));
    }}
    kbG.position.set(0,.76,0);ws.add(kbG);
    // Mouse + pad
    ws.add(pos(bx(.25,.004,.2,0x2a2a40,{r:.8}),.55,.75,.05));
    const mouseG=new THREE.Group();
    mouseG.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.035,8,6),mt(0x444448,{r:.5})),0,0,0));
    mouseG.children[0].scale.set(1,.35,1.2);
    mouseG.add(pos(bx(.008,.004,.015,0x555555),0,.015,-.015)); // scroll
    mouseG.position.set(.55,.77,.05);ws.add(mouseG);
    // Desk items
    ws.add(pos(cy(.035,.035,.07,8,0xeeeeee),-.65,.8,-.05)); // mug
    ws.add(pos(cy(.03,.03,.004,8,0x885533),-.65,.835,-.05)); // coffee
    // Desk lamp (small)
    ws.add(pos(cy(.03,.04,.02,8,0x444444,{m:.2}),.7,.76,.2));
    ws.add(pos(cy(.008,.008,.2,6,0x555555,{m:.3}),.7,.87,.2));
    ws.add(pos(bx(.1,.015,.08,0xf0e8d0,{e:0xf0e8d0,ei:.1}),.7,.97,.2));

    // Chair (detailed: 5-star base, gas lift, seat, back, armrests)
    const ch=new THREE.Group();
    // 5-star base
    for(let a=0;a<5;a++){
      const angle=a*Math.PI*2/5;
      const arm2=bx(.04,.02,.18,C.chair,{m:.2});
      arm2.position.set(Math.cos(angle)*.12,.01,Math.sin(angle)*.12);
      arm2.rotation.y=-angle;ch.add(arm2);
      // Caster wheel
      ch.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.02,6,6),mt(0x333333,{m:.2})),Math.cos(angle)*.2,.02,Math.sin(angle)*.2));
    }
    ch.add(pos(cy(.025,.025,.22,6,0x555555,{m:.3}),0,.14,0)); // gas lift
    // Seat
    const cSeat=new THREE.Mesh(new THREE.SphereGeometry(.25,10,6),mt(C.chair,{r:.7}));
    cSeat.scale.set(1.1,.25,1);cSeat.position.y=.38;ch.add(cSeat);
    // Back
    const cBack=new THREE.Mesh(new THREE.SphereGeometry(.2,10,8),mt(C.chair,{r:.7}));
    cBack.scale.set(1,1.4,.25);cBack.position.set(0,.7,-.18*fz);ch.add(cBack);
    // Armrests
    for(let ax of[-.22,.22]){
      ch.add(pos(cy(.015,.015,.15,6,C.chair,{m:.2}),ax,.3,-.05*fz));
      ch.add(pos(bx(.04,.02,.12,0x444444),ax,.38,-.05*fz));
    }
    ch.position.set(0,0,-.65*fz);
    ws.add(ch);

    // NPC colleague
    if(hasNPC){
      const colors=[[0x4080c0,0x3060a0],[0xc06040,0xa05030],[0x40a060,0x308050]];
      const ci=Math.floor(Math.random()*3);
      const npc=buildSeatedNPC(C.skinF,0x4a3020,colors[ci][0],colors[ci][1],'short');
      npc.position.set(0,.35,-.55*fz);
      npc.rotation.y=fz>0?0:Math.PI;
      npc.scale.set(1,1,1);
      ws.add(npc);
    }

    ws.position.set(x,0,z);
    officeGroup.add(ws);
    return ms;
  }

  // 4 workstations in 2x2 grid layout
  // Row 1 (back, facing +z toward center): x=2 and x=7
  // Row 2 (front, facing -z toward back wall): x=2 and x=7
  const ws1Scr=makeWorkstation(2,-5,-1,true);   // colleague 1 (back-left)
  const ws2Scr=makeWorkstation(7,-5,-1,true);   // colleague 2 (back-right)
  const ws3Scr=makeWorkstation(2,-1,-1,true);   // colleague 3 (front-left)
  const playerScr=makeWorkstation(7,-1,-1,false); // player's desk (front-right, empty)

  // Player's desk - single "sit down" trigger (no individual device interactables)
  const playerDeskTrigger=bx(.5,.5,.5,0x000000);playerDeskTrigger.visible=false;
  playerDeskTrigger.position.set(7,.5,-.2);officeGroup.add(playerDeskTrigger);
  addI(officeGroup,playerDeskTrigger,'坐下办公','💺','按E坐到工位','office',()=>doTransition('deskInside'));

  // Meeting room TV is still interactable from the office
  // (user walks into meeting room to use it)

  // === SHARED AMENITIES ===
  // Water cooler (detailed)
  const cooler=new THREE.Group();
  cooler.add(pos(bx(.35,.85,.3,0xdddddd),0,.42,0)); // body
  cooler.add(pos(bx(.37,.03,.32,0xcccccc),0,.85,0)); // top rim
  cooler.add(pos(cy(.12,.12,.35,8,0x88bbdd,{transparent:true,opacity:.4}),0,1.05,0)); // water bottle
  cooler.add(pos(cy(.1,.1,.02,8,0x88bbdd),0,.87,0)); // bottle base
  cooler.add(pos(bx(.05,.04,.03,0xdd4444),-.1,.65,.16)); // hot tap
  cooler.add(pos(bx(.05,.04,.03,0x4488dd),.1,.65,.16));  // cold tap
  cooler.add(pos(bx(.2,.12,.08,0xcccccc),0,.2,.12));     // drip tray
  cooler.position.set(-1,0,7);officeGroup.add(cooler);

  // Wall clock (flat disc on wall, facing into room)
  const clockG=new THREE.Group();
  const faceMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.5,side:THREE.DoubleSide});
  const face=new THREE.Mesh(new THREE.CircleGeometry(.25,32),faceMat);
  clockG.add(face);
  const rim=new THREE.Mesh(new THREE.RingGeometry(.24,.26,32),new THREE.MeshStandardMaterial({color:0x333333,roughness:.3,side:THREE.DoubleSide}));
  clockG.add(rim);
  // Hour markers
  for(let h=0;h<12;h++){
    const a=-h*Math.PI/6+Math.PI/2;
    const mx=Math.cos(a)*.2,my=Math.sin(a)*.2;
    const marker=bx(.015,.04,.005,0x333333);
    marker.position.set(mx,my,.005);marker.rotation.z=a-Math.PI/2;
    clockG.add(marker);
  }
  // Hour hand (pivot at bottom — geometry offset so rotation.z rotates around base)
  const hHand=bx(.012,.12,.005,0x222222);
  hHand.geometry.translate(0,.06,0); // move pivot to bottom
  hHand.position.set(0,0,.006);
  clockG.add(hHand);
  // Minute hand
  const mHand=bx(.007,.16,.005,0x222222);
  mHand.geometry.translate(0,.08,0);
  mHand.position.set(0,0,.007);
  clockG.add(mHand);
  // Center dot
  const cDot=new THREE.Mesh(new THREE.CircleGeometry(.015,12),new THREE.MeshBasicMaterial({color:0xff3333}));
  cDot.position.z=.008;clockG.add(cDot);
  clockG.position.set(8,2.8,-8.78);
  officeGroup.add(clockG);

  // Function to set clock time (hour 0-12, minute 0-60)
  function setClockTime(hour,minute){
    const hAngle=-(hour%12+minute/60)*Math.PI/6; // 12=top, clockwise
    const mAngle=-minute*Math.PI/30;
    hHand.rotation.z=hAngle;
    mHand.rotation.z=mAngle;
  }
  setClockTime(10,0); // default: 10:00
  window._setOfficeClock=setClockTime;

  // Notice board (cork board with pinned notes)
  const boardG=new THREE.Group();
  boardG.add(pos(bx(1.8,1.2,.04,0xc8a060),0,0,0)); // cork
  boardG.add(pos(bx(1.85,.04,.06,0x666666),0,.6,0)); // frame top
  boardG.add(pos(bx(1.85,.04,.06,0x666666),0,-.6,0)); // frame bottom
  boardG.add(pos(bx(.04,1.2,.06,0x666666),-.9,0,0)); // frame left
  boardG.add(pos(bx(.04,1.2,.06,0x666666),.9,0,0));  // frame right
  // Pinned notes
  const noteColors=[0xffee55,0xff8866,0x88ccff,0x88ff88,0xffaacc];
  for(let i=0;i<5;i++){
    const nx=-.6+i*.3+Math.random()*.1,ny=-.2+Math.random()*.4;
    boardG.add(pos(bx(.2,.15,.005,noteColors[i]),nx,ny,.025));
    boardG.add(pos(cy(.01,.01,.015,6,0xdd3333),nx,ny+.06,.03)); // pin
  }
  boardG.position.set(4,2.2,-8.8);officeGroup.add(boardG);

  // Bookshelf near meeting room entrance
  const shelfG=new THREE.Group();
  shelfG.add(pos(bx(.4,1.6,.3,0x8a7050),0,.8,0)); // body
  for(let sy of[.3,.7,1.1]){
    shelfG.add(pos(bx(.38,.02,.28,0x7a6040),0,sy,0)); // shelf
    // Books
    for(let bk=-.14;bk<.14;bk+=.04){
      const bh=.12+Math.random()*.08;
      shelfG.add(pos(bx(.03,bh,.18,[0xcc3030,0x3060c0,0x30a050,0xc0a030,0x8040a0][Math.floor(Math.random()*5)]),bk,sy+bh/2+.01,0));
    }
  }
  shelfG.position.set(-2.5,0,3);officeGroup.add(shelfG);

  // Exit door (detailed)
  const exitDoor=bx(1.2,2.4,.06,0x8a7050);exitDoor.position.set(0,1.2,8.85);officeGroup.add(exitDoor);
  officeGroup.add(pos(bx(1,.8,.02,0x7a6040),0,1.6,8.88)); // upper panel
  officeGroup.add(pos(bx(1,.8,.02,0x7a6040),0,.6,8.88));   // lower panel
  officeGroup.add(pos(bx(.1,.04,.06,0x888888,{m:.4}),-.45,1.2,8.9)); // handle
  // Door frame
  officeGroup.add(pos(bx(.1,2.6,.1,0x555560),-.65,1.3,8.85));
  officeGroup.add(pos(bx(.1,2.6,.1,0x555560),.65,1.3,8.85));
  officeGroup.add(pos(bx(1.4,.1,.1,0x555560),0,2.65,8.85));
  addI(officeGroup,exitDoor,'出门','🚪','按E下班回家','office',()=>{
    const eng=window.NarrativeDemo&&window.NarrativeDemo.engine;
    if(!eng)return doTransition('street');
    const ch=eng.chapters[eng.currentChapter];
    if(ch&&ch.id==='office-collab'){
      // Check if meeting step is done (current step must be past meeting-cast)
      const meetIdx=ch.steps.findIndex(s=>s.id==='meeting-cast');
      const leaveIdx=ch.steps.findIndex(s=>s.id==='leave-office');
      if(eng.currentStep<=meetIdx&&!eng.freeMode){
        notify('💼','请先去会议室开会投屏');
        return;
      }
      doTransition('home');
    }else{
      doTransition('street');
    }
  });

  // Plants (detailed: pot with rim, soil, trunk, foliage layers)
  for(let[px,pz]of[[9,-7],[-1,7],[9,6]]){
    const plantG=new THREE.Group();
    plantG.add(pos(cy(.18,.22,.3,10,0xa07050,{r:.8}),0,.15,0)); // pot
    plantG.add(pos(cy(.2,.2,.03,10,0xb08060),0,.31,0));          // rim
    plantG.add(pos(cy(.17,.17,.02,10,0x4a3020),0,.32,0));        // soil
    plantG.add(pos(cy(.03,.03,.25,6,0x6a5030),0,.45,0));         // trunk
    // Foliage (multiple spheres)
    plantG.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.28,8,6),mt(0x4a9a3a,{r:.85})),0,.7,0));
    plantG.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.2,8,6),mt(0x5aaa4a,{r:.85})),-.1,.85,.05));
    plantG.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.18,8,6),mt(0x3a8a2a,{r:.85})),.12,.82,-.08));
    plantG.position.set(px,0,pz);officeGroup.add(plantG);
  }

  // Ceiling lights (point lights only, no visible panels)
  for(let x of[-7,2,7]){for(let z of[-5,0,5]){
    pl(officeGroup,C.cool,.25,8,x,3.6,z);
  }}

  scene.add(officeGroup);
}

// === DESK INSIDE SCENE (first-person at workstation) ===
function buildDeskInside(){
  deskInsideGroup=new THREE.Group();

  // Desk surface
  const deskTop=bx(2.4,.06,1.2,C.desk,{r:.7});deskTop.position.set(0,.72,0);deskInsideGroup.add(deskTop);
  deskInsideGroup.add(pos(bx(2.4,.03,.03,0x8a7050),0,.75,.6));
  deskInsideGroup.add(pos(bx(2.4,.03,.03,0x8a7050),0,.75,-.6));
  for(let[dx,dz]of[[-1.1,-.55],[1.1,-.55],[-1.1,.55],[1.1,.55]]){
    deskInsideGroup.add(pos(cy(.04,.05,.7,6,C.desk,{r:.7}),dx,.37,dz));
  }
  deskInsideGroup.add(pos(bx(1.5,.03,.15,0x555555),0,.65,-.5));

  // === CANVAS TEXTURES ===
  const dkPhoneCvs=document.createElement('canvas');dkPhoneCvs.width=360;dkPhoneCvs.height=640;
  const dkPhoneCtx=dkPhoneCvs.getContext('2d');dkPhoneCtx.scale(2,2);const dkPhoneTex=new THREE.CanvasTexture(dkPhoneCvs);dkPhoneTex.minFilter=THREE.LinearFilter;
  const dkMonCvs=document.createElement('canvas');dkMonCvs.width=800;dkMonCvs.height=480;
  const dkMonCtx=dkMonCvs.getContext('2d');dkMonCtx.scale(2,2);const dkMonTex=new THREE.CanvasTexture(dkMonCvs);dkMonTex.minFilter=THREE.LinearFilter;
  const dkTabCvs=document.createElement('canvas');dkTabCvs.width=480;dkTabCvs.height=360;
  const dkTabCtx=dkTabCvs.getContext('2d');dkTabCtx.scale(2,2);const dkTabTex=new THREE.CanvasTexture(dkTabCvs);dkTabTex.minFilter=THREE.LinearFilter;

  // Rounded rect helper for canvas drawing
  function _roundRect(ctx,x,y,w,h,r){
    ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);
    ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
    ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);
    ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();
  }

  function drawDkPhoneHome(){const c=dkPhoneCtx,w=180,h=320;
    // 互联系统 style gradient wallpaper (blue, matching pad style)
    const bg=c.createLinearGradient(0,0,w*.3,h);
    bg.addColorStop(0,'#1a3888');bg.addColorStop(.3,'#2858b8');bg.addColorStop(.55,'#3068c8');bg.addColorStop(.8,'#2550a8');bg.addColorStop(1,'#1a3080');
    c.fillStyle=bg;c.fillRect(0,0,w,h);
    // Subtle light overlay
    const ov=c.createRadialGradient(w*.7,h*.3,10,w*.7,h*.3,w*.8);
    ov.addColorStop(0,'rgba(100,160,255,.15)');ov.addColorStop(1,'rgba(0,0,0,0)');
    c.fillStyle=ov;c.fillRect(0,0,w,h);
    // Status bar
    c.fillStyle='rgba(255,255,255,.6)';c.font='8px sans-serif';c.textAlign='left';c.fillText('2:36',8,12);
    c.textAlign='right';c.fillText('📶 🔋',w-6,12);
    // Date + large clock
    c.fillStyle='rgba(255,255,255,.7)';c.font='9px sans-serif';c.textAlign='center';c.fillText('8月16日周六',w/2,30);
    c.fillStyle='#fff';c.font='bold 36px sans-serif';c.fillText('2:36',w/2,62);
    // Widget row 1: weather + calendar
    const wr=14,wt=72;
    // Weather widget (frosted glass)
    c.fillStyle='rgba(255,255,255,.12)';
    _roundRect(c,wr,wt,74,56,8);c.fill();
    c.fillStyle='rgba(255,255,255,.7)';c.font='7px sans-serif';c.textAlign='left';c.fillText('海淀区  ☀️',wr+6,wt+14);
    c.fillStyle='#fff';c.font='bold 20px sans-serif';c.fillText('28°',wr+6,wt+38);
    c.fillStyle='rgba(255,255,255,.5)';c.font='6px sans-serif';c.fillText('最高32° 最低25°',wr+6,wt+50);
    // Calendar widget
    c.fillStyle='rgba(255,255,255,.12)';
    _roundRect(c,wr+78,wt,36,26,6);c.fill();
    c.fillStyle='#FF6900';c.font='bold 7px sans-serif';c.textAlign='center';c.fillText('周六',wr+96,wt+10);
    c.fillStyle='#fff';c.font='bold 14px sans-serif';c.fillText('16',wr+96,wt+24);
    // System tools widget
    c.fillStyle='rgba(255,255,255,.12)';
    _roundRect(c,wr+118,wt,48,26,6);c.fill();
    c.fillStyle='rgba(255,255,255,.6)';c.font='7px sans-serif';c.fillText('系统工具',wr+142,wt+16);
    // Notes widget
    c.fillStyle='rgba(255,255,255,.12)';
    _roundRect(c,wr+78,wt+30,88,26,6);c.fill();
    c.fillStyle='#f0c020';c.font='10px sans-serif';c.textAlign='left';c.fillText('📝',wr+84,wt+46);
    c.fillStyle='rgba(255,255,255,.5)';c.font='7px sans-serif';c.fillText('备忘录',wr+98,wt+46);
    // App grid (2 rows of 4 colored icons)
    const appRow1=[
      {bg:'#4488ff',icon:'📱',name:'相册'},{bg:'#ff4466',icon:'🎮',name:'游戏中心'},
      {bg:'#44bbaa',icon:'🧮',name:'计算器'},{bg:'#6a8a6a',icon:'🏠',name:'智能家居'}
    ];
    const appRow2=[
      {bg:'#FF6900',icon:'APP',name:'应用商店'},{bg:'#44aaee',icon:'🌀',name:'语音助手'},
      {bg:'#ff4444',icon:'📍',name:'应用商店'},{bg:'#888',icon:'⚙️',name:'设置'}
    ];
    const drawAppIcon=(apps,startY)=>{
      apps.forEach((a,i)=>{
        const ax=wr+6+i*40,ay=startY;
        c.fillStyle=a.bg;_roundRect(c,ax,ay,28,28,7);c.fill();
        c.fillStyle='#fff';c.font=a.icon.length>1?'bold 8px sans-serif':'14px sans-serif';
        c.textAlign='center';c.fillText(a.icon,ax+14,a.icon.length>1?ay+18:ay+20);
        c.fillStyle='rgba(255,255,255,.6)';c.font='6px sans-serif';c.fillText(a.name,ax+14,ay+38);
      });
    };
    drawAppIcon(appRow1,140);
    drawAppIcon(appRow2,186);
    // Search bar
    c.fillStyle='rgba(255,255,255,.15)';_roundRect(c,30,232,w-60,20,10);c.fill();
    c.fillStyle='rgba(255,255,255,.4)';c.font='8px sans-serif';c.textAlign='center';c.fillText('🔍 搜索',w/2,245);
    // Dock bar (4 main apps)
    const dockY=270;
    const dockApps=[
      {bg:'#22cc44',icon:'📞'},{bg:'#44cc44',icon:'💬'},
      {bg:'#4488ff',icon:'🌐'},{bg:'#333',icon:'📷'}
    ];
    dockApps.forEach((a,i)=>{
      const dx=28+i*38;
      c.fillStyle=a.bg;_roundRect(c,dx,dockY,28,28,7);c.fill();
      c.fillStyle='#fff';c.font='14px sans-serif';c.textAlign='center';c.fillText(a.icon,dx+14,dockY+20);
    });
    // Home indicator
    c.fillStyle='rgba(255,255,255,.3)';_roundRect(c,w/2-20,h-8,40,3,2);c.fill();
    dkPhoneTex.needsUpdate=true;
  }
  function drawDkPhoneApp(nm,clr){const c=dkPhoneCtx,w=180,h=320;
    // App screen with 互联系统 style
    const bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,clr||'#1a2a3a');bg.addColorStop(1,'#0a1018');
    c.fillStyle=bg;c.fillRect(0,0,w,h);
    // Status bar
    c.fillStyle='rgba(255,255,255,.4)';c.font='7px sans-serif';c.textAlign='left';c.fillText('2:36',8,12);
    c.textAlign='right';c.fillText('📶 🔋',w-6,12);
    // App header
    c.fillStyle='#fff';c.font='bold 13px sans-serif';c.textAlign='center';c.fillText(nm,w/2,32);
    // Content area
    c.fillStyle='rgba(255,255,255,.06)';_roundRect(c,12,44,w-24,h-70,8);c.fill();
    c.fillStyle='rgba(255,255,255,.4)';c.font='10px sans-serif';c.fillText('正在使用中...',w/2,h/2);
    // Home indicator
    c.fillStyle='rgba(255,255,255,.2)';_roundRect(c,w/2-20,h-8,40,3,2);c.fill();
    dkPhoneTex.needsUpdate=true;
  }
  function drawDkMonDefault(){const c=dkMonCtx,w=400,h=240;
    // Colorful abstract gradient wallpaper (matching reference image)
    const bg=c.createLinearGradient(0,0,w,h);
    bg.addColorStop(0,'#1a2848');bg.addColorStop(.25,'#2a4878');bg.addColorStop(.5,'#3a6898');bg.addColorStop(.75,'#2a5878');bg.addColorStop(1,'#1a3858');
    c.fillStyle=bg;c.fillRect(0,0,w,h);
    // Abstract color shapes (like the reference wallpaper)
    // Large orange/red shape
    c.fillStyle='rgba(220,100,40,.6)';c.beginPath();c.moveTo(w*.1,h*.8);c.quadraticCurveTo(w*.25,h*.2,w*.5,h*.5);c.quadraticCurveTo(w*.35,h*.9,w*.1,h*.8);c.fill();
    // Green accent
    c.fillStyle='rgba(80,180,80,.4)';c.beginPath();c.moveTo(w*.05,h*.95);c.quadraticCurveTo(w*.15,h*.4,w*.35,h*.6);c.quadraticCurveTo(w*.2,h*1,w*.05,h*.95);c.fill();
    // Blue-purple accent
    c.fillStyle='rgba(100,80,200,.35)';c.beginPath();c.moveTo(w*.3,h*.3);c.quadraticCurveTo(w*.5,h*.05,w*.7,h*.4);c.quadraticCurveTo(w*.5,h*.6,w*.3,h*.3);c.fill();
    // Light blue accent top-right
    c.fillStyle='rgba(80,160,240,.3)';c.beginPath();c.moveTo(w*.6,h*.1);c.quadraticCurveTo(w*.8,h*.0,w*.95,h*.3);c.quadraticCurveTo(w*.75,h*.4,w*.6,h*.1);c.fill();
    // Warm glow center
    const glow=c.createRadialGradient(w*.35,h*.55,10,w*.35,h*.55,w*.3);
    glow.addColorStop(0,'rgba(255,180,80,.2)');glow.addColorStop(1,'rgba(0,0,0,0)');
    c.fillStyle=glow;c.fillRect(0,0,w,h);
    // Desktop icons (left column)
    const icons=[['📁','文件'],['🌐','浏览器'],['💬','微信'],['📧','邮件'],['🎵','音乐']];
    icons.forEach(([ic,nm],i)=>{
      c.fillStyle='rgba(255,255,255,.06)';_roundRect(c,10,10+i*40,32,32,4);c.fill();
      c.font='16px sans-serif';c.textAlign='center';c.fillText(ic,26,32+i*40);
      c.fillStyle='rgba(255,255,255,.6)';c.font='7px sans-serif';c.fillText(nm,26,44+i*40);
    });
    // Windows-style taskbar (dark, centered icons)
    c.fillStyle='rgba(20,20,30,.75)';_roundRect(c,w*.15,h-28,w*.7,22,11);c.fill();
    // Taskbar icons
    const tbIcons=['🔍','📁','🌐','💬','🎵','📧','⚙️'];
    tbIcons.forEach((ic,i)=>{
      c.font='11px sans-serif';c.textAlign='center';
      c.fillText(ic,w*.22+i*(w*.56/7)+10,h-13);
    });
    // System tray (right side)
    c.fillStyle='rgba(255,255,255,.4)';c.font='7px sans-serif';c.textAlign='right';
    c.fillText('🔊 📶 🔋  14:25',w-12,h-14);
    // Start button area (left of taskbar)
    c.fillStyle='rgba(255,255,255,.5)';c.font='10px sans-serif';c.textAlign='left';
    c.fillText('⊞',w*.15+8,h-13);
    dkMonTex.needsUpdate=true;
  }
  function drawDkMonMirror(){const c=dkMonCtx,w=400,h=240;
    // First draw the normal desktop as background
    drawDkMonDefault();
    // Overlay phone mirror window (floating window on desktop)
    const pw=120,ph=200,px=w-pw-20,py=15;
    // Window shadow
    c.fillStyle='rgba(0,0,0,.4)';_roundRect(c,px+4,py+4,pw,ph,6);c.fill();
    // Window frame
    c.fillStyle='#1a1a2a';_roundRect(c,px,py,pw,ph,6);c.fill();
    // Window title bar
    c.fillStyle='rgba(40,40,50,.9)';_roundRect(c,px,py,pw,18,6);c.fill();
    // Clip bottom corners of title bar
    c.fillStyle='rgba(40,40,50,.9)';c.fillRect(px,py+12,pw,6);
    c.fillStyle='#FF6900';c.font='bold 7px sans-serif';c.textAlign='left';c.fillText('📱 本人手机 · 镜像',px+6,py+12);
    c.fillStyle='#888';c.textAlign='right';c.font='8px sans-serif';c.fillText('— □ ✕',px+pw-6,py+12);
    // Phone screen content inside window (mini 互联系统 style)
    const sx=px+3,sy=py+20,sw=pw-6,sh=ph-24;
    // Purple gradient background
    const pbg=c.createLinearGradient(sx,sy,sx,sy+sh);
    pbg.addColorStop(0,'#1a3888');pbg.addColorStop(.5,'#2858b8');pbg.addColorStop(1,'#1a3080');
    c.fillStyle=pbg;_roundRect(c,sx,sy,sw,sh,3);c.fill();
    // Mini clock
    c.fillStyle='rgba(255,255,255,.6)';c.font='6px sans-serif';c.textAlign='center';c.fillText('8月16日周六',sx+sw/2,sy+12);
    c.fillStyle='#fff';c.font='bold 18px sans-serif';c.fillText('2:36',sx+sw/2,sy+30);
    // Mini widget
    c.fillStyle='rgba(255,255,255,.1)';_roundRect(c,sx+4,sy+38,sw*.55,24,4);c.fill();
    c.fillStyle='rgba(255,255,255,.6)';c.font='5px sans-serif';c.textAlign='left';c.fillText('海淀区 ☀️',sx+8,sy+48);
    c.fillStyle='#fff';c.font='bold 10px sans-serif';c.fillText('28°',sx+8,sy+60);
    // Mini app icons (2 rows of 4)
    const miniIcons=[
      {bg:'#4488ff',ic:'📱'},{bg:'#ff4466',ic:'🎮'},{bg:'#44bbaa',ic:'🧮'},{bg:'#6a8a6a',ic:'🏠'},
      {bg:'#FF6900',ic:'MI'},{bg:'#44aaee',ic:'🌀'},{bg:'#ff4444',ic:'📍'},{bg:'#888',ic:'⚙️'}
    ];
    miniIcons.forEach((a,i)=>{
      const col=i%4,row=Math.floor(i/4);
      const ax=sx+8+col*((sw-16)/4),ay=sy+68+row*24;
      c.fillStyle=a.bg;_roundRect(c,ax,ay,14,14,3);c.fill();
      c.fillStyle='#fff';c.font=a.ic.length>1?'bold 5px sans-serif':'8px sans-serif';
      c.textAlign='center';c.fillText(a.ic,ax+7,a.ic.length>1?ay+10:ay+11);
    });
    // Mini dock
    const mDock=[{bg:'#22cc44',ic:'📞'},{bg:'#44cc44',ic:'💬'},{bg:'#4488ff',ic:'🌐'},{bg:'#333',ic:'📷'}];
    mDock.forEach((a,i)=>{
      const dx=sx+10+i*((sw-20)/4),dy=sy+sh-20;
      c.fillStyle=a.bg;_roundRect(c,dx,dy,14,14,3);c.fill();
      c.fillStyle='#fff';c.font='8px sans-serif';c.textAlign='center';c.fillText(a.ic,dx+7,dy+11);
    });
    // Second app window (smaller, behind phone mirror)
    const aw=100,ah=75,ax=15,ay=45;
    c.fillStyle='rgba(0,0,0,.25)';_roundRect(c,ax+3,ay+3,aw,ah,4);c.fill();
    c.fillStyle='#1a2a3a';_roundRect(c,ax,ay,aw,ah,4);c.fill();
    c.fillStyle='rgba(40,40,50,.9)';_roundRect(c,ax,ay,aw,16,4);c.fill();
    c.fillStyle='rgba(40,40,50,.9)';c.fillRect(ax,ay+10,aw,6);
    c.fillStyle='#fff';c.font='7px sans-serif';c.textAlign='left';c.fillText('📝 备忘录',ax+5,ay+11);
    c.fillStyle='#aaa';c.font='7px sans-serif';
    c.fillText('会议记录...',ax+8,ay+32);c.fillText('待办事项...',ax+8,ay+44);c.fillText('项目进度...',ax+8,ay+56);
    // Label bar at top
    c.fillStyle='rgba(0,0,0,.5)';_roundRect(c,w*.1,2,w*.8,14,7);c.fill();
    c.fillStyle='#FF6900';c.font='bold 7px sans-serif';c.textAlign='center';c.fillText('💻 互联 · 手机画面已同步到电脑',w/2,11);
    dkMonTex.needsUpdate=true;
  }
  function drawDkTabDefault(){const c=dkTabCtx,w=240,h=180;
    // 互联系统 Pad style — blue gradient wallpaper with abstract shapes
    const bg=c.createLinearGradient(0,0,w,h);
    bg.addColorStop(0,'#2040a0');bg.addColorStop(.3,'#3060c0');bg.addColorStop(.6,'#2858b8');bg.addColorStop(1,'#1a3888');
    c.fillStyle=bg;c.fillRect(0,0,w,h);
    // Abstract light shapes
    c.fillStyle='rgba(100,160,255,.15)';c.beginPath();c.moveTo(w*.3,0);c.quadraticCurveTo(w*.5,h*.4,w*.7,0);c.fill();
    c.fillStyle='rgba(80,200,180,.1)';c.beginPath();c.moveTo(0,h*.5);c.quadraticCurveTo(w*.3,h*.2,w*.4,h*.6);c.quadraticCurveTo(w*.2,h*.8,0,h*.5);c.fill();
    c.fillStyle='rgba(150,120,255,.1)';c.beginPath();c.moveTo(w*.6,h*.3);c.quadraticCurveTo(w*.8,h*.1,w,h*.4);c.lineTo(w,h*.7);c.quadraticCurveTo(w*.7,h*.5,w*.6,h*.3);c.fill();
    // Status bar
    c.fillStyle='rgba(255,255,255,.5)';c.font='7px sans-serif';c.textAlign='left';c.fillText('2:32',6,10);
    c.textAlign='right';c.fillText('📶 🔋',w-6,10);
    // Widget row: clock + weather + photo + calendar
    // Clock widget (white frosted)
    c.fillStyle='rgba(255,255,255,.85)';_roundRect(c,6,16,42,38,6);c.fill();
    // Clock face
    c.strokeStyle='#333';c.lineWidth=1;c.beginPath();c.arc(27,33,13,0,Math.PI*2);c.stroke();
    // Clock hands
    c.strokeStyle='#333';c.lineWidth=1.2;c.beginPath();c.moveTo(27,33);c.lineTo(27,23);c.stroke();
    c.beginPath();c.moveTo(27,33);c.lineTo(34,33);c.stroke();
    c.fillStyle='#333';c.beginPath();c.arc(27,33,1.5,0,Math.PI*2);c.fill();
    // Weather widget
    c.fillStyle='rgba(255,255,255,.85)';_roundRect(c,52,16,42,18,5);c.fill();
    c.fillStyle='#FF6900';c.font='bold 6px sans-serif';c.textAlign='left';c.fillText('26°',56,28);
    c.fillStyle='#888';c.font='5px sans-serif';c.fillText('多云 27°/19°',56,33);
    c.fillStyle='#f0a030';c.font='8px sans-serif';c.textAlign='right';c.fillText('⛅',90,28);
    // Music widget (green tint)
    c.fillStyle='rgba(200,240,220,.85)';_roundRect(c,52,37,42,17,5);c.fill();
    c.fillStyle='#2a8a5a';c.font='6px sans-serif';c.textAlign='left';c.fillText('🎵 暂无播放',56,48);
    c.fillStyle='#555';c.font='7px sans-serif';c.fillText('▶',88,48);
    // Photo widget
    const phGr=c.createLinearGradient(98,16,140,54);phGr.addColorStop(0,'#40b8a0');phGr.addColorStop(1,'#2090a0');
    c.fillStyle=phGr;_roundRect(c,98,16,42,38,6);c.fill();
    c.fillStyle='rgba(255,255,255,.3)';c.font='6px sans-serif';c.textAlign='center';c.fillText('精选回忆',119,50);
    // Calendar widget (white)
    c.fillStyle='rgba(255,255,255,.9)';_roundRect(c,144,16,90,38,6);c.fill();
    c.fillStyle='#333';c.font='bold 6px sans-serif';c.textAlign='left';c.fillText('2023年8月',148,26);
    c.fillStyle='#888';c.font='4px sans-serif';
    const days=['一','二','三','四','五','六','日'];
    days.forEach((d,i)=>c.fillText(d,148+i*12,33));
    c.fillStyle='#aaa';c.font='4px sans-serif';
    for(let r=0;r<3;r++){for(let d=0;d<7;d++){
      const num=r*7+d+1;if(num>31)continue;
      c.fillStyle=num===16?'#fff':'#666';
      if(num===16){c.fillStyle='#3388ff';c.beginPath();c.arc(150+d*12,38+r*6,3,0,Math.PI*2);c.fill();c.fillStyle='#fff'}
      c.fillText(String(num),148+d*12,39+r*6);
    }}
    // App grid (2 rows of 6)
    const row1=[
      {bg:'#22cc44',icon:'📅',name:'日历'},{bg:'#333',icon:'📷',name:'相机'},
      {bg:'#f0a030',icon:'📁',name:'文件管理'},{bg:'#22aa44',icon:'⚡',name:'平板管家'},
      {bg:'#888',icon:'⚙️',name:'设置'},{bg:'#ff6688',icon:'✏️',name:'创作工具'}
    ];
    const row2=[
      {bg:'#FF6900',icon:'🏪',name:'应用商店'},{bg:'#ff4466',icon:'🎮',name:'游戏中心'},
      {bg:'#ff8844',icon:'😊',name:'多看'},{bg:'#44bbaa',icon:'🎵',name:'音乐'},
      {bg:'#22cc44',icon:'▶',name:'视频应用'},{bg:'#555',icon:'🔧',name:'系统工具'}
    ];
    const drawRow=(apps,sy)=>{
      apps.forEach((a,i)=>{
        const ax=12+i*39,ay=sy;
        c.fillStyle=a.bg;_roundRect(c,ax,ay,22,22,5);c.fill();
        c.fillStyle='#fff';c.font='11px sans-serif';c.textAlign='center';c.fillText(a.icon,ax+11,ay+16);
        c.fillStyle='rgba(255,255,255,.6)';c.font='5px sans-serif';c.fillText(a.name,ax+11,ay+30);
      });
    };
    drawRow(row1,60);
    drawRow(row2,96);
    // Dock bar (frosted glass)
    c.fillStyle='rgba(255,255,255,.15)';_roundRect(c,w*.2,h-22,w*.6,16,8);c.fill();
    const dockIcons=[
      {bg:'transparent',icon:'📱'},{bg:'transparent',icon:'⊞'},
      {bg:'transparent',icon:'🌐'},{bg:'transparent',icon:'📧'},
      {bg:'transparent',icon:'✏️'}
    ];
    dockIcons.forEach((a,i)=>{
      c.font='10px sans-serif';c.textAlign='center';
      c.fillText(a.icon,w*.25+i*(w*.5/5)+8,h-11);
    });
    // Home indicator
    c.fillStyle='rgba(255,255,255,.25)';_roundRect(c,w/2-18,h-5,36,2.5,1.5);c.fill();
    dkTabTex.needsUpdate=true;
  }
  function drawDkTabApp(nm){const c=dkTabCtx,w=240,h=180;
    const bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#1a2a3a');bg.addColorStop(1,'#0a1018');
    c.fillStyle=bg;c.fillRect(0,0,w,h);
    c.fillStyle='#fff';c.font='bold 12px sans-serif';c.textAlign='center';c.fillText(nm,w/2,20);
    c.fillStyle='rgba(255,255,255,.06)';_roundRect(c,10,30,w-20,h-50,8);c.fill();
    c.fillStyle='rgba(255,255,255,.4)';c.font='10px sans-serif';c.fillText('已从手机接力',w/2,h/2);
    c.fillStyle='rgba(68,255,68,.5)';c.fillText('✓ 无缝继续',w/2,h/2+20);
    dkTabTex.needsUpdate=true;
  }
  function drawDkTabMusic(playing){const c=dkTabCtx,w=240,h=180;c.fillStyle='#0f1018';c.fillRect(0,0,w,h);c.fillStyle='#FF6900';c.font='24px sans-serif';c.textAlign='center';c.fillText('🎵',w/2,50);c.fillStyle='#fff';c.font='11px sans-serif';c.fillText('Homeward - Sunset Waves',w/2,75);c.fillStyle='#333';c.fillRect(30,95,w-60,3);c.fillStyle=playing?'#FF6900':'#555';c.fillRect(30,95,(w-60)*.35,3);c.fillStyle='#fff';c.font='16px sans-serif';c.fillText(playing?'⏸':'▶',w/2,125);c.fillStyle=playing?'#4a4':'#888';c.font='9px sans-serif';c.fillText(playing?'播放中':'已暂停',w/2,145);dkTabTex.needsUpdate=true}
  let _tabBounceAnim=null;
  function startTabBounce(icon){if(_tabBounceAnim)cancelAnimationFrame(_tabBounceAnim);const st=performance.now();(function b(){const t=(performance.now()-st)/1000,c=dkTabCtx,w=240,h=180;c.fillStyle='#1a1a2a';c.fillRect(0,0,w,h);const y=h/2-10+Math.abs(Math.sin(t*4))*-20;c.font='32px sans-serif';c.textAlign='center';c.fillText(icon,w/2,y+10);c.fillStyle='#FF6900';c.font='10px sans-serif';c.fillText('点击接力',w/2,h/2+30);c.strokeStyle=`rgba(255,105,0,${.3+Math.sin(t*3)*.2})`;c.lineWidth=2;c.beginPath();c.arc(w/2,y-5,25+Math.sin(t*2)*5,0,Math.PI*2);c.stroke();dkTabTex.needsUpdate=true;_tabBounceAnim=requestAnimationFrame(b)})()}
  function stopTabBounce(){if(_tabBounceAnim){cancelAnimationFrame(_tabBounceAnim);_tabBounceAnim=null}}

  drawDkPhoneHome();drawDkMonDefault();drawDkTabDefault();

  // === MONITOR ===
  const monStand=cy(.06,.12,.04,10,C.appDark,{m:.3});monStand.position.set(0,.76,-.45);deskInsideGroup.add(monStand);
  const monNeck=cy(.03,.03,.35,6,C.appDark,{m:.3});monNeck.position.set(0,.96,-.45);deskInsideGroup.add(monNeck);
  deskInsideGroup.add(pos(bx(1.6,1,.06,0x2a2a2a,{r:.5}),0,1.5,-.5));
  const deskMonScr=new THREE.Mesh(new THREE.PlaneGeometry(1.5,.9),new THREE.MeshBasicMaterial({map:dkMonTex}));
  deskMonScr.position.set(0,1.5,-.46);deskInsideGroup.add(deskMonScr);

  // === PHONE on desk (rounded corners) ===
  const phoneG=new THREE.Group();
  // Phone body with rounded edges
  const phoneBody=bx(.09,.16,.01,0x1a1a1a,{r:.4,m:.1});
  phoneG.add(pos(phoneBody,0,0,0));
  // Rounded bezel frame
  const phoneBezel=new THREE.Mesh(new THREE.BoxGeometry(.092,.162,.011),lmt(0x333333,{r:.3,m:.15}));
  phoneBezel.position.z=-.001;phoneG.add(phoneBezel);
  // Screen with slight inset
  const deskPhoneScr=new THREE.Mesh(new THREE.PlaneGeometry(.078,.145),new THREE.MeshBasicMaterial({map:dkPhoneTex}));
  deskPhoneScr.position.set(0,0,.006);phoneG.add(deskPhoneScr);
  // Camera bump
  const camBump=cy(.006,.006,.004,8,0x222222,{m:.3});camBump.rotation.x=Math.PI/2;camBump.position.set(0,.07,.007);phoneG.add(camBump);
  phoneG.position.set(-.3,.83,.15);phoneG.rotation.x=-.3;deskInsideGroup.add(phoneG);

  // === KEYBOARD ===
  const kb=new THREE.Group();
  kb.add(pos(bx(.55,.02,.18,0x3a3a3a,{r:.5}),0,0,0));
  for(let r=0;r<4;r++){for(let k=0;k<12;k++){kb.add(pos(bx(.035,.012,.03,0x555555,{r:.3}),-.24+k*.042,.015,-.06+r*.04))}}
  kb.add(pos(bx(.18,.012,.03,0x555555,{r:.3}),0,.015,.07));
  kb.position.set(.15,.76,.05);deskInsideGroup.add(kb);

  // === MOUSE ===
  const mouse=new THREE.Group();
  const mouseBody=new THREE.Mesh(new THREE.SphereGeometry(.04,8,6),mt(0x444444,{r:.5}));
  mouseBody.scale.set(1,.4,1.3);mouse.add(mouseBody);
  mouse.add(pos(bx(.01,.005,.02,0x555555),.0,.02,-.02));
  mouse.position.set(.6,.76,.08);deskInsideGroup.add(mouse);
  deskInsideGroup.add(pos(bx(.3,.005,.25,0x333355,{r:.8}),.6,.75,.08));

  // === TABLET on stand (rounded corners, matching reference) ===
  const tabStand=new THREE.Group();
  tabStand.add(pos(cy(.05,.07,.02,8,C.appDark,{m:.2}),0,.01,0));
  tabStand.add(pos(cy(.012,.012,.2,6,C.appDark,{m:.2}),0,.12,0));
  // Tablet body with dark bezel frame
  const tabBody=bx(.48,.34,.025,0x1a1a1a,{r:.4,m:.1});
  tabBody.position.set(0,.32,0);tabStand.add(tabBody);
  // Bezel frame (slightly larger, darker)
  const tabBezel=new THREE.Mesh(new THREE.BoxGeometry(.485,.345,.026),lmt(0x2a2a2a,{r:.3,m:.15}));
  tabBezel.position.set(0,.32,-.001);tabStand.add(tabBezel);
  // Camera dot on top bezel
  const tabCam=cy(.004,.004,.003,8,0x222222,{m:.3});tabCam.rotation.x=Math.PI/2;tabCam.position.set(0,.485,.015);tabStand.add(tabCam);
  // Screen with slight inset
  const tabScr=new THREE.Mesh(new THREE.PlaneGeometry(.44,.3),new THREE.MeshBasicMaterial({map:dkTabTex}));
  tabScr.position.set(0,.32,.015);tabStand.add(tabScr);
  tabStand.position.set(.85,.76,-.25);deskInsideGroup.add(tabStand);

  // === EARBUDS ===
  const budsCase=new THREE.Mesh(new THREE.SphereGeometry(.055,10,8),mt(C.appliance,{r:.5,m:.1}));
  budsCase.scale.set(1.3,.5,1);budsCase.position.set(-.85,.77,.35);deskInsideGroup.add(budsCase);
  for(let dx of[-.02,.02]){deskInsideGroup.add(pos(cy(.008,.008,.03,6,C.appliance),-.85+dx,.8,.35))}
  const budsLed=new THREE.Mesh(new THREE.SphereGeometry(.008,6,6),lmt(0x44ff44,{e:0x44ff44,ei:.3}));
  budsLed.position.set(-.85,.8,.38);deskInsideGroup.add(budsLed);

  // === DECORATIONS ===
  const mug=new THREE.Group();mug.add(pos(cy(.04,.04,.08,8,0xeeeeee),0,.04,0));mug.add(pos(cy(.035,.035,.005,8,0x885533),0,.08,0));
  const mugH=new THREE.Mesh(new THREE.TorusGeometry(.025,.006,6,8,Math.PI),mt(0xeeeeee));mugH.rotation.y=Math.PI/2;mugH.position.set(.045,.04,0);mug.add(mugH);
  mug.position.set(-1,.76,.2);deskInsideGroup.add(mug);
  const succ=new THREE.Group();succ.add(pos(cy(.04,.05,.05,6,0xaa6633),0,.025,0));succ.add(pos(new THREE.Mesh(new THREE.SphereGeometry(.035,6,6),lmt(0x55aa44)),0,.06,0));
  succ.position.set(1,.76,.3);deskInsideGroup.add(succ);
  for(let i=0;i<3;i++){const n=bx(.08,.005,.08,[0xffee55,0xff8866,0x88ccff][i]);n.position.set(-.95+i*.1,.755,-.35);n.rotation.y=Math.random()*.3-.15;deskInsideGroup.add(n)}
  const ph=cy(.03,.035,.06,8,0x666666,{m:.2});ph.position.set(-1.05,.78,-.15);deskInsideGroup.add(ph);
  for(let i=0;i<3;i++){const p=cy(.004,.004,.08,4,[0x3366cc,0xcc3333,0x333333][i]);p.position.set(-1.05+i*.01,.84,-.15);p.rotation.z=.1-.05*i;deskInsideGroup.add(p)}
  const fr=new THREE.Group();fr.add(pos(bx(.12,.15,.02,0x8a6040),0,0,0));fr.add(pos(bx(.1,.13,.01,0xddccbb),0,0,.01));
  fr.position.set(1.05,.84,-.4);fr.rotation.y=-.2;deskInsideGroup.add(fr);

  // === DESK EFFECT SYSTEM ===
  window._deskEffects={
    'pc-mirror':()=>{drawDkPhoneHome();createFlowLine(new THREE.Vector3(-.3,1,.15),new THREE.Vector3(0,1.5,-.46),1.2);setTimeout(()=>drawDkMonMirror(),800)},
    'app-relay':()=>{drawDkPhoneApp('📝 备忘录','#1a2a3a');startTabBounce('📝');setTimeout(()=>{stopTabBounce();drawDkTabApp('📝 备忘录');dkPhoneCtx.fillStyle='#1a1a2a';dkPhoneCtx.fillRect(0,0,180,320);dkPhoneCtx.fillStyle='#888';dkPhoneCtx.font='11px sans-serif';dkPhoneCtx.textAlign='center';dkPhoneCtx.fillText('应用已流转到平板',90,160);dkPhoneTex.needsUpdate=true;createFlowLine(new THREE.Vector3(-.3,1,.15),new THREE.Vector3(.85,1.08,-.25),1)},500)},
    'audio-pre':()=>{
      // Pre-state: phone playing music, tablet idle, earbuds on phone
      _stopDemoMusic();_stopDemoMusic2();
      drawDkPhoneMusic(true,'Chrome Velocity','Neon Drive','Synthwave · 2024');
      drawDkTabMusicIdle('Homeward','Sunset Waves');
      budsLed.material.emissiveIntensity=1;
      _playDemoMusic();
    },
    'audio-switch':()=>{
      // Stop phone music first, then switch to tablet
      _stopDemoMusic();
      drawDkPhoneMusic(false,'Chrome Velocity','Neon Drive','Synthwave · 2024');
      createFlowLine(new THREE.Vector3(-.3,1,.15),new THREE.Vector3(.85,1.08,-.25),.8);
      // Short delay for visual flow, then start tablet music
      setTimeout(()=>{
        drawDkTabMusicPlay(true,'Homeward','Sunset Waves');
        _playDemoMusic2();
      },600);
    },
    'audio-back':()=>{
      // Stop tablet music first, then switch back to phone
      _stopDemoMusic2();
      drawDkTabMusicPlay(false,'Homeward','Sunset Waves');
      createFlowLine(new THREE.Vector3(.85,1.08,-.25),new THREE.Vector3(-.3,1,.15),.8);
      // Short delay for visual flow, then start phone music
      setTimeout(()=>{
        drawDkPhoneMusic(true,'Chrome Velocity','Neon Drive','Synthwave · 2024');
        _playDemoMusic();
      },600);
    }
  };

  // Enhanced music drawing functions with song info
  function drawDkPhoneMusic(playing,song,artist,album){
    const c=dkPhoneCtx,w=180,h=320;
    // Dark gradient background
    const bg=c.createLinearGradient(0,0,0,h);
    bg.addColorStop(0,'#1a0a20');bg.addColorStop(.4,'#2a1030');bg.addColorStop(1,'#0a0810');
    c.fillStyle=bg;c.fillRect(0,0,w,h);
    // Status bar
    c.fillStyle='rgba(255,255,255,.4)';c.font='7px sans-serif';c.textAlign='left';c.fillText('2:36',8,12);
    c.textAlign='right';c.fillText('📶 🔋',w-6,12);
    // Album art circle
    const cx2=w/2,cy2=95;
    c.fillStyle='rgba(255,105,0,.15)';c.beginPath();c.arc(cx2,cy2,42,0,Math.PI*2);c.fill();
    c.fillStyle='rgba(255,105,0,.08)';c.beginPath();c.arc(cx2,cy2,50,0,Math.PI*2);c.fill();
    const agr=c.createRadialGradient(cx2,cy2,15,cx2,cy2,38);
    agr.addColorStop(0,'#FF6900');agr.addColorStop(1,'#cc4400');
    c.fillStyle=agr;c.beginPath();c.arc(cx2,cy2,36,0,Math.PI*2);c.fill();
    c.fillStyle='#fff';c.font='28px sans-serif';c.textAlign='center';c.fillText('🎵',cx2,cy2+10);
    // Song info
    c.fillStyle='#fff';c.font='bold 13px sans-serif';c.fillText(song||'Chrome Velocity',w/2,155);
    c.fillStyle='rgba(255,255,255,.6)';c.font='10px sans-serif';c.fillText(artist||'Neon Drive',w/2,172);
    c.fillStyle='rgba(255,255,255,.35)';c.font='8px sans-serif';c.fillText(album||'Synthwave · 2024',w/2,188);
    // Progress bar
    c.fillStyle='rgba(255,255,255,.1)';_roundRect(c,24,205,w-48,3,2);c.fill();
    c.fillStyle=playing?'#FF6900':'rgba(255,255,255,.3)';_roundRect(c,24,205,(w-48)*.35,3,2);c.fill();
    if(playing){c.fillStyle='#FF6900';c.beginPath();c.arc(24+(w-48)*.35,206.5,4,0,Math.PI*2);c.fill()}
    // Time labels
    c.fillStyle='rgba(255,255,255,.3)';c.font='6px sans-serif';c.textAlign='left';c.fillText('1:23',24,220);
    c.textAlign='right';c.fillText('3:58',w-24,220);
    // Controls
    c.fillStyle='rgba(255,255,255,.5)';c.font='16px sans-serif';c.textAlign='center';
    c.fillText('⏮',w/2-40,245);c.fillText('⏭',w/2+40,245);
    // Play/pause button (circle)
    c.fillStyle=playing?'#FF6900':'rgba(255,255,255,.2)';
    c.beginPath();c.arc(w/2,242,16,0,Math.PI*2);c.fill();
    c.fillStyle='#fff';c.font='18px sans-serif';c.fillText(playing?'⏸':'▶',w/2,248);
    // Earphone status
    c.fillStyle=playing?'rgba(68,255,68,.6)':'rgba(255,255,255,.3)';c.font='8px sans-serif';
    c.fillText(playing?'🎧 耳机播放中':'🎧 已暂停',w/2,278);
    // Glow effect when playing
    if(playing){
      const pg=c.createRadialGradient(w/2,120,20,w/2,120,w);
      pg.addColorStop(0,'rgba(255,105,0,.08)');pg.addColorStop(1,'rgba(0,0,0,0)');
      c.fillStyle=pg;c.fillRect(0,0,w,h);
    }
    // Home indicator
    c.fillStyle='rgba(255,255,255,.2)';_roundRect(c,w/2-20,h-8,40,3,2);c.fill();
    dkPhoneTex.needsUpdate=true;
  }
  function drawDkTabMusicIdle(song,artist){
    const c=dkTabCtx,w=240,h=180;
    const bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#1a1028');bg.addColorStop(1,'#0a0810');
    c.fillStyle=bg;c.fillRect(0,0,w,h);
    // Album art
    c.fillStyle='rgba(255,255,255,.06)';c.beginPath();c.arc(w/2,55,28,0,Math.PI*2);c.fill();
    c.fillStyle='rgba(255,255,255,.15)';c.beginPath();c.arc(w/2,55,22,0,Math.PI*2);c.fill();
    c.fillStyle='rgba(255,255,255,.4)';c.font='18px sans-serif';c.textAlign='center';c.fillText('🎵',w/2,61);
    // Song info
    c.fillStyle='rgba(255,255,255,.5)';c.font='10px sans-serif';c.fillText((song||'')+ ' - '+(artist||''),w/2,92);
    // Progress bar
    c.fillStyle='rgba(255,255,255,.08)';_roundRect(c,30,105,w-60,2,1);c.fill();
    // Controls
    c.fillStyle='rgba(255,255,255,.3)';c.font='12px sans-serif';c.fillText('⏮',w/2-30,130);c.fillText('⏭',w/2+30,130);
    c.fillStyle='rgba(255,255,255,.15)';c.beginPath();c.arc(w/2,127,12,0,Math.PI*2);c.fill();
    c.fillStyle='rgba(255,255,255,.4)';c.font='14px sans-serif';c.fillText('▶',w/2,132);
    // Status
    c.fillStyle='rgba(255,255,255,.25)';c.font='8px sans-serif';c.fillText('已暂停',w/2,155);
    dkTabTex.needsUpdate=true;
  }
  function drawDkTabMusicPlay(playing,song,artist){
    const c=dkTabCtx,w=240,h=180;
    const bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#1a0a20');bg.addColorStop(.5,'#2a1030');bg.addColorStop(1,'#0a0810');
    c.fillStyle=bg;c.fillRect(0,0,w,h);
    // Album art with glow
    if(playing){
      c.fillStyle='rgba(255,105,0,.08)';c.beginPath();c.arc(w/2,55,36,0,Math.PI*2);c.fill();
    }
    const agr=c.createRadialGradient(w/2,55,8,w/2,55,26);
    agr.addColorStop(0,playing?'#FF6900':'#555');agr.addColorStop(1,playing?'#cc4400':'#333');
    c.fillStyle=agr;c.beginPath();c.arc(w/2,55,24,0,Math.PI*2);c.fill();
    c.fillStyle='#fff';c.font='18px sans-serif';c.textAlign='center';c.fillText('🎵',w/2,61);
    // Song info
    c.fillStyle='#fff';c.font='bold 11px sans-serif';c.fillText(song||'',w/2,92);
    c.fillStyle='rgba(255,255,255,.5)';c.font='9px sans-serif';c.fillText(artist||'',w/2,106);
    // Progress bar
    c.fillStyle='rgba(255,255,255,.08)';_roundRect(c,30,118,w-60,2,1);c.fill();
    c.fillStyle=playing?'#FF6900':'rgba(255,255,255,.2)';_roundRect(c,30,118,(w-60)*.35,2,1);c.fill();
    if(playing){c.fillStyle='#FF6900';c.beginPath();c.arc(30+(w-60)*.35,119,3,0,Math.PI*2);c.fill()}
    // Controls
    c.fillStyle='rgba(255,255,255,.4)';c.font='12px sans-serif';c.fillText('⏮',w/2-30,142);c.fillText('⏭',w/2+30,142);
    c.fillStyle=playing?'#FF6900':'rgba(255,255,255,.15)';c.beginPath();c.arc(w/2,139,12,0,Math.PI*2);c.fill();
    c.fillStyle='#fff';c.font='14px sans-serif';c.fillText(playing?'⏸':'▶',w/2,144);
    // Status
    c.fillStyle=playing?'rgba(68,255,68,.5)':'rgba(255,255,255,.25)';c.font='8px sans-serif';
    c.fillText(playing?'🎧 播放中':'已暂停',w/2,165);
    // Glow
    if(playing){const pg=c.createRadialGradient(w/2,80,10,w/2,80,w);pg.addColorStop(0,'rgba(255,105,0,.06)');pg.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=pg;c.fillRect(0,0,w,h)}
    dkTabTex.needsUpdate=true;
  }

  // Exit desk
  const exitDesk=bx(.3,.3,.3,0x000000);exitDesk.visible=false;exitDesk.position.set(0,.5,.8);deskInsideGroup.add(exitDesk);
  addI(deskInsideGroup,exitDesk,'站起来','🚶','按E离开工位','deskInside',()=>{stopTabBounce();_stopDemoMusic();_stopDemoMusic2();drawDkPhoneHome();drawDkMonDefault();drawDkTabDefault();
    // Reset button visibility
    const eb=document.querySelector('[data-desk="earphone"]');if(eb)eb.style.display='';
    const pb=document.querySelector('[data-desk="phone-back"]');if(pb)pb.style.display='none';
    // Skip to meeting step in narrative
    if(window.NarrativeDemo&&window.NarrativeDemo.engine){
      window.NarrativeDemo.engine.skipToStep('meeting-cast');
    }
    if(window._setOfficeClock)window._setOfficeClock(14,0);
    doTransition('office')});

  pl(deskInsideGroup,0xf0f0ff,.6,4,0,2,0);
  pl(deskInsideGroup,0x88aacc,.3,3,0,1.6,-.5);
  pl(deskInsideGroup,0xf0e8d8,.15,2,-.8,1,0);
  deskInsideGroup.visible=false;
  scene.add(deskInsideGroup);
}


// === SCENE SWITCHING ===
function switchScene(name,fromScene){
  currentScene=name;
  streetGroup.visible=name==='street';
  homeGroup.visible=name==='home';
  carInsideGroup.visible=name==='carInside';
  officeGroup.visible=name==='office';
  if(deskInsideGroup)deskInsideGroup.visible=name==='deskInside';

  // Context-aware spawn positions
  let spawnX=0,spawnZ=5;
  if(name==='street'){
    if(fromScene==='home'){spawnX=-18;spawnZ=-7;camH=0} // camera in front, facing player+house
    else if(fromScene==='office'){spawnX=18;spawnZ=-7;camH=0} // camera in front, facing player+office
    else if(fromScene==='carInside'){spawnX=-14;spawnZ=0;camH=Math.PI*.25}
    else{spawnX=0;spawnZ=8;camH=Math.PI*.25} // default
  }else if(name==='home'){
    if(playerInBed){
      // First visit: start lying on bed (bed is at -8, 0, -8)
      spawnX=-8;spawnZ=-7.5;
      if(playerMesh){playerMesh.rotation.set(-Math.PI/2,0,0);playerMesh.position.y=.5}
      // Camera from bedroom doorway (x≈-3, z≈-1) looking down at bed
      camH=Math.atan2(5,4); // ~0.9 rad, points camera toward door area
      camV=0.6; // slightly elevated
      camDist=8; // closer
    }else{
      // Returning home (evening chapter): spawn inside near door, camera behind
      spawnX=0;spawnZ=6;
      camH=0; // camera at +z (behind player), player faces -z (into room)
      camDist=10;
    }
  }
  else if(name==='carInside'){spawnX=-.65;spawnZ=.3}
  else if(name==='office'){spawnX=0;spawnZ=3;camH=0} // spawn inside, camera at +z behind player
  else if(name==='deskInside'){spawnX=0;spawnZ=.3}

  player.x=spawnX;player.z=spawnZ;player.angle=0;
  // Sync mesh position immediately
  if(playerMesh){playerMesh.position.x=player.x;playerMesh.position.z=player.z}

  const labels={street:'🏘️ 街道',home:'🏠 家',carInside:'🚗 车内',office:'🏢 办公室',deskInside:'💻 工位'};
  document.getElementById('scene-label').textContent=labels[name]||name;

  // Bounds
  const bounds={street:[-28,28,-13,13],home:[-10.5,10.5,-9.5,9.5],carInside:[-1.5,1.5,-.5,.8],office:[-10,10,-8,8],deskInside:[-1,1,-.5,.5]};
  player._bounds=bounds[name]||[-20,20,-15,15];

  // Car interior / Desk interior: first-person seated view, hide player model
  if(name==='carInside'){
    playerMesh.visible=false;
    player.x=-.5;player.z=.2;
    carCamYaw=0;carCamPitch=0;
    showCarActions(true);
    pauseBGM(); // no BGM in car
  }else if(name==='deskInside'){
    playerMesh.visible=false;
    player.x=0;player.z=.3;
    carCamYaw=0;carCamPitch=0;
    showDeskActions(true);
    pauseBGM(); // no BGM at desk
  }else{
    playerMesh.visible=true;
    camDist=12;
    showCarActions(false);
    showDeskActions(false);
    // Only stop demo music when leaving to non-work scenes (street/home)
    // Office and desk scenes keep car music playing through
    if(name!=='office'){
      _stopDemoMusic();_stopDemoMusic2();
    }
    // Only resume BGM if no demo music is playing
    if(!_demoMusicNodes&&!_demoMusic2Nodes){
      playBGM();
    }
  }

  // Auto events
  if(name==='home'&&!autoEvents.enteredHome){
    autoEvents.enteredHome=true;
    // Start very dark (morning wake-up) - NO notification yet
    homeGroup.traverse(ch=>{if(ch.isPointLight)ch.intensity*=.02});
  }
  if(name==='home'&&autoEvents.enteredHome&&!playerInBed){
    // Evening return: restore lights to warm brightness, reset TV, night sky
    homeGroup.traverse(ch=>{if(ch.isPointLight)ch.intensity=.35});
    tvCasting=false;tvAnimating=false;
    drawTVStandby();
    // Update window sky to evening
    if(homeGroup.userData&&homeGroup.userData.skyCtx){
      const c=homeGroup.userData.skyCtx,cv=homeGroup.userData.skyCanvas;
      const g=c.createLinearGradient(0,0,0,cv.height);
      g.addColorStop(0,'#0a1025');g.addColorStop(.4,'#1a2040');g.addColorStop(1,'#2a3050');
      c.fillStyle=g;c.fillRect(0,0,cv.width,cv.height);
      // Stars
      c.fillStyle='rgba(255,255,255,.6)';
      for(let i=0;i<15;i++){c.fillRect(Math.random()*cv.width,Math.random()*cv.height*.6,1.5,1.5)}
      // Moon
      c.fillStyle='rgba(255,255,200,.8)';c.beginPath();c.arc(cv.width*.75,cv.height*.2,12,0,Math.PI*2);c.fill();
      homeGroup.userData.skyTex.needsUpdate=true;
    }
  }
  if(name==='carInside'&&!autoEvents.enteredCar){
    autoEvents.enteredCar=true;
    completeTask('enter-car');
    startCarStory();
  }
  if(name==='office'&&!autoEvents.enteredOffice){
    autoEvents.enteredOffice=true;
    completeTask('enter-office');
    if(window._setOfficeClock)window._setOfficeClock(10,0);
  }

  closePhone();

  if(window.HC3D&&window.HC3D.active)window.HC3D.sceneEntered(name,fromScene);
  // Notify narrative engine of scene enter
  if(window.NarrativeDemo&&window.NarrativeDemo.engine){
    window.NarrativeDemo.engine.onSceneEnter(name);
  }
}

function doTransition(target){
  if(transitioning)return;
  transitioning=true;
  playSFX('transition');
  const fromScene=currentScene;
  const el=document.getElementById('transition');
  el.classList.remove('hidden');
  requestAnimationFrame(()=>{el.classList.add('active')});
  setTimeout(()=>{
    switchScene(target,fromScene);
    setTimeout(()=>{el.classList.remove('active');setTimeout(()=>{el.classList.add('hidden');transitioning=false},400)},100);
  },450);
}


// === INPUT ===
function setupInput(){
  addEventListener('keydown',e=>{
    if(window.HC3D&&window.HC3D.active){window.HC3D.keyDown(e);return;}
    keys[e.key.toLowerCase()]=true;
    const ccVisible=!document.getElementById('chapter-card').classList.contains('hidden');
    if(e.key.toLowerCase()==='e'&&!phoneOpen&&nearestItem&&!transitioning&&!_camCutscene&&!ccVisible){
      if(nearestItem.action){nearestItem.action();playSFX('interact')}
      // Notify narrative engine
      if(window.NarrativeDemo&&window.NarrativeDemo.engine){
        window.NarrativeDemo.engine.onDeviceInteract(nearestItem.name,currentScene);
      }
    }
    if(e.key.toLowerCase()==='f'){
      if(phoneOpen)closePhone();else openPhone();
    }
    if(e.key==='Escape')closePhone();
  });
  addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false});

  const cv=document.getElementById('game-canvas');
  cv.addEventListener('mousedown',e=>{if(window.HC3D&&window.HC3D.active)return;if(e.button===0&&!phoneOpen){mouseDown=true;mx=e.clientX;my=e.clientY}});
  addEventListener('mouseup',()=>{mouseDown=false});
  addEventListener('mousemove',e=>{if(window.HC3D&&window.HC3D.active)return;
    if(mouseDown){
      if(_camCutscene)return; // block during cutscene
      const dx=(e.clientX-mx)*.005;
      const dy=(e.clientY-my)*.005;
      if(currentScene==='carInside'||currentScene==='deskInside'){
        carCamYaw=Math.max(-1.2,Math.min(1.2,carCamYaw-dx));
        carCamPitch=Math.max(-.4,Math.min(.4,carCamPitch-dy));
      }else{
        camH-=dx;
        camV=Math.max(.15,Math.min(1.3,camV+dy));
      }
      mx=e.clientX;my=e.clientY;
    }
  });
  cv.addEventListener('wheel',e=>{if(window.HC3D&&window.HC3D.active)return;if(currentScene!=='carInside')camDist=Math.max(3,Math.min(25,camDist+e.deltaY*.01))});

  // Touch
  let tid=null;
  cv.addEventListener('touchstart',e=>{if(window.HC3D&&window.HC3D.active)return;if(e.touches.length===1&&!phoneOpen){tid=e.touches[0].identifier;mx=e.touches[0].clientX;my=e.touches[0].clientY;mouseDown=true}});
  cv.addEventListener('touchmove',e=>{if(window.HC3D&&window.HC3D.active)return;for(let t of e.touches)if(t.identifier===tid){
    const dx=(t.clientX-mx)*.005,dy=(t.clientY-my)*.005;
    if(currentScene==='carInside'||currentScene==='deskInside'){if(!_camCutscene){carCamYaw=Math.max(-1.2,Math.min(1.2,carCamYaw-dx));carCamPitch=Math.max(-.4,Math.min(.4,carCamPitch-dy))}}
    else{if(!_camCutscene){camH-=dx;camV=Math.max(.15,Math.min(1.3,camV+dy))}}
    mx=t.clientX;my=t.clientY}});
  cv.addEventListener('touchend',()=>{mouseDown=false;tid=null});

  addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
}

// === PHONE ===
function setupPhone(){
  // App clicks
  document.querySelectorAll('.phone-app').forEach(el=>{
    el.addEventListener('click',()=>{
      const app=el.dataset.app;
      showPhonePage(app);
    });
  });
  // Back buttons
  document.querySelectorAll('.back-btn').forEach(el=>{
    el.addEventListener('click',()=>showPhonePage(el.dataset.back));
  });
  // Toggles (auto-close phone after action)
  document.querySelectorAll('.toggle').forEach(el=>{
    el.addEventListener('click',()=>{
      el.classList.toggle('on');
      const dev=el.parentElement.dataset.dev;
      if(dev){
        notify(el.classList.contains('on')?'✅':'⬜',`${el.parentElement.querySelector('span:nth-child(2)').textContent} 已${el.classList.contains('on')?'开启':'关闭'}`);
        setTimeout(closePhone,600);
      }
    });
  });
  // Car buttons (auto-close phone after action)
  document.querySelectorAll('.car-btn').forEach(el=>{
    el.addEventListener('click',()=>{
      const acts={unlock:'🔓 车辆已解锁',ac:'❄️ 空调已远程开启 24°C',trunk:'📦 后备箱已打开',find:'📍 寻车闪灯中...'};
      notify('🚗',acts[el.dataset.action]||'操作成功');
      if(el.dataset.action==='unlock')flashCarLights();
      completeTask('remote-car');
      setTimeout(closePhone,600);
    });
  });
  // Nav flow (auto-close phone)
  document.getElementById('nav-flow')?.addEventListener('click',()=>{
    notify('🗺️→🚗','导航已流转到车机中控屏');
    setTimeout(closePhone,600);
  });
  document.getElementById('nav-start')?.addEventListener('click',()=>{
    notify('🗺️','导航已开始');
    setTimeout(closePhone,600);
  });
  // Share devices (auto-close phone)
  document.querySelectorAll('.share-dev').forEach(el=>{
    el.addEventListener('click',()=>{
      notify('📤',`正在传输文件到 ${el.textContent.trim()}`);
      setTimeout(closePhone,600);
    });
  });
  // Update car connection status based on scene
}

// === CAR NARRATIVE STORY SYSTEM ===
let carStoryStep=0;
let carStoryActive=false;
let voiceAnimating=false;
let musicAnimating=false;

// Car story popup removed — narrative engine handles story via right-top panel
function startCarStory(){
  // No-op: car narrative is now driven by NarrativeEngine
  document.getElementById('car-btns').style.display='flex';
}

function playCarStoryStep(){}

let carActionHandlers={};
function setupCarActions(){

  document.querySelectorAll('.car-act-btn').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const act=btn.dataset.act;
      if(act==='exit'){
        voiceAnimating=false;musicAnimating=false;carNavAnimating=false;
        // Music keeps playing through scene transition (car → office → desk)
        const eng=window.NarrativeDemo&&window.NarrativeDemo.engine;
        const isCommute=eng&&eng.chapters[eng.currentChapter]&&eng.chapters[eng.currentChapter].id==='commute-car';
        doTransition(isCommute?'office':'street');
        // Notify engine AFTER starting transition
        if(eng)eng.onCarButton(act);
        return;
      }
      // Notify narrative engine first for non-exit buttons
      if(window.NarrativeDemo&&window.NarrativeDemo.engine){
        window.NarrativeDemo.engine.onCarButton(act);
      }
      if(act==='screen'){
        // Toggle music playback
        if(!musicAnimating){
          musicAnimating=true;carNavAnimating=false;carScreenMode=3;
          _playDemoMusic();_spawnMusicNotes();
        }else{
          musicAnimating=false;_stopDemoMusic();
          carNavAnimating=true;carScreenMode=2;
        }
      }else if(act==='voice'){
        voiceAnimating=true;carNavAnimating=false;
        carScreenMode=4; // voice mode — suppresses music screen drawing
        playBeep(1200,.08);
        setTimeout(()=>{voiceAnimating=false;
          if(musicAnimating){carScreenMode=3} // restore music screen
          else{carNavAnimating=true;carScreenMode=2} // restore nav
          playBeep(800,.1)},3000);
      }else if(act==='home'){
        carNavAnimating=false;
        carScreenMode=5; // home camera mode — suppresses music screen drawing
        drawHomeCameraView();
        setTimeout(()=>{playBeep(900,.15)},2500);
        setTimeout(()=>{
          if(musicAnimating){carScreenMode=3} // restore music screen
          else{carNavAnimating=true;carScreenMode=2} // restore nav
        },4000);
      }else if(act==='phone'){
        openPhone();
      }
    });
  });
}

function setupDeskActions(){
  document.querySelectorAll('[data-desk]').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const act=btn.dataset.desk;
      // Notify narrative engine (for step advancement)
      if(window.NarrativeDemo&&window.NarrativeDemo.engine){
        window.NarrativeDemo.engine.onDeskButton(act);
      }
      // Always trigger visual effects (supports repeated use)
      const fx=window._deskEffects;
      if(act==='pc'&&fx){
        // Don't stop music — let car music keep playing
        fx['pc-mirror']();
        notify('💻','手机电脑互联 - 手机画面已同步到电脑');
      }else if(act==='tablet'&&fx){
        // Don't stop music — let car music keep playing
        fx['app-relay']();
        notify('📱','应用接力 - 备忘录已从手机流转到平板');
      }else if(act==='earphone'){
        _stopDemoMusic();_stopDemoMusic2();
        if(window._deskEffects){
          window._deskEffects['audio-pre']();
          setTimeout(()=>{
            if(window._deskEffects)window._deskEffects['audio-switch']();
          },1500);
        }
        notify('🎧','耳机音频已从手机切换到平板');
        document.querySelector('[data-desk="earphone"]').style.display='none';
        document.querySelector('[data-desk="phone-back"]').style.display='';
      }else if(act==='phone-back'){
        // Switch back to phone
        if(window._deskEffects)window._deskEffects['audio-back']();
        notify('📱','耳机音频已切回手机');
        document.querySelector('[data-desk="phone-back"]').style.display='none';
        document.querySelector('[data-desk="earphone"]').style.display='';
      }else if(act==='exit'){
        // Skip remaining desk steps, jump to meeting step
        if(window.NarrativeDemo&&window.NarrativeDemo.engine){
          window.NarrativeDemo.engine.skipToStep('meeting-cast');
        }
        // Update clock to 2:00 PM (after working at desk)
        if(window._setOfficeClock)window._setOfficeClock(14,0);
        doTransition('office');
      }
    });
  });
}

function showCarActions(show){
  const el=document.getElementById('car-actions');
  el.classList.toggle('hidden',!show);
  if(!show){document.getElementById('car-story').classList.add('hidden');voiceAnimating=false;musicAnimating=false}
}

function showDeskActions(show){
  const el=document.getElementById('desk-actions');
  if(el)el.classList.toggle('hidden',!show);
}

function openPhone(){
  phoneOpen=true;
  document.getElementById('phone-overlay').classList.remove('hidden');
  showPhonePage('home');
  // Update car connection
  const cs=document.getElementById('car-conn-status');
  if(cs)cs.textContent=currentScene==='carInside'?'已连接':'未连接';
  const carDev=cs?.parentElement;
  if(carDev){carDev.classList.toggle('connected',currentScene==='carInside')}
}

function openPhoneToApp(app){
  openPhone();
  setTimeout(()=>showPhonePage(app),100);
}

function closePhone(){
  phoneOpen=false;
  document.getElementById('phone-overlay').classList.add('hidden');
}

function showPhonePage(name){
  document.querySelectorAll('.phone-page').forEach(p=>p.classList.remove('active'));
  const page=document.getElementById('phone-'+name);
  if(page)page.classList.add('active');
}


// === GAME LOOP ===
function animate(){
  requestAnimationFrame(animate);
  const dt=clock.getDelta();
  const t=clock.elapsedTime;
  if(playerMixer)playerMixer.update(dt);
  updatePlayer(dt);
  updateCamera(dt);
  updateInteraction();
  updateGlow();
  updateCarLights();
  updateFlowLines();
  updateRipples();
  _updateMusicNotes();
  // Update canvas textures
  if(tvAnimating)drawTVCasting(t);
  if(carNavAnimating&&carScreenMode===2)drawCarNav(t);
  if(voiceAnimating)drawVoiceAssistant();
  if(musicAnimating&&carScreenMode===3)drawMusicPlaying(t);
  // Update narrative subsystems
  const ND=window.NarrativeDemo;
  if(ND){
    if(ND.engine)ND.engine.update(dt);
    if(ND.labelSystem)ND.labelSystem.update(player,currentScene);
    if(ND.guideIndicator)ND.guideIndicator.update(t,player);
    if(ND.flowSystem)ND.flowSystem.update(dt);
  }
  if(window.HC3D&&window.HC3D.active)window.HC3D.frame(t);
  renderer.render(scene,camera);
}

// === COLLISION SYSTEM ===
// Box colliders: {x, z, hw, hd} (center x/z, half-width, half-depth)
const streetColliders=[
  // Car (at -12,-2, rotated 90° — scaled down)
  {x:-12,z:-2,hw:1.1,hd:2.2},
  // Home building
  {x:-18,z:-12,hw:4.5,hd:4.5},
  // Office building
  {x:18,z:-12,hw:5.5,hd:4.5},
];
const homeColliders=[
  // Furniture
  {x:3,z:-5,hw:1.8,hd:.7},       // sofa
  {x:3,z:-9.3,hw:1.6,hd:.5},     // TV stand
  {x:-8,z:-5,hw:1.3,hd:1.7},     // bed
  {x:-10,z:6,hw:.5,hd:.5},        // fridge
  {x:-10.4,z:3,hw:.5,hd:2.2},     // left counter
  {x:-8.5,z:.3,hw:2.2,hd:.5},     // back counter
  {x:6,z:6,hw:.5,hd:.5},          // washer
  {x:-7,z:5,hw:1,hd:.7},          // dining table
  {x:3,z:-7.2,hw:.8,hd:.5},       // coffee table
  {x:-10,z:-8,hw:.7,hd:.5},       // wardrobe
  {x:10.3,z:-6,hw:.4,hd:.8},      // bookshelf
  {x:10,z:8.5,hw:.4,hd:.5},       // toilet
  {x:8,z:9.3,hw:.4,hd:.4},        // sink
  // Interior walls (bedroom x=-3 vertical)
  {x:-3,z:-6,hw:.2,hd:4},         // bedroom wall back section z=-10 to -2
  // doorway z=-2 to 0 (NO collider here)
  {x:-3,z:7.25,hw:.2,hd:2.75},    // kitchen wall front section z=4.5 to 10
  {x:-3,z:.5,hw:.2,hd:.5},        // kitchen wall back section z=0 to 1
  // Kitchen-bedroom horizontal wall (z=0, full)
  {x:-7,z:0,hw:4,hd:.2},
  // Bathroom walls
  {x:5.5,z:5,hw:.5,hd:.2},        // bathroom front left
  {x:9.75,z:5,hw:1.25,hd:.2},     // bathroom front right
  {x:5,z:7.25,hw:.2,hd:2.25},     // bathroom left wall
];
const officeColliders=[
  {x:-3,z:-5.5,hw:.2,hd:3.5},   // dividing wall top
  {x:-3,z:5.5,hw:.2,hd:3.5},    // dividing wall bottom
  {x:-7,z:-1,hw:2.2,hd:1.3},    // conference table
  {x:2,z:-5,hw:1.2,hd:.7},      // workstation 1
  {x:7,z:-5,hw:1.2,hd:.7},      // workstation 2
  {x:2,z:-1,hw:1.2,hd:.7},      // workstation 3
  {x:7,z:-1,hw:1.2,hd:.7},      // workstation 4 (player)
];

function getColliders(){
  if(currentScene==='street')return streetColliders;
  if(currentScene==='home')return homeColliders;
  if(currentScene==='office')return officeColliders;
  return[];
}

function checkCollision(px,pz){
  const r=0.3; // player radius
  const colliders=getColliders();
  for(let c of colliders){
    if(px+r>c.x-c.hw && px-r<c.x+c.hw && pz+r>c.z-c.hd && pz-r<c.z+c.hd){
      return true;
    }
  }
  return false;
}

function updatePlayer(dt){
  if(phoneOpen||transitioning)return;
  // Block movement during camera cutscenes
  if(_camCutscene)return;
  // Block movement during chapter title card
  const ccEl=document.getElementById('chapter-card');
  if(ccEl&&!ccEl.classList.contains('hidden'))return;
  // No movement in first-person seated scenes (car interior, desk)
  if(currentScene==='carInside'||currentScene==='deskInside')return;
  let dx=0,dz=0;
  if(keys['w']||keys['arrowup'])dz=1;
  if(keys['s']||keys['arrowdown'])dz=-1;
  if(keys['a']||keys['arrowleft'])dx=-1;
  if(keys['d']||keys['arrowright'])dx=1;

  const wasWalking=isWalking;
  isWalking=dx!==0||dz!==0;

  // Stand up from lying down when player starts moving (only once)
  if(isWalking&&playerInBed&&currentScene==='home'){
    playerInBed=false;
    playerMesh.rotation.set(0,0,0);playerMesh.position.y=0;
    player.x=-5.5;player.z=-7;
    playerMesh.position.x=player.x;playerMesh.position.z=player.z;
    // Advance narrative from "in bed" to "lights" step
    if(window.NarrativeDemo&&window.NarrativeDemo.engine&&window.NarrativeDemo.engine.active){
      window.NarrativeDemo.engine.advanceStep();
    }
    // Trigger morning lights + curtain opening
    if(homeGroup){
      let step=0;
      const lightUp=setInterval(()=>{
        homeGroup.traverse(ch=>{if(ch.isPointLight)ch.intensity=Math.min(ch.intensity+.02,.4)});
        step++;if(step>40)clearInterval(lightUp);
      },200);
      // Curtain opening: slide apart, narrow, show tie-backs
      if(homeGroup.userData&&homeGroup.userData.curtainL){
        const cL=homeGroup.userData.curtainL;
        const cR=homeGroup.userData.curtainR;
        const tL=homeGroup.userData.tieL;
        const tR=homeGroup.userData.tieR;
        const wX=homeGroup.userData.winX||-7;
        // Camera focus on window during curtain opening
        playSFX('curtain');
        playSFX('light');
        startCameraFocus(
          {x:-6.5,y:2.2,z:-7.5},  // camera near bed, looking at window
          {x:wX,y:2,z:-9.9},       // look at window
          3                          // hold 3 seconds
        );
        let cStep=0;
        const curtainAnim=setInterval(()=>{
          // Slide curtains apart from center
          cL.position.x=wX-.78-cStep*.035;
          cR.position.x=wX+.78+cStep*.035;
          // Narrow curtains (bunching up)
          cL.scale.x=Math.max(.22,1-cStep*.028);
          cR.scale.x=Math.max(.22,1-cStep*.028);
          cStep++;
          if(cStep>25){
            clearInterval(curtainAnim);
            // Show tie-backs
            if(tL)tL.visible=true;
            if(tR)tR.visible=true;
          }
        },80);
      }
    }
    return; // skip movement this frame, just stand up
  }

  // Don't allow movement while still in bed
  if(playerInBed)return;

  if(isWalking){
    const fwd=new THREE.Vector3(-Math.sin(camH),0,-Math.cos(camH));
    const rt=new THREE.Vector3(Math.cos(camH),0,-Math.sin(camH));
    const dir=new THREE.Vector3();
    dir.addScaledVector(fwd,dz).addScaledVector(rt,dx).normalize();
    const newX=player.x+dir.x*SPEED;
    const newZ=player.z+dir.z*SPEED;
    // Collision check against box colliders
    if(!checkCollision(newX,newZ)){
      player.x=newX;player.z=newZ;
    }else{
      // Try sliding along axes
      if(!checkCollision(newX,player.z))player.x=newX;
      else if(!checkCollision(player.x,newZ))player.z=newZ;
    }
    const b=player._bounds||[-20,20,-15,15];
    player.x=Math.max(b[0],Math.min(b[1],player.x));
    player.z=Math.max(b[2],Math.min(b[3],player.z));
    player.angle=Math.atan2(dir.x,dir.z);

    // Crossfade to walk
    if(!wasWalking && playerWalkAction && playerIdleAction){
      playerWalkAction.reset();
      playerWalkAction.setEffectiveWeight(1);
      playerWalkAction.crossFadeFrom(playerIdleAction, 0.25, true);
    }
  }else{
    // Crossfade to idle
    if(wasWalking && playerIdleAction && playerWalkAction){
      playerIdleAction.reset();
      playerIdleAction.setEffectiveWeight(1);
      playerIdleAction.crossFadeFrom(playerWalkAction, 0.25, true);
    }
  }

  playerMesh.position.x=player.x;playerMesh.position.z=player.z;
  // Adjust y for sidewalk height in street scene
  if(currentScene==='street'){
    const az=Math.abs(player.z);
    playerMesh.position.y=(az>=7&&az<=10)?0.245:0;
  }
  playerMesh.rotation.y=player.angle;
}

// === CAMERA CUTSCENE SYSTEM ===
let _camCutscene=null;
function startCameraFocus(targetPos,lookAtPos,holdTime,onDone){
  // Save current camera state
  const savedPos=camera.position.clone();
  const savedLookAt=new THREE.Vector3(player.x,.8,player.z);
  _camCutscene={
    targetPos:new THREE.Vector3(targetPos.x,targetPos.y,targetPos.z),
    lookAtPos:new THREE.Vector3(lookAtPos.x,lookAtPos.y,lookAtPos.z),
    savedPos,savedLookAt,
    phase:'moveTo', // moveTo -> hold -> moveBack -> done
    t:0,moveTime:1.0,holdTime:holdTime||3,
    onDone:onDone||null
  };
}
function updateCameraCutscene(dt){
  if(!_camCutscene)return false;
  const cs=_camCutscene;
  cs.t+=dt;
  if(cs.phase==='moveTo'){
    const f=Math.min(cs.t/cs.moveTime,1);
    const ease=f<.5?2*f*f:1-Math.pow(-2*f+2,2)/2; // easeInOutQuad
    camera.position.lerpVectors(cs.savedPos,cs.targetPos,ease);
    const lk=new THREE.Vector3().lerpVectors(cs.savedLookAt,cs.lookAtPos,ease);
    camera.lookAt(lk);
    if(f>=1){cs.phase='hold';cs.t=0}
  }else if(cs.phase==='hold'){
    camera.position.copy(cs.targetPos);
    camera.lookAt(cs.lookAtPos);
    if(cs.t>=cs.holdTime){cs.phase='moveBack';cs.t=0}
  }else if(cs.phase==='moveBack'){
    const f=Math.min(cs.t/cs.moveTime,1);
    const ease=f<.5?2*f*f:1-Math.pow(-2*f+2,2)/2;
    camera.position.lerpVectors(cs.targetPos,cs.savedPos,ease);
    const lk=new THREE.Vector3().lerpVectors(cs.lookAtPos,cs.savedLookAt,ease);
    camera.lookAt(lk);
    if(f>=1){
      if(cs.onDone)cs.onDone();
      _camCutscene=null;
    }
  }
  return true; // camera is being controlled by cutscene
}
window.startCameraFocus=startCameraFocus;

let carCamYaw=0,carCamPitch=0;

function updateCamera(dt){
  if(window.HC3D&&window.HC3D.active&&window.HC3D.updateOrbit(dt))return;
  // Check if cutscene is active
  if(updateCameraCutscene(dt||0.016))return;

  if(currentScene==='carInside'){
    // Driver POV - pulled back to see full dashboard
    camera.fov=65;
    camera.updateProjectionMatrix();
    const eyePos=new THREE.Vector3(-.45,1.1,1.0);
    camera.position.lerp(eyePos,.12);
    const lookX=eyePos.x+Math.sin(carCamYaw)*2;
    const lookY=1.0+Math.sin(carCamPitch)*.8;
    const lookZ=eyePos.z-Math.cos(carCamYaw)*2;
    camera.lookAt(lookX,lookY,lookZ);
    return;
  }
  if(currentScene==='deskInside'){
    // Desk POV - seated, looking at desk surface and monitor
    camera.fov=60;
    camera.updateProjectionMatrix();
    const eyePos=new THREE.Vector3(0,1.15,1.0);
    camera.position.lerp(eyePos,.12);
    const lookX=Math.sin(carCamYaw)*.8;
    const lookY=.85+Math.sin(carCamPitch)*.5;
    const lookZ=-Math.cos(carCamYaw)*1.5;
    camera.lookAt(lookX,lookY,lookZ);
    return;
  }
  // Reset FOV for other scenes
  if(camera.fov!==55){camera.fov=55;camera.updateProjectionMatrix()}
  let td=camDist;
  // Lower camera angle (near head height)
  const baseV=Math.max(camV,0.2);
  const tx=player.x+Math.sin(camH)*td*Math.cos(baseV);
  let ty=1.2+td*Math.sin(baseV); // lower: 1.2 instead of 1.6
  const tz=player.z+Math.cos(camH)*td*Math.cos(baseV);

  // Raycast from camera to player to detect occlusion
  const camPos=new THREE.Vector3(tx,ty,tz);
  const playerPos=new THREE.Vector3(player.x,1,player.z);
  const dir=playerPos.clone().sub(camPos).normalize();
  const ray=new THREE.Raycaster(camPos,dir,0,camPos.distanceTo(playerPos));
  const group=currentScene==='home'?homeGroup:currentScene==='office'?officeGroup:streetGroup;
  if(group){
    const hits=ray.intersectObjects(group.children,true);
    if(hits.length>0){
      // Something blocking view - raise camera
      ty+=2;
    }
  }

  camera.position.lerp(new THREE.Vector3(tx,ty,tz),.08);
  camera.lookAt(player.x,.8,player.z);
}

function updateInteraction(){
  nearestItem=null;
  let minD=currentScene==='carInside'?10:999;
  const pp=new THREE.Vector3(player.x,0,player.z);
  interactables.forEach(it=>{
    if(it.scene!==currentScene)return;
    if(window.HC3D&&window.HC3D.active&&it.autoTrigger)return;
    if(it.disabled)return; // skip disabled items
    if(it._narrativeLocked&&!it.autoTrigger)return; // skip locked by narrative (but allow auto-triggers)
    const wp=new THREE.Vector3();it.mesh.getWorldPosition(wp);wp.y=0;
    const d=pp.distanceTo(wp);
    const itemRange=it.interactRange||INTERACT_DIST;
    // Auto-trigger items (no E needed)
    if(it.autoTrigger&&!it.autoTriggered&&d<(it.autoRange||INTERACT_DIST)){
      it.autoTriggered=true;
      if(it.action)it.action();
    }
    // Notify narrative engine of proximity for all items
    if(window.NarrativeDemo&&window.NarrativeDemo.engine){
      window.NarrativeDemo.engine.checkProximity(pp,it.name,d);
    }
    // Skip already-triggered auto items when selecting nearest interactive
    if(it.autoTrigger&&it.autoTriggered)return;
    if(d<itemRange&&d<minD){minD=d;nearestItem=it}
  });
  const pr=document.getElementById('interact-prompt');
  if(nearestItem&&!phoneOpen&&!transitioning&&!nearestItem.autoTrigger){
    pr.classList.remove('hidden');
    pr.querySelector('.prompt-text').textContent=`${nearestItem.icon} ${nearestItem.desc}`;
  }else{
    pr.classList.add('hidden');
  }
}

function updateGlow(){
  const t=clock.elapsedTime;

  // Get the current narrative step's target device name
  let activeDevice=null;
  if(window.NarrativeDemo&&window.NarrativeDemo.engine&&window.NarrativeDemo.engine.active){
    const eng=window.NarrativeDemo.engine;
    const ch=eng.chapters[eng.currentChapter];
    const step=ch?.steps[eng.currentStep];
    if(step&&step.trigger){
      activeDevice=step.trigger.device||step.trigger.target||null;
    }
  }

  glowRings.forEach(g=>{
    if(g._disabled)return;
    // Visibility by scene
    const p=g.ring.parent;
    const inScene=(p===streetGroup&&currentScene==='street')||(p===homeGroup&&currentScene==='home')||(p===officeGroup&&currentScene==='office');
    const isActive=inScene&&activeDevice&&g.name===activeDevice;

    // All interactables: show default subtle glow
    g.ring.visible=inScene;
    if(g.beam)g.beam.visible=inScene;
    if(g.core)g.core.visible=inScene;
    // Particles only on active device
    if(g.particleGroup)g.particleGroup.visible=isActive;

    if(!inScene)return;

    if(isActive){
      // === ACTIVE DEVICE: strong pulsing effect ===
      g.ring.position.y=.06+Math.sin(t*2.5+g.t)*.06;
      g.ring.material.opacity=.55+Math.sin(t*3+g.t)*.3;
      g.ring.material.color.setHex(0xff8800);
      g.ring.rotation.z=t*.6;
      g.ring.scale.setScalar(1.15+Math.sin(t*2)*.12);

      if(g.beam){
        g.beam.material.opacity=.18+Math.sin(t*1.8+g.t)*.1;
        g.beam.material.color.setHex(0xff8800);
        g.beam.rotation.y=t*1.2+g.t;
        g.beam.position.y=1.3+Math.sin(t+g.t)*.15;
        g.beam.scale.set(1.2+Math.sin(t*2)*.15,1,1.2+Math.sin(t*2)*.15);
      }
      if(g.core){
        g.core.material.opacity=.28+Math.sin(t*3+g.t)*.15;
        g.core.material.color.setHex(0xffcc44);
        g.core.rotation.y=-t*1.5+g.t;
        g.core.position.y=1.3+Math.sin(t*1.5+g.t)*.12;
      }

      // Floating particles orbit
      if(g.particleGroup){
        g.particleGroup.children.forEach(pt=>{
          const u=pt.userData;
          const a=u.angle+t*u.speed;
          pt.position.x=Math.cos(a)*u.radius;
          pt.position.z=Math.sin(a)*u.radius;
          pt.position.y=.3+u.yOff+Math.sin(t*2+u.angle)*.35;
          pt.material.opacity=.4+Math.sin(t*3+u.angle)*.35;
          pt.scale.setScalar(.7+Math.sin(t*4+u.angle)*.5);
        });
      }
    }else{
      // === DEFAULT: subtle quiet glow ===
      g.ring.position.y=.05+Math.sin(t*1.5+g.t)*.02;
      g.ring.material.opacity=.15+Math.sin(t*2+g.t)*.08;
      g.ring.material.color.setHex(C.orange);
      g.ring.rotation.z=t*.3;
      g.ring.scale.setScalar(1);

      if(g.beam){
        g.beam.material.opacity=.04+Math.sin(t*1.2+g.t)*.02;
        g.beam.material.color.setHex(C.orange);
        g.beam.rotation.y=t*.5+g.t;
        g.beam.position.y=1.25;
        g.beam.scale.set(1,1,1);
      }
      if(g.core){
        g.core.material.opacity=.06+Math.sin(t*2+g.t)*.04;
        g.core.material.color.setHex(0xffaa44);
        g.core.rotation.y=-t*.8+g.t;
        g.core.position.y=1.25;
      }
    }
  });
}

// === NOTIFICATIONS ===
function notify(icon,text,opts){
  if(window.HC3D&&window.HC3D.active){window.HC3D.notice(icon,text);return;}
  playSFX('notification');
  // Use NotificationQueue if available (better UI with icons)
  if(window.NarrativeDemo&&window.NarrativeDemo.notifQueue){
    window.NarrativeDemo.notifQueue.push(icon,text,opts);
    return;
  }
  // Fallback
  const el=document.getElementById('notification');
  el.querySelector('.notif-icon').textContent=icon;
  el.querySelector('.notif-text').textContent=text;
  el.classList.remove('hidden');
  el.classList.add('show');
  clearTimeout(el._timer);clearTimeout(el._timer2);
  el._timer=setTimeout(()=>el.classList.remove('show'),2800);
  el._timer2=setTimeout(()=>el.classList.add('hidden'),3200);
}

// === TIME OF DAY ===
let _todAnim=null;
function setTimeOfDay(tod){
  // tod: 'morning' | 'evening' | 'night'
  const targets={
    morning:{bg:0x78c8f0,fog:0x78c8f0,amb:.35,hemiSky:0x88ccff,hemiGnd:0x88aa66,hemi:.3,sun:.9},
    evening:{bg:0x1a2040,fog:0x1a2040,amb:.12,hemiSky:0x2a3050,hemiGnd:0x1a1520,hemi:.1,sun:.15},
    night:  {bg:0x0a1020,fog:0x0a1020,amb:.08,hemiSky:0x1a2030,hemiGnd:0x0a0a10,hemi:.06,sun:.05},
  };
  const t=targets[tod]||targets.morning;
  const L=window._sceneLights;if(!L)return;
  const bgTarget=new THREE.Color(t.bg);
  const fogTarget=new THREE.Color(t.fog);
  const hemiSkyTarget=new THREE.Color(t.hemiSky);
  const hemiGndTarget=new THREE.Color(t.hemiGnd);
  if(_todAnim)clearInterval(_todAnim);
  let step=0;
  _todAnim=setInterval(()=>{
    step++;
    const f=Math.min(step/30,1); // 30 steps over ~1s
    scene.background.lerp(bgTarget,f);
    scene.fog.color.lerp(fogTarget,f);
    L.ambLight.intensity+=(t.amb-L.ambLight.intensity)*f;
    L.hemiLight.intensity+=(t.hemi-L.hemiLight.intensity)*f;
    L.hemiLight.color.lerp(hemiSkyTarget,f);
    L.hemiLight.groundColor.lerp(hemiGndTarget,f);
    L.sun.intensity+=(t.sun-L.sun.intensity)*f;
    if(step>=30)clearInterval(_todAnim);
  },33);
}
window.setTimeOfDay=setTimeOfDay;

// === LOADING ===
function finishLoading(){
  const fill=document.querySelector('.loader-fill');
  let p=0;
  const iv=setInterval(()=>{
    p+=Math.random()*18+8;
    if(p>=100){p=100;clearInterval(iv);
      setTimeout(()=>{
        document.getElementById('loading-screen').classList.add('fade-out');
        setTimeout(()=>document.getElementById('loading-screen').style.display='none',800);
      },200);
    }
    fill.style.width=p+'%';
  },120);
}

// === GO ===
// Adapter inside the existing scene closure. Original mode remains available.
const hcState={active:false,silent:false,id:'arrival',tv:'idle',car:'idle',rear:'idle',audio:false,title:'远山来信',position:'23:18',people:false,seat:'unknown',dirty:true,lastDraw:0,sourcePaused:false};
const hcTVButtons={accept:{x:.10,y:.68,w:.37,h:.17},reject:{x:.53,y:.68,w:.37,h:.17}};
let hcRear=null,hcRearCanvas=null,hcRearCtx=null,hcRearTex=null;
function hcScreen(ctx,canvas,type){
 const w=canvas._lw||canvas.width,h=canvas._lh||canvas.height;
 ctx.save();ctx.clearRect(0,0,w,h);ctx.fillStyle='#182b29';ctx.fillRect(0,0,w,h);ctx.textAlign='center';
 if(type==='playing'||type==='paused'){
  const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#a5b9ad');g.addColorStop(1,'#d7cca0');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#f5dfa0';ctx.beginPath();ctx.arc(w*.73,h*.28,h*.13,0,Math.PI*2);ctx.fill();
  for(const [y,c]of[[.63,'#4a6b61'],[.8,'#819966']]){ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(0,h);ctx.lineTo(0,h*y);ctx.quadraticCurveTo(w*.35,h*(y-.3),w,h*y);ctx.lineTo(w,h);ctx.fill();}
  ctx.fillStyle='#234634';ctx.font='bold 32px serif';ctx.fillText(hcState.title,w*.42,h*.39);ctx.font='11px sans-serif';ctx.fillText('示例内容 · 同一会话',w*.42,h*.52);
  ctx.fillStyle='#112720dd';ctx.fillRect(0,h-40,w,40);ctx.fillStyle='#e8efd9';ctx.font='13px sans-serif';ctx.fillText((type==='paused'?'已暂停':'正在续播')+'  ·  '+hcState.position,w/2,h-16);
 }else if(type==='audio'){
  ctx.fillStyle='#a8c58b';for(let i=0;i<18;i++){const z=12+18*Math.abs(Math.sin(i*.7+clock.elapsedTime));ctx.fillRect(w*.25+i*w*.028,h*.33-z/2,w*.013,z);}
  ctx.fillStyle='#e2ecd6';ctx.font='23px sans-serif';ctx.fillText('只接续音频',w/2,h*.58);ctx.font='14px sans-serif';ctx.fillText(hcState.title+'  ·  '+hcState.position,w/2,h*.75);ctx.fillStyle='#9bad8a';ctx.font='10px sans-serif';ctx.fillText('前排不展示视频画面',w/2,h*.9);
 }else if(type==='offer'&&hcState.tvPrompt){
  ctx.fillStyle='#233c34';ctx.fillRect(0,0,w,h);ctx.fillStyle='#eef2e3';ctx.beginPath();ctx.roundRect(w*.055,h*.10,w*.89,h*.80,14);ctx.fill();
  ctx.fillStyle='#61725a';ctx.font='13px sans-serif';ctx.fillText('语音助手 · 你的周五预约',w/2,h*.23);
  ctx.fillStyle='#294434';ctx.font='bold 25px sans-serif';ctx.fillText('要看《'+hcState.title+'》吗？',w/2,h*.41);
  ctx.fillStyle='#75836a';ctx.font='13px sans-serif';ctx.fillText('已到家 · 电视空闲 · 仅在你确认后播放',w/2,h*.55);
  for(const [action,r]of Object.entries(hcTVButtons)){ctx.fillStyle=action==='accept'?'#3e6048':'#dde4d2';ctx.beginPath();ctx.roundRect(w*r.x,h*r.y,w*r.w,h*r.h,7);ctx.fill();ctx.fillStyle=action==='accept'?'#f8f8ee':'#4e644b';ctx.font='17px sans-serif';ctx.fillText(action==='accept'?'现在观看':'这次不需要',w*(r.x+r.w/2),h*(r.y+r.h*.65));}
 }else{
  ctx.fillStyle='#9cb79a';ctx.font='23px sans-serif';ctx.fillText(type==='busy'?'设备正在使用':type==='off'?'电视尚未开启':type==='confirming'?'正在确认接续':type==='failed'?'暂未接续成功':'等待用户选择',w/2,h*.44);
  ctx.fillStyle='#6f8b7d';ctx.font='13px sans-serif';ctx.fillText(type==='busy'?'保留原会话，不抢占':type==='off'?'预约不会自动开机':type==='confirming'?'目标确认前，原端保持不变':type==='failed'?'原设备与断点已保留':'尚未收到播放指令',w/2,h*.62);
 }
 ctx.restore();
}
function hcRearScreen(){
 if(hcRear)return;
 hcRearCanvas=document.createElement('canvas');hcRearCanvas.width=1024;hcRearCanvas.height=576;hcRearCanvas._lw=512;hcRearCanvas._lh=288;hcRearCtx=hcRearCanvas.getContext('2d');hcRearCtx.scale(2,2);hcRearTex=new THREE.CanvasTexture(hcRearCanvas);hcRearTex.minFilter=THREE.LinearFilter;
 const passenger=carInsideGroup.userData.continuityFrontSeats.find(s=>s.userData.continuitySeat==='passenger');
 // Clamp to the existing passenger headrest posts. The screen faces the rear row (+z).
 const mount=new THREE.Group();mount.name='rear-headrest-mount';passenger.add(mount);
 for(const x of[-.06,.06])mount.add(pos(bx(.03,.025,.04,0x333c3b,{m:.3}),x,.5,.30));
 mount.add(pos(bx(.18,.025,.035,0x333c3b,{m:.3}),0,.5,.325));
 mount.add(pos(bx(.025,.12,.035,0x333c3b,{m:.3}),0,.555,.35));
 mount.add(pos(bx(.035,.035,.11,0x333c3b,{m:.3}),0,.60,.385));
 hcRear=new THREE.Group();hcRear.name='rear-seat-tablet';hcRear.position.set(0,.62,.43);mount.add(hcRear);
 const frame=bx(.38,.24,.03,0x111712);hcRear.add(frame);
 const plane=new THREE.Mesh(new THREE.PlaneGeometry(.35,.196875),new THREE.MeshBasicMaterial({map:hcRearTex}));plane.position.z=.016;hcRear.add(plane);
 const rearRow=new THREE.Group();rearRow.name='rear-passenger-row';
 rearRow.add(pos(bx(1.85,.13,.56,0xd0c0a8,{r:.7}),0,.23,1.27));
 rearRow.add(pos(bx(1.85,.57,.10,0xd0c0a8,{r:.7}),0,.56,1.60));
 for(const x of[-.6,0,.6]){rearRow.add(pos(bx(.27,.18,.08,0xd0c0a8,{r:.7}),x,.96,1.60));rearRow.add(pos(bx(.005,.005,.48,0xb2a58d),x-.26,.30,1.27));}
 rearRow.add(pos(bx(4,.04,.35,0x1a1818),0,-.02,1.575));
 rearRow.add(pos(bx(3.6,.03,.7,0xd0c8c0),0,1.6,1.3));carInsideGroup.add(rearRow);
 const item={mesh:hcRear,name:'后排屏幕',icon:'▣',desc:'查看后排屏幕',scene:'carInside',disabled:true,action:()=>window.HC3D.onDevice?.('后排屏幕')};interactables.push(item);hcState.rearItem=item;
}
function hcRearPoint(){return hcRear.getWorldPosition(new THREE.Vector3());}
function hcRearFocus(){const p=hcRearPoint();hcFocus({x:p.x+.12,y:1.04,z:1.40},{x:p.x,y:p.y,z:p.z});}
function hcFocus(pos,look){hcState.view='device';hcState.orbit=null;_camCutscene=null;camera.fov=55;camera.updateProjectionMatrix();if(playerMesh)playerMesh.visible=!['carInside','deskInside'].includes(currentScene);startCameraFocus(pos,look,100000);window.HC3D?.onPerspective?.();}
function hcHomeFocus(){hcFocus({x:3,y:1.9,z:-3.7},{x:3,y:1.1,z:-9.45});}
function hcPreset(id,entered){
 hcState.silent=true;keys={};playerInBed=false;autoEvents.enteredHome=true;autoEvents.enteredCar=true;tvAnimating=false;carNavAnimating=false;musicAnimating=false;voiceAnimating=false;
 _stopDemoMusic();_stopDemoMusic2();pauseBGM();
 if(!entered){
  if(id==='departure'){switchScene('home');player.x=3;player.z=-3.5;hcHomeFocus();}
  else if(id==='booking'){switchScene('office');player.x=0;player.z=3;hcFocus({x:5,y:5,z:6},{x:0,y:.6,z:0});}
  else{switchScene('street');player.x=id==='rear'||id==='front'?-12:-18;player.z=-5;hcFocus({x:-7,y:7,z:7},{x:id==='rear'||id==='front'?-12:-18,y:1,z:-7});}
 }else if(['arrival','booking','interrupted'].includes(id)){
  switchScene('home');player.x=3;player.z=-3.5;hcHomeFocus();
 }else if(id==='departure'){
  switchScene('street','home');player.x=-18;player.z=-6;hcFocus({x:-10,y:5,z:4},{x:-18,y:1,z:-10});
 }else{
  switchScene('carInside');
  if(id==='rear'){player.x=.6;player.z=1.35;hcRearFocus();}
  else hcFocus({x:-.25,y:1.15,z:1.25},{x:.15,y:.9,z:-1.02});
 }
 if(currentScene==='home'){homeGroup.traverse(ch=>{if(ch.isPointLight)ch.intensity=.45});}
 playerMesh.position.set(player.x,0,player.z);playerMesh.visible=currentScene!=='carInside';
 if(id==='departure')window.HC3D.setPerspective('third-person',0);
 setTimeOfDay('morning');
 const lightStamp=(hcState.lightStamp||0)+1;hcState.lightStamp=lightStamp;
 setTimeout(()=>{if(hcState.active&&hcState.lightStamp===lightStamp&&id!=='rear'&&id!=='front'){clearInterval(_todAnim);scene.background.setHex(0xc3ccb7);scene.fog.color.setHex(0xc3ccb7);const L=window._sceneLights;L.ambLight.intensity=.5;L.hemiLight.intensity=.4;L.sun.intensity=.65;L.sun.color.setHex(0xffe4bc);}},1100);
 _stopDemoMusic();_stopDemoMusic2();pauseBGM();if(_bgm)_bgm.muted=true;if(_demoAudio)_demoAudio.muted=true;if(_demoAudio2)_demoAudio2.muted=true;
 hcState.silent=false;hcState.dirty=true;
}
function hcBoxAnchor(point,width,height){
 const r=renderer.domElement.getBoundingClientRect(),p=new THREE.Vector3(...point).project(camera),l=new THREE.Vector3(point[0]-width/2,point[1]-height/2,point[2]).project(camera),u=new THREE.Vector3(point[0]+width/2,point[1]+height/2,point[2]).project(camera);
 return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2,width:Math.abs(u.x-l.x)*r.width/2,height:Math.abs(u.y-l.y)*r.height/2,visible:p.z<1&&p.z>-1};
}
window.HC3D={
 get active(){return hcState.active;},
 activate(){hcState.active=true;document.body.classList.add('hc-mode');const eng=window.NarrativeDemo?.engine;if(eng){eng.active=false;eng.freeMode=true;eng._unlockAllInteractables();}for(const id of ['tutorial-overlay','chapter-card','completion-screen','story-panel','phone-overlay'])document.getElementById(id)?.classList.add('hidden');playerInBed=false;playerMesh.visible=true;hcRearScreen();hcRear.userData.hcDevice='后排屏幕';this.installInputs();this.resize();},
 prepare(id,opts){hcState.id=id;hcState.title=opts.title;hcState.position=opts.position;hcState.tv=id==='departure'?'playing':'idle';hcState.car='idle';hcState.rear='idle';hcState.audio=false;hcState.sourcePaused=false;hcRear.visible=id==='rear';hcState.rearItem.disabled=id!=='rear';this.conditions(opts);hcPreset(id,false);},
 enter(){hcPreset(hcState.id,true);this.sceneEntered(currentScene,'tour');},
 portal(name){const target={'进入家':'home','出门':'street','上车':'carInside','下车':'street'}[name];if(!target)return;_camCutscene=null;doTransition(target);if(target==='carInside')setTimeout(()=>this.focusCurrent(),650);},
 sceneEntered(name,from){if(hcState.silent)return;if(this.onScene)this.onScene(name,from);},
 conditions(opts){if(opts.title)hcState.title=opts.title;if(opts.position)hcState.position=opts.position;hcState.people=opts.presence==='others';if(homeGroup?.userData?.continuityPeople)homeGroup.userData.continuityPeople.forEach(n=>n.visible=hcState.people);if(hcState.id!=='departure'){hcState.tv=opts.targetPower===false?'off':opts.targetState==='busy'?'busy':hcState.tv==='playing'?'playing':'idle';}hcState.dirty=true;},
 prompt(show,info={}){hcState.tvPrompt=show?{title:info.title,buttons:hcTVButtons}:null;if(hcState.id==='booking'){if(show)hcState.tv='offer';else if(info.stage==='handing')hcState.tv='confirming';else if(info.stage==='failed')hcState.tv='failed';else if(['offer','confirming','failed'].includes(hcState.tv))hcState.tv='idle';hcState.dirty=true;}},
 focusTV(){if(innerWidth<=820)hcFocus({x:3,y:1.55,z:-6.3},{x:3,y:1.1,z:-9.55});else hcHomeFocus();},
 tvActionAt(uv){if(!hcState.tvPrompt)return null;const x=uv.x,y=1-uv.y;for(const [action,r]of Object.entries(hcTVButtons))if(x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h)return action;return null;},
 getTVScreen(){const mesh=homeGroup.userData.continuityTV;if(!mesh)return null;const r=renderer.domElement.getBoundingClientRect(),project=(u,v)=>{const p=mesh.localToWorld(new THREE.Vector3((u-.5)*2.8,(.5-v)*1.6,.016)).project(camera);return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2,visible:currentScene==='home'&&p.z<1&&p.z>-1};};return {surface:'3d-canvas-texture',prompt:!!hcState.tvPrompt,corners:[[0,0],[1,0],[1,1],[0,1]].map(p=>project(...p)),actions:Object.fromEntries(Object.entries(hcTVButtons).map(([a,b])=>[a,project(b.x+b.w/2,b.y+b.h/2)]))};},
 getRearScreen(){const point=hcRearPoint(),r=renderer.domElement.getBoundingClientRect(),p=point.clone().project(camera);return {mount:'passenger-headrest',seat:hcRear.parent.parent.userData.continuitySeat,position:point.toArray(),screenSize:[.35,.196875],facesRear:true,x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2,visible:hcRear.visible&&currentScene==='carInside'&&p.z<1&&p.z>-1};},
 commit(d,sourcePaused){
  hcState.sourcePaused=sourcePaused;
  const end=d.target.id==='living-speaker'?[4.5,.7,-9.3]:d.target.id==='rear-screen'?hcRearPoint().toArray():d.target.id==='car-audio'?[.1,.85,-1]:[3,1.1,-9.45];
  if(d.target.id==='personal-phone'){hcState.tv=sourcePaused?'paused':'playing';createFlowLine(new THREE.Vector3(-18,2,-10),new THREE.Vector3(player.x,1,player.z),1.4);}
  else{createFlowLine(new THREE.Vector3(player.x,1,player.z),new THREE.Vector3(...end),1.5);if(d.target.id==='living-tv')hcState.tv='playing';else if(d.target.id==='rear-screen')hcState.rear='playing';else if(d.target.id==='car-audio')hcState.car='audio';else hcState.audio=true;}
  if(d.target.id==='living-speaker')hcFocus({x:4.55,y:.9,z:-8.45},{x:4.5,y:.52,z:-9.3});
  hcState.dirty=true;
 },
 observeSource(){hcState.silent=true;switchScene('home');hcState.silent=false;hcHomeFocus();},
 freeView(){this.setPerspective('third-person');},
 resetPerspective(){if(hcState.view==='third-person'||hcState.view==='first-person')this.setPerspective(hcState.view);else this.focusCurrent();},
 focusCurrent(){if(currentScene==='home')hcHomeFocus();else if(currentScene==='carInside'){if(hcState.id==='rear')hcRearFocus();else hcFocus({x:-.25,y:1.15,z:1.25},{x:.15,y:.9,z:-1.02});}else hcFocus({x:player.x+7,y:6,z:player.z+8},{x:player.x,y:1,z:player.z-2});},
 resize(){const r=renderer.domElement.getBoundingClientRect();if(r.width>0&&r.height>0){renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();}},
 frame(t){
  if(_camCutscene?.phase==='hold')this.releaseCamera(false);
  this.updateInputHints();
  glowRings.forEach(g=>{g.ring.visible=false;if(g.beam)g.beam.visible=false;if(g.core)g.core.visible=false;if(g.particleGroup)g.particleGroup.visible=false;});
  if(hcState.dirty||t-hcState.lastDraw>.3){hcScreen(tvCtx,tvCanvas,hcState.tv);tvCanvasTex.needsUpdate=true;if(hcState.id==='front'){hcScreen(carNavCtx,carNavCanvas,hcState.car);carNavCanvasTex.needsUpdate=true;}if(hcRear){hcScreen(hcRearCtx,hcRearCanvas,hcState.rear);hcRearTex.needsUpdate=true;}hcState.dirty=false;hcState.lastDraw=t;}
  const speaker=homeGroup?.userData?.continuitySpeaker;if(speaker)speaker.children[1].material.emissiveIntensity=hcState.audio ? .8+Math.sin(t*3)*.35 : .12;
  if(this.onFrame)this.onFrame({tv:hcBoxAnchor([3,1.1,-9.45],2.8,1.6),speaker:hcBoxAnchor([4.5,.8,-9.3],.3,.3),rear:hcBoxAnchor(hcRearPoint().toArray(),.35,.196875)});
 },
 getState(){return {scene:currentScene,view:hcState.view||'device',playerVisible:playerMesh.visible,playerLoaded,active:hcState.active,tv:hcState.tv,tvPrompt:!!hcState.tvPrompt,car:hcState.car,rear:hcState.rear,speaker:hcState.audio,peopleVisible:homeGroup?.userData?.continuityPeople?.some(p=>p.visible),calls:renderer.info.render.calls,sourcePaused:hcState.sourcePaused,position:hcState.position,player:{x:player.x,z:player.z},camera:camera.position.toArray(),cameraLocked:!!_camCutscene,orbit:hcState.orbit?{yaw:hcState.orbit.yaw,elevation:hcState.orbit.elevation,distance:hcState.orbit.distance}:null,nearest:nearestItem?.name||null};}
};

// Direct input for the continuity scenes. Guided framing is interruptible.
let hcPointers=new Map(),hcDrag=null,hcPinch=0;
const hcMoveKeys={w:'w',a:'a',s:'s',d:'d',arrowup:'w',arrowleft:'a',arrowdown:'s',arrowright:'d'};
function hcEditing(target){return !!target?.closest?.('input,select,textarea,[contenteditable="true"]');}
Object.assign(window.HC3D,{
 setPerspective(view,heading){
  if(['carInside','deskInside'].includes(currentScene)){this.notice('◉','当前已就座，保持车内或工位视角。');return;}
  keys={};const dir=new THREE.Vector3();camera.getWorldDirection(dir);
  const yaw=Number.isFinite(heading)?heading:hcState.orbit?.yaw??Math.atan2(-dir.x,-dir.z);
  hcState.view=view;_camCutscene=null;
  hcState.orbit={target:new THREE.Vector3(player.x,.95,player.z),yaw,elevation:view==='first-person'?.04:.42,distance:currentScene==='street'?7:6,px:player.x,pz:player.z};
  camera.fov=55;camera.updateProjectionMatrix();this.updateOrbit();this.onPerspective?.();
 },
 togglePerspective(){this.setPerspective(hcState.view==='third-person'?'first-person':'third-person');},
 releaseCamera(announce=true){
  if(!hcState.orbit){
   const dir=new THREE.Vector3();camera.getWorldDirection(dir);
   const focus=_camCutscene?.lookAtPos;
   const distance=Math.max(.6,Math.min(30,focus?camera.position.distanceTo(focus):camDist));
   const target=_camCutscene?.phase==='hold'?focus.clone():camera.position.clone().addScaledVector(dir,distance);
   const offset=camera.position.clone().sub(target),d=Math.max(.6,offset.length());
   hcState.orbit={target,yaw:Math.atan2(offset.x,offset.z),elevation:Math.asin(offset.y/d),distance:d,px:player.x,pz:player.z};
  }
  _camCutscene=null;camH=hcState.orbit.yaw;
  if(announce&&this.onViewInput)this.onViewInput();
 },
 updateOrbit(){
  const o=hcState.orbit;if(!o)return false;
  if(hcState.view!=='device'&&['carInside','deskInside'].includes(currentScene)){this.focusCurrent();return true;}
  if(hcState.view==='first-person'){
   playerMesh.visible=false;camera.position.set(player.x,1.55,player.z);
   camera.lookAt(player.x-Math.sin(o.yaw)*Math.cos(o.elevation),1.55-Math.sin(o.elevation),player.z-Math.cos(o.yaw)*Math.cos(o.elevation));
   o.px=player.x;o.pz=player.z;camH=o.yaw;return true;
  }
  if(hcState.view==='third-person')playerMesh.visible=true;
  o.target.x+=player.x-o.px;o.target.z+=player.z-o.pz;o.px=player.x;o.pz=player.z;
  const desired=new THREE.Vector3(o.target.x+Math.sin(o.yaw)*o.distance*Math.cos(o.elevation),Math.max(.22,o.target.y+Math.sin(o.elevation)*o.distance),o.target.z+Math.cos(o.yaw)*o.distance*Math.cos(o.elevation));
  if(hcState.view==='third-person'){
   const group={street:streetGroup,home:homeGroup,office:officeGroup}[currentScene],delta=desired.clone().sub(o.target),ray=new THREE.Raycaster(o.target,delta.clone().normalize(),.25,delta.length());
   const hit=group&&ray.intersectObjects([group],true).find(h=>{if(h.object.material?.transparent)return false;for(let p=h.object;p;p=p.parent)if(!p.visible)return false;return true;});
   camera.position.copy(hit?o.target.clone().addScaledVector(delta.normalize(),Math.max(.7,hit.distance-.25)):desired);
  }else camera.position.copy(desired);
  camera.lookAt(o.target);camH=o.yaw;return true;
 },
 moveStart(key){if(currentScene==='carInside'||currentScene==='deskInside'){this.notice('◉','当前已就座，可拖拽观察或点击设备。');return;}this.releaseCamera();keys[hcMoveKeys[key]||key]=true;},
 moveStop(key){keys[hcMoveKeys[key]||key]=false;},
 keyDown(e){
  if(hcEditing(e.target))return;const key=e.key.toLowerCase();
  if(hcMoveKeys[key]){e.preventDefault();if(!e.repeat)this.moveStart(key);return;}
  if(key==='e'){e.preventDefault();if(!e.repeat)this.interactNearest();}
  if(key==='f'&&!e.repeat){e.preventDefault();window.dispatchEvent(new Event('hc-toggle-phone'));}
  if(key==='v'&&!e.repeat){e.preventDefault();this.togglePerspective();}
  if(key==='r'&&!e.repeat){e.preventDefault();this.resetPerspective();}
  if(key==='escape')window.dispatchEvent(new Event('hc-close-device'));
 },
 notice(icon,text){if(this.onNotice)this.onNotice(icon,text);},
 interactNearest(){if(nearestItem&&!transitioning)this.interact(nearestItem.name);else this.notice('E','靠近设备后按 E，或直接点击场景中的设备。');},
 interact(name){
  if(['进入家','出门','上车','下车'].includes(name)){this.portal(name);return;}
  const core=['电视','语音助手音箱','后排屏幕','中控屏'];
  const item=interactables.find(i=>i.name===name&&i.scene===currentScene&&!i.autoTrigger);
  if(core.includes(name)){if(this.onDevice)this.onDevice(name);return;}
  if(item?.action){item.action();if(this.onDevice)this.onDevice(name,true);}else this.notice('◉','这个物件暂时没有独立操作，可点击电视、音箱、车门等设备。');
 },
 pick(clientX,clientY,act=false){
  const rect=renderer.domElement.getBoundingClientRect(),ray=new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2((clientX-rect.left)/rect.width*2-1,-(clientY-rect.top)/rect.height*2+1),camera);
  const root={street:streetGroup,home:homeGroup,carInside:carInsideGroup,office:officeGroup,deskInside:deskInsideGroup}[currentScene];
  const targets=[root,...(playerMesh.visible?[playerMesh]:[])].filter(Boolean);
  for(const hit of ray.intersectObjects(targets,true)){
   let node=hit.object,visible=true;for(let p=node;p;p=p.parent){if(!p.visible){visible=false;break;}}if(!visible)continue;
   let name=null;while(node){if(node.userData.hcDevice){name=node.userData.hcDevice;break;}node=node.parent;}
   if(name){const action=hit.object.userData.hcScreen==='tv'&&hit.face?.normal.z>.9&&hit.uv?this.tvActionAt(hit.uv):null;if(act){if(action)this.onTVAction?.(action);else this.interact(name);}return name;}
   // A solid surface occludes objects behind it.
   if(!hit.object.material?.transparent)break;
  }
  return null;
 },
 getDeviceAnchor(name){
  if(name==='后排屏幕')return this.getRearScreen();
  if(name==='电视')return hcBoxAnchor([3,1.1,-9.45],2.8,1.6);
  if(name==='语音助手音箱')return hcBoxAnchor([4.5,.6,-9.3],.3,.3);
  const item=interactables.find(i=>i.name===name&&i.scene===currentScene);if(!item)return null;const p=new THREE.Vector3();item.mesh.getWorldPosition(p);return hcBoxAnchor(p.toArray(),.3,.3);
 },
 updateInputHints(){
  const cv=renderer.domElement,seated=currentScene==='carInside'||currentScene==='deskInside';
  const hint=document.getElementById('hc-interaction-hint');
   if(hint){hint.textContent=nearestItem&&!nearestItem.autoTrigger?'E · '+nearestItem.name+'　点击也可交互':seated?'已就座 · 拖拽观察 / 点击设备':hcState.view==='third-person'||hcState.view==='first-person'?'WASD 移动 · 拖拽转向 · V 切换视角':'拖拽旋转 · 滚轮缩放 · WASD / 方向键移动';}
  document.getElementById('hc-move-pad')?.classList.toggle('is-seated',seated);
  if(!hcDrag&&!hcPointers.size)cv.style.cursor=hcState.hoverDevice?'pointer':'grab';
 },
 installInputs(){
  if(hcState.inputInstalled)return;hcState.inputInstalled=true;const cv=renderer.domElement;
  cv.tabIndex=0;cv.setAttribute('aria-label','3D 场景，可拖拽旋转、滚轮缩放、WASD 移动，靠近设备按 E 或直接点击交互');
  cv.addEventListener('pointerdown',e=>{
   if(!hcState.active||e.button>0)return;e.preventDefault();cv.focus({preventScroll:true});cv.setPointerCapture(e.pointerId);
   hcPointers.set(e.pointerId,{x:e.clientX,y:e.clientY});hcDrag={id:e.pointerId,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,moved:false};
   if(hcPointers.size===2){if(hcState.view==='first-person')this.setPerspective('third-person');this.releaseCamera();const [a,b]=[...hcPointers.values()];hcPinch=Math.hypot(a.x-b.x,a.y-b.y);hcDrag.moved=true;}
  });
  cv.addEventListener('pointermove',e=>{
   if(!hcState.active)return;
   if(!hcPointers.has(e.pointerId)){if(performance.now()-(hcState.lastHoverPick||0)>80){hcState.lastHoverPick=performance.now();hcState.hoverDevice=this.pick(e.clientX,e.clientY);}return;}
   const old=hcPointers.get(e.pointerId);hcPointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
   if(hcPointers.size===2){const [a,b]=[...hcPointers.values()],gap=Math.hypot(a.x-b.x,a.y-b.y);this.releaseCamera();if(hcPinch>0)hcState.orbit.distance=Math.max(hcState.view==='third-person'?2.5:.6,Math.min(30,hcState.orbit.distance*hcPinch/Math.max(1,gap)));hcPinch=gap;if(hcDrag)hcDrag.moved=true;return;}
   if(!hcDrag)return;
   if(Math.hypot(e.clientX-hcDrag.sx,e.clientY-hcDrag.sy)>4)hcDrag.moved=true;
   if(hcDrag.moved){this.releaseCamera();hcState.orbit.yaw-=(e.clientX-old.x)*.006;hcState.orbit.elevation=Math.max(hcState.view==='first-person'?-.9:-.1,Math.min(hcState.view==='first-person'?.9:1.35,hcState.orbit.elevation+(e.clientY-old.y)*.005));cv.style.cursor='grabbing';}
  });
  const end=e=>{if(!hcState.active)return;const tap=hcDrag&&!hcDrag.moved&&hcPointers.size===1;hcPointers.delete(e.pointerId);if(!hcPointers.size){if(tap)this.pick(e.clientX,e.clientY,true);hcDrag=null;hcPinch=0;}else if(hcDrag)hcDrag.moved=true;};
  cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',()=>{hcPointers.clear();hcDrag=null;hcPinch=0;});
  cv.addEventListener('wheel',e=>{if(!hcState.active)return;e.preventDefault();if(hcState.view==='first-person')this.setPerspective('third-person');this.releaseCamera();hcState.orbit.distance=Math.max(hcState.view==='third-person'?2.5:.6,Math.min(30,hcState.orbit.distance*Math.exp(e.deltaY*.001)));},{passive:false});
  addEventListener('keyup',e=>{if(hcState.active&&hcMoveKeys[e.key.toLowerCase()])this.moveStop(e.key.toLowerCase());});
  const clear=()=>{if(hcState.active){keys={};mouseDown=false;hcPointers.clear();hcDrag=null;}};
  addEventListener('blur',clear);document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});document.addEventListener('focusin',e=>{if(hcEditing(e.target))clear();});
 }
});

try{init();}catch(error){window.HC3DInitError=error.message;console.error(error);}

})();
